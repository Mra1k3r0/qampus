(function () {
  'use strict';

  function trustedTypesPolicy() {
    if (!window.qampusHtmlPolicy) {
      // The HTML comes from this origin's own live-region response, and the
      // script URL is checked to stay on this origin.
      window.qampusHtmlPolicy = window.trustedTypes.createPolicy('qampus-html', {
        createHTML: function (input) {
          return input;
        },
        createScriptURL: function (input) {
          const url = new window.URL(input, window.location.href);
          if (url.origin !== window.location.origin) {
            throw new TypeError('Blocked cross-origin script URL.');
          }
          return input;
        },
      });
    }
    return window.qampusHtmlPolicy;
  }

  function trustedHtml(value) {
    if (!window.trustedTypes || typeof window.trustedTypes.createPolicy !== 'function') {
      return value;
    }
    return trustedTypesPolicy().createHTML(value);
  }

  function trustedScriptUrl(value) {
    if (!window.trustedTypes || typeof window.trustedTypes.createPolicy !== 'function') {
      return value;
    }
    return trustedTypesPolicy().createScriptURL(value);
  }

  window.qampusTrustedHtml = trustedHtml;
  window.qampusTrustedScriptUrl = trustedScriptUrl;

  function dismissFlash(event) {
    const button = event.target.closest('[data-dismiss-flash]');
    if (!button) {
      return;
    }
    const flash = button.closest('[data-flash]');
    if (flash) {
      flash.remove();
    }
  }

  function focusErrorSummary() {
    const summary = document.querySelector('[data-error-summary]');
    if (summary) {
      summary.focus();
    }
  }

  function fillDemoAccount(event) {
    const button = event.target.closest('[data-demo-fill]');
    if (!button) {
      return;
    }
    const email = document.getElementById('email');
    const password = document.getElementById('password');
    if (!email || !password) {
      return;
    }
    email.value = button.getAttribute('data-email') || '';
    password.value = button.getAttribute('data-password') || '';
    password.focus();
  }

  const MENU_CLOSE_MS = 160;

  function finishMenuClose(menu, restoreFocus) {
    menu.removeAttribute('open');
    menu.classList.remove('is-closing');
    if (restoreFocus) {
      const summary = menu.querySelector('summary');
      if (summary) {
        summary.focus();
      }
    }
  }

  function closeMenu(menu, restoreFocus) {
    if (!menu || !menu.hasAttribute('open') || menu.classList.contains('is-closing')) {
      return;
    }

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reducedMotion) {
      finishMenuClose(menu, restoreFocus);
      return;
    }

    menu.classList.add('is-closing');
    window.setTimeout(function () {
      finishMenuClose(menu, restoreFocus);
    }, MENU_CLOSE_MS);
  }

  function handleMenuClose(event) {
    const button = event.target.closest('[data-close-menu]');
    if (button) {
      closeMenu(button.closest('.mobile-menu'), true);
    }
  }

  function closeMenuOnEscape(event) {
    if (event.key !== 'Escape') {
      return;
    }
    document.querySelectorAll('.mobile-menu[open]').forEach(function (menu) {
      closeMenu(menu, true);
    });
  }

  function closeMenuOnOutsideClick(event) {
    document.querySelectorAll('.mobile-menu[open]').forEach(function (menu) {
      if (menu.classList.contains('is-closing') || event.target.closest('summary')) {
        return;
      }
      const panel = menu.querySelector('.mobile-menu__panel');
      if (!panel || !panel.contains(event.target)) {
        closeMenu(menu, false);
      }
    });
  }

  const logoutDialog = document.querySelector('[data-logout-dialog]');
  const logoutForms = document.querySelectorAll('[data-logout-form]');
  let pendingLogoutForm = null;
  let logoutTrigger = null;

  function restoreLogoutFocus() {
    const trigger = logoutTrigger;
    logoutTrigger = null;
    if (!trigger || !document.contains(trigger)) {
      return;
    }
    window.requestAnimationFrame(function () {
      trigger.focus();
    });
  }

  function closeLogoutDialog() {
    if (!logoutDialog || !logoutDialog.open) {
      return;
    }
    logoutDialog.close();
    pendingLogoutForm = null;
    restoreLogoutFocus();
  }

  function openLogoutDialog(event) {
    const form = event.target;
    if (!logoutDialog || logoutDialog.open || typeof logoutDialog.showModal !== 'function') {
      return;
    }
    event.preventDefault();
    pendingLogoutForm = form;
    logoutTrigger = event.submitter || form.querySelector('button[type="submit"]');
    logoutDialog.showModal();
    const confirmButton = logoutDialog.querySelector('[data-logout-confirm]');
    if (confirmButton) {
      confirmButton.focus();
    }
  }

  function handleLogoutClick(event) {
    if (!logoutDialog) {
      return;
    }
    if (event.target === logoutDialog) {
      closeLogoutDialog();
      return;
    }
    if (event.target.closest('[data-logout-cancel]')) {
      closeLogoutDialog();
      return;
    }
    if (event.target.closest('[data-logout-confirm]') && pendingLogoutForm) {
      logoutDialog.close();
      pendingLogoutForm.submit();
    }
  }

  function trapDialogFocus(dialog, event) {
    if (event.key !== 'Tab') {
      return;
    }
    const focusable = dialog.querySelectorAll('button:not([disabled])');
    if (focusable.length === 0) {
      return;
    }
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  function keepLogoutFocus(event) {
    if (!logoutDialog || !logoutDialog.open) {
      return;
    }
    trapDialogFocus(logoutDialog, event);
  }

  function handleLogoutCancel(event) {
    event.preventDefault();
    closeLogoutDialog();
  }

  if (logoutDialog) {
    logoutForms.forEach(function (form) {
      form.addEventListener('submit', openLogoutDialog);
    });
    logoutDialog.addEventListener('click', handleLogoutClick);
    logoutDialog.addEventListener('keydown', keepLogoutFocus);
    logoutDialog.addEventListener('cancel', handleLogoutCancel);
  }

  const leaveDialog = document.querySelector('[data-leave-dialog]');
  let pendingLeaveForm = null;
  let leaveTrigger = null;

  function restoreLeaveFocus() {
    const trigger = leaveTrigger;
    leaveTrigger = null;
    if (!trigger || !document.contains(trigger)) {
      return;
    }
    window.requestAnimationFrame(function () {
      trigger.focus();
    });
  }

  function closeLeaveDialog() {
    if (!leaveDialog || !leaveDialog.open) {
      return;
    }
    leaveDialog.close();
    pendingLeaveForm = null;
    restoreLeaveFocus();
  }

  function openLeaveDialog(event) {
    const form = event.target;
    if (!form.matches || !form.matches('[data-leave-form]')) {
      return;
    }
    if (!leaveDialog || leaveDialog.open || typeof leaveDialog.showModal !== 'function') {
      return;
    }
    event.preventDefault();
    pendingLeaveForm = form;
    leaveTrigger = event.submitter || form.querySelector('button[type="submit"]');
    leaveDialog.showModal();
    const confirmButton = leaveDialog.querySelector('[data-leave-confirm]');
    if (confirmButton) {
      confirmButton.focus();
    }
  }

  function handleLeaveClick(event) {
    if (!leaveDialog) {
      return;
    }
    if (event.target === leaveDialog) {
      closeLeaveDialog();
      return;
    }
    if (event.target.closest('[data-leave-cancel]')) {
      closeLeaveDialog();
      return;
    }
    if (event.target.closest('[data-leave-confirm]') && pendingLeaveForm) {
      leaveDialog.close();
      pendingLeaveForm.submit();
    }
  }

  function keepLeaveFocus(event) {
    if (!leaveDialog || !leaveDialog.open) {
      return;
    }
    trapDialogFocus(leaveDialog, event);
  }

  function handleLeaveCancel(event) {
    event.preventDefault();
    closeLeaveDialog();
  }

  if (leaveDialog) {
    document.addEventListener('submit', openLeaveDialog);
    leaveDialog.addEventListener('click', handleLeaveClick);
    leaveDialog.addEventListener('keydown', keepLeaveFocus);
    leaveDialog.addEventListener('cancel', handleLeaveCancel);
  }

  function initScrollReveal() {
    const targets = document.querySelectorAll('[data-reveal]');
    if (targets.length === 0) {
      return;
    }

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reducedMotion || typeof window.IntersectionObserver !== 'function') {
      targets.forEach(function (node) {
        node.classList.add('is-revealed');
      });
      return;
    }

    document.documentElement.classList.add('is-reveal-ready');
    const observer = new window.IntersectionObserver(
      function (entries) {
        entries.forEach(function (entry) {
          if (!entry.isIntersecting) {
            return;
          }
          entry.target.classList.add('is-revealed');
          observer.unobserve(entry.target);
        });
      },
      { threshold: 0.08, rootMargin: '0px 0px -32px 0px' }
    );

    const viewHeight = window.innerHeight || document.documentElement.clientHeight;
    targets.forEach(function (node) {
      const rect = node.getBoundingClientRect();
      if (rect.top < viewHeight * 0.92) {
        node.classList.add('is-revealed');
      } else {
        observer.observe(node);
      }
    });
  }

  function initResendCountdown() {
    const form = document.querySelector('[data-resend-wait]');
    if (!form) {
      return;
    }

    let remaining = Number(form.getAttribute('data-resend-wait'));
    if (!Number.isFinite(remaining) || remaining <= 0) {
      return;
    }

    const button = form.querySelector('[data-resend-button]');
    const clock = document.querySelector('[data-resend-clock]');
    const note = document.querySelector('[data-resend-note]');
    const deadline = Date.now() + remaining * 1000;

    function pad(value) {
      return value < 10 ? `0${value}` : String(value);
    }

    function tick() {
      remaining = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
      if (remaining <= 0) {
        if (button) {
          button.disabled = false;
        }
        if (note) {
          note.textContent = 'You can send a new code now.';
        }
        return;
      }
      if (clock) {
        clock.textContent = `${Math.floor(remaining / 60)}:${pad(remaining % 60)}`;
      }
      window.setTimeout(tick, 250);
    }

    if (button) {
      button.disabled = true;
    }
    tick();
  }

  document.addEventListener('click', dismissFlash);
  document.addEventListener('click', fillDemoAccount);
  document.addEventListener('click', handleMenuClose);
  document.addEventListener('click', closeMenuOnOutsideClick);
  document.addEventListener('keydown', closeMenuOnEscape);
  document.addEventListener('DOMContentLoaded', focusErrorSummary);
  document.addEventListener('DOMContentLoaded', initScrollReveal);
  document.addEventListener('DOMContentLoaded', initResendCountdown);
})();
