(function () {
  'use strict';

  const POLL_MS = 10000;
  const HIDDEN_POLL_MS = 20000;
  const CHIME_MS = 4000;
  const STORAGE_PREFIX = 'qampus.called.';
  const PERMISSION_ASKED_KEY = 'qampus.calls.permission-asked';
  const AUDIO_URL = '/audio/called.mp3';
  const DEFAULT_COUNTER = 'the counter';
  const NOTIFICATION_TITLE = 'Your turn';
  const NOTIFICATION_TAG_PREFIX = 'qampus-call-';
  const NOTIFICATION_ICON = '/images/cspc/seal-192.png';
  const NOTIFICATION_BADGE = '/images/cspc/seal-48.png';
  const PUSH_SUBSCRIBE_URL = '/notifications/subscribe';

  const root = document.querySelector('[data-call-watch]');

  if (!root) {
    return;
  }

  const statusUrl = root.getAttribute('data-status-url');
  const pushKey = root.getAttribute('data-push-key') || '';
  const dialog = root.querySelector('[data-call-dialog]');
  const codeNode = root.querySelector('[data-call-code]');
  const serviceNode = root.querySelector('[data-call-service]');
  const counterNode = root.querySelector('[data-call-counter]');
  const openLink = root.querySelector('[data-call-open]');
  const dismissButton = root.querySelector('[data-call-dismiss]');

  if (!statusUrl || !dialog) {
    return;
  }

  const memoryCounts = new Map();
  let pollTimer = null;
  let isFetching = false;
  let activeTicket = null;
  let audioContext = null;
  let audioBuffer = null;
  let isLoadingAudio = false;
  let chimeTimer = null;
  let hasRequestedPermission = false;
  let hasSubscribed = false;
  let swRegistration = null;
  let swRegistrationPromise = null;

  function ignore() {}

  function storageKey(ticketId) {
    return STORAGE_PREFIX + ticketId;
  }

  function readStoredCount(ticketId) {
    const key = storageKey(ticketId);
    try {
      const stored = window.localStorage.getItem(key);
      if (stored !== null) {
        return stored;
      }
    } catch {
      // Storage can be blocked, so fall back to memory for this page.
    }
    return memoryCounts.has(key) ? memoryCounts.get(key) : null;
  }

  function storeCount(ticketId, callCount) {
    const key = storageKey(ticketId);
    const value = String(callCount);
    memoryCounts.set(key, value);
    try {
      window.localStorage.setItem(key, value);
    } catch {
      // Storage can be blocked, so the in-memory value still prevents repeats.
    }
  }

  function normalizeTicket(ticket) {
    if (!ticket || ticket.id === null || ticket.id === undefined) {
      return null;
    }
    const callCount = Number(ticket.callCount);
    return {
      id: String(ticket.id),
      code: typeof ticket.code === 'string' ? ticket.code : '',
      serviceName: typeof ticket.serviceName === 'string' ? ticket.serviceName : '',
      counterName: typeof ticket.counterName === 'string' ? ticket.counterName : '',
      status: typeof ticket.status === 'string' ? ticket.status : '',
      callCount: Number.isFinite(callCount) ? callCount : 0,
    };
  }

  function setText(node, text) {
    if (node) {
      node.textContent = text;
    }
  }

  function ticketUrl(ticket) {
    return '/queue/tickets/' + encodeURIComponent(ticket.id);
  }

  function populateDialog(ticket) {
    setText(codeNode, ticket.code);
    setText(serviceNode, ticket.serviceName);
    setText(counterNode, ticket.counterName || DEFAULT_COUNTER);
    if (openLink) {
      openLink.href = ticketUrl(ticket);
    }
  }

  function stopChime() {
    if (chimeTimer !== null) {
      window.clearInterval(chimeTimer);
      chimeTimer = null;
    }
  }

  function playChime() {
    if (!audioContext || !audioBuffer) {
      return;
    }
    if (audioContext.state !== 'running') {
      resumeAudioContext();
      return;
    }
    try {
      const source = audioContext.createBufferSource();
      source.buffer = audioBuffer;
      source.connect(audioContext.destination);
      source.start(0);
    } catch {
      // Audio can fail on some devices; the dialog still carries the call.
    }
  }

  function startChime() {
    if (!audioBuffer) {
      return;
    }
    if (!audioContext || audioContext.state !== 'running') {
      resumeAudioContext();
      return;
    }
    if (chimeTimer === null) {
      chimeTimer = window.setInterval(playChime, CHIME_MS);
    }
    playChime();
  }

  function maybeStartChime() {
    if (dialog.open && activeTicket && audioBuffer) {
      startChime();
    }
  }

  async function loadAudio() {
    if (!audioContext || audioBuffer || isLoadingAudio) {
      return;
    }
    isLoadingAudio = true;
    try {
      const response = await fetch(AUDIO_URL, {
        cache: 'force-cache',
        credentials: 'same-origin',
      });
      if (!response.ok) {
        return;
      }
      const data = await response.arrayBuffer();
      if (!audioContext) {
        return;
      }
      audioBuffer = await audioContext.decodeAudioData(data);
    } catch {
      // Sound is optional; a failed fetch or decode must not break the dialog.
    } finally {
      isLoadingAudio = false;
    }
  }

  function createAudioContext() {
    if (audioContext) {
      return audioContext;
    }
    const AudioConstructor = window.AudioContext || window.webkitAudioContext;
    if (!AudioConstructor) {
      return null;
    }
    try {
      audioContext = new AudioConstructor();
    } catch {
      audioContext = null;
      return null;
    }
    return audioContext;
  }

  function resumeAudioContext() {
    if (!audioContext) {
      return Promise.resolve();
    }
    let resumed;
    try {
      resumed = audioContext.resume();
    } catch {
      return Promise.resolve();
    }
    if (resumed && typeof resumed.then === 'function') {
      return resumed.catch(ignore);
    }
    return Promise.resolve();
  }

  function unlockAudio() {
    if (!createAudioContext()) {
      return Promise.resolve();
    }
    return resumeAudioContext()
      .then(loadAudio)
      .then(function () {
        if (!audioContext || audioContext.state !== 'running') {
          return;
        }
        if (chimeTimer === null) {
          maybeStartChime();
        }
      })
      .catch(ignore);
  }

  function notificationPermission() {
    if (typeof window.Notification !== 'function') {
      return 'unsupported';
    }
    return window.Notification.permission;
  }

  function hasAskedThisSession() {
    try {
      return window.sessionStorage.getItem(PERMISSION_ASKED_KEY) === '1';
    } catch {
      return false;
    }
  }

  function markAskedThisSession() {
    try {
      window.sessionStorage.setItem(PERMISSION_ASKED_KEY, '1');
    } catch {
      // The in-memory guard still prevents repeats on this page.
    }
  }

  function registerServiceWorker() {
    if (swRegistration) {
      return Promise.resolve(swRegistration);
    }
    if (swRegistrationPromise) {
      return swRegistrationPromise;
    }
    if (!('serviceWorker' in navigator)) {
      return Promise.resolve(null);
    }
    const scriptUrl = typeof window.qampusTrustedScriptUrl === 'function'
      ? window.qampusTrustedScriptUrl('/sw.js')
      : '/sw.js';
    swRegistrationPromise = navigator.serviceWorker
      .register(scriptUrl)
      .then(function () {
        return navigator.serviceWorker.ready;
      })
      .then(function (registration) {
        swRegistration = registration;
        return registration;
      })
      .catch(function () {
        swRegistrationPromise = null;
        return null;
      });
    return swRegistrationPromise;
  }

  function requestNotificationPermission() {
    if (hasRequestedPermission || notificationPermission() !== 'default') {
      return;
    }
    if (hasAskedThisSession()) {
      return;
    }
    hasRequestedPermission = true;
    markAskedThisSession();
    try {
      const result = window.Notification.requestPermission();
      if (result && typeof result.then === 'function') {
        result
          .then(function (permission) {
            if (permission === 'granted') {
              subscribeToPush();
            }
          })
          .catch(ignore);
      }
    } catch {
      // Legacy browsers use a callback form and can throw here.
    }
  }

  function decodeBase64Url(value) {
    const padding = '='.repeat((4 - (value.length % 4)) % 4);
    const base64 = (value + padding).replace(/-/g, '+').replace(/_/g, '/');
    const raw = window.atob(base64);
    const bytes = new Uint8Array(raw.length);
    for (let index = 0; index < raw.length; index += 1) {
      bytes[index] = raw.charCodeAt(index);
    }
    return bytes;
  }

  function csrfToken() {
    const meta = document.querySelector('meta[name="csrf-token"]');
    return meta ? meta.getAttribute('content') : '';
  }

  function postSubscription(subscription) {
    const token = csrfToken();
    if (!token) {
      return Promise.resolve();
    }
    const json = typeof subscription.toJSON === 'function' ? subscription.toJSON() : subscription;
    return fetch(PUSH_SUBSCRIBE_URL, {
      method: 'POST',
      credentials: 'same-origin',
      cache: 'no-store',
      headers: {
        'Content-Type': 'application/json',
        'x-csrf-token': token,
      },
      body: JSON.stringify({ endpoint: json.endpoint, keys: json.keys }),
    });
  }

  function subscribeToPush() {
    if (!pushKey || hasSubscribed || notificationPermission() !== 'granted') {
      return;
    }
    if (!('serviceWorker' in navigator) || !('PushManager' in window)) {
      return;
    }
    hasSubscribed = true;
    registerServiceWorker()
      .then(function (registration) {
        if (!registration) {
          return null;
        }
        return registration.pushManager.getSubscription().then(function (existing) {
          if (existing) {
            return existing;
          }
          return registration.pushManager.subscribe({
            userVisibleOnly: true,
            applicationServerKey: decodeBase64Url(pushKey),
          });
        });
      })
      .then(function (subscription) {
        if (!subscription) {
          return undefined;
        }
        return postSubscription(subscription);
      })
      .catch(function () {
        hasSubscribed = false;
      });
  }

  function notificationBody(ticket) {
    const target = ticket.counterName || DEFAULT_COUNTER;
    if (ticket.code) {
      return 'Ticket ' + ticket.code + ' is called. Go to ' + target + '.';
    }
    return 'Your ticket for ' + (ticket.serviceName || 'the service')
      + ' is called. Go to ' + target + '.';
  }

  function buildNotificationOptions(ticket) {
    return {
      body: notificationBody(ticket),
      tag: NOTIFICATION_TAG_PREFIX + ticket.id,
      renotify: true,
      requireInteraction: true,
      icon: NOTIFICATION_ICON,
      badge: NOTIFICATION_BADGE,
      data: { url: ticketUrl(ticket) },
    };
  }

  function showWindowNotification(options) {
    if (typeof window.Notification !== 'function') {
      return Promise.resolve();
    }
    try {
      const notification = new window.Notification(NOTIFICATION_TITLE, options);
      notification.onclick = function () {
        window.focus();
        window.location.assign(options.data.url);
        notification.close();
      };
    } catch {
      // Android refuses the constructor and needs a service worker.
    }
    return Promise.resolve();
  }

  function showCallNotification(ticket) {
    if (notificationPermission() !== 'granted') {
      return;
    }
    const options = buildNotificationOptions(ticket);
    registerServiceWorker()
      .then(function (registration) {
        if (registration) {
          return registration.showNotification(NOTIFICATION_TITLE, options);
        }
        return showWindowNotification(options);
      })
      .catch(ignore);
  }

  function handleUnlockGesture() {
    unlockAudio().catch(ignore);
    requestNotificationPermission();
  }

  function primeAudio() {
    if (!createAudioContext()) {
      return;
    }
    loadAudio().catch(ignore);
    resumeAudioContext()
      .then(function () {
        maybeStartChime();
      })
      .catch(ignore);
  }

  function handleDialogClose() {
    stopChime();
    if (activeTicket) {
      storeCount(activeTicket.id, activeTicket.callCount);
      activeTicket = null;
    }
  }

  function closeDialog() {
    if (dialog.open) {
      try {
        dialog.close();
        return;
      } catch {
        // Fall through to the manual cleanup below.
      }
    }
    if (activeTicket) {
      handleDialogClose();
    }
  }

  function showTicket(ticket) {
    if (typeof dialog.showModal !== 'function') {
      storeCount(ticket.id, ticket.callCount);
      return false;
    }
    activeTicket = ticket;
    populateDialog(ticket);
    if (dialog.open) {
      maybeStartChime();
      return true;
    }
    try {
      dialog.showModal();
    } catch {
      activeTicket = null;
      storeCount(ticket.id, ticket.callCount);
      return false;
    }
    maybeStartChime();
    return true;
  }

  function ticketNeedsCall(ticket) {
    if (ticket.status !== 'called') {
      return false;
    }
    const stored = readStoredCount(ticket.id);
    return stored === null || stored !== String(ticket.callCount);
  }

  function syncActiveTicket(tickets) {
    if (!activeTicket) {
      return false;
    }
    const latest = tickets.find(function (ticket) {
      return ticket.id === activeTicket.id;
    });
    if (!latest || latest.status !== 'called') {
      closeDialog();
      return false;
    }
    const isRecall = latest.callCount > activeTicket.callCount;
    activeTicket = latest;
    populateDialog(latest);
    return isRecall;
  }

  function handleTickets(tickets) {
    const isRecall = syncActiveTicket(tickets);

    if (isRecall) {
      if (document.hidden) {
        showCallNotification(activeTicket);
      }
      maybeStartChime();
    }

    tickets.forEach(function (ticket) {
      if (activeTicket && activeTicket.id === ticket.id) {
        return;
      }
      if (!activeTicket && ticketNeedsCall(ticket)) {
        showTicket(ticket);
        if (document.hidden) {
          showCallNotification(ticket);
        }
        return;
      }
      if (!ticketNeedsCall(ticket)) {
        storeCount(ticket.id, ticket.callCount);
      }
    });
  }

  function stopPolling() {
    if (pollTimer !== null) {
      window.clearTimeout(pollTimer);
      pollTimer = null;
    }
  }

  function schedulePoll() {
    stopPolling();
    const isHidden = document.hidden;
    if (isHidden && notificationPermission() !== 'granted') {
      return;
    }
    pollTimer = window.setTimeout(function () {
      poll().catch(ignore);
    }, isHidden ? HIDDEN_POLL_MS : POLL_MS);
  }

  async function poll() {
    if (isFetching) {
      return;
    }
    isFetching = true;
    try {
      const response = await fetch(statusUrl, {
        headers: { Accept: 'application/json' },
        cache: 'no-store',
        credentials: 'same-origin',
      });
      if (!response.ok) {
        return;
      }
      const data = await response.json();
      const rawTickets = data && Array.isArray(data.tickets) ? data.tickets : [];
      const tickets = rawTickets.map(normalizeTicket).filter(Boolean);
      handleTickets(tickets);
    } catch {
      // A failed poll is retried on the next interval.
    } finally {
      isFetching = false;
      schedulePoll();
    }
  }

  // The listeners stay for the whole page life: a tab switch can suspend the
  // context, and the next tap has to resume it without asking again.
  document.addEventListener('pointerdown', handleUnlockGesture);
  document.addEventListener('keydown', handleUnlockGesture);
  dialog.addEventListener('close', handleDialogClose);

  if (dismissButton) {
    dismissButton.addEventListener('click', closeDialog);
  }

  dialog.addEventListener('click', function (event) {
    if (event.target === dialog) {
      closeDialog();
    }
  });

  document.addEventListener('visibilitychange', function () {
    if (document.hidden) {
      schedulePoll();
      return;
    }
    resumeAudioContext()
      .then(function () {
        maybeStartChime();
      })
      .catch(ignore);
    poll().catch(ignore);
  });

  if (notificationPermission() === 'granted') {
    registerServiceWorker();
    subscribeToPush();
  }

  primeAudio();
  poll().catch(ignore);
})();
