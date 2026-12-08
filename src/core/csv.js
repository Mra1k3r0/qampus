const FORMULA_PREFIX = /^[=+\-@\t\r]/;
const NEEDS_QUOTES = /[",\r\n]/;
const LINE_END = '\r\n';

function escapeCell(value) {
  if (value === null || value === undefined) {
    return '';
  }

  let text = String(value);

  // A cell that opens with a formula marker would run in Excel, so defang it.
  if (FORMULA_PREFIX.test(text)) {
    text = `'${text}`;
  }

  if (NEEDS_QUOTES.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }

  return text;
}

function toCsv(rows) {
  return rows.map((row) => row.map(escapeCell).join(',')).join(LINE_END) + LINE_END;
}

module.exports = {
  toCsv,
  escapeCell,
};
