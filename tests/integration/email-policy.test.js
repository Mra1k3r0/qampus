import { describe, it, expect, beforeAll, beforeEach, afterAll } from 'vitest';
import request from 'supertest';
import dbHelper from '../helpers/db.js';
import appHelper from '../helpers/app.js';
import csrfHelper from '../helpers/csrf.js';
import seedModule from '../../src/core/seed.js';

const { createTestDatabase } = dbHelper;
const { createTestApp } = appHelper;
const { getCsrf } = csrfHelper;
const { DEMO_PASSWORD } = seedModule;

const TURNSTILE_OFF = { enabled: false, siteKey: '', secretKey: '' };

describe('campus email policy', () => {
  let db;
  let app;
  let cleanup;

  beforeAll(() => {
    const testDb = createTestDatabase();
    db = testDb.db;
    cleanup = testDb.cleanup;
  });

  beforeEach(() => {
    app = createTestApp(db, { turnstile: TURNSTILE_OFF }).app;
  });

  afterAll(() => {
    cleanup();
  });

  function register(agent, overrides) {
    return getCsrf(agent, '/register').then((token) => agent.post('/register').type('form').send({
      fullName: 'Policy Student',
      studentNo: '2026-9100',
      email: 'policy.student@my.cspc.edu.ph',
      password: 'QueueDemo2026!',
      confirmPassword: 'QueueDemo2026!',
      policy: 'agreed',
      _csrf: token,
      ...overrides,
    }));
  }

  function login(agent, email) {
    return getCsrf(agent, '/login').then((token) => agent.post('/login').type('form').send({
      email,
      password: DEMO_PASSWORD,
      _csrf: token,
    }));
  }

  it('rejects a non-campus domain and a lookalike domain', async () => {
    const agent = request.agent(app);

    const gmail = await register(agent, { email: 'juan@gmail.com', studentNo: '2026-9101' });
    expect(gmail.status).toBe(400);
    expect(gmail.text).toContain('Use your CSPC email');

    const lookalike = await register(agent, {
      email: 'juan@my.cspc.edu.ph.evil.com',
      studentNo: '2026-9102',
    });
    expect(lookalike.status).toBe(400);
    expect(lookalike.text).toContain('Use your CSPC email');

    const rows = db
      .prepare("SELECT id FROM users WHERE student_no IN ('2026-9101', '2026-9102')")
      .all();
    expect(rows).toEqual([]);
  });

  it('rejects special symbols at registration', async () => {
    const agent = request.agent(app);

    const plus = await register(agent, {
      email: 'juan+tag@my.cspc.edu.ph',
      studentNo: '2026-9103',
    });
    expect(plus.status).toBe(400);
    expect(plus.text).toContain('Special symbols are not allowed');

    const underscore = await register(agent, {
      email: 'juan_tag@my.cspc.edu.ph',
      studentNo: '2026-9106',
    });
    expect(underscore.status).toBe(400);
    expect(underscore.text).toContain('Special symbols are not allowed');

    const rows = db
      .prepare("SELECT id FROM users WHERE student_no IN ('2026-9103', '2026-9106')")
      .all();
    expect(rows).toEqual([]);
  });

  it('keeps a dotted address separate from the plain address and lowercases both', async () => {
    const agent = request.agent(app);

    const first = await register(agent, {
      email: 'Juan.DelaCruz@MY.CSPC.EDU.PH',
      studentNo: '2026-9104',
    });
    expect(first.status).toBe(303);
    expect(first.headers.location).toBe('/register/check-email');

    const second = await register(agent, {
      email: 'juandelacruz@my.cspc.edu.ph',
      studentNo: '2026-9105',
    });
    expect(second.status).toBe(303);
    expect(second.headers.location).toBe('/register/check-email');

    const rows = db
      .prepare(
        `SELECT email, email_canonical, student_no FROM users
         WHERE email_canonical IN (?, ?)
         ORDER BY id`,
      )
      .all('juan.delacruz@my.cspc.edu.ph', 'juandelacruz@my.cspc.edu.ph');

    expect(rows).toHaveLength(2);
    expect(rows[0]).toEqual({
      email: 'juan.delacruz@my.cspc.edu.ph',
      email_canonical: 'juan.delacruz@my.cspc.edu.ph',
      student_no: '2026-9104',
    });
    expect(rows[1]).toEqual({
      email: 'juandelacruz@my.cspc.edu.ph',
      email_canonical: 'juandelacruz@my.cspc.edu.ph',
      student_no: '2026-9105',
    });
  });

  it('signs in with a different case for an exact seeded address', async () => {
    const agent = request.agent(app);

    const response = await login(agent, 'Student1@MY.CSPC.EDU.PH');

    expect(response.status).toBe(303);
    expect(response.headers.location).toBe('/queue');
  });

  it('does not sign in a dotted alias of a seeded account', async () => {
    const agent = request.agent(app);

    const response = await login(agent, 'student.1@my.cspc.edu.ph');

    expect(response.status).toBe(401);
  });

  it('rejects special symbols at login', async () => {
    const agent = request.agent(app);

    const response = await login(agent, 'student1+tag@my.cspc.edu.ph');

    expect(response.status).toBe(400);
    expect(response.text).toContain('Special symbols are not allowed');
  });
});
