const express = require('express');
const queueService = require('../queue/queue.service');
const ticketsService = require('../tickets/tickets.service');
const { validateParams } = require('../../core/validation');
const { setFlash } = require('../../core/context');
const { toCsv } = require('../../core/csv');
const { ticketParamsSchema, serviceParamsSchema } = require('../tickets/tickets.schemas');

function createStaffRouter({ db, security, push }) {
  const router = express.Router();

  router.get('/staff/queue', security.requireRole('staff', 'admin'), (_req, res) => {
    const queue = queueService.getStaffConsole(db);

    res.render('pages/staff-queue', {
      title: 'Staff queue',
      tickets: queue.tickets,
      logTickets: queue.logTickets,
      logSummary: queue.logSummary,
      services: queue.services,
      counts: queue.counts,
      todayLabel: queue.todayLabel,
      hasTickets: queue.hasTickets,
      hasLogTickets: queue.hasLogTickets,
      hasServices: queue.hasServices,
    });
  });

  router.get('/staff/queue/export.csv', security.requireRole('staff', 'admin'), (_req, res) => {
    const report = queueService.getDailyLogExport(db);

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${report.filename}"`);
    res.setHeader('Cache-Control', 'no-store');
    res.send(toCsv(report.rows));
  });

  router.get('/staff/queue/export.json', security.requireRole('staff', 'admin'), (_req, res) => {
    const report = queueService.getDailyLogReport(db);

    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="qampus-log-${report.date}.json"`);
    res.setHeader('Cache-Control', 'no-store');
    res.send(`${JSON.stringify(report, null, 2)}\n`);
  });

  router.post(
    '/staff/queue/:serviceId/call-next',
    security.requireRole('staff', 'admin'),
    validateParams(serviceParamsSchema),
    (req, res, next) => {
      try {
        const result = ticketsService.callNext(db, {
          serviceId: req.validatedParams.serviceId,
          staffUserId: req.user.id,
          requestId: req.id,
          push,
        });

        if (result.outcome === 'busy') {
          setFlash(req, 'notice', 'That window already has a ticket at the desk. Start or serve it first.');
        } else if (result.outcome === 'empty') {
          setFlash(req, 'notice', 'No one is waiting for that window.');
        } else {
          setFlash(req, 'success', `Now calling ticket ${result.ticket.code}.`);
        }
        res.redirect(303, '/staff/queue');
      } catch (err) {
        next(err);
      }
    },
  );

  router.get(
    '/staff/tickets/:id',
    security.requireRole('staff', 'admin'),
    validateParams(ticketParamsSchema),
    (req, res) => {
      const ticket = ticketsService.getStaffTicket(db, req.validatedParams.id);

      res.render('pages/staff-ticket', {
        title: `Ticket ${ticket.code}`,
        ticket,
      });
    },
  );

  router.post(
    '/staff/tickets/:id/start',
    security.requireRole('staff', 'admin'),
    validateParams(ticketParamsSchema),
    (req, res, next) => {
      try {
        const ticket = ticketsService.startTicket(db, {
          ticketId: req.validatedParams.id,
          staffUserId: req.user.id,
          requestId: req.id,
        });
        setFlash(req, 'success', `Ticket ${ticket.code} is now being served.`);
        res.redirect(303, `/staff/tickets/${ticket.id}`);
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    '/staff/tickets/:id/serve',
    security.requireRole('staff', 'admin'),
    validateParams(ticketParamsSchema),
    (req, res, next) => {
      try {
        const ticket = ticketsService.serveTicket(db, {
          ticketId: req.validatedParams.id,
          staffUserId: req.user.id,
          requestId: req.id,
        });
        setFlash(req, 'success', `Ticket ${ticket.code} is complete.`);
        res.redirect(303, '/staff/queue');
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    '/staff/tickets/:id/no-show',
    security.requireRole('staff', 'admin'),
    validateParams(ticketParamsSchema),
    (req, res, next) => {
      try {
        const ticket = ticketsService.noShowTicket(db, {
          ticketId: req.validatedParams.id,
          staffUserId: req.user.id,
          requestId: req.id,
        });
        setFlash(req, 'notice', `Ticket ${ticket.code} was marked no-show.`);
        res.redirect(303, '/staff/queue');
      } catch (err) {
        next(err);
      }
    },
  );

  router.post(
    '/staff/tickets/:id/recall',
    security.requireRole('staff', 'admin'),
    validateParams(ticketParamsSchema),
    (req, res, next) => {
      try {
        const ticket = ticketsService.recallTicket(db, {
          ticketId: req.validatedParams.id,
          staffUserId: req.user.id,
          requestId: req.id,
          push,
        });
        setFlash(req, 'success', `Ticket ${ticket.code} was called again.`);
        res.redirect(303, `/staff/tickets/${ticket.id}`);
      } catch (err) {
        next(err);
      }
    },
  );

  return router;
}

module.exports = {
  createStaffRouter,
};
