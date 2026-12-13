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
  });

  it('GET /api/v1/unknown returns 404 standard error envelope', async () => {
    const res = await request(app).get('/api/v1/unknown');

    assert.equal(res.status, 404);
    assert.equal(res.body.success, false);
    assert.equal(res.body.error.code, 'NOT_FOUND');
  });
});
