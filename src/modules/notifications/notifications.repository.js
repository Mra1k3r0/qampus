const { nowIso } = require('../../core/time');

function upsert(db, { userId, endpoint, p256dh, auth, userAgent }) {
  const now = nowIso();
  db.prepare(
    `INSERT INTO push_subscriptions (user_id, endpoint, p256dh, auth, user_agent, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(endpoint) DO UPDATE SET
       user_id = excluded.user_id,
       p256dh = excluded.p256dh,
       auth = excluded.auth,
       user_agent = excluded.user_agent,
       updated_at = excluded.updated_at`,
  ).run(userId, endpoint, p256dh, auth, userAgent, now, now);
}

function removeForUser(db, { userId, endpoint }) {
  return db
    .prepare('DELETE FROM push_subscriptions WHERE user_id = ? AND endpoint = ?')
    .run(userId, endpoint).changes;
}

function removeByEndpoint(db, endpoint) {
  return db.prepare('DELETE FROM push_subscriptions WHERE endpoint = ?').run(endpoint).changes;
}

function listByUser(db, userId) {
  return db
    .prepare('SELECT endpoint, p256dh, auth FROM push_subscriptions WHERE user_id = ? ORDER BY id ASC')
    .all(userId);
}

module.exports = {
  upsert,
  removeForUser,
  removeByEndpoint,
  listByUser,
};
