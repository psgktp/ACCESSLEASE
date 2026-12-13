import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import app from '../src/app.js';

describe('Health Check API (Phase 1 Foundation)', () => {
  it('GET /api/v1/health returns structured envelope with service status', async () => {
    const res = await request(app).get('/api/v1/health');

    assert.ok([200, 503].includes(res.status), `Expected 200 or 503, got ${res.status}`);
    assert.equal(res.body.success, true);
    assert.equal(res.body.data.service, 'accesslease-backend');
    assert.ok(['UP', 'DEGRADED'].includes(res.body.data.status));
    assert.ok('database' in res.body.data);
    assert.deepEqual(Object.keys(res.body.data.database).sort(), ['readyState', 'status']);
    assert.equal(res.headers['cache-control'], 'no-store');
    assert.equal(res.headers['x-content-type-options'], 'nosniff');
    assert.equal(res.headers['x-powered-by'], undefined);
  });

  it('GET /api/v1/unknown returns 404 standard error envelope', async () => {
    const res = await request(app).get('/api/v1/unknown');

    assert.equal(res.status, 404);
    assert.equal(res.body.success, false);
    assert.equal(res.body.error.code, 'NOT_FOUND');
  });

  it('limits request size and preserves the configured CORS origin', async () => {
    const tooLarge = await request(app).post('/api/v1/auth/login')
      .send({ text: 'x'.repeat(1024 * 1024) });
    assert.equal(tooLarge.status, 413);
    assert.equal(tooLarge.body.error.code, 'BODY_TOO_LARGE');
    const unrelatedOrigin = 'https://unrelated.example';
    const health = await request(app).get('/api/v1/health').set('Origin', unrelatedOrigin);
    assert.notEqual(health.headers['access-control-allow-origin'], unrelatedOrigin);
  });
});
