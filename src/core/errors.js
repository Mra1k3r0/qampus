const createError = require('http-errors');
const config = require('../config');
const { writeAudit } = require('./audit');
const { loadIcons } = require('./context');

function notFoundHandler(_req, _res, next) {
  next(createError(404, 'That page does not exist.'));
}

function wantsJson(req) {
  return req.path.startsWith('/api/') || req.accepts(['html', 'json']) === 'json';
}

function auditCsrfFailure(db, req) {
  try {
    writeAudit(db, {
      actorUserId: req.user ? req.user.id : null,
      action: 'csrf_failure',
      entityType: 'request',
      entityId: null,
      after: { method: req.method, path: req.path },
      requestId: req.id || null,
    });
  } catch (err) {
    if (req.log) {
      req.log.error({ err }, 'could not write csrf audit row');
    }
  }
}

// body-parser and CSRF failures land here before the context middleware runs,
// so the layout would throw on missing locals and hide the real message
function seedRenderLocals(req, res) {
  const locals = res.locals;
  if (!('appName' in locals)) {
    locals.appName = config.appName;
  }
  if (!('user' in locals)) {
    locals.user = req.user || null;
  }
  if (!('flash' in locals)) {
    locals.flash = null;
  }
  if (!('currentPath' in locals)) {
    locals.currentPath = req.path;
  }
  if (!('requestId' in locals)) {
    locals.requestId = req.id || null;
  }
  if (!('icons' in locals)) {
    locals.icons = loadIcons();
  }
  if (!('publicBaseUrl' in locals)) {
    locals.publicBaseUrl = config.publicBaseUrl;
  }
  if (!('turnstileEnabled' in locals)) {
    locals.turnstileEnabled = Boolean(config.turnstile && config.turnstile.enabled);
  }
  if (!('turnstileSiteKey' in locals)) {
    locals.turnstileSiteKey = config.turnstile ? config.turnstile.siteKey : '';
  }
  if (!('csrfToken' in locals)) {
    locals.csrfToken = '';
  }
}

function createErrorHandler({ db }) {
  return function errorHandler(err, req, res, next) {
    if (res.headersSent) {
      next(err);
      return;
    }

    const status = err.status || err.statusCode || 500;
    const isServerError = status >= 500;

    if (isServerError && req.log) {
      req.log.error({ err, requestId: req.id }, 'unhandled request error');
    }

    if (err.code === 'EBADCSRFTOKEN') {
      auditCsrfFailure(db, req);
    }

    let message = isServerError ? 'Something went wrong. Try again.' : err.message;
    if (err.code === 'EBADCSRFTOKEN') {
      message = 'Your form expired. Reload the page and try again.';
    }
    if (status === 413) {
      message = 'That form was too large. Shorten it and try again.';
    }

    if (wantsJson(req)) {
      res.status(status).json({
        error: err.code || 'request_error',
        message,
        requestId: req.id,
      });
      return;
    }

    const view = status === 404 ? 'pages/404' : 'pages/error';
    seedRenderLocals(req, res);
    res.status(status).render(view, {
      title: status === 404 ? 'Page not found' : 'Request failed',
      status,
      message,
      requestId: req.id,
    });
  };
}

module.exports = {
  notFoundHandler,
  createErrorHandler,
};
