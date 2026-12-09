const SITEVERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';
const RESPONSE_FIELD = 'cf-turnstile-response';
const DEFAULT_TIMEOUT_MS = 5000;
const TURNSTILE_ERROR_MESSAGE = 'We could not verify this request. Refresh the page and try again.';

function readToken(req) {
  const body = req && req.body;
  return body && typeof body[RESPONSE_FIELD] === 'string' ? body[RESPONSE_FIELD].trim() : '';
}

async function verifyToken({
  secretKey,
  token,
  fetchImpl = fetch,
  timeoutMs = DEFAULT_TIMEOUT_MS,
}) {
  if (!token) {
    return { success: false, errorCodes: ['missing-input-response'] };
  }

  // Turnstile fails the check when remoteip does not match the address that
  // solved the challenge. Behind a tunnel or proxy the app can see a different
  // address, so leave the optional field out and rely on the token itself.
  const body = new URLSearchParams({ secret: secretKey, response: token });

  try {
    const response = await fetchImpl(SITEVERIFY_URL, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body,
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!response.ok) {
      return { success: false, errorCodes: ['siteverify-http-error'] };
    }
    const data = await response.json();
    return {
      success: data.success === true,
      errorCodes: Array.isArray(data['error-codes']) ? data['error-codes'] : [],
    };
  } catch {
    return { success: false, errorCodes: ['siteverify-unreachable'] };
  }
}

function createTurnstile({
  enabled = false,
  siteKey = '',
  secretKey = '',
  fetchImpl = fetch,
  timeoutMs = DEFAULT_TIMEOUT_MS,
} = {}) {
  const isEnabled = Boolean(enabled);

  return {
    enabled: isEnabled,
    siteKey,
    verify(req) {
      if (!isEnabled) {
        return Promise.resolve({ success: true, errorCodes: [] });
      }
      return verifyToken({
        secretKey,
        token: readToken(req),
        fetchImpl,
        timeoutMs,
      });
    },
  };
}

module.exports = {
  createTurnstile,
  verifyToken,
  readToken,
  SITEVERIFY_URL,
  RESPONSE_FIELD,
  TURNSTILE_ERROR_MESSAGE,
};
