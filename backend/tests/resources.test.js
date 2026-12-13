import { after, before, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { clearTestDb, connectTestDb, disconnectTestDb } from './helpers/testDb.js';
import app from '../src/app.js';
import config from '../src/config/env.js';
import User from '../src/models/User.js';
import Resource from '../src/models/Resource.js';
import ResourceContent from '../src/models/ResourceContent.js';

function makeToken(user) {
  return jwt.sign({ sub: user._id.toString(), role: user.role }, config.jwtSecret, {
    algorithm: 'HS256',
    expiresIn: '1h',
  });
}

describe('Resource Catalog & Management API (Phase 2)', () => {
  let adminToken;
  let devToken;

  before(async () => {
    await connectTestDb('resources');
  });

  beforeEach(async () => {
    await clearTestDb();
    const passwordHash = await bcrypt.hash('Password123!', 10);
    const admin = await User.create({
      name: 'Admin User',
      email: 'admin@example.com',
      passwordHash,
      role: 'ADMIN',
    });
    const dev = await User.create({
      name: 'Dev User',
      email: 'dev@example.com',
      passwordHash,
      role: 'DEVELOPER',
    });
    adminToken = makeToken(admin);
    devToken = makeToken(dev);
  });

  after(async () => {
    await clearTestDb();
    await disconnectTestDb();
  });

  it('allows ADMIN to create a valid resource and rejects duplicate slug & invalid config', async () => {
    const created = await request(app)
      .post('/api/v1/resources')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        key: 'system-logs',
        name: 'System Logs',
        description: 'Demonstration system logs.',
        allowedPermissions: ['READ'],
        maxDurationMinutes: 60,
        maxUsageLimit: 20,
      });

    assert.equal(created.status, 201);
    assert.equal(created.body.data.key, 'system-logs');

    const dup = await request(app)
      .post('/api/v1/resources')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        key: 'system-logs',
        name: 'Duplicate',
        description: 'Duplicate key',
        allowedPermissions: ['READ'],
      });
    assert.equal(dup.status, 409);

    const invalid = await request(app)
      .post('/api/v1/resources')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        key: 'Invalid Key!',
        name: 'X',
        description: 'Bad',
        allowedPermissions: ['DELETE'],
        maxDurationMinutes: 0,
      });
    assert.equal(invalid.status, 400);
  });

  it('blocks DEVELOPER from creating or modifying resources', async () => {
    const resource = await Resource.create({
      key: 'app-config',
      name: 'Application Configuration',
      description: 'Config settings',
      allowedPermissions: ['READ', 'UPDATE'],
    });

    const createRes = await request(app)
      .post('/api/v1/resources')
      .set('Authorization', `Bearer ${devToken}`)
      .send({
        key: 'new-res',
        name: 'New Resource',
        description: 'Blocked',
        allowedPermissions: ['READ'],
      });
    assert.equal(createRes.status, 403);

    const patchRes = await request(app)
      .patch(`/api/v1/resources/${resource._id}`)
      .set('Authorization', `Bearer ${devToken}`)
      .send({ name: 'Hacked' });
    assert.equal(patchRes.status, 403);
  });

  it('enforces active/inactive visibility policy and never exposes ResourceContent', async () => {
    const activeRes = await Resource.create({
      key: 'system-logs',
      name: 'System Logs',
      description: 'Active logs',
      allowedPermissions: ['READ'],
      isActive: true,
    });
    const inactiveRes = await Resource.create({
      key: 'operational-reports',
      name: 'Operational Reports',
      description: 'Inactive reports',
      allowedPermissions: ['READ'],
      isActive: false,
    });

    await ResourceContent.create({
      resourceId: activeRes._id,
      resourceKey: 'system-logs',
      recordKey: 'secret-log-1',
      title: 'Protected Log Entry',
      payload: { message: 'Should not appear in catalog API' },
    });

    const devList = await request(app)
      .get('/api/v1/resources')
      .set('Authorization', `Bearer ${devToken}`);
    assert.equal(devList.status, 200);
    assert.equal(devList.body.data.length, 1);
    assert.equal(devList.body.data[0].key, 'system-logs');
    assert.equal(JSON.stringify(devList.body).includes('Protected Log Entry'), false);

    const devInactiveDetail = await request(app)
      .get(`/api/v1/resources/${inactiveRes._id}`)
      .set('Authorization', `Bearer ${devToken}`);
    assert.equal(devInactiveDetail.status, 404);

    const adminList = await request(app)
      .get('/api/v1/resources')
      .set('Authorization', `Bearer ${adminToken}`);
    assert.equal(adminList.status, 200);
    assert.equal(adminList.body.data.length, 2);
  });
});
