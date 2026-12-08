const { z } = require('zod');

const CAMPUS_DOMAIN = 'my.cspc.edu.ph';
const EMAIL_MAX_LENGTH = 160;
const LOCAL_PART_PATTERN = /^[a-z0-9]+(?:\.[a-z0-9]+)*$/;
const CSPC_EMAIL_MESSAGE = 'Use your CSPC email ending in @my.cspc.edu.ph.';
const EMAIL_CHARACTER_MESSAGE = 'Special symbols are not allowed. Use only letters, numbers, and dots.';

function normalizeEmail(value) {
  const text = value === null || value === undefined ? '' : value;
  return String(text).trim().toLowerCase();
}

function splitEmail(value) {
  const normalized = normalizeEmail(value);
  const at = normalized.lastIndexOf('@');

  if (at <= 0 || at === normalized.length - 1) {
    return null;
  }

  return {
    local: normalized.slice(0, at),
    domain: normalized.slice(at + 1),
  };
}

function canonicalizeEmail(value) {
  const parts = splitEmail(value);

  if (!parts) {
    return normalizeEmail(value);
  }

  const local = parts.local.split('+')[0];
  return `${local}@${parts.domain}`;
}

function isCampusEmail(value) {
  const parts = splitEmail(value);
  return Boolean(parts) && parts.domain === CAMPUS_DOMAIN;
}

function isAllowedLocalPart(value) {
  const parts = splitEmail(value);

  if (!parts || parts.local.includes('+')) {
    return false;
  }

  return LOCAL_PART_PATTERN.test(parts.local);
}

const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(3, 'Enter your email address.')
  .max(EMAIL_MAX_LENGTH, 'Email must be 160 characters or fewer.')
  .superRefine((value, ctx) => {
    if (!isCampusEmail(value)) {
      ctx.addIssue({ code: 'custom', message: CSPC_EMAIL_MESSAGE });
      return;
    }

    if (!isAllowedLocalPart(value)) {
      ctx.addIssue({ code: 'custom', message: EMAIL_CHARACTER_MESSAGE });
    }
  })
  .email('Enter a valid email address.');

module.exports = {
  CAMPUS_DOMAIN,
  CSPC_EMAIL_MESSAGE,
  EMAIL_CHARACTER_MESSAGE,
  canonicalizeEmail,
  emailSchema,
  isAllowedLocalPart,
  isCampusEmail,
  normalizeEmail,
  splitEmail,
};
