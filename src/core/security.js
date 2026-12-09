const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const createError = require('http-errors');
const { THEME_BOOTSTRAP_CSP_HASH } = require('./assets');
const { normalizeEmail } = require('./email');
const { createTurnstile } = require('./turnstile');

const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const LOGIN_LIMIT = 10;
const REGISTER_WINDOW_MS = 60 * 60 * 1000;
const REGISTER_LIMIT = 5;
const JOIN_WINDOW_MS = 60 * 1000;
const JOIN_LIMIT = 20;
const AUTH_EMAIL_WINDOW_MS = 15 * 60 * 1000;
const FORGOT_WINDOW_MS = AUTH_EMAIL_WINDOW_MS;
const FORGOT_LIMIT = 5;
const RESET_WINDOW_MS = AUTH_EMAIL_WINDOW_MS;
const RESET_LIMIT = 10;
const VERIFY_WINDOW_MS = AUTH_EMAIL_WINDOW_MS;
const VERIFY_LIMIT = 10;
const RESEND_WINDOW_MS = AUTH_EMAIL_WINDOW_MS;
const RESEND_LIMIT = 5;
const ANONYMOUS_RATE_KEY = 'anonymous';
const MAX_NEXT_PATH_LENGTH = 2048;
const HSTS_MAX_AGE_SECONDS = 63072000;
const PERMISSIONS_POLICY = [
  'accelerometer=()',
  'autoplay=(self)',
  'camera=()',
  'geolocation=()',
  'gyroscope=()',
  'magnetometer=()',
  'microphone=()',
  'payment=()',
  'usb=()',
].join(', ');
const HOME_PATHS = {
  student: '/queue',
  staff: '/staff/queue',
  admin: '/admin/services',
};

function homePathFor(role) {
  return HOME_PATHS[role] || '/login';
}

function isStaff(user) {
  return Boolean(user) && (user.role === 'staff' || user.role === 'admin');
}

function safeNextPath(candidate) {
  if (typeof candidate !== 'string') {
    return null;
  }

  const value = candidate.trim();
  if (!value || value.length > MAX_NEXT_PATH_LENGTH) {
    return null;
  }
  if (!value.startsWith('/') || value.startsWith('//') || value.includes('\\')) {
    return null;
  }
  const hasControlCharacter = [...value].some((char) => {
    const code = char.charCodeAt(0);
    return code < 32 || code === 127;
  });
  if (hasControlCharacter) {
    return null;
  }
  try {
    const parsed = new URL(value, 'http://localhost');
    if (parsed.origin !== 'http://localhost') {
      return null;
    }
    return `${parsed.pathname}${parsed.search}`;
  } catch {
    return null;
  }
}

function createHelmet() {
  const middleware = helmet({
    contentSecurityPolicy: {
      useDefaults: false,
      directives: {
        'default-src': ["'self'"],
        'script-src': [
          "'self'",
          'https://static.cloudflareinsights.com',
          'https://challenges.cloudflare.com',
          THEME_BOOTSTRAP_CSP_HASH,
        ],
        'style-src': ["'self'"],
        'img-src': ["'self'", 'data:'],
        'worker-src': ["'self'"],
        'font-src': ["'self'"],
        'connect-src': ["'self'", 'https://cloudflareinsights.com'],
        'frame-src': ['https://challenges.cloudflare.com'],
        'form-action': ["'self'"],
        'frame-ancestors': ["'none'"],
        'base-uri': ["'self'"],
        'object-src': ["'none'"],
        'require-trusted-types-for': ["'script'"],
        'trusted-types': ['qampus-html'],
      },
    },
    frameguard: { action: 'deny' },
    hsts: {
      maxAge: HSTS_MAX_AGE_SECONDS,
      includeSubDomains: true,
      preload: true,
    },
  });

  return function securityHeaders(req, res, next) {
    middleware(req, res, (err) => {
      if (err) {
        next(err);
        return;
      }
      res.set('Permissions-Policy', PERMISSIONS_POLICY);
      next();
    });
  };
}

function accountRateKey(req) {
  const body = req.body && typeof req.body === 'object' ? req.body : {};
  const raw = body.email;
  const email = typeof raw === 'string' ? normalizeEmail(raw) : '';
  return `${rateLimit.ipKeyGenerator(req.ip)}|${email || ANONYMOUS_RATE_KEY}`;
}

