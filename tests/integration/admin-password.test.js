import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import request from 'supertest';
import dbHelper from '../helpers/db.js';
import appHelper from '../helpers/app.js';
import csrfHelper from '../helpers/csrf.js';
import seedModule from '../../src/core/seed.js';

const { createTestDatabase } = dbHelper;
const { createTestApp } = appHelper;
const { getCsrf } = csrfHelper;
const { DEMO_PASSWORD } = seedModule;

const ADMIN_EMAIL = 'admin@my.cspc.edu.ph';
const TEMP_PASSWORD = 'TempAdminBootstrap2026!';
const NEW_PASSWORD = 'FreshAdminPass2026!';

function buildApp(db, tempAdminLogin = { enabled: true, password: TEMP_PASSWORD }) {
  return createTestApp(db, { tempAdminLogin });
}

describe('admin temporary password', () => {
  let db;
  let app;
  let cleanup;

  beforeEach(() => {
    const testDb = createTestDatabase();
    db = testDb.db;
    cleanup = testDb.cleanup;
    ({ app } = buildApp(db));
  });

  afterEach(() => {
    cleanup();
  });

  async function login(agent, email, password) {
    const token = await getCsrf(agent, '/login');
    return agent.post('/login').type('form').send({ email, password, _csrf: token });
  }

  function adminId() {
    return db.prepare("SELECT id FROM users WHERE role = 'admin'").get().id;
  }

  it('accepts the temp password for the admin and forces the password page', async () => {
    const agent = request.agent(app);

    const response = await login(agent, ADMIN_EMAIL, TEMP_PASSWORD);

    expect(response.status).toBe(303);
    expect(response.headers.location).toBe('/admin/password');
    expect(db.prepare("SELECT COUNT(*) AS count FROM audit_log WHERE action = 'admin_temp_login'").get().count).toBe(1);

    const page = await agent.get('/admin/password');
    expect(page.status).toBe(200);
    expect(page.text).toContain('Temporary password accepted.');
  });

  it('redirects every other page to the password page while the change is pending', async () => {
    const agent = request.agent(app);
    await login(agent, ADMIN_EMAIL, TEMP_PASSWORD);

    const response = await agent.get('/admin/services');

    expect(response.status).toBe(303);
    expect(response.headers.location).toBe('/admin/password');
  });

  it('saves the new password, clears the flag, and keeps the current session', async () => {
    const agent = request.agent(app);
    await login(agent, ADMIN_EMAIL, TEMP_PASSWORD);
    const token = await getCsrf(agent, '/admin/password');

    const response = await agent
      .post('/admin/password')
      .type('form')
      .send({ password: NEW_PASSWORD, confirmPassword: NEW_PASSWORD, _csrf: token });

    expect(response.status).toBe(303);
    expect(response.headers.location).toBe('/admin/services');
    expect((await agent.get('/admin/services')).status).toBe(200);

    const audit = db
      .prepare("SELECT after_json FROM audit_log WHERE action = 'admin_password_change' ORDER BY id DESC")
      .get();
    expect(audit.after_json).not.toContain(NEW_PASSWORD);
    expect(db.prepare("SELECT COUNT(*) AS count FROM audit_log WHERE action = 'admin_password_change'").get().count).toBe(1);
  });

  it('retires the demo password and accepts the new one after the change', async () => {
    const agent = request.agent(app);
    await login(agent, ADMIN_EMAIL, TEMP_PASSWORD);
    const token = await getCsrf(agent, '/admin/password');
    await agent
      .post('/admin/password')
      .type('form')
      .send({ password: NEW_PASSWORD, confirmPassword: NEW_PASSWORD, _csrf: token });

    const stale = await login(request.agent(app), ADMIN_EMAIL, DEMO_PASSWORD);
    const fresh = await login(request.agent(app), ADMIN_EMAIL, NEW_PASSWORD);

    expect(stale.status).toBe(401);
    expect(fresh.status).toBe(303);
    expect(fresh.headers.location).not.toBe('/admin/password');
  });

  it('stops accepting the temp password after one password change', async () => {
    const agent = request.agent(app);
    await login(agent, ADMIN_EMAIL, TEMP_PASSWORD);
    const token = await getCsrf(agent, '/admin/password');
    await agent
      .post('/admin/password')
      .type('form')
      .send({ password: NEW_PASSWORD, confirmPassword: NEW_PASSWORD, _csrf: token });

    const tempAgain = await login(request.agent(app), ADMIN_EMAIL, TEMP_PASSWORD);

    expect(tempAgain.status).toBe(401);
  });

  it('rejects a confirmation mismatch and keeps the pending flag', async () => {
    const agent = request.agent(app);
    await login(agent, ADMIN_EMAIL, TEMP_PASSWORD);
    const token = await getCsrf(agent, '/admin/password');

    const response = await agent
      .post('/admin/password')
      .type('form')
      .send({ password: NEW_PASSWORD, confirmPassword: 'DifferentPass2026!', _csrf: token });

    expect(response.status).toBe(400);
    expect(response.text).toContain('Passwords do not match.');
    expect((await agent.get('/admin/services')).headers.location).toBe('/admin/password');
  });

  it('rejects a weak new password', async () => {
    const agent = request.agent(app);
    await login(agent, ADMIN_EMAIL, TEMP_PASSWORD);
    const token = await getCsrf(agent, '/admin/password');

    const response = await agent
      .post('/admin/password')
      .type('form')
      .send({ password: 'short1', confirmPassword: 'short1', _csrf: token });

    expect(response.status).toBe(400);
    expect(response.text).toContain('Password must have at least 8 characters');
  });

  it('refuses the temp password once the toggle is off', async () => {
    const offApp = buildApp(db, { enabled: false, password: TEMP_PASSWORD });

    const response = await login(request.agent(offApp.app), ADMIN_EMAIL, TEMP_PASSWORD);

    expect(response.status).toBe(401);
  });

  it('does not accept the temp password for a non-admin account', async () => {
    const response = await login(request.agent(app), 'student1@my.cspc.edu.ph', TEMP_PASSWORD);

    expect(response.status).toBe(401);
    expect(db.prepare("SELECT COUNT(*) AS count FROM audit_log WHERE action = 'admin_temp_login'").get().count).toBe(0);
  });

  it('requires a CSRF token to save the new password', async () => {
    const agent = request.agent(app);
    await login(agent, ADMIN_EMAIL, TEMP_PASSWORD);

    const response = await agent
      .post('/admin/password')
      .type('form')
      .send({ password: NEW_PASSWORD, confirmPassword: NEW_PASSWORD });

    expect(response.status).toBe(403);
    expect(db.prepare("SELECT COUNT(*) AS count FROM audit_log WHERE action = 'admin_password_change'").get().count).toBe(0);
    expect(adminId()).toBeGreaterThan(0);
  });
});
