import { describe, it, expect, vi } from 'vitest';
import turnstileModule from '../../src/core/turnstile.js';

const {
  createTurnstile,
  verifyToken,
  readToken,
  normalizeIp,
  SITEVERIFY_URL,
  RESPONSE_FIELD,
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

  it('sends a public client IP but skips loopback addresses', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(formResponse({ success: true }));

    await verifyToken({ secretKey: 'secret', token: 'token', remoteIp: '203.0.113.9', fetchImpl });
    expect(fetchImpl.mock.calls[0][1].body.get('remoteip')).toBe('203.0.113.9');

    await verifyToken({
      secretKey: 'secret',
      token: 'token',
      remoteIp: '::ffff:203.0.113.10',
      fetchImpl,
    });
    expect(fetchImpl.mock.calls[1][1].body.get('remoteip')).toBe('203.0.113.10');

    await verifyToken({ secretKey: 'secret', token: 'token', remoteIp: '::1', fetchImpl });
    expect(fetchImpl.mock.calls[2][1].body.has('remoteip')).toBe(false);

    expect(normalizeIp('127.0.0.1')).toBe('');
    expect(normalizeIp(undefined)).toBe('');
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
