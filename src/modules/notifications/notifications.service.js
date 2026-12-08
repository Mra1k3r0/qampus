const notificationsRepository = require('./notifications.repository');

const NOTIFICATION_TITLE = 'Your turn';
const NOTIFICATION_TAG_PREFIX = 'qampus-call-';
const NOTIFICATION_ICON = '/images/cspc/seal-192.png';
const NOTIFICATION_BADGE = '/images/cspc/seal-48.png';
const DEFAULT_COUNTER = 'the counter';

function subscribe(db, { userId, subscription, userAgent }) {
  notificationsRepository.upsert(db, {
    userId,
    endpoint: subscription.endpoint,
    p256dh: subscription.keys.p256dh,
    auth: subscription.keys.auth,
    userAgent,
  });
}

function unsubscribe(db, { userId, endpoint }) {
  return notificationsRepository.removeForUser(db, { userId, endpoint });
}

function buildPayload(ticket) {
  const counter = ticket.counterName || DEFAULT_COUNTER;
  const body = ticket.code
    ? `Ticket ${ticket.code} is called. Go to ${counter}.`
    : `Your ticket for ${ticket.serviceName || 'the service'} is called. Go to ${counter}.`;

  return {
    title: NOTIFICATION_TITLE,
    body,
    tag: `${NOTIFICATION_TAG_PREFIX}${ticket.id}`,
    url: `/queue/tickets/${ticket.id}`,
    icon: NOTIFICATION_ICON,
    badge: NOTIFICATION_BADGE,
    callCount: ticket.callCount,
  };
}

function prune(db, endpoint) {
  try {
    notificationsRepository.removeByEndpoint(db, endpoint);
  } catch {
    // A closed database cannot send anyway, so a failed prune is not actionable.
  }
}

function notifyTicketCalled(db, { ticket, push }) {
  if (!push || !push.enabled || !ticket || !ticket.userId) {
    return;
  }

  const subscriptions = notificationsRepository.listByUser(db, ticket.userId);
  if (subscriptions.length === 0) {
    return;
  }

  const payload = buildPayload(ticket);
  subscriptions.forEach((subscription) => {
    push.send(subscription, payload).then((result) => {
      if (!result.ok && result.prune) {
        prune(db, subscription.endpoint);
      }
    });
  });
}

module.exports = {
  subscribe,
  unsubscribe,
  buildPayload,
  notifyTicketCalled,
};