function createLimiters() {
  const loginLimiter = rateLimit({
    windowMs: LOGIN_WINDOW_MS,
    limit: LOGIN_LIMIT,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    keyGenerator: accountRateKey,
    skipSuccessfulRequests: true,
    handler(_req, res) {
      res.status(429).type('text').send('Too many sign in attempts. Try again later.');
    },
  });

  const registerLimiter = rateLimit({
    windowMs: REGISTER_WINDOW_MS,
    limit: REGISTER_LIMIT,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    keyGenerator: accountRateKey,
    skipSuccessfulRequests: true,
    handler(_req, res) {
      res.status(429).type('text').send('Too many registration attempts. Try again later.');
    },
  });

  const joinLimiter = rateLimit({
    windowMs: JOIN_WINDOW_MS,
    limit: JOIN_LIMIT,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    handler(_req, res) {
      res.status(429).type('text').send('Too many ticket requests. Try again in a minute.');
    },
  });

  const forgotLimiter = rateLimit({
    windowMs: FORGOT_WINDOW_MS,
    limit: FORGOT_LIMIT,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    handler(_req, res) {
      res.status(429).type('text').send('Too many password reset requests. Try again later.');
    },
  });

  const resetLimiter = rateLimit({
    windowMs: RESET_WINDOW_MS,
    limit: RESET_LIMIT,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    handler(_req, res) {
      res.status(429).type('text').send('Too many reset attempts. Try again later.');
    },
  });

  const verifyLimiter = rateLimit({
    windowMs: VERIFY_WINDOW_MS,
    limit: VERIFY_LIMIT,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    handler(_req, res) {
      res.status(429).type('text').send('Too many verification attempts. Try again later.');
    },
  });

  const resendLimiter = rateLimit({
    windowMs: RESEND_WINDOW_MS,
    limit: RESEND_LIMIT,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    handler(_req, res) {
      res.status(429).type('text').send('Too many code requests. Try again later.');
    },
  });

  return {
    loginLimiter,
    registerLimiter,
    joinLimiter,
    forgotLimiter,
    resetLimiter,
    verifyLimiter,
    resendLimiter,
  };
}

function createSecurity({ turnstile } = {}) {
  function redirectToLogin(req, res) {
    const nextPath = safeNextPath(req.originalUrl);
    const target = nextPath
      ? `/login?next=${encodeURIComponent(nextPath).replace(/%2F/g, '/')}`
      : '/login';
    res.redirect(302, target);
  }

  function requireAuth(req, res, next) {
    if (req.user) {
      next();
      return;
    }
    redirectToLogin(req, res);
  }

  function requireAuthJson(req, res, next) {
    if (req.user) {
      next();
      return;
    }
    res.status(401).json({ error: 'Sign in first.' });
  }

  function requireRole(...roles) {
    return function checkRole(req, res, next) {
      if (!req.user) {
        redirectToLogin(req, res);
        return;
      }
      if (!roles.includes(req.user.role)) {
        next(createError(403, 'You do not have access to that page.'));
        return;
      }
      next();
    };
  }

  function requireGuest(req, res, next) {
    if (req.user) {
      res.redirect(303, homePathFor(req.user.role));
      return;
    }
    next();
  }

  const {
    loginLimiter,
    registerLimiter,
    joinLimiter,
    forgotLimiter,
    resetLimiter,
    verifyLimiter,
    resendLimiter,
  } = createLimiters();
  const turnstileClient = createTurnstile(turnstile);

  return {
    helmet: createHelmet(),
    requireAuth,
    requireAuthJson,
    requireRole,
    requireGuest,
    loginLimiter,
    registerLimiter,
    joinLimiter,
    forgotLimiter,
    resetLimiter,
    verifyLimiter,
    resendLimiter,
    verifyTurnstile: turnstileClient.verify,
    isStaff,
    safeNextPath,
    homePathFor,
  };
}

module.exports = {
  createSecurity,
  safeNextPath,
  isStaff,
  homePathFor,
  LOGIN_WINDOW_MS,
  LOGIN_LIMIT,
  REGISTER_WINDOW_MS,
  REGISTER_LIMIT,
  JOIN_WINDOW_MS,
  JOIN_LIMIT,
  FORGOT_WINDOW_MS,
  FORGOT_LIMIT,
  RESET_WINDOW_MS,
  RESET_LIMIT,
  VERIFY_WINDOW_MS,
  VERIFY_LIMIT,
  RESEND_WINDOW_MS,
  RESEND_LIMIT,
};
