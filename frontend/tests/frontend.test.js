import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { apiRequest, configureApiAuth, ApiError } from '../src/services/apiClient.js';
import { checkProtectedDenial, readProtectedResource, updateAppConfig } from '../src/services/protectedResourceService.js';
import { computeRemainingSeconds, formatCountdown } from '../src/utils/formatters.js';
import { getDeniedTestConfig } from '../src/utils/workspaceHelpers.js';

describe('Frontend Core Utilities & API Client (Phase 4)', () => {
  it('computes and formats lease countdowns accurately from server timestamps', () => {
    const now = Date.parse('2026-12-13T12:00:00.000Z');
    const in15Min = '2026-12-13T12:15:05.000Z';
    const expired = '2026-12-13T11:59:00.000Z';

    assert.equal(computeRemainingSeconds(in15Min, now), 905);
    assert.equal(computeRemainingSeconds(new Date(now + 1).toISOString(), now), 1);
    assert.equal(computeRemainingSeconds(new Date(now).toISOString(), now), 0);
    assert.equal(formatCountdown(905), '15:05');
    assert.equal(formatCountdown(3661), '01:01:01');
    assert.equal(computeRemainingSeconds(expired, now), 0);
    assert.equal(formatCountdown(0), '00:00');
  });

  it('attaches Authorization Bearer header from in-memory provider and handles 401 expiry', async () => {
    let unauthorizedCode = null;
    configureApiAuth({
      getToken: () => 'in-memory-jwt-token',
      onUnauthorized: (code) => {
        unauthorizedCode = code;
      },
    });

    const originalFetch = globalThis.fetch;
    try {
      let capturedHeaders = null;
      globalThis.fetch = async (_url, opts) => {
        capturedHeaders = opts.headers;
        return new Response(
          JSON.stringify({
            success: false,
            error: { code: 'TOKEN_EXPIRED', message: 'Token expired' },
          }),
          { status: 401, headers: { 'Content-Type': 'application/json' } },
        );
      };

      await assert.rejects(
        apiRequest('/auth/me'),
        (err) => err instanceof ApiError && err.status === 401 && err.code === 'TOKEN_EXPIRED',
      );
      assert.equal(capturedHeaders.Authorization, 'Bearer in-memory-jwt-token');
      assert.equal(unauthorizedCode, 'TOKEN_EXPIRED');
    } finally {
      globalThis.fetch = originalFetch;
      configureApiAuth({ getToken: null, onUnauthorized: null });
    }
  });

  it('sends x-lease-id on protected resource calls and never retries automatically', async () => {
    configureApiAuth({ getToken: () => 'dev-jwt' });
    const originalFetch = globalThis.fetch;
    let fetchCount = 0;

    try {
      globalThis.fetch = async (url, opts) => {
        fetchCount += 1;
        assert.equal(opts.headers['x-lease-id'], 'lease-123');
        assert.equal(opts.headers.Authorization, 'Bearer dev-jwt');
        if (opts.method === 'PATCH') {
          assert.equal(url.endsWith('/protected/app-config'), true);
          return new Response(
            JSON.stringify({
              success: false,
              error: { code: 'PERMISSION_DENIED', message: 'Missing UPDATE' },
            }),
            { status: 403, headers: { 'Content-Type': 'application/json' } },
          );
        }
        return new Response(
          JSON.stringify({
            success: true,
            message: 'OK',
            data: { records: [], lease: { id: 'lease-123', remainingUsage: 4 } },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      };

      const readRes = await readProtectedResource('system-logs', 'lease-123');
      assert.equal(readRes.data.lease.remainingUsage, 4);
      assert.equal(fetchCount, 1);

      await assert.rejects(
        updateAppConfig('lease-123', { recordKey: 'runtime-settings', payload: { logLevel: 'WARN' } }),
        (err) => err.status === 403 && err.code === 'PERMISSION_DENIED',
      );
      assert.equal(fetchCount, 2);
    } finally {
      globalThis.fetch = originalFetch;
      configureApiAuth({ getToken: null, onUnauthorized: null });
    }
  });

  it('only offers terminal denial checks for the selected supported resource', () => {
    for (const effectiveState of ['ACTIVE', 'UNAVAILABLE', 'SCHEDULED']) {
      assert.equal(getDeniedTestConfig({ effectiveState, resourceKey: 'app-config' }), null);
    }
    for (const effectiveState of ['EXPIRED', 'EXHAUSTED', 'REVOKED']) {
      const check = getDeniedTestConfig({ effectiveState, resourceKey: 'operational-reports' });
      assert.equal(check.targetResourceKey, 'operational-reports');
      assert.equal(getDeniedTestConfig({ effectiveState, resourceKey: 'metadata-only' }), null);
    }
  });

  it('sends denial checks only to the read-only diagnostic and never retries', async (t) => {
    const spy = t.mock.method(globalThis, 'fetch', async (url, options) => {
      assert.ok(url.endsWith('/protected/app-config/denial-check'));
      assert.equal(options.method, 'GET');
      assert.equal(options.headers['x-lease-id'], 'lease-id');
      assert.equal(options.body, undefined);
      return new Response(JSON.stringify({ error: { code: 'LEASE_NOT_TERMINAL' } }), { status: 409 });
    });
    await assert.rejects(checkProtectedDenial('app-config', 'lease-id'), { code: 'LEASE_NOT_TERMINAL' });
    assert.throws(() => checkProtectedDenial('unknown', 'lease-id'), TypeError);
    assert.equal(spy.mock.callCount(), 1);
  });

  it('ignores a late 401 from an earlier session', async (t) => {
    let token = 'previous-session';
    let finish;
    const onUnauthorized = t.mock.fn();
    configureApiAuth({ getToken: () => token, onUnauthorized });
    t.mock.method(globalThis, 'fetch', () => new Promise((resolve) => { finish = resolve; }));
    try {
      const pending = apiRequest('/auth/me');
      token = 'new-session';
      finish(new Response(JSON.stringify({ error: { code: 'TOKEN_EXPIRED' } }), { status: 401 }));
      await assert.rejects(pending, { code: 'TOKEN_EXPIRED' });
      assert.equal(onUnauthorized.mock.callCount(), 0);
    } finally {
      configureApiAuth({});
    }
  });

  it('surfaces an offline backend without retry or clearing the current session', async (t) => {
    const onUnauthorized = t.mock.fn();
    configureApiAuth({ getToken: () => 'active-session', onUnauthorized });
    const offline = t.mock.method(globalThis, 'fetch', async () => { throw new TypeError('Offline'); });
    try {
      await assert.rejects(apiRequest('/auth/me'), { code: 'NETWORK_ERROR' });
      assert.equal(offline.mock.callCount(), 1);
      assert.equal(onUnauthorized.mock.callCount(), 0);
    } finally {
      configureApiAuth({});
    }
  });
});
