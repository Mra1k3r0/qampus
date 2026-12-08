import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import dbHelper from '../helpers/db.js';
import appHelper from '../helpers/app.js';
import csrfHelper from '../helpers/csrf.js';
import seedModule from '../../src/core/seed.js';

const { createTestDatabase } = dbHelper;
const { createTestApp } = appHelper;
const { getCsrf } = csrfHelper;
const { DEMO_PASSWORD } = seedModule;

const REGISTRATOR_ID = 1;
const CASHIER_ID = 2;
const SCHOLARSHIP_ID = 3;
const LIBRARY_ID = 4;

describe('staff console', () => {
  let db;
  let app;
  let cleanup;

  beforeAll(() => {
    const testDb = createTestDatabase({ includeTickets: true });
    db = testDb.db;
    cleanup = testDb.cleanup;
    app = createTestApp(db).app;
  });

  afterAll(() => {
    cleanup();
  });

  async function login(agent, email) {
    const token = await getCsrf(agent, '/login');
    return agent.post('/login').type('form').send({ email, password: DEMO_PASSWORD, _csrf: token });
  }

  async function staffAgent() {
    const agent = request.agent(app);
    await login(agent, 'staff@my.cspc.edu.ph');
    return agent;
  }

  it('returns 403 when a student opens the staff console', async () => {
    const agent = request.agent(app);
    await login(agent, 'student1@my.cspc.edu.ph');

    const response = await agent.get('/staff/queue');

    expect(response.status).toBe(403);
  });

  it('calls the oldest waiting registrar ticket and shows the student at the desk', async () => {
    const agent = await staffAgent();
    const token = await getCsrf(agent, '/staff/queue');

    const call = await agent
      .post(`/staff/queue/${REGISTRATOR_ID}/call-next`)
      .type('form')
      .send({ _csrf: token });

    expect(call.status).toBe(303);
    expect(call.headers.location).toBe('/staff/queue');

    const page = await agent.get('/staff/tickets/1');
    expect(page.status).toBe(200);
    expect(page.text).toContain('REG-001');
    expect(page.text).toContain('Alex Reyes');
  });

  it('starts then completes a called ticket', async () => {
    const agent = await staffAgent();
    const token = await getCsrf(agent, '/staff/queue');

    const start = await agent.post('/staff/tickets/1/start').type('form').send({ _csrf: token });
    expect(start.status).toBe(303);
    expect(start.headers.location).toBe('/staff/tickets/1');

    const serve = await agent.post('/staff/tickets/1/serve').type('form').send({ _csrf: token });
    expect(serve.status).toBe(303);
    expect(serve.headers.location).toBe('/staff/queue');

    const ticket = db.prepare('SELECT status FROM tickets WHERE id = 1').get();
    expect(ticket.status).toBe('served');
  });

  it('marks a called cashier ticket as no-show', async () => {
    const agent = await staffAgent();
    const token = await getCsrf(agent, '/staff/queue');

    await agent
      .post(`/staff/queue/${CASHIER_ID}/call-next`)
      .type('form')
      .send({ _csrf: token });

    const noShow = await agent
      .post('/staff/tickets/2/no-show')
      .type('form')
      .send({ _csrf: token });
    expect(noShow.status).toBe(303);
    expect(noShow.headers.location).toBe('/staff/queue');

    const ticket = db.prepare('SELECT status FROM tickets WHERE id = 2').get();
    expect(ticket.status).toBe('no_show');
  });

  it('recalls a called scholarship ticket and counts it as the second call', async () => {
    const agent = await staffAgent();
    const token = await getCsrf(agent, '/staff/queue');

    await agent
      .post(`/staff/queue/${SCHOLARSHIP_ID}/call-next`)
      .type('form')
      .send({ _csrf: token });

    const recall = await agent.post('/staff/tickets/3/recall').type('form').send({ _csrf: token });
    expect(recall.status).toBe(303);
    expect(recall.headers.location).toBe('/staff/tickets/3');

    const ticket = db.prepare('SELECT call_count FROM tickets WHERE id = 3').get();
    expect(ticket.call_count).toBe(2);
  });

  it('keeps the window busy instead of calling a second ticket', async () => {
    const agent = await staffAgent();
    const token = await getCsrf(agent, '/staff/queue');

    await agent.post(`/staff/queue/${LIBRARY_ID}/call-next`).type('form').send({ _csrf: token });
    const busy = await agent
      .post(`/staff/queue/${LIBRARY_ID}/call-next`)
      .type('form')
      .send({ _csrf: token });
    expect(busy.status).toBe(303);

    const atDesk = db
      .prepare("SELECT COUNT(*) AS count FROM tickets WHERE service_id = ? AND status IN ('called','serving')")
      .get(LIBRARY_ID);
    expect(atDesk.count).toBe(1);

    const page = await agent.get('/staff/queue');
    expect(page.text).toContain('That window already has a ticket at the desk. Start or serve it first.');
  });

  it('reports an empty window without failing the request', async () => {
    const agent = await staffAgent();
    const token = await getCsrf(agent, '/staff/queue');
    const now = new Date().toISOString();

    db.prepare("UPDATE tickets SET status = 'served', ended_at = ?, updated_at = ? WHERE id = 4")
      .run(now, now);

    const empty = await agent
      .post(`/staff/queue/${LIBRARY_ID}/call-next`)
      .type('form')
      .send({ _csrf: token });
    expect(empty.status).toBe(303);

    const page = await agent.get('/staff/queue');
    expect(page.text).toContain('No one is waiting for that window.');
  });

  it('returns 404 when staff opens a ticket that does not exist', async () => {
    const agent = await staffAgent();

    const response = await agent.get('/staff/tickets/99999');

    expect(response.status).toBe(404);
  });

  it('rejects a staff POST without a CSRF token', async () => {
    const agent = await staffAgent();

    const response = await agent.post(`/staff/queue/${REGISTRATOR_ID}/call-next`).type('form').send({});

    expect(response.status).toBe(403);
  });
});

