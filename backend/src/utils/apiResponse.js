/**
 * Build a consistent API success response envelope.
 */
export function sendSuccess(res, { statusCode = 200, message = 'OK', data = null, meta = undefined }) {
  const payload = {
    success: true,
    message,
    data,
  };

  if (meta !== undefined) {
    payload.meta = meta;
  }

  return res.status(statusCode).json(payload);
}

/**
 * Build a consistent API error response envelope.
 */
export function sendError(res, { statusCode = 500, code = 'INTERNAL_ERROR', message = 'Internal server error', details = undefined }) {
  const payload = {
    success: false,
    error: {
      code,
      message,
    },
  };

  if (details !== undefined) {
    payload.error.details = details;
  }

  return res.status(statusCode).json(payload);
}
