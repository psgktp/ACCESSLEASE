import { getDatabaseStatus } from '../config/db.js';
import { sendSuccess } from '../utils/apiResponse.js';

/**
 * GET /api/v1/health
 * Reports service liveness and MongoDB connectivity status.
 */
export function getHealth(req, res) {
  const db = getDatabaseStatus();
  const isHealthy = db.readyState === 1;

  return sendSuccess(res, {
    statusCode: isHealthy ? 200 : 503,
    message: isHealthy ? 'AccessLease API is healthy' : 'AccessLease API is degraded (database not connected)',
    data: {
      service: 'accesslease-backend',
      status: isHealthy ? 'UP' : 'DEGRADED',
      timestamp: new Date().toISOString(),
      uptimeSeconds: Math.floor(process.uptime()),
      database: db,
    },
  });
}
