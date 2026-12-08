const createError = require('http-errors');
const config = require('../../config');
const queueRepository = require('./queue.repository');
const ticketsService = require('../tickets/tickets.service');
const { manilaNowParts, nowIso, serviceDate, serviceDateLabel, dateTimeLabel } = require('../../core/time');
const { maskFullName } = require('../../core/privacy');
const {
  estimateWaitMinutes,
  statusLabel,
  toServiceView,
  toTicketView,
} = require('../tickets/tickets.rules');

function nowContext() {
  const now = nowIso();
  return { now, nowParts: manilaNowParts(now) };
}

function serviceView(service, { nowParts, enforceHours, extra = {} }) {
  return toServiceView(
    { ...service, ...extra },
    { weekday: nowParts.weekday, minutes: nowParts.minutes, enforceHours },
  );
}

function withWait(tickets, now = nowIso()) {
  return tickets.map((ticket) => {
    if (ticket.status !== 'waiting' || !ticket.position) {
      return { ...ticket, position: null, waitMinutes: 0 };
    }

    return {
      ...ticket,
      waitMinutes: estimateWaitMinutes({
        position: ticket.position,
        avgMinutes: ticket.avgMinutes,
        currentStatus: ticket.currentStatus,
        currentStartedAt: ticket.currentStartedAt,
        now,
      }),
    };
  });
}

const MINUTE_MS = 60 * 1000;

function minutesBetween(startIso, endIso) {
  if (!startIso || !endIso) {
    return null;
  }
  const start = Date.parse(startIso);
  const end = Date.parse(endIso);
  if (!Number.isFinite(start) || !Number.isFinite(end) || end < start) {
    return null;
  }
  return Math.round((end - start) / MINUTE_MS);
}

function toHistoryView(ticket) {
  return {
    ...ticket,
    issuedLabel: dateTimeLabel(ticket.createdAt),
    endedLabel: ticket.endedAt ? dateTimeLabel(ticket.endedAt) : null,
    waitMinutes: minutesBetween(ticket.createdAt, ticket.calledAt),
    serviceMinutes: minutesBetween(ticket.startedAt, ticket.endedAt),
  };
}

function toLogView(ticket) {
  return {
    ...toHistoryView(ticket),
    studentLabel: maskFullName(ticket.studentName) || 'Removed',
  };
}

function listServices(db) {
  const { nowParts } = nowContext();
  return queueRepository.listServices(db).map((service) => serviceView(service, {
    nowParts,
    enforceHours: config.queueEnforceHours,
  }));
}

function getStudentDashboard(db, userId, date = serviceDate()) {
  const tickets = withWait(queueRepository.listActiveTicketsForUser(db, { userId, date }))
    .map((ticket) => toTicketView(ticket));
  const byService = new Map(tickets.map((ticket) => [ticket.serviceId, ticket]));
  const context = ticketsService.getJoinContext(db, { userId, date });
  const { now, nowParts } = nowContext();
  const enforceHours = config.queueEnforceHours;
  const services = queueRepository.listServicesWithStatus(db, date).map((service) => {
    const activeTicket = byService.get(service.id) || null;
    const decision = ticketsService.getJoinDecision({
      service,
      context,
      nowParts,
      now,
      enforceHours,
    });

    return serviceView(service, {
      nowParts,
      enforceHours,
      extra: {
        activeTicketId: activeTicket ? activeTicket.id : null,
        joinAllowed: decision.allowed,
        joinStatus: decision.status,
        joinMessage: decision.message,
        canJoin: !activeTicket && decision.allowed,
      },
    });
  });
  const openCount = services.filter((service) => service.isOpen).length;

  return {
    tickets,
    recentTickets: queueRepository
      .listFinishedTicketsForUser(db, { userId })
      .map(toHistoryView),
    services,
    todayLabel: serviceDateLabel(),
    openCount,
    serviceCount: services.length,
    hasTickets: tickets.length > 0,
    hasServices: services.length > 0,
  };
}

function getStudentCallStatus(db, userId, date = serviceDate()) {
  const tickets = queueRepository
    .listActiveTicketsForUser(db, { userId, date })
    .map((ticket) => ({
      id: ticket.id,
      code: ticket.code,
      serviceName: ticket.serviceName,
      counterName: ticket.counterName,
      status: ticket.status,
      callCount: ticket.callCount,
    }));

  return { tickets, updatedAt: nowIso() };
}

