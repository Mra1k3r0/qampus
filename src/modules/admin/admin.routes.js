const express = require('express');
const adminService = require('./admin.service');
const { createAdminStaffRouter } = require('./admin-staff.routes');
const { validateBody, validateParams } = require('../../core/validation');
const { setFlash } = require('../../core/context');
const {
  serviceParamsSchema,
  updateServiceSchema,
  changeAdminPasswordSchema,
} = require('./admin.schemas');

function createAdminRouter({ db, security, config }) {
  const router = express.Router();

  function renderServices(res, { status = 200, errors = {}, values = null, editingServiceId = null } = {}) {
    const services = adminService.listServices(db);
    res.status(status).render('pages/admin-services', {
      title: 'Service windows',
      services,
      hasServices: services.length > 0,
      serviceCount: services.length,
      openCount: services.filter((service) => service.isOpen).length,
      errors,
      values,
      editingServiceId,
    });
  }

  router.get('/admin/services', security.requireRole('admin'), (_req, res) => {
    renderServices(res);
  });

  function renderPassword(res, { status = 200, errors = {}, mustChangePassword = false } = {}) {
    res.status(status).render('pages/admin-password', {
      title: 'Change admin password',
      errors,
      mustChangePassword,
    });
  }

  router.get('/admin/password', security.requireRole('admin'), (req, res) => {
    renderPassword(res, { mustChangePassword: req.session.mustChangePassword === true });
  });

  router.post(
    '/admin/password',
    security.requireRole('admin'),
    validateBody(changeAdminPasswordSchema, {
      onError(err, req, res, next) {
        if (err.status === 400) {
          renderPassword(res, {
            status: 400,
            errors: err.fieldErrors || { form: err.message },
            mustChangePassword: req.session.mustChangePassword === true,
          });
          return;
        }
        next(err);
      },
    }),
    async (req, res, next) => {
      try {
        const result = await adminService.changeAdminPassword(db, {
          userId: req.user.id,
          password: req.validatedBody.password,
          actorUserId: req.user.id,
          requestId: req.id,
          passwordLeakCheck: config.passwordLeakCheck,
        });
        req.session.mustChangePassword = false;
        req.session.sessionVersion = result.sessionVersion;
        setFlash(req, 'success', 'Admin password changed. The temporary password no longer works.');
        res.redirect(303, '/admin/services');
      } catch (err) {
        if (err.status === 400) {
          renderPassword(res, {
            status: 400,
            errors: err.fieldErrors || { form: err.message },
            mustChangePassword: req.session.mustChangePassword === true,
          });
          return;
        }
        next(err);
      }
    },
  );

  router.post(
    '/admin/services/:id',
    security.requireRole('admin'),
    validateParams(serviceParamsSchema),
    validateBody(updateServiceSchema, {
      onError(err, req, res, next) {
        if (err.status === 400) {
          renderServices(res, {
            status: 400,
            errors: err.fieldErrors || { form: err.message },
            values: req.body,
            editingServiceId: req.validatedParams.id,
          });
          return;
        }
        next(err);
      },
    }),
    (req, res, next) => {
      try {
        const service = adminService.updateService(db, {
          serviceId: req.validatedParams.id,
          values: req.validatedBody,
          actorUserId: req.user.id,
          requestId: req.id,
        });
        setFlash(req, 'success', `${service.name} was updated.`);
        res.redirect(303, '/admin/services');
      } catch (err) {
        next(err);
      }
    },
  );

  router.use(createAdminStaffRouter({ db, security, config }));

  return router;
}

module.exports = {
  createAdminRouter,
};
