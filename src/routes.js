const express = require('express');
const queueService = require('./modules/queue/queue.service');
const { serviceDateLabel } = require('./core/time');
const { resolvePublicBaseUrl } = require('./core/base-url');
const { createAuthRouter } = require('./modules/auth/auth.routes');
const { createRegisterRouter } = require('./modules/auth/register.routes');
const { createVerificationRouter } = require('./modules/auth/verification.routes');
const { createResetRouter } = require('./modules/auth/reset.routes');
const { createQueueRouter } = require('./modules/queue/queue.routes');
const { createStaffRouter } = require('./modules/staff/staff.routes');
const { createDisplayRouter } = require('./modules/display/display.routes');
const { createAdminRouter } = require('./modules/admin/admin.routes');
const { createProfileRouter } = require('./modules/profile/profile.routes');
const { createNotificationsRouter } = require('./modules/notifications/notifications.routes');

const PUBLIC_SITEMAP_PATHS = [
  { path: '/', changefreq: 'daily', priority: '1.0' },
  { path: '/display', changefreq: 'daily', priority: '0.8' },
  { path: '/rules', changefreq: 'monthly', priority: '0.3' },
  { path: '/privacy', changefreq: 'monthly', priority: '0.3' },
];
const SITEMAP_LASTMOD = '2026-12-08';
const PASSWORD_CHANGE_PATH = '/admin/password';
const PENDING_PASSWORD_PATHS = new Set([PASSWORD_CHANGE_PATH, '/logout']);

function createRouter({ db, config, security, push }) {
  const router = express.Router();

  router.use((req, res, next) => {
    res.locals.publicBaseUrl = resolvePublicBaseUrl(req, config);
    next();
  });

  router.use((req, res, next) => {
    if (!req.session || req.session.mustChangePassword !== true) {
      next();
      return;
    }
    if (PENDING_PASSWORD_PATHS.has(req.path)) {
      next();
      return;
    }
    res.redirect(303, PASSWORD_CHANGE_PATH);
  });

  router.use(createDisplayRouter({ db }));

  router.get('/', (req, res) => {
    const services = queueService.listServices(db);
    res.render('pages/home', {
      title: 'Campus queueing for CSPC',
      services,
      hasServices: services.length > 0,
      serviceCount: services.length,
      openCount: services.filter((service) => service.isOpen).length,
      todayLabel: serviceDateLabel(),
    });
  });

  router.get('/health', (req, res) => {
    try {
      db.prepare('SELECT 1 AS ok').get();
      res.json({ status: 'ok', db: 'ok' });
    } catch {
      res.status(503).json({ status: 'degraded', db: 'error' });
    }
  });

  router.get('/rules', (_req, res) => {
    res.render('pages/policy', { title: 'Terms of Use' });
  });

  router.get('/policy', (_req, res) => {
    res.redirect(301, '/rules');
  });

  router.get('/privacy', (_req, res) => {
    res.render('pages/privacy', { title: 'Privacy Policy' });
  });

  router.get('/robots.txt', (req, res) => {
    const publicBaseUrl = resolvePublicBaseUrl(req, config);
    const lines = [
      '# Qampus. Public pages are open to search and AI crawlers.',
      'User-agent: *',
      'Allow: /',
      'Disallow: /queue',
      'Disallow: /staff',
      'Disallow: /admin',
      'Disallow: /profile',
      'Disallow: /login',
      'Disallow: /register',
      'Disallow: /forgot-password',
      'Disallow: /reset-password',
      'Disallow: /verify-email',
      'Disallow: /api/',
      'Disallow: /avatar/',
      'Disallow: /health',
      `Sitemap: ${publicBaseUrl}/sitemap.xml`,
      `# LLM context: ${publicBaseUrl}/llms.txt and ${publicBaseUrl}/llms-full.txt`,
      '',
    ];
    res.type('text/plain').send(lines.join('\n'));
  });

  router.get('/sitemap.xml', (req, res) => {
    const publicBaseUrl = resolvePublicBaseUrl(req, config);
    const urls = PUBLIC_SITEMAP_PATHS.map((entry) => [
      '  <url>',
      `    <loc>${publicBaseUrl}${entry.path}</loc>`,
      `    <lastmod>${SITEMAP_LASTMOD}</lastmod>`,
      `    <changefreq>${entry.changefreq}</changefreq>`,
      `    <priority>${entry.priority}</priority>`,
      '  </url>',
    ].join('\n')).join('\n');
    const xml = [
      '<?xml version="1.0" encoding="UTF-8"?>',
      '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
      urls,
      '</urlset>',
      '',
    ].join('\n');
    res.type('application/xml').send(xml);
  });

  router.use(createRegisterRouter({ db, config, security }));
  router.use(createVerificationRouter({ db, config, security }));
  router.use(createResetRouter({ db, config, security }));
  router.use(createAuthRouter({ db, config, security }));
  router.use(createProfileRouter({ db, security }));
  router.use(createQueueRouter({ db, security }));
  router.use(createNotificationsRouter({ db, security, push }));
  router.use(createStaffRouter({ db, security, push }));
  router.use(createAdminRouter({ db, config, security }));

  return router;
}

module.exports = {
  createRouter,
};
