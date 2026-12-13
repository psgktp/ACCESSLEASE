import { sendError } from '../utils/apiResponse.js';

/**
 * Centralized Express error handler.
 */
// eslint-disable-next-line no-unused-vars
export function errorHandler(err, req, res, next) {
  const statusCode = err.statusCode || 500;
  const code = err.code || 'INTERNAL_ERROR';
  const message = statusCode >= 500 && process.env.NODE_ENV === 'production'
    ? 'Internal server error'
    : err.message || 'Internal server error';

  if (statusCode >= 500) {
    console.error('[ErrorHandler]', err);
  }

  return sendError(res, {
    statusCode,
    code,
    message,
    details: err.details,
  });
}
