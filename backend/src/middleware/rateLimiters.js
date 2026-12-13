import { rateLimit } from 'express-rate-limit';
import config from '../config/env.js';
import { sendError } from '../utils/apiResponse.js';

/**
 * Rate limiter for authentication endpoints (/auth/login, /auth/register).
 */
export const authRateLimiter = rateLimit({
  windowMs: config.authRateLimitWindowMs,
  max: config.authRateLimitMax,
  standardHeaders: true,
  legacyHeaders: false,
  handler(_req, res) {
    return sendError(res, {
      statusCode: 429,
      code: 'RATE_LIMIT_EXCEEDED',
      message: 'Too many authentication attempts. Please try again later.',
    });
  },
});
