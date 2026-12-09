import { describe, it, expect, afterAll } from 'vitest';
import dbHelper from '../helpers/db.js';
import timeModule from '../../src/core/time.js';
import dbModule from '../../src/core/db.js';
import seedModule from '../../src/core/seed.js';

const { createTestDatabase } = dbHelper;
const { serviceDate } = timeModule;
const { openDatabase, migrate } = dbModule;
const { seedDatabase } = seedModule;

describe('demo seed times', () => {
  const testDb = createTestDatabase({ includeTickets: true });

  afterAll(() => {
    testDb.cleanup();
  });

  it('stamps every seeded ticket in the past on the current Manila service date', () => {
    const now = Date.now();
    const rows = testDb.db.prepare('SELECT created_at, service_date FROM tickets').all();

    expect(rows).toHaveLength(6);
    for (const row of rows) {
      expect(Date.parse(row.created_at)).toBeLessThanOrEqual(now);
      expect(row.service_date).toBe(serviceDate());
    }
  });
});

describe('demo seed tickets', () => {
  it('starts a fresh database with no waiting tickets by default', () => {
    const db = openDatabase(':memory:', { journalMode: 'DELETE' });
    migrate(db);

    seedDatabase(db);

    const count = db
      .prepare("SELECT COUNT(*) AS count FROM tickets WHERE status = 'waiting'")
      .get().count;
    expect(count).toBe(0);

    db.close();
  });
});