describe('staff daily log', () => {
  let db;
  let app;
  let cleanup;

  beforeAll(() => {
    const testDb = createTestDatabase({ includeTickets: true });
    db = testDb.db;
    cleanup = testDb.cleanup;
    app = createTestApp(db).app;

    const served = db.prepare('SELECT created_at FROM tickets WHERE id = ?').get(1);
    const servedAt = (minutes) => new Date(Date.parse(served.created_at) + minutes * 60000).toISOString();
    db.prepare(
      `UPDATE tickets
       SET status = 'served', called_at = ?, started_at = ?, ended_at = ?, updated_at = ?
       WHERE id = ?`,
    ).run(servedAt(12), servedAt(13), servedAt(33), servedAt(33), 1);

    const missed = db.prepare('SELECT created_at FROM tickets WHERE id = ?').get(2);
    const missedAt = (minutes) => new Date(Date.parse(missed.created_at) + minutes * 60000).toISOString();
    db.prepare(
      `UPDATE tickets
       SET status = 'no_show', called_at = ?, started_at = NULL, ended_at = ?, updated_at = ?
       WHERE id = ?`,
    ).run(missedAt(5), missedAt(6), missedAt(6), 2);
  });

  afterAll(() => {
    cleanup();
  });

  async function login(agent, email) {
    const token = await getCsrf(agent, '/login');
    return agent.post('/login').type('form').send({ email, password: DEMO_PASSWORD, _csrf: token });
  }

  it('lists served and no-show tickets with wait and service time', async () => {
    const agent = request.agent(app);
    await login(agent, 'staff@my.cspc.edu.ph');

    const response = await agent.get('/staff/queue');

    expect(response.status).toBe(200);
    expect(response.text).toContain('Finished tickets');
    expect(response.text).toContain('2 finished today: 1 served, 1 no-show, 0 left.');
    expect(response.text).toContain('REG-001');
    expect(response.text).toContain('CSH-001');
    expect(response.text).toContain('A... R...');
    expect(response.text).toContain('B... C...');
    expect(response.text).toContain('D00000001');
    expect(response.text).not.toContain('Alex Reyes');
    expect(response.text).not.toContain('Bea Cruz');
    expect(response.text).toContain('Completed');
    expect(response.text).toContain('No-show');
    expect(response.text).toContain('12 min');
    expect(response.text).toContain('20 min');
    expect(response.text).toContain('5 min');
    expect(response.text).toContain('Download today');
    expect(response.text).toContain('/staff/queue/export.csv');
    expect(response.text).toContain('/staff/queue/export.json');
  });

  it('shows an empty log before any ticket finishes', async () => {
    const testDb = createTestDatabase({ includeTickets: true });
    try {
      const freshApp = createTestApp(testDb.db).app;
      const agent = request.agent(freshApp);
      const token = await getCsrf(agent, '/login');
      await agent.post('/login').type('form').send({
        email: 'staff@my.cspc.edu.ph',
        password: DEMO_PASSWORD,
        _csrf: token,
      });

      const response = await agent.get('/staff/queue');

      expect(response.status).toBe(200);
      expect(response.text).toContain('No tickets finished yet');
    } finally {
      testDb.cleanup();
    }
  });

  it('downloads the finished tickets as a CSV attachment', async () => {
    const agent = request.agent(app);
    await login(agent, 'staff@my.cspc.edu.ph');

    const response = await agent.get('/staff/queue/export.csv');

    expect(response.status).toBe(200);
    expect(response.headers['content-type']).toContain('text/csv');
    expect(response.headers['content-disposition']).toMatch(
      /^attachment; filename="qampus-log-\d{4}-\d{2}-\d{2}\.csv"$/,
    );

    const lines = response.text.split('\r\n');
    expect(lines[0]).toBe(
      'Ticket,Student,Student no.,Service,Status,Wait (minutes),Service time (minutes),Issued (Asia/Manila),Ended (Asia/Manila)',
    );
    expect(lines[1]).toContain('REG-001,A... R...,D00000001,Registrar,Completed,12,20,');
    expect(lines[2]).toContain('CSH-001,B... C...,D00000002,Cashier,No-show,5,,');
    expect(response.text).not.toContain('Alex Reyes');
    expect(lines[1]).toContain('"');
  });

  it('lists the newest finished ticket first in the download', async () => {
    const agent = request.agent(app);
    await login(agent, 'staff@my.cspc.edu.ph');

    const response = await agent.get('/staff/queue/export.csv');

    expect(response.text.indexOf('REG-001')).toBeLessThan(response.text.indexOf('CSH-001'));
  });

  it('downloads the finished tickets as a JSON attachment', async () => {
    const agent = request.agent(app);
    await login(agent, 'staff@my.cspc.edu.ph');

    const response = await agent.get('/staff/queue/export.json');

    expect(response.status).toBe(200);
    expect(response.headers['content-type']).toContain('application/json');
    expect(response.headers['content-disposition']).toMatch(
      /^attachment; filename="qampus-log-\d{4}-\d{2}-\d{2}\.json"$/,
    );

    const report = JSON.parse(response.text);
    expect(report.format).toBe('qampus-log/v1');
    expect(report.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(report.summary).toEqual({ total: 2, served: 1, noShow: 1, left: 0, expired: 0 });
    expect(report.tickets).toHaveLength(2);
    expect(report.tickets[0]).toMatchObject({
      ticket: 'REG-001',
      student: 'A... R...',
      studentNo: 'D00000001',
      service: 'Registrar',
      status: 'served',
      waitMinutes: 12,
      serviceMinutes: 20,
    });
    expect(report.tickets[1].ticket).toBe('CSH-001');
    expect(response.text).not.toContain('Alex Reyes');
  });

  it('returns 403 when a student downloads the daily log', async () => {
    const agent = request.agent(app);
    await login(agent, 'student1@my.cspc.edu.ph');

    for (const path of ['/staff/queue/export.csv', '/staff/queue/export.json']) {
      const response = await agent.get(path);
      expect(response.status).toBe(403);
    }
  });

  it('lets an admin download the daily log', async () => {
    const agent = request.agent(app);
    await login(agent, 'admin@my.cspc.edu.ph');

    const response = await agent.get('/staff/queue/export.csv');

    expect(response.status).toBe(200);
    expect(response.text).toContain('Ticket,Student,Student no.,Service,Status');
  });

  it('downloads an empty report when nothing has finished', async () => {
    const testDb = createTestDatabase({ includeTickets: true });
    try {
      const freshApp = createTestApp(testDb.db).app;
      const agent = request.agent(freshApp);
      const token = await getCsrf(agent, '/login');
      await agent.post('/login').type('form').send({
        email: 'staff@my.cspc.edu.ph',
        password: DEMO_PASSWORD,
        _csrf: token,
      });

      const csv = await agent.get('/staff/queue/export.csv');
      expect(csv.status).toBe(200);
      expect(csv.text.trim().split('\r\n')).toHaveLength(1);

      const json = await agent.get('/staff/queue/export.json');
      expect(json.status).toBe(200);
      const report = JSON.parse(json.text);
      expect(report.tickets).toEqual([]);
      expect(report.summary).toEqual({ total: 0, served: 0, noShow: 0, left: 0, expired: 0 });
    } finally {
      testDb.cleanup();
    }
  });
});
