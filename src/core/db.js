const fs = require('node:fs');
const path = require('node:path');
const Database = require('better-sqlite3');
const { canonicalizeEmail } = require('./email');
const { nowIso } = require('./time');

const INITIAL_MIGRATION = '001_init';
const USER_ACTIVE_MIGRATION = '002_user_is_active';
const USER_AVATAR_MIGRATION = '003_user_avatar';
const TICKET_EXPIRED_MIGRATION = '004_ticket_expired_status';
const AUTH_VERIFICATION_MIGRATION = '005_auth_email_verification';
const USER_EMAIL_CANONICAL_MIGRATION = '006_user_email_canonical';
const PUSH_SUBSCRIPTIONS_MIGRATION = '007_push_subscriptions';
const USER_PASSWORD_CHANGED_MIGRATION = '008_user_password_changed_at';
const USER_ACTIVE_COLUMN = 'is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1))';
const USER_AVATAR_COLUMNS = [
  ['avatar_type', "avatar_type TEXT CHECK (avatar_type IN ('preset', 'upload'))"],
  ['avatar_value', 'avatar_value TEXT'],
  ['avatar_updated_at', 'avatar_updated_at TEXT'],
];
const SCHEMA_PATH = path.join(__dirname, 'schema.sql');

function applyPragmas(db, { journalMode = 'WAL' } = {}) {
  db.pragma('foreign_keys = ON');
  db.pragma('busy_timeout = 5000');
  db.pragma(`journal_mode = ${journalMode}`);
  db.pragma('synchronous = NORMAL');
}

function openDatabase(filename, options = {}) {
  if (filename !== ':memory:') {
    fs.mkdirSync(path.dirname(filename), { recursive: true });
  }
  const db = new Database(filename);
  applyPragmas(db, options);
  return db;
}

function hasColumn(db, table, column) {
  return db
    .pragma(`table_info(${table})`)
    .some((row) => row.name === column);
}

function addUserActiveColumn(db) {
  if (hasColumn(db, 'users', 'is_active')) {
    return;
  }
  db.exec(`ALTER TABLE users ADD COLUMN ${USER_ACTIVE_COLUMN}`);
}

function addUserAvatarColumns(db) {
  for (const [column, definition] of USER_AVATAR_COLUMNS) {
    if (!hasColumn(db, 'users', column)) {
      db.exec(`ALTER TABLE users ADD COLUMN ${definition}`);
    }
  }
}

function ticketsAllowExpiredStatus(db) {
  const row = db
    .prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'tickets'")
    .get();
  return Boolean(row && row.sql && row.sql.includes("'expired'"));
}

function addExpiredTicketStatus(db) {
  if (ticketsAllowExpiredStatus(db)) {
    return;
  }

  db.exec(`
    ALTER TABLE tickets RENAME TO tickets_legacy;
    CREATE TABLE tickets (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT NOT NULL,
      service_id INTEGER NOT NULL REFERENCES services(id),
      user_id INTEGER NOT NULL REFERENCES users(id),
      counter_id INTEGER REFERENCES counters(id),
      called_by INTEGER REFERENCES users(id),
      status TEXT NOT NULL DEFAULT 'waiting'
        CHECK (status IN ('waiting', 'called', 'serving', 'served', 'left', 'no_show', 'expired')),
      note TEXT NOT NULL DEFAULT '',
      service_date TEXT NOT NULL,
      sequence INTEGER NOT NULL CHECK (sequence > 0),
      call_count INTEGER NOT NULL DEFAULT 0 CHECK (call_count >= 0),
      called_at TEXT,
      started_at TEXT,
      ended_at TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      UNIQUE (service_id, service_date, sequence),
      UNIQUE (code, service_date)
    );
    INSERT INTO tickets
      (id, code, service_id, user_id, counter_id, called_by, status, note, service_date,
       sequence, call_count, called_at, started_at, ended_at, created_at, updated_at)
    SELECT
      id, code, service_id, user_id, counter_id, called_by, status, note, service_date,
      sequence, call_count, called_at, started_at, ended_at, created_at, updated_at
    FROM tickets_legacy;
    DROP TABLE tickets_legacy;
    CREATE UNIQUE INDEX one_active_ticket
      ON tickets (user_id, service_id, service_date)
      WHERE status IN ('waiting', 'called', 'serving');
    CREATE INDEX idx_tickets_waiting
      ON tickets (service_id, service_date, status, sequence);
    CREATE INDEX idx_tickets_user_active
      ON tickets (user_id, status);
  `);
}

function addAuthVerificationColumns(db) {
  if (!hasColumn(db, 'users', 'email_verified_at')) {
    db.exec('ALTER TABLE users ADD COLUMN email_verified_at TEXT');
  }
  if (!hasColumn(db, 'users', 'session_version')) {
    db.exec('ALTER TABLE users ADD COLUMN session_version INTEGER NOT NULL DEFAULT 1');
  }
}

