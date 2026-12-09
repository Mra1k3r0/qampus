import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import dbHelper from '../helpers/db.js';
import appHelper from '../helpers/app.js';
import csrfHelper from '../helpers/csrf.js';
import seedModule from '../../src/core/seed.js';
import honeypotModule from '../../src/core/honeypot.js';

const { createTestDatabase } = dbHelper;
const { createTestApp } = appHelper;
const { getCsrf } = csrfHelper;
const { DEMO_PASSWORD } = seedModule;
const { HONEYPOT_FIELD, isHoneypotFilled } = honeypotModule;

const STUDENT_EMAIL = 'student1@my.cspc.edu.ph';
const NEW_STUDENT = {
  fullName: 'Honeypot Student',
  studentNo: '221009777',
  email: 'honeypot.student@my.cspc.edu.ph',
  password: DEMO_PASSWORD,
  confirmPassword: DEMO_PASSWORD,
  policy: 'agreed',
};

function loginPayload(token, extra = {}) {
  return { email: STUDENT_EMAIL, password: DEMO_PASSWORD, _csrf: token, ...extra };
}

describe('honeypot field', () => {
  let db;
  let app;
  let disabledApp;
  let cleanup;

  beforeAll(() => {
    const testDb = createTestDatabase();
    db = testDb.db;
    cleanup = testDb.cleanup;
    app = createTestApp(db, { honeypot: { enabled: true } }).app;
    disabledApp = createTestApp(db, { honeypot: { enabled: false } }).app;
  });

  afterAll(() => {
    cleanup();
  });

  it('treats only a non-blank string or an array entry as filled', () => {
    expect(isHoneypotFilled({ [HONEYPOT_FIELD]: 'x' })).toBe(true);
    expect(isHoneypotFilled({ [HONEYPOT_FIELD]: ['x'] })).toBe(true);
    expect(isHoneypotFilled({ [HONEYPOT_FIELD]: '' })).toBe(false);
    expect(isHoneypotFilled({ [HONEYPOT_FIELD]: '   ' })).toBe(false);
    expect(isHoneypotFilled({})).toBe(false);
  });

  it('renders the hidden field on login and register only when enabled', async () => {
    const login = await request(app).get('/login');
    const register = await request(app).get('/register');
    const disabled = await request(disabledApp).get('/login');

    expect(login.status).toBe(200);
    expect(login.text).toContain(`name="${HONEYPOT_FIELD}"`);
    expect(login.text).toContain('aria-hidden="true"');
    expect(register.text).toContain(`name="${HONEYPOT_FIELD}"`);
    expect(disabled.text).not.toContain(`name="${HONEYPOT_FIELD}"`);
  });

  it('rejects a login that fills the field without a session or audit row', async () => {
    const agent = request.agent(app);
    const token = await getCsrf(agent, '/login');
    const response = await agent
      .post('/login')
      .type('form')
      .send(loginPayload(token, { [HONEYPOT_FIELD]: 'https://spam.example' }));

    expect(response.status).toBe(401);
    expect(response.headers.location).toBeUndefined();
    expect(response.text).toContain('Email or password is incorrect.');
    expect(response.text).not.toContain('spam.example');
    expect(db.prepare("SELECT COUNT(*) AS count FROM audit_log WHERE action = 'login'").get().count).toBe(0);
  });

  it('accepts a login when the field is blank or whitespace', async () => {
    const agent = request.agent(app);
    const token = await getCsrf(agent, '/login');
    const response = await agent
      .post('/login')
      .type('form')
      .send(loginPayload(token, { [HONEYPOT_FIELD]: '   ' }));

    expect(response.status).toBe(303);
    expect(response.headers.location).toBe('/queue');
  });

  it('rejects a registration that fills the field and creates no account', async () => {
    const agent = request.agent(app);
    const token = await getCsrf(agent, '/register');
    const response = await agent
      .post('/register')
      .type('form')
      .send({ ...NEW_STUDENT, _csrf: token, [HONEYPOT_FIELD]: 'bot' });

    expect(response.status).toBe(400);
    expect(response.text).toContain('We could not create the account.');
    const row = db.prepare('SELECT id FROM users WHERE email = ?').get(NEW_STUDENT.email);
    expect(row).toBeUndefined();
  });

  it('ignores the field when the check is disabled', async () => {
    const agent = request.agent(disabledApp);
    const token = await getCsrf(agent, '/login');
    const response = await agent
      .post('/login')
      .type('form')
      .send(loginPayload(token, { [HONEYPOT_FIELD]: 'bot' }));

    expect(response.status).toBe(303);
    expect(response.headers.location).toBe('/queue');
  });
});
