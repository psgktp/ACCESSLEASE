import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { apiRequest, configureApiAuth, ApiError } from '../src/services/apiClient.js';
import { readProtectedResource, updateAppConfig } from '../src/services/protectedResourceService.js';
import { computeRemainingSeconds, formatCountdown } from '../src/utils/formatters.js';
import { getDeniedTestConfig } from '../src/utils/workspaceHelpers.js';

describe('Frontend Core Utilities & API Client (Phase 4)', () => {
  it('computes and formats lease countdowns accurately from server timestamps', () => {
    const now = Date.parse('2026-12-13T12:00:00.000Z');
    const in15Min = '2026-12-13T12:15:05.000Z';
    const expired = '2026-12-13T11:59:00.000Z';

    assert.equal(computeRemainingSeconds(in15Min, now), 905);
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

  it('selects safe denial-test mode and prevents accidental UPDATE when lease permits UPDATE', () => {
    // Active lease with UPDATE must return null (disabled)
    assert.equal(
      getDeniedTestConfig({
        isActive: true,
        hasUpdate: true,
        resourceKey: 'app-config',
        isSupportedResource: true,
      }),
      null,
    );

    // Exhausted/inactive READ-only lease must test READ against its own resource (not app-config PATCH)
    const inactiveOps = getDeniedTestConfig({
      isActive: false,
      hasUpdate: false,
      resourceKey: 'operational-reports',
      isSupportedResource: true,
    });
    assert.equal(inactiveOps.mode, 'read');
    assert.equal(inactiveOps.targetResourceKey, 'operational-reports');

    // Active READ-only app-config lease tests UPDATE denial
    const activeReadOnly = getDeniedTestConfig({
      isActive: true,
      hasUpdate: false,
      resourceKey: 'app-config',
      isSupportedResource: true,
    });
    assert.equal(activeReadOnly.mode, 'update');
    assert.equal(activeReadOnly.targetResourceKey, 'app-config');
  });
});
