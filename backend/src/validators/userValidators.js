import mongoose from 'mongoose';
import { USER_ROLES } from '../models/User.js';
import { AppError } from '../utils/appError.js';
import { pagination } from '../utils/apiInputs.js';

export function validateUserIdParam(req, _res, next) {
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
    return next(new AppError(400, 'INVALID_ID', 'Invalid user identifier'));
  }
  return next();
}

export function validateUserListQuery(req, _res, next) {
  const query = {};
  let page;
  let limit;
  try {
    ({ page, limit } = pagination(req.query, ['role', 'isActive']));
  } catch (err) {
    return next(err);
  }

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
  if (Object.keys(body).some((field) => field !== 'isActive')) {
    return next(new AppError(400, 'VALIDATION_ERROR', 'Unexpected user status field'));
  }

  if (typeof body.isActive !== 'boolean') {
    return next(new AppError(400, 'VALIDATION_ERROR', 'isActive must be a boolean'));
  }

  req.validatedBody = { isActive: body.isActive };
  return next();
}
