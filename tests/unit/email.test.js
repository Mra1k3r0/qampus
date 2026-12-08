import { describe, it, expect } from 'vitest';
import emailModule from '../../src/core/email.js';

const {
  CSPC_EMAIL_MESSAGE,
  EMAIL_CHARACTER_MESSAGE,
  canonicalizeEmail,
  emailSchema,
  isAllowedLocalPart,
  isCampusEmail,
} = emailModule;

function firstMessage(value) {
  const result = emailSchema.safeParse(value);
  return result.success ? null : result.error.issues[0].message;
}

describe('campus email policy', () => {
  it('lowercases and trims the whole address', () => {
    expect(canonicalizeEmail('  Juan.DelaCruz@MY.CSPC.EDU.PH  '))
      .toBe('juan.delacruz@my.cspc.edu.ph');
  });

  it('keeps dots because Google Workspace custom domains treat them as significant', () => {
    expect(canonicalizeEmail('juan.delacruz@my.cspc.edu.ph'))
      .toBe('juan.delacruz@my.cspc.edu.ph');
    expect(canonicalizeEmail('juandelacruz@my.cspc.edu.ph'))
      .toBe('juandelacruz@my.cspc.edu.ph');
  });

  it('cuts a plus tag for legacy rows but keeps the dots', () => {
    expect(canonicalizeEmail('juan.delacruz+kjf34@my.cspc.edu.ph'))
      .toBe('juan.delacruz@my.cspc.edu.ph');
  });

  it('accepts only the exact campus domain', () => {
    expect(isCampusEmail('juan@my.cspc.edu.ph')).toBe(true);
    expect(isCampusEmail('Juan@MY.CSPC.EDU.PH')).toBe(true);
    expect(isCampusEmail('juan@gmail.com')).toBe(false);
    expect(isCampusEmail('juan@evil-my.cspc.edu.ph')).toBe(false);
    expect(isCampusEmail('juan@my.cspc.edu.ph.evil.com')).toBe(false);
  });

  it('allows letters, numbers, and single dots in the local part', () => {
    expect(isAllowedLocalPart('juan@my.cspc.edu.ph')).toBe(true);
    expect(isAllowedLocalPart('juandelacruz2@my.cspc.edu.ph')).toBe(true);
    expect(isAllowedLocalPart('juan.delacruz@my.cspc.edu.ph')).toBe(true);
    expect(isAllowedLocalPart('juan.dela.cruz@my.cspc.edu.ph')).toBe(true);
  });

  it('rejects plus, underscore, hyphen, edge dots, and repeated dots', () => {
    expect(isAllowedLocalPart('juan+tag@my.cspc.edu.ph')).toBe(false);
    expect(isAllowedLocalPart('juan_tag@my.cspc.edu.ph')).toBe(false);
    expect(isAllowedLocalPart('juan-tag@my.cspc.edu.ph')).toBe(false);
    expect(isAllowedLocalPart('juan..delacruz@my.cspc.edu.ph')).toBe(false);
    expect(isAllowedLocalPart('.juan@my.cspc.edu.ph')).toBe(false);
    expect(isAllowedLocalPart('juan.@my.cspc.edu.ph')).toBe(false);
    expect(isAllowedLocalPart('juan tag@my.cspc.edu.ph')).toBe(false);
  });

  it('normalizes a valid dotted address and rejects a non-campus domain', () => {
    const accepted = emailSchema.safeParse('Juan.DelaCruz@MY.CSPC.EDU.PH');
    expect(accepted.success).toBe(true);
    expect(accepted.data).toBe('juan.delacruz@my.cspc.edu.ph');

    expect(firstMessage('juan@gmail.com')).toBe(CSPC_EMAIL_MESSAGE);
    expect(firstMessage('juan@my.cspc.edu.ph.evil.com')).toBe(CSPC_EMAIL_MESSAGE);
    expect(firstMessage('juan@evil-my.cspc.edu.ph')).toBe(CSPC_EMAIL_MESSAGE);
  });

  it('returns the special-symbol message for plus, underscore, hyphen, and bad dots', () => {
    expect(firstMessage('juan+tag@my.cspc.edu.ph')).toBe(EMAIL_CHARACTER_MESSAGE);
    expect(firstMessage('juan_tag@my.cspc.edu.ph')).toBe(EMAIL_CHARACTER_MESSAGE);
    expect(firstMessage('juan-tag@my.cspc.edu.ph')).toBe(EMAIL_CHARACTER_MESSAGE);
    expect(firstMessage('juan..delacruz@my.cspc.edu.ph')).toBe(EMAIL_CHARACTER_MESSAGE);
  });
});
