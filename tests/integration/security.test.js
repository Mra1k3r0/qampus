import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import dbHelper from '../helpers/db.js';
import appHelper from '../helpers/app.js';
import csrfHelper from '../helpers/csrf.js';
import time from '../../src/core/time.js';
import assets from '../../src/core/assets.js';
import seedModule from '../../src/core/seed.js';

const { createTestDatabase } = dbHelper;
const { createTestApp } = appHelper;
const { getCsrf } = csrfHelper;
const { serviceDate } = time;
const { THEME_BOOTSTRAP_CSP_HASH } = assets;
const { DEMO_PASSWORD } = seedModule;

describe('security', () => {
  let db;
  let app;
  let cleanup;

  beforeAll(() => {
    const testDb = createTestDatabase();
    db = testDb.db;
    cleanup = testDb.cleanup;
    app = createTestApp(db).app;
  });

  afterAll(() => {
    cleanup();
  });

  function firstService() {
    return db.prepare('SELECT id, code FROM services ORDER BY id LIMIT 1').get();
  }

  function studentAt(offset = 0) {
    return db
      .prepare("SELECT id FROM users WHERE role = 'student' ORDER BY id LIMIT 1 OFFSET ?")
      .get(offset);
  }

  function insertTicket({ serviceId, userId, status = 'waiting', sequence = 1, code = 'REG-001' }) {
    const now = new Date().toISOString();
    return db
      .prepare(
        `INSERT INTO tickets
          (code, service_id, user_id, status, service_date, sequence, call_count, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?)`,
      )
      .run(code, serviceId, userId, status, serviceDate(), sequence, now, now);
  }

  it('rate limits the eleventh login attempt with Retry-After', async () => {
    const agent = request.agent(app);
    const token = await getCsrf(agent, '/login');
    let lastResponse;

    for (let attempt = 1; attempt <= 11; attempt += 1) {
      lastResponse = await agent
        .post('/login')
        .type('form')
        .send({ email: 'student1@my.cspc.edu.ph', password: 'WrongPassword2026!', _csrf: token });
    }

    expect(lastResponse.status).toBe(429);
    expect(lastResponse.headers['retry-after']).toBeDefined();
  });

  it('gives each email its own sign in budget on one IP', async () => {
    const agent = request.agent(app);
    const token = await getCsrf(agent, '/login');

    for (let attempt = 1; attempt <= 10; attempt += 1) {
      await agent
        .post('/login')
        .type('form')
        .send({ email: 'student3@my.cspc.edu.ph', password: '', _csrf: token });
    }

    const blocked = await agent
      .post('/login')
      .type('form')
      .send({ email: 'student3@my.cspc.edu.ph', password: '', _csrf: token });

    const other = await agent
      .post('/login')
      .type('form')
      .send({ email: 'student4@my.cspc.edu.ph', password: '', _csrf: token });

    expect(blocked.status).toBe(429);
    expect(other.status).toBe(400);
  });

  it('does not spend the sign in budget on a successful login', async () => {
    const firstAgent = request.agent(app);
    const firstNameToken = await getCsrf(firstAgent, '/login');
    const first = await firstAgent.post('/login').type('form').send({
      email: 'student2@my.cspc.edu.ph',
      password: DEMO_PASSWORD,
      _csrf: firstNameToken,
    });

    const secondAgent = request.agent(app);
    const secondNameToken = await getCsrf(secondAgent, '/login');
    const second = await secondAgent.post('/login').type('form').send({
      email: 'student2@my.cspc.edu.ph',
      password: DEMO_PASSWORD,
      _csrf: secondNameToken,
    });

    expect(first.status).toBe(303);
    expect(second.status).toBe(303);
    expect(second.headers['ratelimit-remaining']).toBe(first.headers['ratelimit-remaining']);
  });

  it('does not spend a real account budget on requests with no email', async () => {
    const agent = request.agent(app);
    const token = await getCsrf(agent, '/login');

    for (let attempt = 1; attempt <= 10; attempt += 1) {
      await agent.post('/login').type('form').send({ email: '', password: '', _csrf: token });
    }

    const response = await agent
      .post('/login')
      .type('form')
      .send({ email: 'student5@my.cspc.edu.ph', password: '', _csrf: token });

    expect(response.status).toBe(400);
  });

  it('sends restrictive CSP, HSTS, and no X-Powered-By header', async () => {
    const response = await request(app).get('/health');
    const csp = response.headers['content-security-policy'];

    expect(response.status).toBe(200);
    expect(csp).toContain("default-src 'self'");
    expect(csp).toContain("script-src 'self' https://static.cloudflareinsights.com");
    expect(csp).toContain("worker-src 'self'");
    expect(csp).toContain("require-trusted-types-for 'script'");
    expect(csp).toContain('trusted-types qampus-html');
    expect(response.headers['strict-transport-security']).toContain('preload');
    expect(response.headers['x-content-type-options']).toBe('nosniff');
    expect(response.headers['x-frame-options']).toBe('DENY');
    expect(response.headers['x-powered-by']).toBeUndefined();
  });

  it('sets a restrictive permissions policy and a long HSTS lifetime', async () => {
    const response = await request(app).get('/');
    const policy = response.headers['permissions-policy'];

    expect(response.status).toBe(200);
    expect(policy).toContain('autoplay=(self)');
    expect(policy).toContain('camera=()');
    expect(policy).toContain('microphone=()');
    expect(policy).not.toContain('notifications');
    expect(policy).toContain('geolocation=()');
    expect(policy).toContain('payment=()');
    expect(policy).not.toContain('autoplay=()');
    expect(policy).not.toContain('*');
    expect(response.headers['strict-transport-security'])
      .toBe('max-age=63072000; includeSubDomains; preload');
  });

  it('serves the notification service worker without caching it', async () => {
    const response = await request(app).get('/sw.js');

    expect(response.status).toBe(200);
    expect(response.headers['content-type']).toContain('javascript');
    expect(response.headers['cache-control']).toBe('no-store');
    expect(response.text).toContain('notificationclick');
  });

  it('allows only the hashed inline theme bootstrap in script-src', async () => {
    const response = await request(app).get('/');
    const csp = response.headers['content-security-policy'];
    const scriptSrc = csp
      .split(';')
      .map((directive) => directive.trim())
      .find((directive) => directive.startsWith('script-src'));

    expect(scriptSrc).toContain(THEME_BOOTSTRAP_CSP_HASH);
    expect(scriptSrc).not.toContain("'unsafe-inline'");
    expect(response.text).toContain('<script>(function(){');
  });

  it('rejects a POST without a CSRF token and writes an audit row', async () => {
    const before = db
      .prepare("SELECT COUNT(*) AS count FROM audit_log WHERE action = 'csrf_failure'")
      .get().count;

    const response = await request(app).post('/register').type('form').send({
      fullName: 'No Token',
      studentNo: '221009100',
      email: 'no.token@my.cspc.edu.ph',
      password: 'QueueDemo2026!',
      confirmPassword: 'QueueDemo2026!',
    });

    expect(response.status).toBe(403);
    expect(response.text).toContain('Your form expired. Reload the page and try again.');
    expect(response.text).not.toContain('ReferenceError');
    expect(response.text).not.toContain('node_modules');
    const after = db
      .prepare("SELECT COUNT(*) AS count FROM audit_log WHERE action = 'csrf_failure'")
      .get().count;
    expect(after).toBe(before + 1);
  });

  it('renders the branded error page for an oversized form body', async () => {
    const response = await request(app)
      .post('/login')
      .type('form')
      .send({ email: 'student1@my.cspc.edu.ph', password: 'a'.repeat(20000) });

    expect(response.status).toBe(413);
    expect(response.text).toContain('That form was too large. Shorten it and try again.');
    expect(response.text).not.toContain('ReferenceError');
    expect(response.text).not.toContain('node_modules');
  });

  it('rejects a second active ticket through the partial unique index', () => {
    const service = firstService();
    const student = studentAt(0);

    insertTicket({ serviceId: service.id, userId: student.id, sequence: 1, code: 'REG-001' });

    expect(() =>
      insertTicket({ serviceId: service.id, userId: student.id, sequence: 2, code: 'REG-002' }),
    ).toThrow(expect.objectContaining({ code: 'SQLITE_CONSTRAINT_UNIQUE' }));
  });

  it('rejects a bogus ticket status through the CHECK constraint', () => {
    const service = firstService();
    const student = studentAt(1);
    const result = insertTicket({
      serviceId: service.id,
      userId: student.id,
      sequence: 3,
      code: 'REG-003',
    });

    expect(() =>
      db.prepare('UPDATE tickets SET status = ? WHERE id = ?').run('bogus', result.lastInsertRowid),
    ).toThrow(expect.objectContaining({ code: 'SQLITE_CONSTRAINT_CHECK' }));
  });

  it('rejects a ticket for an unknown service through the foreign key', () => {
    const student = studentAt(2);

    expect(() =>
      insertTicket({
        serviceId: 99999,
        userId: student.id,
        sequence: 4,
        code: 'REG-004',
      }),
    ).toThrow(expect.objectContaining({ code: 'SQLITE_CONSTRAINT_FOREIGNKEY' }));
  });
});
