import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest';
import request from 'supertest';
import dbHelper from '../helpers/db.js';
import appHelper from '../helpers/app.js';
import csrfHelper from '../helpers/csrf.js';
import seedModule from '../../src/core/seed.js';

const { createTestDatabase } = dbHelper;
const { createTestApp } = appHelper;
const { getCsrf } = csrfHelper;
const { DEMO_PASSWORD } = seedModule;

const TURNSTILE = {
  enabled: true,
  siteKey: 'turnstile-site-key',
  secretKey: 'turnstile-secret-key',
};

const VERIFY_MESSAGE = 'We could not verify this request. Refresh the page and try again.';
const MISSING_MESSAGE = 'Wait for the verification check to finish, then try again.';
const EXPIRED_MESSAGE = 'That verification expired. Refresh the page and try again.';

function siteverifyResponse(data, { ok = true } = {}) {
  return { ok, json: async () => data };
}

describe('turnstile on auth routes', () => {
  let db;
  let app;
  let cleanup;
  let fetchMock;

  beforeAll(() => {
    const testDb = createTestDatabase();
    db = testDb.db;
    cleanup = testDb.cleanup;
    fetchMock = vi.fn().mockResolvedValue(siteverifyResponse({ success: true }));
    vi.stubGlobal('fetch', fetchMock);
    app = createTestApp(db, { turnstile: TURNSTILE }).app;
  });

  afterAll(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  beforeEach(() => {
    fetchMock.mockReset();
    fetchMock.mockResolvedValue(siteverifyResponse({ success: true }));
  });

  async function loginPayload(agent, extra = {}) {
    const token = await getCsrf(agent, '/login');
    return { email: 'student1@my.cspc.edu.ph', password: DEMO_PASSWORD, _csrf: token, ...extra };
  }

  it('renders the widget on login when enabled', async () => {
    const response = await request(app).get('/login');

    expect(response.status).toBe(200);
    expect(response.text).toContain('class="cf-turnstile"');
    expect(response.text).toContain('data-sitekey="turnstile-site-key"');
    expect(response.text).toContain('data-appearance="always"');
    expect(response.text).toContain('challenges.cloudflare.com/turnstile/v0/api.js?render=explicit');
    expect(response.headers['content-security-policy'])
      .toContain('https://challenges.cloudflare.com');
    expect(response.headers['content-security-policy'])
      .toContain('frame-src https://challenges.cloudflare.com');
  });

  it('hides the widget and its script when disabled', async () => {
    const disabledApp = createTestApp(db, {
      turnstile: { enabled: false, siteKey: '', secretKey: '' },
    }).app;

    const response = await request(disabledApp).get('/login');

    expect(response.status).toBe(200);
    expect(response.text).not.toContain('cf-turnstile');
    expect(response.text).not.toContain('challenges.cloudflare.com');
  });

  it('signs a student in when siteverify passes', async () => {
    const agent = request.agent(app);
    const payload = await loginPayload(agent, { 'cf-turnstile-response': 'valid-token' });

    const response = await agent.post('/login').type('form').send(payload);

    expect(response.status).toBe(303);
    expect(response.headers.location).toBe('/queue');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][1].body.get('secret')).toBe(TURNSTILE.secretKey);
    expect(fetchMock.mock.calls[0][1].body.get('response')).toBe('valid-token');
  });

  it('rejects a login with no token and does not call siteverify', async () => {
    const agent = request.agent(app);
    const payload = await loginPayload(agent);

    const response = await agent.post('/login').type('form').send(payload);

    expect(response.status).toBe(400);
    expect(response.text).toContain(MISSING_MESSAGE);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('returns the email error before asking for a token', async () => {
    const agent = request.agent(app);
    const payload = await loginPayload(agent, { email: 'student@gmail.com' });

    const response = await agent.post('/login').type('form').send(payload);

    expect(response.status).toBe(400);
    expect(response.text).toContain('Use your CSPC email ending in @my.cspc.edu.ph.');
    expect(response.text).not.toContain(MISSING_MESSAGE);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('reports an already redeemed token as expired', async () => {
    fetchMock.mockResolvedValue(
      siteverifyResponse({ success: false, 'error-codes': ['timeout-or-duplicate'] }),
    );
    const agent = request.agent(app);
    const payload = await loginPayload(agent, { 'cf-turnstile-response': 'used-token' });

    const response = await agent.post('/login').type('form').send(payload);

    expect(response.status).toBe(400);
    expect(response.text).toContain(EXPIRED_MESSAGE);
  });

  it('rejects a login when siteverify fails and keeps the form values', async () => {
    fetchMock.mockResolvedValue(
      siteverifyResponse({ success: false, 'error-codes': ['invalid-input-response'] }),
    );
    const agent = request.agent(app);
    const payload = await loginPayload(agent, { 'cf-turnstile-response': 'bad-token' });

    const response = await agent.post('/login').type('form').send(payload);

    expect(response.status).toBe(400);
    expect(response.text).toContain(VERIFY_MESSAGE);
    expect(response.text).toContain('student1@my.cspc.edu.ph');
  });

  it('fails closed when siteverify times out', async () => {
    fetchMock.mockRejectedValue(new Error('The operation was aborted'));
    const agent = request.agent(app);
    const payload = await loginPayload(agent, { 'cf-turnstile-response': 'slow-token' });

    const response = await agent.post('/login').type('form').send(payload);

    expect(response.status).toBe(400);
    expect(response.text).toContain(VERIFY_MESSAGE);
  });

  it('returns the register password error before asking for a token', async () => {
    const agent = request.agent(app);
    const token = await getCsrf(agent, '/register');

    const response = await agent.post('/register').type('form').send({
      fullName: 'Short Password',
      studentNo: '221009103',
      email: 'short.password@my.cspc.edu.ph',
      password: 'short1',
      confirmPassword: 'short1',
      policy: 'agreed',
      _csrf: token,
    });

    expect(response.status).toBe(400);
    expect(response.text).toContain('Password must have at least 8 characters');
    expect(response.text).not.toContain(MISSING_MESSAGE);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('rejects a registration with no token before creating the account', async () => {
    const agent = request.agent(app);
    const token = await getCsrf(agent, '/register');
    const email = 'turnstile.blocked@my.cspc.edu.ph';

    const response = await agent.post('/register').type('form').send({
      fullName: 'Blocked Student',
      studentNo: '221009101',
      email,
      password: DEMO_PASSWORD,
      confirmPassword: DEMO_PASSWORD,
      policy: 'agreed',
      _csrf: token,
    });

    expect(response.status).toBe(400);
    expect(response.text).toContain(MISSING_MESSAGE);
    expect(db.prepare('SELECT id FROM users WHERE email = ?').get(email)).toBeUndefined();
  });

  it('creates the account when registration passes siteverify', async () => {
    const agent = request.agent(app);
    const token = await getCsrf(agent, '/register');
    const email = 'turnstile.allowed@my.cspc.edu.ph';

    const response = await agent.post('/register').type('form').send({
      fullName: 'Allowed Student',
      studentNo: '221009102',
      email,
      password: DEMO_PASSWORD,
      confirmPassword: DEMO_PASSWORD,
      policy: 'agreed',
      _csrf: token,
      'cf-turnstile-response': 'valid-token',
    });

    expect(response.status).toBe(303);
    expect(response.headers.location).toBe('/register/check-email');
    expect(db.prepare('SELECT id FROM users WHERE email = ?').get(email)).toBeDefined();
  });
});
