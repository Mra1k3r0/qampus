const path = require('node:path');
const ejs = require('ejs');
const config = require('../../config');
const { formatDateTime } = require('../time');

const DEFAULT_VIEWS_DIR = path.join(__dirname, '..', '..', '..', 'views', 'emails');
const DEFAULT_TTL_MINUTES = 10;

const TEMPLATES = Object.freeze({
  'verify-code': {
    preheader: (data) => `Your 8-digit code expires in ${data.ttlMinutes} minutes.`,
    text: (data) => [
      'Verify your email',
      '',
      'Enter this code to finish creating your Qampus account:',
      '',
      data.code,
      '',
      `This code expires in ${data.ttlMinutes} minutes, at ${data.expiresLabel}.`,
      '',
      'If you did not create a Qampus account, you can ignore this email.',
    ].join('\n'),
  },
  'reset-code': {
    preheader: (data) => `Use this code to reset your password. It expires in ${data.ttlMinutes} minutes.`,
    text: (data) => [
      'Reset your password',
      '',
      'Use this code to reset your Qampus password:',
      '',
      data.code,
      '',
      `This code expires in ${data.ttlMinutes} minutes, at ${data.expiresLabel}.`,
      '',
      'If you did not request a password reset, contact the office.',
    ].join('\n'),
  },
  'password-changed': {
    preheader: 'If this was not you, contact the office.',
    text: () => [
      'The password for your Qampus account was changed.',
      '',
      'If this was not you, contact the office.',
    ].join('\n'),
  },
  'account-exists': {
    preheader: 'Sign in or reset your password.',
    text: () => [
      'You already have a Qampus account.',
      '',
      'Sign in or reset your password. If this was not you, you can ignore this email.',
    ].join('\n'),
  },
});

function expiryLabel(expiresAt) {
  if (!expiresAt) {
    return '';
  }
  return `${formatDateTime(expiresAt)} PHT`;
}

function createRenderer({
  viewsDir = DEFAULT_VIEWS_DIR,
  publicBaseUrl = config.publicBaseUrl,
} = {}) {
  return async function render({ template, data = {} }) {
    const meta = TEMPLATES[template];
    if (!meta) {
      throw new Error(`Unknown email template: ${template}`);
    }

    const viewData = {
      ...data,
      expiresLabel: expiryLabel(data.expiresAt),
      ttlMinutes: data.ttlMinutes || DEFAULT_TTL_MINUTES,
    };
    const preheader = typeof meta.preheader === 'function'
      ? meta.preheader(viewData)
      : meta.preheader;
    const content = await ejs.renderFile(
      path.join(viewsDir, `${template}.ejs`),
      viewData,
      { cache: false },
    );
    const html = await ejs.renderFile(
      path.join(viewsDir, 'shell.ejs'),
      { preheader, content, publicBaseUrl },
      { cache: false },
    );

    return { html, text: meta.text(viewData) };
  };
}

module.exports = {
  createRenderer,
  TEMPLATE_NAMES: Object.freeze(Object.keys(TEMPLATES)),
};
