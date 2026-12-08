(function () {
  'use strict';

  const CLIENT_ERROR_ID = 'password-client-error';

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

  const form = document.querySelector('form[action="/register"]');
  if (!form) {
    return;
  }

  const input = form.querySelector('#password');
  const error = form.querySelector('#password-client-error');
  if (!input || !error) {
    return;
  }

  function isPasswordValid(value) {
    return value.length >= 8 && /[A-Za-z]/.test(value) && /[0-9]/.test(value);
  }

  function describedByIds() {
    return (input.getAttribute('aria-describedby') || '').split(/\s+/).filter(Boolean);
  }

  function showClientError() {
    error.hidden = false;
    input.setAttribute('aria-invalid', 'true');

    const ids = describedByIds();
    if (!ids.includes(CLIENT_ERROR_ID)) {
      ids.push(CLIENT_ERROR_ID);
      input.setAttribute('aria-describedby', ids.join(' '));
    }
  }

  function clearClientError() {
    error.hidden = true;
    input.removeAttribute('aria-invalid');

    const ids = describedByIds().filter((id) => id !== CLIENT_ERROR_ID);
    if (ids.length > 0) {
      input.setAttribute('aria-describedby', ids.join(' '));
      return;
    }
    input.removeAttribute('aria-describedby');
  }

  form.addEventListener('submit', (event) => {
    const invalidFields = Array.from(form.querySelectorAll(':invalid'));
    const isPasswordOnlyInvalid = invalidFields.length === 1 && invalidFields[0] === input;

    if (isPasswordValid(input.value) || !isPasswordOnlyInvalid) {
      clearClientError();
      return;
    }

    event.preventDefault();
    showClientError();
    input.focus();
  });

  input.addEventListener('input', () => {
    if (isPasswordValid(input.value)) {
      clearClientError();
    }
  });
})();
