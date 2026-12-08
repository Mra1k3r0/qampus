const express = require('express');
const notificationsService = require('./notifications.service');
const { validateBody } = require('../../core/validation');
const {
  subscriptionSchema,
  unsubscribeSchema,
  MAX_USER_AGENT_LENGTH,
} = require('./notifications.schemas');

function createNotificationsRouter({ db, security, push }) {
  const router = express.Router();

  function requirePush(_req, res, next) {
    if (!push || !push.enabled) {
      res.status(503).json({ error: 'Call notifications are not available.' });
      return;
    }
    next();
  }

  router.post(
    '/notifications/subscribe',
    security.requireAuthJson,
    requirePush,
    validateBody(subscriptionSchema),
    (req, res, next) => {
      try {
        notificationsService.subscribe(db, {
          userId: req.user.id,
          subscription: req.validatedBody,
          userAgent: String(req.get('user-agent') || '').slice(0, MAX_USER_AGENT_LENGTH),
        });
        res.set('Cache-Control', 'no-store');
        res.status(204).end();
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    '/notifications/unsubscribe',
    security.requireAuthJson,
    validateBody(unsubscribeSchema),
    (req, res) => {
      notificationsService.unsubscribe(db, {
        userId: req.user.id,
        endpoint: req.validatedBody.endpoint,
      });
      res.set('Cache-Control', 'no-store');
      res.status(204).end();
    },
  );

  return router;
}

module.exports = {
  createNotificationsRouter,
};
