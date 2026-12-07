(function () {
  'use strict';

  const POLL_MS = 5000;
  const rows = Array.from(document.querySelectorAll('[data-display-service]'));
  const updatedLabel = document.querySelector('[data-display-updated-label]');
  const statusRegion = document.querySelector('[data-board-status]');
  const connectionBadge = document.querySelector('[data-board-connection]');
  const connectionLabel = document.querySelector('[data-board-connection-label]');
  const clockElement = document.querySelector('[data-board-clock]');
  const codeByService = new Map();

  let timer = null;
  let isFetching = false;
  let hasLoaded = false;

  function formatTime(value) {
    if (!value) {
      return '';
    }
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) {
      return '';
    }
    return new Intl.DateTimeFormat('en-PH', {
      timeZone: 'Asia/Manila',
      hour: 'numeric',
      minute: '2-digit',
    }).format(date);
  }

  function findRow(code) {
    return rows.find(function (row) {
      return row.getAttribute('data-service-code') === code;
    }) || null;
  }

  function setText(element, value) {
    if (element && element.textContent !== value) {
      element.textContent = value;
    }
  }

  function setConnection(isOnline) {
    if (connectionBadge) {
      connectionBadge.classList.toggle('is-offline', !isOnline);
    }
    setText(connectionLabel, isOnline ? 'Live' : 'Reconnecting');
  }

  function updateClock() {
    if (!clockElement) {
      return;
    }
    const formatted = formatTime(new Date());
    if (!formatted) {
      return;
    }
    setText(clockElement, formatted);
    if (clockElement.parentElement && clockElement.parentElement.hasAttribute('hidden')) {
      clockElement.parentElement.removeAttribute('hidden');
    }
  }

  function triggerUpdateAnimation(row, codeElement) {
    codeElement.classList.remove('is-updated');
    row.classList.remove('is-updated');
    window.requestAnimationFrame(function () {
      codeElement.classList.add('is-updated');
      row.classList.add('is-updated');
    });
  }

  function updateRow(service, announcements) {
    const row = findRow(service.code);
    if (!row) {
      return;
    }

    const codeElement = row.querySelector('[data-display-code]');
    const callLabelElement = row.querySelector('[data-display-call-label]');
    const counterElement = row.querySelector('[data-display-counter-value]');
    const waitingElement = row.querySelector('[data-display-waiting]');

    const ticketCode = service.ticketCode || '';
    const previousCode = codeByService.get(service.code) || '';
    const isIdle = ticketCode.length === 0;

    row.classList.toggle('is-active', !isIdle);
    row.classList.toggle('is-idle', isIdle);
    setText(callLabelElement, isIdle ? 'Window status' : 'Now serving');

    if (codeElement) {
      const label = isIdle ? 'No ticket called' : ticketCode;
      setText(codeElement, label);
      codeElement.classList.toggle('is-idle', isIdle);

      if (hasLoaded && ticketCode && previousCode !== ticketCode) {
        triggerUpdateAnimation(row, codeElement);
        announcements.push(
          'Now serving ' + ticketCode + ' at ' + (service.counter || 'the window') + ', ' + service.name + '.',
        );
      }
    }

    const counterLabel = isIdle ? 'Standby' : (service.counter || 'At the window');
    setText(counterElement, counterLabel);
    setText(waitingElement, String(service.waitingCount));

    codeByService.set(service.code, ticketCode);
  }

  function updateTime(board) {
    if (!updatedLabel) {
      return;
    }
    const iso = board.updatedAt;
    setText(updatedLabel, formatTime(iso) || 'just now');
    if (iso) {
      updatedLabel.setAttribute('datetime', iso);
    }
  }

  function announce(messages) {
    if (!statusRegion || messages.length === 0) {
      return;
    }
    statusRegion.textContent = messages.join(' ');
  }

  async function refresh() {
    if (isFetching || document.hidden) {
      return;
    }

    updateClock();
    isFetching = true;
    try {
      const response = await fetch('/api/display', {
        headers: { Accept: 'application/json' },
        cache: 'no-store',
        credentials: 'same-origin',
      });

      if (!response.ok) {
        throw new Error('Display request failed');
      }

      const board = await response.json();
      const announcements = [];
      const services = Array.isArray(board.services) ? board.services : [];

      services.forEach(function (service) {
        updateRow(service, announcements);
      });

      updateTime(board);
      announce(announcements);
      setConnection(true);
      hasLoaded = true;
    } catch {
      setConnection(false);
    } finally {
      isFetching = false;
    }
  }

  function stop() {
    if (timer !== null) {
      window.clearTimeout(timer);
      timer = null;
    }
  }

  function schedule() {
    stop();
    if (document.hidden) {
      return;
    }
    timer = window.setTimeout(tick, POLL_MS);
  }

  async function tick() {
    await refresh();
    schedule();
  }

  document.addEventListener('visibilitychange', function () {
    if (document.hidden) {
      stop();
      return;
    }
    tick();
  });

  tick();
})();
