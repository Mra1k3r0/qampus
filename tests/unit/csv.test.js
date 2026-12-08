import { describe, it, expect } from 'vitest';
import csv from '../../src/core/csv.js';

const { toCsv, escapeCell } = csv;

describe('csv', () => {
  it('joins cells with commas and ends the row with CRLF', () => {
    expect(toCsv([['a', 'b'], ['c', 'd']])).toBe('a,b\r\nc,d\r\n');
  });

  it('quotes a cell that holds a comma, quote, or newline', () => {
    expect(escapeCell('Reyes, Alex')).toBe('"Reyes, Alex"');
    expect(escapeCell('say "hi"')).toBe('"say ""hi"""');
    expect(escapeCell('two\nlines')).toBe('"two\nlines"');
  });

  it('renders null and undefined as empty cells', () => {
    expect(escapeCell(null)).toBe('');
    expect(escapeCell(undefined)).toBe('');
  });

  it('defangs a cell that opens with a formula marker', () => {
    expect(escapeCell('=SUM(A1:A2)')).toBe("'=SUM(A1:A2)");
    expect(escapeCell('@import')).toBe("'@import");
    expect(escapeCell('-1')).toBe("'-1");
  });

  it('keeps a plain number readable', () => {
    expect(escapeCell(12)).toBe('12');
  });
});
