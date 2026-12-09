import { describe, it, expect, vi } from 'vitest';
import turnstileModule from '../../src/core/turnstile.js';

const {
  createTurnstile,
  verifyToken,
  readToken,
  turnstileErrorMessage,
  SITEVERIFY_URL,
  RESPONSE_FIELD,
  TURNSTILE_ERROR_MESSAGE,
  TURNSTILE_RETRY_MESSAGE,
  TURNSTILE_EXPIRED_MESSAGE,
} = turnstileModule;

function formResponse(data, { ok = true } = {}) {
  return {
    ok,
    json: async () => data,
  };
}

describe('turnstile verifier', () => {
  it('reads the token from the form body', () => {
    expect(readToken({ body: { [RESPONSE_FIELD]: ' token-value ' } })).toBe('token-value');
    expect(readToken({ body: {} })).toBe('');
    expect(readToken({})).toBe('');
    expect(readToken(null)).toBe('');
  });

  it('maps a missing token to a wait message', () => {
    expect(turnstileErrorMessage(['missing-input-response'])).toBe(TURNSTILE_RETRY_MESSAGE);
  });

  it('maps an already redeemed token to an expired message', () => {
    expect(turnstileErrorMessage(['timeout-or-duplicate'])).toBe(TURNSTILE_EXPIRED_MESSAGE);
  });

  it('falls back to the generic message for other error codes', () => {
    expect(turnstileErrorMessage(['invalid-input-response'])).toBe(TURNSTILE_ERROR_MESSAGE);
    expect(turnstileErrorMessage()).toBe(TURNSTILE_ERROR_MESSAGE);
  });

  it('rejects a missing token without calling siteverify', async () => {
    const fetchImpl = vi.fn();
    const result = await verifyToken({ secretKey: 'secret', token: '', fetchImpl });

    expect(result).toEqual({ success: false, errorCodes: ['missing-input-response'] });
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('posts the secret and token to siteverify and accepts a pass', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(formResponse({ success: true }));

    const result = await verifyToken({
      secretKey: 'secret',
      token: 'token-value',
      fetchImpl,
    });

    expect(result).toEqual({ success: true, errorCodes: [] });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    const [url, options] = fetchImpl.mock.calls[0];
    expect(url).toBe(SITEVERIFY_URL);
    expect(options.method).toBe('POST');
    expect(options.body.get('secret')).toBe('secret');
    expect(options.body.get('response')).toBe('token-value');
    expect(options.body.has('remoteip')).toBe(false);
  });

  it('never sends remoteip so a proxy chain cannot fail the check', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(formResponse({ success: true }));

    await verifyToken({
      secretKey: 'secret',
      token: 'token',
      remoteIp: '203.0.113.9',
      fetchImpl,
    });

    expect(fetchImpl.mock.calls[0][1].body.has('remoteip')).toBe(false);
  });

  it('returns the Cloudflare error codes on a failed check', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(
      formResponse({ success: false, 'error-codes': ['invalid-input-response'] }),
    );

    const result = await verifyToken({ secretKey: 'secret', token: 'token', fetchImpl });

    expect(result).toEqual({ success: false, errorCodes: ['invalid-input-response'] });
  });

  it('fails closed on a non-2xx siteverify response', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(formResponse({}, { ok: false }));

    const result = await verifyToken({ secretKey: 'secret', token: 'token', fetchImpl });

    expect(result).toEqual({ success: false, errorCodes: ['siteverify-http-error'] });
  });

  it('fails closed when siteverify cannot be reached or times out', async () => {
    const fetchImpl = vi.fn().mockRejectedValue(new Error('The operation was aborted'));

    const result = await verifyToken({ secretKey: 'secret', token: 'token', fetchImpl });

    expect(result).toEqual({ success: false, errorCodes: ['siteverify-unreachable'] });
  });

  it('passes every request through when disabled', async () => {
    const fetchImpl = vi.fn();
    const client = createTurnstile({ enabled: false, fetchImpl });

    await expect(client.verify({ body: {}, ip: '203.0.113.9' })).resolves.toEqual({
      success: true,
      errorCodes: [],
    });
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('verifies the request when enabled', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(formResponse({ success: true }));
    const client = createTurnstile({
      enabled: true,
      siteKey: 'site-key',
      secretKey: 'secret-key',
      fetchImpl,
    });

    const result = await client.verify({ body: { [RESPONSE_FIELD]: 'token' }, ip: '' });

    expect(result.success).toBe(true);
    expect(client.enabled).toBe(true);
    expect(client.siteKey).toBe('site-key');
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });
});