function getServiceDetail(db, { userId, serviceId, date = serviceDate() }) {
  const services = queueRepository.listServicesWithStatus(db, date);
  const row = services.find((service) => service.id === serviceId);
  if (!row) {
    throw createError(404, 'That service window does not exist.');
  }

  const active = queueRepository
    .listActiveTicketsForUser(db, { userId, date })
    .find((ticket) => ticket.serviceId === serviceId);
  const activeTicket = active ? toTicketView(withWait([active])[0]) : null;
  const context = ticketsService.getJoinContext(db, { userId, date });
  const { now, nowParts } = nowContext();
  const enforceHours = config.queueEnforceHours;
  const decision = ticketsService.getJoinDecision({
    service: row,
    context,
    nowParts,
    now,
    enforceHours,
  });
  const service = serviceView(row, {
    nowParts,
    enforceHours,
    extra: {
      joinAllowed: decision.allowed,
      joinStatus: decision.status,
      joinMessage: decision.message,
    },
  });

  return {
    service,
    activeTicket,
    canJoin: !activeTicket && decision.allowed,
  };
}

function getStaffConsole(db, date = serviceDate()) {
  const { nowParts } = nowContext();
  const tickets = withWait(queueRepository.listActiveTicketsForDate(db, date))
    .map((ticket) => toTicketView(ticket));
  const logTickets = queueRepository
    .listFinishedTicketsForDate(db, date)
    .map(toLogView);
  const services = queueRepository.listServicesWithStatus(db, date)
    .map((service) => serviceView(service, {
      nowParts,
      enforceHours: config.queueEnforceHours,
    }));
  const counts = queueRepository.countTicketsByStatus(db, date);

  return {
    tickets,
    logTickets,
    logSummary: {
      total: logTickets.length,
      served: counts.served || 0,
      noShow: counts.no_show || 0,
      left: counts.left || 0,
      expired: counts.expired || 0,
    },
    services,
    counts: {
      waiting: counts.waiting || 0,
      serving: (counts.called || 0) + (counts.serving || 0),
      servedToday: counts.served || 0,
    },
    todayLabel: serviceDateLabel(),
    hasTickets: tickets.length > 0,
    hasLogTickets: logTickets.length > 0,
    hasServices: services.length > 0,
  };
}

const LOG_REPORT_FORMAT = 'qampus-log/v1';

const LOG_EXPORT_HEADERS = Object.freeze([
  'Ticket',
  'Student',
  'Student no.',
  'Service',
  'Status',
  'Wait (minutes)',
  'Service time (minutes)',
  'Issued (Asia/Manila)',
  'Ended (Asia/Manila)',
]);

function toLogReportTicket(ticket) {
  return {
    ticket: ticket.code,
    student: ticket.studentLabel,
    studentNo: ticket.studentNo || null,
    service: ticket.serviceName,
    status: ticket.status,
    waitMinutes: ticket.waitMinutes,
    serviceMinutes: ticket.serviceMinutes,
    issuedAt: ticket.createdAt,
    endedAt: ticket.endedAt || null,
  };
}

function countLogStatuses(tickets) {
  const summary = { total: tickets.length, served: 0, noShow: 0, left: 0, expired: 0 };

  for (const ticket of tickets) {
    switch (ticket.status) {
      case 'served':
        summary.served += 1;
        break;
      case 'no_show':
        summary.noShow += 1;
        break;
      case 'left':
        summary.left += 1;
        break;
      case 'expired':
        summary.expired += 1;
        break;
      default:
        break;
    }
  }

  return summary;
}

function getDailyLogReport(db, date = serviceDate()) {
  const tickets = queueRepository.listFinishedTicketsForDate(db, date).map(toLogView);

  return {
    format: LOG_REPORT_FORMAT,
    date,
    generatedAt: nowIso(),
    summary: countLogStatuses(tickets),
    tickets: tickets.map(toLogReportTicket),
  };
}

function toLogExportRow(ticket) {
  return [
    ticket.ticket,
    ticket.student,
    ticket.studentNo || '',
    ticket.service,
    statusLabel(ticket.status),
    ticket.waitMinutes === null ? '' : ticket.waitMinutes,
    ticket.serviceMinutes === null ? '' : ticket.serviceMinutes,
    dateTimeLabel(ticket.issuedAt),
    ticket.endedAt ? dateTimeLabel(ticket.endedAt) : '',
  ];
}

function getDailyLogExport(db, date = serviceDate()) {
  const report = getDailyLogReport(db, date);

  return {
    filename: `qampus-log-${date}.csv`,
    rows: [LOG_EXPORT_HEADERS, ...report.tickets.map(toLogExportRow)],
  };
}

function getDisplayBoard(db, date = serviceDate()) {
  const services = queueRepository.listServicesWithStatus(db, date);
  const updatedAt = queueRepository.latestUpdatedAt(db, date) || nowIso();

  return {
    services: services.map((service) => ({
      code: service.code,
      name: service.name,
      ticketCode: service.currentCode,
      counter: service.currentCounter,
      waitingCount: service.waitingCount,
      updatedAt: service.currentUpdatedAt || updatedAt,
    })),
    updatedAt,
  };
}

module.exports = {
  listServices,
  getStudentDashboard,
  getStudentCallStatus,
  getServiceDetail,
  getStaffConsole,
  getDailyLogExport,
  getDailyLogReport,
  getDisplayBoard,
};
