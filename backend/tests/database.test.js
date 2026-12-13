import { after, before, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { clearTestDb, connectTestDb, disconnectTestDb } from './helpers/testDb.js';
import { seedDatabase } from '../src/scripts/seed.js';
import User from '../src/models/User.js';
import Resource from '../src/models/Resource.js';
import ResourceContent from '../src/models/ResourceContent.js';
import AccessRequest from '../src/models/AccessRequest.js';
import AccessLease from '../src/models/AccessLease.js';
import { recordAuditEvent } from '../src/services/auditService.js';

describe('Database Models, Seed Script, and Audit Service (Phase 2)', () => {
  before(async () => {
    await connectTestDb('database');
  });

  beforeEach(async () => {
    await clearTestDb();
  });

  after(async () => {
    await clearTestDb();
    await disconnectTestDb();
  });

  it('seeds 1 admin, 2 developers, 3 resources, and 7 contents idempotently', async () => {
    const first = await seedDatabase({
      adminPassword: 'TestAdminPassword123!',
      devPassword: 'TestDevPassword123!',
    });
    assert.equal(first.usersCount, 3);
    assert.equal(first.resourcesCount, 3);
    assert.equal(first.contentsCount, 7);

    // Second run must be idempotent
    await seedDatabase({
      adminPassword: 'TestAdminPassword123!',
      devPassword: 'TestDevPassword123!',
    });

    assert.equal(await User.countDocuments(), 3);
    assert.equal(await Resource.countDocuments(), 3);
    assert.equal(await ResourceContent.countDocuments(), 7);
  });

  it('enforces AccessLease unique requestId index and baseline time/usage validation', async () => {
    const id = new mongoose.Types.ObjectId();
    const startsAt = new Date();
    const expiresAt = new Date(startsAt.getTime() + 30 * 60 * 1000);

    await AccessLease.syncIndexes();

    const reqDoc = await AccessRequest.create({
      userId: id,
      resourceId: id,
      requestedPermissions: ['READ'],
      requestedDurationMinutes: 30,
      requestedMaxUsage: 5,
      reason: 'Verifying lease schema and unique requestId constraint.',
    });

    await AccessLease.create({
      requestId: reqDoc._id,
      userId: id,
      resourceId: id,
      grantedBy: id,
      permissions: ['READ'],
      startsAt,
      expiresAt,
      maxUsage: 5,
      usedCount: 0,
    });

    await assert.rejects(
      AccessLease.create({
        requestId: reqDoc._id,
        userId: id,
        resourceId: id,
        grantedBy: id,
        permissions: ['READ'],
        startsAt,
        expiresAt,
        maxUsage: 5,
      }),
      (err) => err.code === 11000,
    );

    await assert.rejects(
      AccessLease.create({
        requestId: new mongoose.Types.ObjectId(),
        userId: id,
        resourceId: id,
        grantedBy: id,
        permissions: ['READ'],
        startsAt,
        expiresAt: new Date(startsAt.getTime() - 1000),
        maxUsage: 5,
      }),
      (err) => err.name === 'ValidationError',
    );
  });

  it('sanitizes sensitive keys when recording AuditLog events', async () => {
    const log = await recordAuditEvent({
      actorRole: 'ANONYMOUS',
      action: 'AUTH_LOGIN_FAILED',
      outcome: 'FAILURE',
      metadata: {
        email: 'user@example.com',
        password: 'SecretPassword!',
        nested: { token: 'jwt-secret-token', safe: 'ok' },
      },
    });

    assert.ok(log);
    assert.equal(log.metadata.email, 'user@example.com');
    assert.equal('password' in log.metadata, false);
    assert.equal('token' in log.metadata.nested, false);
    assert.equal(log.metadata.nested.safe, 'ok');
  });
});
