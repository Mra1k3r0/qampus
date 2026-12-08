import { describe, it, expect } from 'vitest';
import privacy from '../../src/core/privacy.js';

const { maskFullName } = privacy;

describe('maskFullName', () => {
  it('keeps only the first letter of each name part', () => {
    expect(maskFullName('Steve Jobs')).toBe('S... J...');
  });

  it('collapses extra whitespace and keeps the part count', () => {
    expect(maskFullName('  maria   clara santos ')).toBe('M... C... S...');
  });

  it('handles a single name', () => {
    expect(maskFullName('Pedro')).toBe('P...');
  });

  it('returns an empty string for a missing name', () => {
    expect(maskFullName('')).toBe('');
    expect(maskFullName(null)).toBe('');
    expect(maskFullName(undefined)).toBe('');
  });
});
