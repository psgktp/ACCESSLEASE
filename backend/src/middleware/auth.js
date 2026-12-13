import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import config from '../config/env.js';
import User from '../models/User.js';
import { AppError } from '../utils/appError.js';

/**
 * Verify Bearer JWT, enforce HS256, and load active user from MongoDB.
 */
export async function authenticate(req, _res, next) {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || typeof authHeader !== 'string' || !authHeader.startsWith('Bearer ')) {
      throw new AppError(401, 'UNAUTHORIZED', 'Authentication token is required');
    }

    const token = authHeader.slice(7).trim();
    if (!token) {
      throw new AppError(401, 'UNAUTHORIZED', 'Authentication token is required');
    }

    let decoded;
    try {
      decoded = jwt.verify(token, config.jwtSecret, {
        algorithms: ['HS256'],
      });
    } catch (err) {
      if (err.name === 'TokenExpiredError') {
        throw new AppError(401, 'TOKEN_EXPIRED', 'Authentication token has expired');
      }
      throw new AppError(401, 'INVALID_TOKEN', 'Invalid authentication token');
    }

    if (!decoded || typeof decoded.sub !== 'string' ||
        !mongoose.isObjectIdOrHexString(decoded.sub) || !Number.isSafeInteger(decoded.exp)) {
      throw new AppError(401, 'INVALID_TOKEN', 'Invalid authentication token');
    }

    const user = await User.findById(decoded.sub);
    if (!user) {
      throw new AppError(401, 'UNAUTHORIZED', 'Authenticated user no longer exists');
    }

    if (!user.isActive) {
      throw new AppError(401, 'ACCOUNT_INACTIVE', 'User account is disabled');
    }

    req.user = {
      _id: user._id,
      id: user._id.toString(),
      name: user.name,
      email: user.email,
      role: user.role,
      isActive: user.isActive,
    };

    return next();
  } catch (err) {
    return next(err);
  }
}
