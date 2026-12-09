(function () {
  'use strict';

  const PASSWORD_CLIENT_ERROR_ID = 'password-client-error';
  const EMAIL_CLIENT_ERROR_ID = 'email-client-error';
  const CAMPUS_EMAIL_PATTERN = /^[a-z0-9]+(?:\.[a-z0-9]+)*@my\.cspc\.edu\.ph$/i;
  const CSPC_EMAIL_MESSAGE = 'Use your CSPC email ending in @my.cspc.edu.ph.';
  const EMAIL_CHARACTER_MESSAGE = 'Special symbols are not allowed. Use only letters, numbers, and dots.';
  const TURNSTILE_ERROR_MESSAGE = 'The verification check could not load. Refresh the page or try another browser.';
  const TURNSTILE_READY_MESSAGE = 'Checking your browser. One moment.';
  const TURNSTILE_EXPIRED_MESSAGE = 'The verification expired. Submit again to retry.';

  function fieldLabel(input) {
    const label = input.labels && input.labels[0];
    return label ? label.textContent.trim().toLowerCase() : 'password';
  }

  function setupPasswordToggle(button) {
    const targetId = button.getAttribute('data-password-toggle');
    const input = targetId ? document.getElementById(targetId) : null;
    if (!input || input.type !== 'password') {
      return;
    }

    const label = fieldLabel(input);
    const showLabel = 'Show ' + label;
    const hideLabel = 'Hide ' + label;
    const showIcon = button.querySelector('[data-password-icon="show"]');
    const hideIcon = button.querySelector('[data-password-icon="hide"]');

    function render(isVisible) {
      input.type = isVisible ? 'text' : 'password';
      button.setAttribute('aria-pressed', isVisible ? 'true' : 'false');
      button.setAttribute('aria-label', isVisible ? hideLabel : showLabel);
      if (showIcon) {
        showIcon.hidden = isVisible;
      }
      if (hideIcon) {
        hideIcon.hidden = !isVisible;
      }
    }

    button.hidden = false;
    render(false);

    button.addEventListener('click', function () {
      render(input.type === 'password');
    });
  }

  document.querySelectorAll('[data-password-toggle]').forEach(setupPasswordToggle);

  const CODE_LENGTH = 8;
  const MIN_PASSWORD_LENGTH = 8;

  function setupCodeField(wrapper) {
    const input = wrapper.querySelector('input[name="code"]');
    if (!input || wrapper.querySelector('.code-field__box')) {
      return;
    }

    const boxes = [];
    const fragment = document.createDocumentFragment();

    for (let index = 0; index < CODE_LENGTH; index += 1) {
      const box = document.createElement('span');
      box.className = 'code-field__box';
      box.setAttribute('aria-hidden', 'true');
      fragment.appendChild(box);
      boxes.push(box);
    }

    wrapper.insertBefore(fragment, input);
    wrapper.classList.add('is-enhanced');

    function caretIndex() {
      return typeof input.selectionStart === 'number' ? input.selectionStart : input.value.length;
    }

    function sync() {
      const value = input.value;
      const caret = caretIndex();
      const isFocused = document.activeElement === input;
      const activeIndex = isFocused ? Math.min(caret, boxes.length - 1) : -1;

      boxes.forEach(function (box, index) {
        const digit = value.charAt(index);
        box.textContent = digit;
        box.classList.toggle('is-filled', digit !== '');
        box.classList.toggle('is-empty', digit === '');
        box.classList.toggle('is-active', index === activeIndex);
      });
    }

    function indexFromPoint(clientX) {
      for (let index = 0; index < boxes.length; index += 1) {
        if (clientX < boxes[index].getBoundingClientRect().right) {
          return index;
        }
      }
      return boxes.length;
    }

    wrapper.addEventListener('click', function (event) {
      const position = Math.min(indexFromPoint(event.clientX), input.value.length);
      input.focus();
      input.setSelectionRange(position, position);
      sync();
    });

    input.addEventListener('input', sync);
    input.addEventListener('keyup', sync);
    input.addEventListener('focus', sync);
    input.addEventListener('blur', sync);
    input.addEventListener('select', sync);

    document.addEventListener('selectionchange', function () {
      if (document.activeElement === input) {
        sync();
      }
    });

    sync();
  }

  document.querySelectorAll('[data-code-field]').forEach(setupCodeField);

  function describedByIds(input) {
    return (input.getAttribute('aria-describedby') || '').split(/\s+/).filter(Boolean);
  }

  function showFieldError(input, error, errorId, message) {
    const messageNode = error.querySelector('[data-error-message]');
    if (messageNode && message) {
      messageNode.textContent = message;
    }
    error.hidden = false;
    input.setAttribute('aria-invalid', 'true');

    const ids = describedByIds(input);
    if (!ids.includes(errorId)) {
      ids.push(errorId);
      input.setAttribute('aria-describedby', ids.join(' '));
    }
  }

  function clearFieldError(input, error, errorId) {
    error.hidden = true;
    input.removeAttribute('aria-invalid');

    const ids = describedByIds(input).filter(function (id) { return id !== errorId; });
    if (ids.length > 0) {
      input.setAttribute('aria-describedby', ids.join(' '));
      return;
    }
    input.removeAttribute('aria-describedby');
  }

  function emailMessage(value) {
    const normalized = value.trim().toLowerCase();
    const parts = normalized.split('@');

    if (parts.length !== 2 || parts[1] !== 'my.cspc.edu.ph') {
      return CSPC_EMAIL_MESSAGE;
    }

    if (!CAMPUS_EMAIL_PATTERN.test(normalized)) {
      return EMAIL_CHARACTER_MESSAGE;
    }

    return '';
  }

  function setupEmailValidation(form) {
    const input = form.querySelector('#email');
    const error = form.querySelector('#email-client-error');
    if (!input || !error) {
      return;
    }

    function validate() {
      if (input.value.trim() === '') {
        clearFieldError(input, error, EMAIL_CLIENT_ERROR_ID);
        return true;
      }

      const message = emailMessage(input.value);
      if (message) {
        showFieldError(input, error, EMAIL_CLIENT_ERROR_ID, message);
        return false;
      }

      clearFieldError(input, error, EMAIL_CLIENT_ERROR_ID);
      return true;
    }

    form.addEventListener('submit', function (event) {
      if (validate()) {
        return;
      }
      event.preventDefault();
      input.focus();
    });

    input.addEventListener('input', function () {
      if (!error.hidden) {
        validate();
      }
    });
  }

  document
    .querySelectorAll('form[action="/login"], form[action="/register"], form[action="/forgot-password"], form[action="/reset-password"]')
    .forEach(setupEmailValidation);

  function setupPasswordValidation(form) {
    const input = form.querySelector('#password');
    const error = form.querySelector('#password-client-error');
    if (!input || !error) {
      return;
    }

    function isPasswordValid(value) {
      return value.length >= MIN_PASSWORD_LENGTH && /[A-Za-z]/.test(value) && /[0-9]/.test(value);
    }

    form.addEventListener('submit', function (event) {
      const invalidFields = Array.from(form.querySelectorAll(':invalid'));
      const isPasswordOnlyInvalid = invalidFields.length === 1 && invalidFields[0] === input;

      if (isPasswordValid(input.value) || !isPasswordOnlyInvalid) {
        clearFieldError(input, error, PASSWORD_CLIENT_ERROR_ID);
        return;
      }

      event.preventDefault();
      showFieldError(input, error, PASSWORD_CLIENT_ERROR_ID);
      input.focus();
    });

    input.addEventListener('input', function () {
      if (isPasswordValid(input.value)) {
        clearFieldError(input, error, PASSWORD_CLIENT_ERROR_ID);
      }
    });
  }

  const registerForm = document.querySelector('form[action="/register"]');
  if (registerForm) {
    setupPasswordValidation(registerForm);
  }

  function formIsValid(form) {
    if (!form.checkValidity()) {
      return false;
    }

    const email = form.querySelector('#email');
    if (email && email.value.trim() !== '' && emailMessage(email.value)) {
      return false;
    }

    const password = form.querySelector('#password');
    if (!password) {
      return true;
    }

    const confirm = form.querySelector('#confirmPassword');
    if (confirm) {
      return password.value.length >= MIN_PASSWORD_LENGTH
        && /[A-Za-z]/.test(password.value)
        && /[0-9]/.test(password.value)
        && confirm.value === password.value;
    }

    return password.value.length > 0;
  }

  function turnstileToken(form) {
    const input = form.querySelector('input[name="cf-turnstile-response"]');
    return input ? input.value : '';
  }

  function challengeReady(form) {
    const email = form.querySelector('#email');
    const password = form.querySelector('#password');
    if (!email || !password || password.value.length < MIN_PASSWORD_LENGTH) {
      return false;
    }

    const value = email.value.trim();
    return value !== '' && !emailMessage(value);
  }

  function setupTurnstile() {
    const widget = document.querySelector('.cf-turnstile');
    if (!widget) {
      return;
    }

    const form = widget.closest('form');
    if (!form) {
      return;
    }

    const submit = form.querySelector('button[type="submit"]');
    let widgetId = null;
    let isRequested = false;
    let attempted = false;
    let blocked = false;
    let pendingSubmit = false;

    widget.hidden = true;

    function setSubmitDisabled(disabled) {
      if (submit) {
        submit.disabled = disabled;
      }
    }

    function statusNote() {
      let note = form.querySelector('[data-turnstile-status]');
      if (note) {
        return note;
      }

      note = document.createElement('p');
      note.className = 'field__hint';
      note.setAttribute('data-turnstile-status', '');
      note.setAttribute('role', 'status');
      note.setAttribute('aria-live', 'polite');
      note.hidden = true;
      widget.insertAdjacentElement('afterend', note);
      return note;
    }

    function setStatus(message) {
      const note = statusNote();
      note.textContent = message || '';
      note.hidden = !message;
    }

    function clearError() {
      const note = form.querySelector('[data-turnstile-error]');
      if (note) {
        note.remove();
      }
    }

    function showError(code) {
      let note = form.querySelector('[data-turnstile-error]');
      if (!note) {
        note = document.createElement('p');
        note.className = 'field__error';
        note.setAttribute('data-turnstile-error', '');
        note.setAttribute('role', 'alert');
        widget.insertAdjacentElement('afterend', note);
      }

      note.textContent = TURNSTILE_ERROR_MESSAGE;
      if (code) {
        note.setAttribute('data-turnstile-code', String(code));
      }
    }

    function renderWidget() {
      widget.hidden = false;
      if (widgetId) {
        return widgetId;
      }

      try {
        widgetId = window.turnstile.render(widget, {
          sitekey: widget.getAttribute('data-sitekey'),
          appearance: widget.getAttribute('data-appearance') || 'always',
          size: widget.getAttribute('data-size') || 'flexible',
          theme: widget.getAttribute('data-theme') || 'auto',
          execution: 'execute',
          callback: onReady,
          'error-callback': onError,
          'expired-callback': onExpired,
          'timeout-callback': onExpired,
        });
      } catch {
        widgetId = null;
      }
      return widgetId;
    }

    function requestChallenge() {
      if (isRequested || !window.turnstile || turnstileToken(form)) {
        return;
      }

      const id = renderWidget();
      if (!id) {
        showError('render');
        return;
      }

      if (attempted) {
        window.turnstile.reset(id);
      }

      attempted = true;
      blocked = false;
      isRequested = true;
      setSubmitDisabled(true);
      setStatus(TURNSTILE_READY_MESSAGE);
      clearError();
      window.turnstile.execute(id);
    }

    function sync() {
      if (blocked || isRequested || turnstileToken(form) || !challengeReady(form)) {
        return;
      }

      requestChallenge();
    }

    function onReady() {
      isRequested = false;
      clearError();
      setStatus('');
      setSubmitDisabled(false);

      if (!pendingSubmit) {
        return;
      }

      pendingSubmit = false;
      if (turnstileToken(form)) {
        form.requestSubmit(submit || undefined);
      }
    }

    function onError(code) {
      isRequested = false;
      blocked = true;
      pendingSubmit = false;
      setSubmitDisabled(false);
      setStatus('');
      showError(code);
    }

    function onExpired() {
      isRequested = false;
      pendingSubmit = false;
      setSubmitDisabled(false);
      setStatus(TURNSTILE_EXPIRED_MESSAGE);
    }

    function onSubmit(event) {
      if (!formIsValid(form)) {
        return;
      }

      if (turnstileToken(form)) {
        setSubmitDisabled(true);
        return;
      }

      event.preventDefault();
      pendingSubmit = true;
      requestChallenge();
    }

    form.addEventListener('input', sync);
    form.addEventListener('change', sync);
    form.addEventListener('submit', onSubmit);

    function start() {
      sync();
    }

    if (window.turnstile) {
      start();
      return;
    }

    let attempts = 0;
    const timer = window.setInterval(function () {
      if (window.turnstile) {
        window.clearInterval(timer);
        start();
        return;
      }

      attempts += 1;
      if (attempts >= 100) {
        window.clearInterval(timer);
        showError('script');
      }
    }, 100);
  }

  setupTurnstile();
})();
