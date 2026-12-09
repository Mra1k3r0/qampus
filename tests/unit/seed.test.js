import { describe, it, expect, afterAll } from 'vitest';
import bcrypt from 'bcryptjs';
import dbHelper from '../helpers/db.js';
import timeModule from '../../src/core/time.js';
import dbModule from '../../src/core/db.js';
import seedModule from '../../src/core/seed.js';

const { createTestDatabase } = dbHelper;
const { serviceDate } = timeModule;
const { openDatabase, migrate } = dbModule;
const { seedDatabase, resolveSeedPassword, DEMO_PASSWORD } = seedModule;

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

describe('seed password', () => {
  it('falls back to the demo password outside production', () => {
    expect(resolveSeedPassword()).toBe(DEMO_PASSWORD);
    expect(resolveSeedPassword({ password: '   ' })).toBe(DEMO_PASSWORD);
  });

  it('uses the environment password when one is supplied', () => {
    expect(resolveSeedPassword({ password: '  ProductionPass2026!  ' })).toBe('ProductionPass2026!');
  });

  it('refuses to seed production without a password', () => {
    expect(() => resolveSeedPassword({ isProduction: true })).toThrow(
      'Set SEED_PASSWORD to seed a production database.',
    );
  });

  it('refuses to seed production with the demo password', () => {
    expect(() => resolveSeedPassword({ password: DEMO_PASSWORD, isProduction: true })).toThrow(
      'SEED_PASSWORD must not be the demo password.',
    );
  });

  it('hashes the supplied password for every seeded account', () => {
    const db = openDatabase(':memory:', { journalMode: 'DELETE' });
    migrate(db);

    seedDatabase(db, { password: 'SeededPass2026!' });

    const rows = db.prepare('SELECT password_hash FROM users').all();
    expect(rows).toHaveLength(8);
    expect(rows.every((row) => row.password_hash === rows[0].password_hash)).toBe(true);
    expect(bcrypt.compareSync('SeededPass2026!', rows[0].password_hash)).toBe(true);
    expect(bcrypt.compareSync(DEMO_PASSWORD, rows[0].password_hash)).toBe(false);

    db.close();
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
