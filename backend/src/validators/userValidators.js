import mongoose from 'mongoose';
import { USER_ROLES } from '../models/User.js';
import { AppError } from '../utils/appError.js';

export function validateUserIdParam(req, _res, next) {
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
    return next(new AppError(400, 'INVALID_ID', 'Invalid user identifier'));
  }
  return next();
}

export function validateUserListQuery(req, _res, next) {
  const query = {};

  if (req.query.role !== undefined) {
    if (typeof req.query.role !== 'string' || !USER_ROLES.includes(req.query.role)) {
      return next(new AppError(400, 'VALIDATION_ERROR', 'Invalid role filter'));
    }
    query.role = req.query.role;
  }

  if (req.query.isActive !== undefined) {
    if (req.query.isActive !== 'true' && req.query.isActive !== 'false') {
      return next(new AppError(400, 'VALIDATION_ERROR', 'isActive must be true or false'));
    }
    query.isActive = req.query.isActive === 'true';
  }

  const page = req.query.page !== undefined ? Number(req.query.page) : 1;
  const limit = req.query.limit !== undefined ? Number(req.query.limit) : 20;

  if (!Number.isInteger(page) || page < 1) {
    return next(new AppError(400, 'VALIDATION_ERROR', 'page must be a positive integer'));
  }
  if (!Number.isInteger(limit) || limit < 1 || limit > 100) {
    return next(new AppError(400, 'VALIDATION_ERROR', 'limit must be an integer between 1 and 100'));
  }

  req.validatedQuery = { ...query, page, limit };
  return next();
}

export function validateUpdateUserStatus(req, _res, next) {
  const body = req.body;
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return next(new AppError(400, 'VALIDATION_ERROR', 'Request body must be a JSON object'));
  }

  if ('role' in body) {
    return next(new AppError(403, 'FORBIDDEN', 'User role cannot be modified through this endpoint'));
  }

  if (typeof body.isActive !== 'boolean') {
    return next(new AppError(400, 'VALIDATION_ERROR', 'isActive must be a boolean'));
  }

  req.validatedBody = { isActive: body.isActive };
  return next();
}