function createAuthVerificationTables(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS auth_challenges (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id),
      purpose TEXT NOT NULL CHECK (purpose IN ('verify_email', 'reset_password')),
      code_hash TEXT NOT NULL,
      attempts INTEGER NOT NULL DEFAULT 0 CHECK (attempts >= 0),
      max_attempts INTEGER NOT NULL CHECK (max_attempts > 0),
      expires_at TEXT NOT NULL,
      verified_at TEXT,
      consumed_at TEXT,
      superseded_at TEXT,
      created_at TEXT NOT NULL
    );
    CREATE UNIQUE INDEX IF NOT EXISTS one_active_auth_challenge
      ON auth_challenges (user_id, purpose)
      WHERE consumed_at IS NULL AND superseded_at IS NULL;

    CREATE TABLE IF NOT EXISTS mail_outbox (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      to_email TEXT NOT NULL,
      template TEXT NOT NULL,
      subject TEXT NOT NULL,
      payload_ciphertext TEXT,
      payload_iv TEXT,
      payload_tag TEXT,
      status TEXT NOT NULL DEFAULT 'pending'
        CHECK (status IN ('pending', 'sending', 'sent', 'failed')),
      attempts INTEGER NOT NULL DEFAULT 0 CHECK (attempts >= 0),
      next_attempt_at TEXT,
      last_error TEXT,
      provider_message_id TEXT,
      created_at TEXT NOT NULL,
      sent_at TEXT
    );

    CREATE TABLE IF NOT EXISTS auth_throttle (
      key TEXT PRIMARY KEY,
      count INTEGER NOT NULL DEFAULT 0 CHECK (count >= 0),
      window_started_at TEXT NOT NULL,
      blocked_until TEXT
    );
  `);
}

function migrateAuthVerification(db) {
  addAuthVerificationColumns(db);
  createAuthVerificationTables(db);
  db.prepare('UPDATE users SET email_verified_at = ?, session_version = 1 WHERE email_verified_at IS NULL')
    .run(nowIso());
}

function addUserEmailCanonical(db) {
  if (!hasColumn(db, 'users', 'email_canonical')) {
    db.exec('ALTER TABLE users ADD COLUMN email_canonical TEXT');
  }

  const users = db.prepare('SELECT id, email FROM users ORDER BY id ASC').all();
  const seen = new Map();
  const duplicates = [];

  for (const user of users) {
    const canonical = canonicalizeEmail(user.email);

    if (seen.has(canonical)) {
      duplicates.push({ canonical, firstId: seen.get(canonical), secondId: user.id });
      continue;
    }

    seen.set(canonical, user.id);
    db.prepare('UPDATE users SET email_canonical = ? WHERE id = ?').run(canonical, user.id);
  }

  if (duplicates.length > 0) {
    const pairs = duplicates
      .map((entry) => `users ${entry.firstId} and ${entry.secondId} share ${entry.canonical}`)
      .join('; ');
    throw new Error(`Cannot create users_email_canonical: ${pairs}`);
  }

  db.exec('CREATE UNIQUE INDEX IF NOT EXISTS users_email_canonical ON users(email_canonical)');
}

function createPushSubscriptionsTable(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS push_subscriptions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id),
      endpoint TEXT NOT NULL UNIQUE,
      p256dh TEXT NOT NULL,
      auth TEXT NOT NULL,
      user_agent TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_push_subscriptions_user
      ON push_subscriptions (user_id);
  `);
}

const MIGRATIONS = [
  {
    version: INITIAL_MIGRATION,
    up(db) {
      db.exec(fs.readFileSync(SCHEMA_PATH, 'utf8'));
    },
  },
  {
    version: USER_ACTIVE_MIGRATION,
    up: addUserActiveColumn,
  },
  {
    version: USER_AVATAR_MIGRATION,
    up: addUserAvatarColumns,
  },
  {
    version: TICKET_EXPIRED_MIGRATION,
    up: addExpiredTicketStatus,
  },
  {
    version: AUTH_VERIFICATION_MIGRATION,
    up: migrateAuthVerification,
  },
  {
    version: USER_EMAIL_CANONICAL_MIGRATION,
    up: addUserEmailCanonical,
  },
  {
    version: PUSH_SUBSCRIPTIONS_MIGRATION,
    up: createPushSubscriptionsTable,
  },
  {
    version: USER_PASSWORD_CHANGED_MIGRATION,
    up: addUserPasswordChangedAt,
  },
];

function addUserPasswordChangedAt(db) {
  if (!hasColumn(db, 'users', 'password_changed_at')) {
    db.exec('ALTER TABLE users ADD COLUMN password_changed_at TEXT');
  }
}

function migrate(db) {
  db.exec(
    'CREATE TABLE IF NOT EXISTS schema_migrations (version TEXT PRIMARY KEY, applied_at TEXT NOT NULL)',
  );

  const appliedVersions = new Set(
    db
      .prepare('SELECT version FROM schema_migrations')
      .all()
      .map((row) => row.version),
  );

  let appliedAny = false;

  for (const migration of MIGRATIONS) {
    if (appliedVersions.has(migration.version)) {
      continue;
    }

    const runMigration = db.transaction(() => {
      migration.up(db);
      db.prepare('INSERT INTO schema_migrations (version, applied_at) VALUES (?, ?)').run(
        migration.version,
        nowIso(),
      );
    });

    runMigration.immediate();
    appliedAny = true;
  }

  return appliedAny;
}

function immediateTransaction(db, fn) {
  return db.transaction(fn).immediate();
}

module.exports = {
  openDatabase,
  migrate,
  immediateTransaction,
  INITIAL_MIGRATION,
  USER_ACTIVE_MIGRATION,
  USER_AVATAR_MIGRATION,
  TICKET_EXPIRED_MIGRATION,
  AUTH_VERIFICATION_MIGRATION,
  USER_EMAIL_CANONICAL_MIGRATION,
  PUSH_SUBSCRIPTIONS_MIGRATION,
  USER_PASSWORD_CHANGED_MIGRATION,
};
