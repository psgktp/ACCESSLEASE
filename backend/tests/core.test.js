import { after, before, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import jwt from 'jsonwebtoken';
import { Types } from 'mongoose';
import request from 'supertest';
import { clearTestDb, connectTestDb, disconnectTestDb } from './helpers/testDb.js';
import app from '../src/app.js';
import config from '../src/config/env.js';
import AccessLease from '../src/models/AccessLease.js';
import AccessRequest from '../src/models/AccessRequest.js';
import AuditLog from '../src/models/AuditLog.js';
import Resource from '../src/models/Resource.js';
import ResourceContent from '../src/models/ResourceContent.js';
import User from '../src/models/User.js';
import { validTimeWindow } from '../src/services/leaseService.js';

const api = '/api/v1';
const dev = { name: 'Test Developer', email: 'dev@example.com', passwordHash: 'unused', role: 'DEVELOPER' };
const admin = { name: 'Test Administrator', email: 'admin@example.com', passwordHash: 'unused', role: 'ADMIN' };

function token(user, overrides = {}, expiresIn = '1h') {
  return jwt.sign({ sub: String(user._id), role: user.role, ...overrides }, config.jwtSecret, { expiresIn });
}

function apiRequest(method, path, user, data, leaseId) {
  let call = request(app)[method](api + path);
  if (user) call = call.set('Authorization', `Bearer ${typeof user === 'string' ? user : token(user)}`);
  if (leaseId) call = call.set('x-lease-id', String(leaseId));
  if (data !== undefined) call = call.send(data);
  return call;
}

function expectError(response, status, code) {
  assert.equal(response.status, status, JSON.stringify(response.body));
  assert.equal(response.body.success, false);
  if (code) assert.equal(response.body.error.code, code);
}

describe('Phase 3 authorization engine', () => {
  let owner;
  let other;
  let reviewer;
  let logs;
  let reports;
  let settings;

  before(() => connectTestDb('core'));
  after(() => disconnectTestDb());
  beforeEach(async () => {
    await clearTestDb();
    [owner, other, reviewer] = await User.create([dev, { ...dev, email: 'other@example.com' }, admin]);
    [logs, reports, settings] = await Resource.create([
      { key: 'system-logs', name: 'System Logs', allowedPermissions: ['READ'] },
      { key: 'operational-reports', name: 'Operational Reports', allowedPermissions: ['READ'] },
      { key: 'app-config', name: 'Application Configuration', allowedPermissions: ['READ', 'UPDATE'] },
    ].map((resource) => ({ description: 'Fictional tests', maxDurationMinutes: 30, maxUsageLimit: 10, ...resource })));
    await ResourceContent.create([
      { resourceId: logs._id, resourceKey: logs.key, recordKey: 'log', title: 'Test log', payload: { message: 'fictional' } },
      { resourceId: reports._id, resourceKey: reports.key, recordKey: 'report', title: 'Test report', payload: { uptime: 99 } },
      { resourceId: settings._id, resourceKey: settings.key, recordKey: 'runtime-settings', title: 'Runtime', payload: { maintenanceMode: false, logLevel: 'INFO' } },
    ]);
  });

  function submit(overrides = {}, user = owner) {
    return apiRequest('post', '/requests', user, {
      resourceId: String(logs._id), requestedPermissions: ['READ'], requestedDurationMinutes: 20,
      requestedMaxUsage: 5, reason: 'Need to inspect fictional records.', ...overrides,
    });
  }

  async function pending(overrides = {}, user = owner) {
    const response = await submit(overrides, user);
    assert.equal(response.status, 201, JSON.stringify(response.body));
    return response.body.data._id;
  }

  function approve(id, body = {}, user = reviewer) {
    return apiRequest('post', `/requests/${id}/approve`, user, body);
  }

  function reject(id, user = reviewer) {
    return apiRequest('post', `/requests/${id}/reject`, user, { reviewNote: 'Insufficient justification.' });
  }

  async function grant(overrides = {}) {
    return AccessLease.create({
      requestId: new Types.ObjectId(), userId: owner._id, resourceId: logs._id, grantedBy: reviewer._id,
      permissions: ['READ'], startsAt: new Date(Date.now() - 60_000), expiresAt: new Date(Date.now() + 60_000),
      maxUsage: 5, ...overrides,
    });
  }

  function read(lease, user = owner, key = 'system-logs') {
    return apiRequest('get', `/protected/${key}`, user, undefined, lease?._id);
  }

  it('creates, lists, scopes, and cancels requests using validated inputs', async () => {
    const id = await pending();
    const otherId = await pending({}, other);
    assert.equal((await apiRequest('get', `/requests/${id}`, owner)).body.data.status, 'PENDING');
    expectError(await apiRequest('get', `/requests/${otherId}`, owner), 404, 'NOT_FOUND');
    const list = await apiRequest('get', '/requests?status=PENDING&limit=1', owner);
    assert.deepEqual(list.body.meta, { page: 1, limit: 1, total: 1 });
    assert.equal(list.body.data[0]._id, id);
    const adminList = await apiRequest('get', `/requests?status=PENDING&userId=${other._id}`, reviewer);
    assert.deepEqual(adminList.body.data.map((row) => row._id), [otherId]);
    expectError(await apiRequest('get', '/requests?status[$ne]=PENDING', owner), 400);
    expectError(await apiRequest('get', '/requests?limit=1&limit=2', owner), 400);
    expectError(await apiRequest('patch', `/requests/${otherId}/cancel`, owner), 404);
    const cancelled = await apiRequest('patch', `/requests/${id}/cancel`, owner);
    assert.equal(cancelled.status, 200);
    assert.equal(cancelled.body.data.status, 'CANCELLED');
    expectError(await apiRequest('patch', `/requests/${id}/cancel`, owner), 409);
    expectError(await approve(id), 409);
  });

  it('rejects invalid identifiers, reasons, permissions, primitive types, and resource caps', async () => {
    for (const input of [
      { resourceId: 'not-an-id' }, { requestedPermissions: ['WRITE'] }, { requestedPermissions: ['UPDATE'] },
      { requestedPermissions: ['READ', 'READ'] }, { requestedDurationMinutes: 0 },
      { requestedDurationMinutes: '20' }, { requestedDurationMinutes: 31 },
      { requestedMaxUsage: 2.5 }, { requestedMaxUsage: 11 }, { reason: 'short' },
      { requestedMaxUsage: { $gt: 1 } }, { userId: String(other._id) }, { status: 'APPROVED' },
    ]) expectError(await submit(input), 400);
    expectError(await submit({ resourceId: String(new Types.ObjectId()) }), 404);
    await Resource.updateOne({ _id: logs._id }, { isActive: false });
    expectError(await submit(), 404);
    assert.equal(await AccessRequest.countDocuments(), 0);
  });

  it('guards review routes, rejects self-approval, and enforces request and current policy limits', async () => {
    const id = await pending();
    expectError(await approve(id, {}, owner), 403);
    expectError(await reject(id, owner), 403);
    expectError(await approve(await pending({}, reviewer)), 403);
    for (const input of [
      { approvedPermissions: ['UPDATE'] }, { approvedDurationMinutes: 21 }, { approvedMaxUsage: 6 },
      { approvedMaxUsage: null }, { expiresAt: '2099-01-01' },
    ]) expectError(await approve(id, input), 400);
    await Resource.updateOne({ _id: logs._id }, { maxUsageLimit: 2 });
    expectError(await approve(id), 400);
    const result = await approve(id, { approvedMaxUsage: 2 });
    assert.equal(result.status, 200, JSON.stringify(result.body));
    assert.equal(result.body.data.lease.maxUsage, 2);
    expectError(await apiRequest('patch', `/requests/${id}/cancel`, owner), 409);
    expectError(await reject(id), 409);
    const rejected = await reject(await pending({ requestedMaxUsage: 2 }));
    assert.equal(rejected.body.data.status, 'REJECTED');
  });

  it('enforces duration boundaries for requests and approvals and rejects null approval duration', async () => {
    await Resource.updateOne({ _id: logs._id }, { maxDurationMinutes: 1440 });

    for (const duration of [0, 1441]) {
      const result = await submit({ requestedDurationMinutes: duration });
      expectError(result, 400, 'VALIDATION_ERROR');
      assert.match(result.body.error.message, /^requestedDurationMinutes must be an integer/);
    }

    const maxRequestId = await pending({ requestedDurationMinutes: 1440 });
    for (const duration of [0, 1441, null]) {
      const result = await approve(maxRequestId, { approvedDurationMinutes: duration });
      expectError(result, 400, 'VALIDATION_ERROR');
      assert.match(result.body.error.message, /^approvedDurationMinutes must be an integer/);
    }

    const minRequestId = await pending({ requestedDurationMinutes: 1 });
    for (const [id, duration] of [[minRequestId, 1], [maxRequestId, 1440]]) {
      const result = await approve(id, { approvedDurationMinutes: duration });
      assert.equal(result.status, 200, JSON.stringify(result.body));
      assert.equal(result.body.data.request.requestedDurationMinutes, duration);
      assert.equal(result.body.data.request.approvedTerms.durationMinutes, duration);
    }
  });

  it('enforces a reduced resource duration limit when approving a pending request', async () => {
    const id = await pending({ requestedDurationMinutes: 20 });
    await Resource.updateOne({ _id: logs._id }, { maxDurationMinutes: 10 });

    expectError(await approve(id), 400, 'VALIDATION_ERROR');
    expectError(await approve(id, { approvedDurationMinutes: 11 }), 400, 'VALIDATION_ERROR');
    assert.equal((await AccessRequest.findById(id)).status, 'PENDING');
    assert.equal(await AccessLease.countDocuments({ requestId: id }), 0);

    const result = await approve(id, { approvedDurationMinutes: 10 });
    assert.equal(result.status, 200, JSON.stringify(result.body));
    assert.equal(result.body.data.request.approvedTerms.durationMinutes, 10);
    const { startsAt, expiresAt } = result.body.data.lease;
    assert.equal(Date.parse(expiresAt) - Date.parse(startsAt), 10 * 60_000);
  });

  it('concurrent approvals create one lease, and retries preserve counters and fixed terms', async () => {
    const id = await pending();
    const secondReviewer = await User.create({ ...admin, email: 'second-admin@example.com' });
    const input = { approvedMaxUsage: 3, approvedDurationMinutes: 10, reviewNote: 'Scope reduced.' };
    const responses = await Promise.all(Array.from({ length: 12 }, (_, index) =>
      approve(id, input, index % 2 === 0 ? reviewer : secondReviewer)));
    for (const response of responses) assert.equal(response.status, 200, JSON.stringify(response.body));
    const first = responses[0].body.data.lease;
    assert.equal(new Set(responses.map((response) => response.body.data.lease._id)).size, 1);
    assert.equal(await AccessLease.countDocuments({ requestId: id }), 1);
    assert.equal(String((await AccessRequest.findById(id)).reviewedBy), first.grantedBy);
    assert.equal(Date.parse(first.expiresAt) - Date.parse(first.startsAt), 600_000);
    assert.equal((await read(first)).status, 200);
    const retry = await approve(id);
    assert.equal(retry.body.data.lease.usedCount, 1);
    assert.equal(retry.body.data.lease.expiresAt, first.expiresAt);
    expectError(await approve(id, { approvedMaxUsage: 2 }), 409);
    for (const action of ['REQUEST_APPROVED', 'LEASE_CREATED']) {
      assert.equal(await AuditLog.countDocuments({ action }), 1);
    }
  });

  it('approval, rejection, and cancellation cannot overwrite each other', async () => {
    for (const competing of [
      (id) => reject(id),
      (id) => apiRequest('patch', `/requests/${id}/cancel`, owner),
    ]) {
      const id = await pending();
      const responses = await Promise.all([approve(id), competing(id)]);
      assert.deepEqual(responses.map((response) => response.status).sort(), [200, 409]);
      const entry = await AccessRequest.findById(id);
      const approved = responses[0].status === 200;
      assert.equal(entry.status === 'APPROVED', approved);
      assert.equal(Boolean(entry.leaseId), approved);
      assert.equal(await AccessLease.countDocuments({ requestId: id }), approved ? 1 : 0);
    }
  });

  it('recovers after failed lease insertion or failed link without changing the recorded grant', async (t) => {
    for (const [model, method] of [[AccessLease, 'updateOne'], [AccessRequest, 'updateOne']]) {
      const id = await pending();
      const failure = t.mock.method(model, method, () => { throw new Error('Simulated persistence failure'); });
      try {
        expectError(await approve(id, { approvedMaxUsage: 2 }), 500, 'INTERNAL_ERROR');
      } finally {
        failure.mock.restore();
      }
      const entry = await AccessRequest.findById(id);
      assert.equal(entry.status, 'APPROVED');
      assert.equal(entry.leaseId, null);
      const existing = await AccessLease.findOne({ requestId: id });
      if (model === AccessLease) assert.equal(existing, null);
      else assert.equal((await read(existing)).status, 200);
      const result = await approve(id);
      assert.equal(result.status, 200, JSON.stringify(result.body));
      const lease = result.body.data.lease;
      assert.equal(result.body.data.request.leaseId, lease._id);
      assert.equal(lease.startsAt, entry.reviewedAt.toISOString());
      assert.equal(lease.maxUsage, 2);
      assert.equal(lease.usedCount, existing ? 1 : 0);
      assert.equal(await AccessLease.countDocuments({ requestId: id }), 1);
    }
  });

  it('admits exactly five of 20 simultaneous protected requests using MongoDB', async () => {
    const lease = await grant();
    const responses = await Promise.all(Array.from({ length: 20 }, () => read(lease)));
    const admitted = responses.filter((response) => response.status === 200);
    assert.equal(admitted.length, 5);
    assert.deepEqual(admitted.map((response) => response.body.data.lease.remainingUsage).sort(), [0, 1, 2, 3, 4]);
    for (const response of responses.filter((item) => item.status !== 200)) expectError(response, 403, 'LEASE_EXHAUSTED');
    assert.equal(admitted[0].body.data.records[0].payload.message, 'fictional');
    const stored = await AccessLease.findById(lease._id);
    assert.equal(stored.usedCount, 5);
    assert.equal(stored.usedCount, stored.maxUsage);
    assert.ok(stored.lastUsedAt);
    assert.equal(await AuditLog.countDocuments({ action: 'RESOURCE_ACCESS_ADMITTED' }), 5);
    assert.equal(await AuditLog.countDocuments({ action: 'RESOURCE_ACCESS_DENIED', reason: 'LEASE_EXHAUSTED' }), 15);
    assert.equal(await AuditLog.countDocuments({ action: 'RESOURCE_OPERATION_COMPLETED' }), 5);
  });

  it('blocks missing authentication, invalid lease IDs, cross-owner use, and wrong resources', async () => {
    const lease = await grant();
    expectError(await read(lease, null), 401);
    expectError(await read(null), 403, 'LEASE_REQUIRED');
    expectError(await read({ _id: 'anything' }), 403, 'INVALID_LEASE');
    const foreign = await read(lease, other);
    expectError(foreign, 403, 'INVALID_LEASE');
    assert.deepEqual(foreign.body, (await read({ _id: new Types.ObjectId() }, other)).body);
    expectError(await read(lease, owner, 'operational-reports'), 403, 'INVALID_LEASE');
    expectError(await read(lease, reviewer), 403, 'INVALID_LEASE');
    expectError(await apiRequest('get', `/leases/${lease._id}`, other), 404);
    assert.equal((await apiRequest('head', '/protected/system-logs', owner, undefined, lease._id)).status, 405);
    assert.equal((await AccessLease.findById(lease._id)).usedCount, 0);
    assert.equal((await apiRequest('get', `/protected/system-logs?leaseId=${lease._id}`, owner)).status, 200);
    expectError(await apiRequest('get', `/protected/system-logs?leaseId=${other._id}`, owner, undefined, lease._id), 403, 'INVALID_LEASE');
  });

  it('protects records against expired or inactive JWTs and client-specified privileges', async () => {
    const lease = await grant();
    expectError(await read(lease, token(owner, {}, -10)), 401, 'TOKEN_EXPIRED');
    expectError(await read(lease, token(owner, { sub: 'broken' })), 401, 'INVALID_TOKEN');
    const missingExpiry = jwt.sign({ sub: String(owner._id) }, config.jwtSecret);
    expectError(await read(lease, missingExpiry), 401, 'INVALID_TOKEN');
    expectError(await approve(await pending(), {}, token(owner, { role: 'ADMIN' })), 403);
    const catalog = await apiRequest('get', '/resources', owner);
    assert.equal(catalog.status, 200);
    for (const resource of catalog.body.data) {
      assert.equal(resource.payload, undefined);
      assert.equal(resource.records, undefined);
    }
    expectError(await apiRequest('get', '/protected/system-logs/records', owner), 404);
    expectError(await apiRequest('get', '/resource-contents', owner), 404);
    await User.updateOne({ _id: owner._id }, { isActive: false });
    expectError(await read(lease), 401, 'ACCOUNT_INACTIVE');
    assert.equal((await AccessLease.findById(lease._id)).usedCount, 0);
  });

  it('enforces time, resource state, and current permissions while keeping granted caps fixed', async () => {
    const now = Date.now();
    const expired = await grant({ startsAt: new Date(now - 60_000), expiresAt: new Date(now - 1) });
    const future = await grant({ startsAt: new Date(now + 30_000) });
    const exhausted = await grant({ usedCount: 5 });
    expectError(await read(expired), 403, 'LEASE_EXPIRED');
    expectError(await read(future), 403, 'LEASE_NOT_STARTED');
    expectError(await read(exhausted), 403, 'LEASE_EXHAUSTED');
    const lease = await grant();
    await Resource.updateOne({ _id: logs._id }, { isActive: false });
    expectError(await read(lease), 403, 'RESOURCE_UNAVAILABLE');
    assert.equal((await apiRequest('get', `/leases/${lease._id}`, owner)).body.data.effectiveState, 'UNAVAILABLE');
    await Resource.updateOne({ _id: logs._id }, { isActive: true, allowedPermissions: ['UPDATE'] });
    expectError(await read(lease), 403, 'PERMISSION_DENIED');
    await Resource.updateOne({ _id: logs._id }, { allowedPermissions: ['READ'], maxUsageLimit: 1, maxDurationMinutes: 1 });
    assert.equal((await read(lease)).status, 200);
    assert.equal((await read(lease)).body.data.lease.remainingUsage, 3);
  });

  it('updates actual configuration with field checks before spending quota', async () => {
    const readOnly = await grant({ resourceId: settings._id });
    const write = await grant({ resourceId: settings._id, permissions: ['UPDATE'] });
    const path = '/protected/app-config';
    const body = { payload: { maintenanceMode: true, maxRequestLimit: 12 } };
    expectError(await apiRequest('patch', path, owner, body, readOnly._id), 403, 'PERMISSION_DENIED');
    for (const input of [
      { payload: { maintenanceMode: 'true' } }, { payload: { $set: { version: 9 } } },
      { payload: { logLevel: 'TRACE' } }, { payload: { maxRequestLimit: 0 } }, { payload: {} },
      { payload: { applicationVersion: '2' } }, { recordKey: 'not-allowed', ...body }, { permission: 'READ', ...body },
    ]) expectError(await apiRequest('patch', path, owner, input, write._id), 400);
    assert.equal((await AccessLease.findById(write._id)).usedCount, 0);
    const response = await apiRequest('patch', path, owner, body, write._id);
    assert.equal(response.status, 200, JSON.stringify(response.body));
    assert.equal(response.body.data.record.updatedBy, String(owner._id));
    assert.equal(response.body.data.record.version, 2);
    const current = await read(readOnly, owner, 'app-config');
    assert.deepEqual(current.body.data.records[0].payload, { maintenanceMode: true, logLevel: 'INFO', maxRequestLimit: 12 });
    expectError(await read(write, owner, 'app-config'), 403, 'PERMISSION_DENIED');
    expectError(await apiRequest('patch', path, owner, { recordKey: 'feature-flags', ...body }, write._id), 404);
    assert.equal((await AccessLease.findById(write._id)).usedCount, 2);
    assert.equal(await AuditLog.countDocuments({ action: 'RESOURCE_OPERATION_FAILED', leaseId: write._id }), 1);
    const report = await grant({ resourceId: reports._id });
    assert.equal((await read(report, owner, 'operational-reports')).body.data.records[0].payload.uptime, 99);
  });

  it('revokes once and denies every subsequent admission while preserving history', async () => {
    const lease = await grant();
    assert.equal((await read(lease)).status, 200);
    const revoke = (user = reviewer) => apiRequest('post', `/leases/${lease._id}/revoke`, user, { reason: 'Work complete.' });
    expectError(await revoke(owner), 403);
    const responses = await Promise.all([revoke(), revoke()]);
    assert.deepEqual(responses.map((response) => response.status).sort(), [200, 409]);
    const revoked = responses.find((response) => response.status === 200).body.data;
    assert.equal(revoked.effectiveState, 'REVOKED');
    assert.equal(revoked.revokedBy, String(reviewer._id));
    assert.ok(revoked.revokedAt);
    assert.equal(revoked.revocationReason, 'Work complete.');
    for (const response of await Promise.all(Array.from({ length: 8 }, () => read(lease)))) {
      expectError(response, 403, 'LEASE_REVOKED');
    }
    assert.equal((await AccessLease.findById(lease._id)).usedCount, 1);
    assert.equal(await AuditLog.countDocuments({ action: 'LEASE_REVOKED' }), 1);
  });

  it('preserves denial precedence for overlapping lease conditions without spending quota', async () => {
    const now = Date.now();
    const expired = { expiresAt: new Date(now - 1_000) };
    const scheduled = { startsAt: new Date(now + 3_600_000), expiresAt: new Date(now + 3_660_000) };
    const noReadPermission = { permissions: ['UPDATE'] };
    const cases = [
      [{ ...expired, ...noReadPermission, revokedAt: new Date(now) }, 'LEASE_REVOKED', 'LEASE_REVOKED'],
      [{ ...expired, ...noReadPermission }, 'LEASE_EXPIRED', 'LEASE_EXPIRED'],
      [{ ...scheduled, ...noReadPermission }, 'PERMISSION_DENIED', 'LEASE_EXHAUSTED'],
      [scheduled, 'LEASE_EXHAUSTED', 'LEASE_EXHAUSTED'],
    ];

    for (const [overrides, operationCode, diagnosticCode] of cases) {
      const lease = await grant({ resourceId: settings._id, usedCount: 5, ...overrides });
      expectError(await read(lease, owner, 'app-config'), 403, operationCode);
      const diagnostic = await apiRequest('get', '/protected/app-config/denial-check', owner, undefined, lease._id);
      expectError(diagnostic, 403, diagnosticCode);

      const stored = await AccessLease.findById(lease._id);
      assert.equal(stored.usedCount, lease.usedCount);
      assert.equal(stored.lastUsedAt, lease.lastUsedAt);
      assert.equal(await AuditLog.countDocuments({
        action: 'RESOURCE_ACCESS_DENIED', reason: operationCode, leaseId: lease._id,
      }), 1);
      assert.equal(await AuditLog.countDocuments({
        action: 'LEASE_DENIAL_CONFIRMED', reason: diagnosticCode, leaseId: lease._id,
      }), 1);
    }
    assert.equal(await AuditLog.countDocuments({ action: 'RESOURCE_ACCESS_ADMITTED' }), 0);
  });

  it('checks selectors and resource policy before a lease denial without spending quota', async () => {
    const lease = await grant({ revokedAt: new Date() });
    await Resource.updateOne({ _id: logs._id }, { isActive: false, allowedPermissions: ['UPDATE'] });

    expectError(await read({ _id: 'malformed' }), 403, 'INVALID_LEASE');
    expectError(await read(lease), 403, 'RESOURCE_UNAVAILABLE');
    await Resource.updateOne({ _id: logs._id }, { isActive: true });
    expectError(await read(lease), 403, 'PERMISSION_DENIED');

    const stored = await AccessLease.findById(lease._id);
    assert.equal(stored.usedCount, 0);
    assert.equal(stored.lastUsedAt, null);
  });

  it('confirms only an owned terminal lease without spending quota or touching configuration', async () => {
    const scope = { resourceId: settings._id, permissions: ['UPDATE'] };
    const now = Date.now();
    const active = await grant(scope);
    const revoked = await grant({ ...scope, revokedAt: new Date(now), usedCount: 1 });
    const expired = await grant({ ...scope, expiresAt: new Date(now - 1_000) });
    const exhausted = await grant({ ...scope, usedCount: 5 });
    const probe = (lease, user = owner, key = 'app-config') =>
      apiRequest('get', `/protected/${key}/denial-check`, user, undefined, lease._id);

    expectError(await probe(active), 409, 'LEASE_NOT_TERMINAL');
    expectError(await probe(revoked), 403, 'LEASE_REVOKED');
    expectError(await probe(expired), 403, 'LEASE_EXPIRED');
    expectError(await probe(exhausted), 403, 'LEASE_EXHAUSTED');
    const foreign = await probe(revoked, other);
    const unknown = await probe({ _id: new Types.ObjectId() }, other);
    expectError(foreign, 403, 'INVALID_LEASE');
    assert.equal(unknown.status, foreign.status);
    assert.deepEqual(unknown.body, foreign.body);
    expectError(await probe(revoked, owner, 'system-logs'), 403, 'INVALID_LEASE');
    expectError(await probe(revoked, null), 401);
    for (const lease of [active, revoked, expired, exhausted]) {
      const stored = await AccessLease.findById(lease._id);
      assert.equal(stored.usedCount, lease.usedCount);
      assert.equal(stored.lastUsedAt, null);
    }
    assert.equal((await ResourceContent.findOne({ resourceId: settings._id })).version, 1);
    assert.equal(await AuditLog.countDocuments({ action: 'LEASE_DENIAL_CONFIRMED' }), 3);
    assert.equal(await AuditLog.countDocuments({ action: 'RESOURCE_ACCESS_ADMITTED' }), 0);
  });

  it('includes the lease start and excludes expiration at millisecond precision', async () => {
    const startsAt = new Date('2020-01-01T12:00:00.000Z');
    const expiresAt = new Date('2020-01-01T12:01:00.000Z');
    const lease = await grant({ startsAt, expiresAt });
    const boundaries = [
      ['1 ms before the start', new Date(startsAt.getTime() - 1), 0],
      ['at the start', startsAt, 1],
      ['1 ms before expiration', new Date(expiresAt.getTime() - 1), 1],
      ['at expiration', expiresAt, 0],
      ['1 ms after expiration', new Date(expiresAt.getTime() + 1), 0],
    ];

    for (const [label, now, expectedMatches] of boundaries) {
      const rows = await AccessLease.aggregate([
        { $match: { _id: lease._id, $expr: { $and: validTimeWindow(now) } } },
        { $project: { _id: 1 } },
      ]);
      assert.equal(rows.length, expectedMatches, label);
    }

    expectError(await read(lease), 403, 'LEASE_EXPIRED');
    assert.equal((await AccessLease.findById(lease._id)).usedCount, 0);
  });

  it('preserves disjoint concurrent configuration edits and increments the version twice', async () => {
    const lease = await grant({ resourceId: settings._id, permissions: ['UPDATE'] });
    const changes = [{ maintenanceMode: true }, { logLevel: 'ERROR' }];
    const responses = await Promise.all(changes.map((payload) =>
      apiRequest('patch', '/protected/app-config', owner, { payload }, lease._id)));
    assert.ok(responses.every(({ status }) => status === 200));
    const stored = await ResourceContent.findOne({ resourceId: settings._id });
    assert.deepEqual(stored.payload, { maintenanceMode: true, logLevel: 'ERROR' });
    assert.equal(stored.version, 3);
    assert.equal((await AccessLease.findById(lease._id)).usedCount, 2);
  });

  it('enforces admin route roles, metadata allowlists, and bounded pagination', async () => {
    for (const [method, path] of [
      ['get', '/users'], ['get', `/users/${other._id}`], ['patch', `/users/${other._id}/status`],
      ['post', '/resources'], ['patch', `/resources/${logs._id}`],
    ]) expectError(await apiRequest(method, path, owner), 403);
    expectError(await apiRequest('get', '/users?page=10001', reviewer), 400);
    expectError(await apiRequest('get', '/users?limit=101', reviewer), 400);
    expectError(await apiRequest('get', '/users?limit=1&limit=2', reviewer), 400);
    expectError(await apiRequest('get', '/users/not-an-id', reviewer), 400);
    expectError(await apiRequest('patch', `/users/${other._id}/status`, reviewer, {
      isActive: false, name: 'Unrelated field',
    }), 400);
    expectError(await apiRequest('patch', `/resources/${logs._id}`, reviewer, {
      name: 'Updated logs', key: 'different-key',
    }), 400);
    assert.equal((await Resource.findById(logs._id)).name, logs.name);
    assert.equal((await User.findById(other._id)).isActive, true);
  });

  it('lists effective states and derives role-scoped audit and dashboard statistics from stored data', async () => {
    const active = await grant();
    await grant({ userId: other._id });
    await grant({ usedCount: 5 });
    await grant({ expiresAt: new Date(Date.now() - 1) });
    await grant({ revokedAt: new Date(), usedCount: 5, expiresAt: new Date(Date.now() - 1) });
    await pending();
    await reject(await pending({}, other));
    const cancelId = await pending();
    await apiRequest('patch', `/requests/${cancelId}/cancel`, owner);
    assert.equal((await read(active)).status, 200);
    expectError(await read(active, other), 403);
    expectError(await read(null), 403);
    const history = await apiRequest('get', '/leases?history=true', owner);
    assert.equal(history.body.meta.total, 3);
    assert.deepEqual(history.body.data.map((lease) => lease.effectiveState).sort(), ['EXHAUSTED', 'EXPIRED', 'REVOKED']);
    const activeList = await apiRequest('get', '/leases?effectiveState=ACTIVE', owner);
    assert.equal(activeList.body.meta.total, 1);
    assert.equal(activeList.body.data[0].resource.key, 'system-logs');
    assert.equal(activeList.body.data[0].remainingUsage, 4);
    assert.ok(activeList.body.data[0].remainingSeconds > 0);
    const log = await apiRequest('get', '/audit-logs?limit=50', owner);
    assert.equal(log.status, 200);
    assert.ok(log.body.data.every((entry) => entry.actorId === String(owner._id)));
    assert.ok(log.body.data.some((entry) => entry.action === 'REQUEST_CANCELLED'));
    assert.ok(log.body.data.some((entry) => entry.action === 'REQUEST_SUBMITTED'));
    assert.ok(!JSON.stringify(log.body).includes('Need to inspect fictional records.'));
    expectError(await apiRequest('get', `/audit-logs?actorId=${other._id}`, owner), 400);
    const adminLogs = await apiRequest('get', '/audit-logs?action=REQUEST_REJECTED&outcome=SUCCESS', reviewer);
    assert.equal(adminLogs.body.meta.total, 1);
    const stats = (await apiRequest('get', '/dashboard/stats', reviewer)).body.data;
    assert.deepEqual([
      stats.totalUsers, stats.activeResources, stats.pendingRequests, stats.activeLeases, stats.expiredLeases,
      stats.exhaustedLeases, stats.revokedLeases, stats.admittedOperations, stats.deniedAttempts,
    ], [3, 3, 1, 2, 1, 1, 1, 11, 2]);
    assert.ok(stats.recentActivity.length);
    const personal = (await apiRequest('get', '/dashboard/stats', owner)).body.data;
    assert.equal(personal.myActiveLeases, activeList.body.meta.total);
    assert.equal(personal.myRemainingOperations, 4);
    assert.equal(personal.myPendingRequests, 1);
    assert.equal(personal.myDeniedAttempts, 1);
    assert.ok(personal.personalAccessHistory.every((entry) => entry.actorId === String(owner._id)));
    assert.equal(personal.totalUsers, undefined);
    assert.equal(personal.recentActivity, undefined);
  });

  it('keeps admission and dashboard usage correct when audit persistence fails', async (t) => {
    const lease = await grant();
    t.mock.method(AuditLog, 'create', () => { throw new Error('Simulated audit failure'); });
    assert.equal((await read(lease)).status, 200);
    assert.equal(await AuditLog.countDocuments(), 0);
    assert.equal((await AccessLease.findById(lease._id)).usedCount, 1);
    const stats = await apiRequest('get', '/dashboard/stats', reviewer);
    assert.equal(stats.status, 200);
    assert.equal(stats.body.data.admittedOperations, 1);
  });
});
