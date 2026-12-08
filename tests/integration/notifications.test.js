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

const REGISTRAR_ID = 1;
const ENDPOINT = 'https://push.example.test/subscriptions/abc123';
const SUBSCRIPTION = {
  endpoint: ENDPOINT,
  keys: {
    p256dh: 'BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlUls0VJXg7A8u-Ts1XbjhazAkj7I99e8QcYP7DkM',
    auth: 'tBHItJI5svbpez7KI4CCXg',
  },
};

describe('call notifications', () => {
  let db;
  let cleanup;
  let app;
  let sent;
  let pushBehavior;

  const push = {
    enabled: true,
    publicKey: 'test-push-public-key',
    send(subscription, payload) {
      sent.push({ subscription, payload });
      if (pushBehavior === 'gone') {
        return Promise.resolve({ ok: false, prune: true });
      }
      return Promise.resolve({ ok: true, prune: false });
    },
  };

  beforeEach(() => {
    const testDb = createTestDatabase({ includeTickets: true });
    db = testDb.db;
    cleanup = testDb.cleanup;
    app = createTestApp(db, {}, { push }).app;
    sent = [];
    pushBehavior = 'ok';
  });

  afterEach(() => {
    cleanup();
  });

  async function login(agent, email) {
    const token = await getCsrf(agent, '/login');
    return agent.post('/login').type('form').send({ email, password: DEMO_PASSWORD, _csrf: token });
  }

  async function studentAgent(email = 'student1@my.cspc.edu.ph') {
    const agent = request.agent(app);
    await login(agent, email);
    return agent;
  }

  async function staffAgent() {
    const agent = request.agent(app);
    await login(agent, 'staff@my.cspc.edu.ph');
    return agent;
  }

  function csrfFrom(agent, path) {
    return getCsrf(agent, path);
  }

  function countSubscriptions() {
    return db.prepare('SELECT COUNT(*) AS count FROM push_subscriptions').get().count;
  }

  function userId(email) {
    return db.prepare('SELECT id FROM users WHERE email = ?').get(email).id;
  }

  it('exposes the push key to the call watcher', async () => {
    const agent = await studentAgent();

    const response = await agent.get('/queue');

    expect(response.status).toBe(200);
    expect(response.text).toContain('data-push-key="test-push-public-key"');
  });

  it('returns 401 for an anonymous subscribe request', async () => {
    const agent = request.agent(app);
    const token = await csrfFrom(agent, '/login');

    const response = await agent
      .post('/notifications/subscribe')
      .set('x-csrf-token', token)
      .send(SUBSCRIPTION);

    expect(response.status).toBe(401);
  });

  it('stores a subscription for the signed-in student', async () => {
    const agent = await studentAgent();
    const token = await csrfFrom(agent, '/queue');

    const response = await agent
      .post('/notifications/subscribe')
      .set('x-csrf-token', token)
      .send(SUBSCRIPTION);

    expect(response.status).toBe(204);
    const row = db.prepare('SELECT user_id, endpoint FROM push_subscriptions').get();
    expect(row.endpoint).toBe(ENDPOINT);
    expect(row.user_id).toBe(userId('student1@my.cspc.edu.ph'));
  });

  it('updates the same endpoint instead of storing a duplicate', async () => {
    const agent = await studentAgent();
    const token = await csrfFrom(agent, '/queue');

    await agent.post('/notifications/subscribe').set('x-csrf-token', token).send(SUBSCRIPTION);
    await agent.post('/notifications/subscribe').set('x-csrf-token', token).send(SUBSCRIPTION);

    expect(countSubscriptions()).toBe(1);
  });

  it('rejects a subscription without keys', async () => {
    const agent = await studentAgent();
    const token = await csrfFrom(agent, '/queue');

    const response = await agent
      .post('/notifications/subscribe')
      .set('x-csrf-token', token)
      .send({ endpoint: ENDPOINT });

    expect(response.status).toBe(400);
    expect(countSubscriptions()).toBe(0);
  });

  it('rejects a subscribe request without a CSRF token', async () => {
    const agent = await studentAgent();

    const response = await agent.post('/notifications/subscribe').send(SUBSCRIPTION);

    expect(response.status).toBe(403);
    expect(countSubscriptions()).toBe(0);
  });

  it('moves an endpoint to the last user who signs in on that browser', async () => {
    const first = await studentAgent('student1@my.cspc.edu.ph');
    const firstToken = await csrfFrom(first, '/queue');
    await first.post('/notifications/subscribe').set('x-csrf-token', firstToken).send(SUBSCRIPTION);

    const second = await studentAgent('student2@my.cspc.edu.ph');
    const secondToken = await csrfFrom(second, '/queue');
    await second.post('/notifications/subscribe').set('x-csrf-token', secondToken).send(SUBSCRIPTION);

    const row = db.prepare('SELECT user_id FROM push_subscriptions WHERE endpoint = ?').get(ENDPOINT);
    expect(row.user_id).toBe(userId('student2@my.cspc.edu.ph'));
    expect(countSubscriptions()).toBe(1);
  });

  it('removes only the caller own subscription', async () => {
    const owner = await studentAgent('student1@my.cspc.edu.ph');
    const ownerToken = await csrfFrom(owner, '/queue');
    await owner.post('/notifications/subscribe').set('x-csrf-token', ownerToken).send(SUBSCRIPTION);

    const other = await studentAgent('student2@my.cspc.edu.ph');
    const otherToken = await csrfFrom(other, '/queue');
    const foreign = await other
      .post('/notifications/unsubscribe')
      .set('x-csrf-token', otherToken)
      .send({ endpoint: ENDPOINT });
    expect(foreign.status).toBe(204);
    expect(countSubscriptions()).toBe(1);

    const own = await owner
      .post('/notifications/unsubscribe')
      .set('x-csrf-token', ownerToken)
      .send({ endpoint: ENDPOINT });
    expect(own.status).toBe(204);
    expect(countSubscriptions()).toBe(0);
  });

  it('pushes a call to the ticket owner with the ticket code and counter', async () => {
    const agent = await studentAgent();
    const token = await csrfFrom(agent, '/queue');
    await agent.post('/notifications/subscribe').set('x-csrf-token', token).send(SUBSCRIPTION);
    sent.length = 0;

    const staff = await staffAgent();
    const staffToken = await csrfFrom(staff, '/staff/queue');
    const response = await staff
      .post(`/staff/queue/${REGISTRAR_ID}/call-next`)
      .type('form')
      .send({ _csrf: staffToken });

    expect(response.status).toBe(303);
    expect(sent).toHaveLength(1);
    expect(sent[0].subscription.endpoint).toBe(ENDPOINT);
    expect(sent[0].payload.body).toBe('Ticket REG-001 is called. Go to Registrar Window 1.');
    expect(sent[0].payload.tag).toBe('qampus-call-1');
    expect(sent[0].payload.url).toBe('/queue/tickets/1');
    expect(sent[0].payload.callCount).toBe(1);
  });

  it('pushes again when the ticket is recalled', async () => {
    const agent = await studentAgent();
    const token = await csrfFrom(agent, '/queue');
    await agent.post('/notifications/subscribe').set('x-csrf-token', token).send(SUBSCRIPTION);

    const staff = await staffAgent();
    const staffToken = await csrfFrom(staff, '/staff/queue');
    await staff
      .post(`/staff/queue/${REGISTRAR_ID}/call-next`)
      .type('form')
      .send({ _csrf: staffToken });

    const recallToken = await csrfFrom(staff, '/staff/tickets/1');
    const recall = await staff
      .post('/staff/tickets/1/recall')
      .type('form')
      .send({ _csrf: recallToken });

    expect(recall.status).toBe(303);
    expect(sent).toHaveLength(2);
    expect(sent[1].payload.tag).toBe('qampus-call-1');
    expect(sent[1].payload.callCount).toBe(2);
  });

  it('drops a subscription the push service reports as gone', async () => {
    const agent = await studentAgent();
    const token = await csrfFrom(agent, '/queue');
    await agent.post('/notifications/subscribe').set('x-csrf-token', token).send(SUBSCRIPTION);
    pushBehavior = 'gone';

    const staff = await staffAgent();
    const staffToken = await csrfFrom(staff, '/staff/queue');
    await staff
      .post(`/staff/queue/${REGISTRAR_ID}/call-next`)
      .type('form')
      .send({ _csrf: staffToken });

    await new Promise((resolve) => setImmediate(resolve));

    expect(countSubscriptions()).toBe(0);
  });

  it('does not register subscriptions when push is disabled', async () => {
    const disabledApp = createTestApp(db, {}, { push: { enabled: false, publicKey: '' } }).app;
    const agent = request.agent(disabledApp);
    await login(agent, 'student1@my.cspc.edu.ph');
    const token = await csrfFrom(agent, '/queue');

    const response = await agent
      .post('/notifications/subscribe')
      .set('x-csrf-token', token)
      .send(SUBSCRIPTION);

    expect(response.status).toBe(503);
    expect(countSubscriptions()).toBe(0);
  });
});
