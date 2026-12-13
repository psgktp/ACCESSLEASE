import { sendError } from '../utils/apiResponse.js';

/**
 * 404 handler for unmatched routes.
 */
export function notFound(req, res) {
  return sendError(res, {
    statusCode: 404,
    code: 'NOT_FOUND',
    message: `Route ${req.method} ${req.originalUrl} not found`,
  });
}
