import { after, before, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { clearTestDb, connectTestDb, disconnectTestDb } from './helpers/testDb.js';
import app from '../src/app.js';
import config from '../src/config/env.js';
import User from '../src/models/User.js';

function makeToken(user) {
  return jwt.sign({ sub: user._id.toString(), role: user.role }, config.jwtSecret, {
    algorithm: 'HS256',
    expiresIn: '1h',
  });
}

describe('RBAC & User Management API (Phase 2)', () => {
  let adminUser;
  let devUser;
  let adminToken;
  let devToken;

  before(async () => {
    await connectTestDb('rbac');
  });

  beforeEach(async () => {
    await clearTestDb();
    const passwordHash = await bcrypt.hash('Password123!', 10);
    adminUser = await User.create({
      name: 'Admin User',
      email: 'admin@example.com',
      passwordHash,
      role: 'ADMIN',
      isActive: true,
    });
    devUser = await User.create({
      name: 'Dev User',
      email: 'dev@example.com',
      passwordHash,
      role: 'DEVELOPER',
      isActive: true,
    });
    adminToken = makeToken(adminUser);
    devToken = makeToken(devUser);
  });

  after(async () => {
    await clearTestDb();
    await disconnectTestDb();
  });

  it('allows ADMIN to list users and excludes passwordHash', async () => {
    const res = await request(app)
      .get('/api/v1/users')
      .set('Authorization', `Bearer ${adminToken}`);

    assert.equal(res.status, 200);
    assert.equal(res.body.data.length, 2);
    for (const u of res.body.data) {
      assert.equal('passwordHash' in u, false);
    }
  });

  it('blocks DEVELOPER from admin-only user endpoints with 403', async () => {
    const listRes = await request(app)
      .get('/api/v1/users')
      .set('Authorization', `Bearer ${devToken}`);
    assert.equal(listRes.status, 403);
    assert.equal(listRes.body.error.code, 'FORBIDDEN');

    const statusRes = await request(app)
      .patch(`/api/v1/users/${devUser._id}/status`)
      .set('Authorization', `Bearer ${devToken}`)
      .send({ isActive: false });
    assert.equal(statusRes.status, 403);
  });

  it('prevents unauthorized role modification even by ADMIN via status endpoint', async () => {
    const res = await request(app)
      .patch(`/api/v1/users/${devUser._id}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ role: 'ADMIN', isActive: true });

    assert.equal(res.status, 403);
    const unchanged = await User.findById(devUser._id);
    assert.equal(unchanged.role, 'DEVELOPER');
  });

  it('allows ADMIN to deactivate a developer and prevents self-deactivation', async () => {
    const selfRes = await request(app)
      .patch(`/api/v1/users/${adminUser._id}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ isActive: false });
    assert.equal(selfRes.status, 400);

    const deactivateRes = await request(app)
      .patch(`/api/v1/users/${devUser._id}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ isActive: false });
    assert.equal(deactivateRes.status, 200);
    assert.equal(deactivateRes.body.data.isActive, false);
  });
});
