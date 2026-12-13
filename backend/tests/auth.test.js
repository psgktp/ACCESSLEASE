import { after, before, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { clearTestDb, connectTestDb, disconnectTestDb } from './helpers/testDb.js';
import app from '../src/app.js';
import config from '../src/config/env.js';
import User from '../src/models/User.js';
import AuditLog from '../src/models/AuditLog.js';

describe('Authentication API (Phase 2)', () => {
  before(async () => {
    await connectTestDb('auth');
  });

  beforeEach(async () => {
    await clearTestDb();
  });

  after(async () => {
    await clearTestDb();
    await disconnectTestDb();
  });

  it('registers a new developer, normalizes email, and excludes passwordHash', async () => {
    const res = await request(app).post('/api/v1/auth/register').send({
      name: 'Aarav Nair',
      email: 'AARAV.NAIR@Example.COM',
      password: 'StrongPassword123!',
    });

    assert.equal(res.status, 201);
    assert.equal(res.body.success, true);
    assert.equal(res.body.data.user.email, 'aarav.nair@example.com');
    assert.equal(res.body.data.user.role, 'DEVELOPER');
    assert.equal('passwordHash' in res.body.data.user, false);
    assert.ok(typeof res.body.data.token === 'string' && res.body.data.token.length > 20);

    const audit = await AuditLog.findOne({ action: 'AUTH_REGISTER' });
    assert.ok(audit);
    assert.equal(audit.outcome, 'SUCCESS');
  });

  it('rejects duplicate email registration with 409', async () => {
    await request(app).post('/api/v1/auth/register').send({
      name: 'Aarav Nair',
      email: 'aarav@example.com',
      password: 'StrongPassword123!',
    });

    const dupRes = await request(app).post('/api/v1/auth/register').send({
      name: 'Aarav Two',
      email: 'aarav@example.com',
      password: 'StrongPassword123!',
    });

    assert.equal(dupRes.status, 409);
    assert.equal(dupRes.body.success, false);
    assert.equal(dupRes.body.error.code, 'CONFLICT');
  });

  it('rejects invalid email and short password with 400', async () => {
    const badEmail = await request(app).post('/api/v1/auth/register').send({
      name: 'Aarav',
      email: 'not-an-email',
      password: 'StrongPassword123!',
    });
    assert.equal(badEmail.status, 400);
    assert.equal(badEmail.body.error.code, 'VALIDATION_ERROR');

    const badPass = await request(app).post('/api/v1/auth/register').send({
      name: 'Aarav',
      email: 'aarav@example.com',
      password: 'short',
    });
    assert.equal(badPass.status, 400);
    assert.equal(badPass.body.error.code, 'VALIDATION_ERROR');
  });

  it('rejects administrator role assignment during public registration', async () => {
    const res = await request(app).post('/api/v1/auth/register').send({
      name: 'Sneaky User',
      email: 'sneaky@example.com',
      password: 'StrongPassword123!',
      role: 'ADMIN',
    });

    assert.equal(res.status, 403);
    assert.equal(res.body.success, false);
    const userInDb = await User.findOne({ email: 'sneaky@example.com' });
    assert.equal(userInDb, null);
  });

  it('rejects UTF-8 passwords beyond the bcrypt input boundary', async () => {
    const password = 'é'.repeat(36);
    const identity = { name: 'Boundary User', email: 'boundary@example.com' };
    const long = await request(app).post('/api/v1/auth/register').send({ ...identity, password: password + 'x' });
    assert.equal(long.status, 400);
    const allowed = await request(app).post('/api/v1/auth/register').send({ ...identity, password });
    assert.equal(allowed.status, 201);
  });

  it('logs in successfully, rejects wrong password & nonexistent account, and audits without secrets', async () => {
    await request(app).post('/api/v1/auth/register').send({
      name: 'Maya Patel',
      email: 'maya@example.com',
      password: 'StrongPassword123!',
    });

    const loginOk = await request(app).post('/api/v1/auth/login').send({
      email: 'maya@example.com',
      password: 'StrongPassword123!',
    });
    assert.equal(loginOk.status, 200);
    assert.ok(loginOk.body.data.token);

    const wrongPass = await request(app).post('/api/v1/auth/login').send({
      email: 'maya@example.com',
      password: 'WrongPassword999!',
    });
    assert.equal(wrongPass.status, 401);
    assert.equal(wrongPass.body.error.message, 'Invalid email or password');

    const noUser = await request(app).post('/api/v1/auth/login').send({
      email: 'missing@example.com',
      password: 'StrongPassword123!',
    });
    assert.equal(noUser.status, 401);
    assert.equal(noUser.body.error.message, 'Invalid email or password');

    const failedLogs = await AuditLog.find({ action: 'AUTH_LOGIN_FAILED' });
    assert.equal(failedLogs.length, 2);
    for (const log of failedLogs) {
      assert.equal(JSON.stringify(log.metadata).includes('WrongPassword999!'), false);
    }
  });

  it('enforces JWT validation (missing, invalid, expired, inactive) and returns profile on /me', async () => {
    const reg = await request(app).post('/api/v1/auth/register').send({
      name: 'Dev User',
      email: 'dev@example.com',
      password: 'StrongPassword123!',
    });
    const { token, user } = reg.body.data;

    // Missing token
    const missingRes = await request(app).get('/api/v1/auth/me');
    assert.equal(missingRes.status, 401);

    // Invalid token
    const invalidRes = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', 'Bearer invalid.jwt.token');
    assert.equal(invalidRes.status, 401);

    // Expired token
    const expiredToken = jwt.sign({ sub: user.id, role: 'DEVELOPER' }, config.jwtSecret, {
      algorithm: 'HS256',
      expiresIn: -10,
    });
    const expiredRes = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${expiredToken}`);
    assert.equal(expiredRes.status, 401);
    assert.equal(expiredRes.body.error.code, 'TOKEN_EXPIRED');

    // Valid token -> /me
    const meRes = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${token}`);
    assert.equal(meRes.status, 200);
    assert.equal(meRes.body.data.email, 'dev@example.com');
    assert.equal('passwordHash' in meRes.body.data, false);

    // Deactivated account cannot use previously issued JWT
    await User.findByIdAndUpdate(user.id, { isActive: false });
    const inactiveRes = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${token}`);
    assert.equal(inactiveRes.status, 401);
    assert.equal(inactiveRes.body.error.code, 'ACCOUNT_INACTIVE');
  });
});
