import { sendError } from '../utils/apiResponse.js';

/**
 * Centralized Express error handler.
 */
// eslint-disable-next-line no-unused-vars
export function errorHandler(err, req, res, next) {
  if (res.headersSent) return next(err);
  if (err.type === 'entity.too.large') {
    return sendError(res, {
      statusCode: 413,
      code: 'BODY_TOO_LARGE',
      message: 'Request body exceeds the configured limit',
    });
  }
  if (err.type === 'entity.parse.failed') {
    return sendError(res, {
      statusCode: 400,
      code: 'INVALID_JSON',
      message: 'Malformed JSON request body',
    });
  }

  if (err.name === 'ValidationError') {
    const details = Object.values(err.errors || {}).map((e) => ({
      field: e.path,
      message: e.message,
    }));
    return sendError(res, {
      statusCode: 400,
      code: 'VALIDATION_ERROR',
      message: 'Request validation failed',
      details,
    });
  }

  if (err.name === 'CastError') {
    return sendError(res, {
      statusCode: 400,
      code: 'INVALID_ID',
      message: `Invalid identifier for ${err.path || 'parameter'}`,
    });
  }

  if (err.code === 11000) {
    const duplicateFields = Object.keys(err.keyPattern || {});
    return sendError(res, {
      statusCode: 409,
      code: 'CONFLICT',
      message: duplicateFields.length
        ? `Duplicate value for ${duplicateFields.join(', ')}`
        : 'Resource already exists',
    });
  }

  const statusCode = err.statusCode || 500;
  const serverError = statusCode >= 500;
  const code = !serverError && typeof err.code === 'string' ? err.code : 'INTERNAL_ERROR';
  const message = serverError ? 'Internal server error' : err.message;

  if (serverError) {
    console.error('[ErrorHandler]', { errorType: err.name, code: err.code });
  }

  return sendError(res, {
    statusCode,
    code,
    message,
    details: serverError ? undefined : err.details,
  });
}
