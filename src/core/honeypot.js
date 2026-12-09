const HONEYPOT_FIELD = 'companyWebsite';

function isHoneypotFilled(body) {
  if (!body || typeof body !== 'object') {
    return false;
  }

  const value = body[HONEYPOT_FIELD];
  if (Array.isArray(value)) {
    return value.some((entry) => typeof entry === 'string' && entry.trim() !== '');
  }

  return typeof value === 'string' && value.trim() !== '';
}

module.exports = {
  HONEYPOT_FIELD,
  isHoneypotFilled,
};
