import { after, before, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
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
    const login = (value) => request(app).post('/api/v1/auth/login').send({ email: identity.email, password: value });
    assert.equal((await login(password)).status, 200);
    assert.equal((await login(password + 'x')).status, 400);
  });

  it('rejects malformed auth bodies and credential field types', async () => {
    for (const endpoint of ['/api/v1/auth/login', '/api/v1/auth/register']) {
      for (const value of ['null', '[]', '{', '{"email":false,"password":["value"]}']) {
        const response = await request(app).post(endpoint).type('json').send(value);
        assert.equal(response.status, 400);
        assert.equal(response.body.success, false);
      }
    }
  });

  it('rejects the example JWT secret during startup', () => {
    const result = spawnSync(process.execPath, ['src/config/env.js'], {
      env: { ...process.env, JWT_SECRET: 'replace_with_secure_random_secret_at_least_32_chars' },
      encoding: 'utf8',
    });
    assert.equal(result.status, 1);
    assert.match(result.stderr, /JWT_SECRET must be a non-placeholder value/);
  });

  it('rate-limits registration and login requests in an isolated process', () => {
    const script = `
      import assert from 'node:assert/strict';
      import request from 'supertest';
      import app from './src/app.js';
      assert.equal((await request(app).post('/api/v1/auth/login').send({})).status, 400);
      assert.equal((await request(app).post('/api/v1/auth/register').send({})).status, 400);
      const limited = await request(app).post('/api/v1/auth/login').send({});
      assert.equal(limited.status, 429);
      assert.equal(limited.body.error.code, 'RATE_LIMIT_EXCEEDED');
    `;
    const result = spawnSync(process.execPath, ['--input-type=module', '-e', script], {
      env: { ...process.env, AUTH_RATE_LIMIT_MAX: '2' },
      encoding: 'utf8',
      timeout: 10_000,
    });
    assert.equal(result.status, 0, result.stderr || result.error?.message);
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

    const otherAlgorithm = jwt.sign({ sub: user.id }, config.jwtSecret, {
      algorithm: 'HS384',
      expiresIn: '1h',
    });
    const unexpectedAlgorithm = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${otherAlgorithm}`);
    assert.equal(unexpectedAlgorithm.status, 401);
    assert.equal(unexpectedAlgorithm.body.error.code, 'INVALID_TOKEN');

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

  it('issues 7d JWT for ADMIN and 1d JWT for DEVELOPER', async () => {
    const devReg = await request(app).post('/api/v1/auth/register').send({
      name: 'Dev Timing',
      email: 'devtiming@example.com',
      password: 'StrongPassword123!',
    });
    assert.equal(devReg.status, 201);
    const devPayload = jwt.verify(devReg.body.data.token, config.jwtSecret, { algorithms: ['HS256'] });
    assert.equal(devPayload.exp - devPayload.iat, 86400);

    const adminReg = await request(app).post('/api/v1/auth/register').send({
      name: 'Admin Timing',
      email: 'admintiming@example.com',
      password: 'StrongPassword123!',
    });
    assert.equal(adminReg.status, 201);
    await User.findByIdAndUpdate(adminReg.body.data.user.id, { role: 'ADMIN' });

    const adminLogin = await request(app).post('/api/v1/auth/login').send({
      email: 'admintiming@example.com',
      password: 'StrongPassword123!',
    });
    assert.equal(adminLogin.status, 200);
    const adminPayload = jwt.verify(adminLogin.body.data.token, config.jwtSecret, { algorithms: ['HS256'] });
    assert.equal(adminPayload.exp - adminPayload.iat, 7 * 86400);
  });
});
