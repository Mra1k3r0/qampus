const webpush = require('web-push');

const DEFAULT_TTL_SECONDS = 300;
const DEFAULT_TIMEOUT_MS = 5000;
const GONE_STATUS_CODES = new Set([404, 410]);

function toSubscription(subscription) {
  return {
    endpoint: subscription.endpoint,
    keys: {
      p256dh: subscription.p256dh,
      auth: subscription.auth,
    },
  };
}

function createPushClient(pushConfig, { logger, transport = webpush } = {}) {
  if (!pushConfig || !pushConfig.enabled) {
    return { enabled: false, publicKey: '', send: null };
  }

  transport.setVapidDetails(pushConfig.subject, pushConfig.publicKey, pushConfig.privateKey);

  function send(subscription, payload) {
    return transport
      .sendNotification(toSubscription(subscription), JSON.stringify(payload), {
        TTL: DEFAULT_TTL_SECONDS,
        urgency: 'high',
        timeout: DEFAULT_TIMEOUT_MS,
      })
      .then(
        () => ({ ok: true, prune: false }),
        (err) => {
          if (logger) {
            logger.warn({ err, statusCode: err && err.statusCode }, 'web push send failed');
          }
          return { ok: false, prune: GONE_STATUS_CODES.has(err && err.statusCode) };
        },
      );
  }

  return { enabled: true, publicKey: pushConfig.publicKey, send };
}

module.exports = {
  createPushClient,
};
