import mongoose from 'mongoose';
import { RESOURCE_PERMISSIONS } from '../models/Resource.js';
import { AppError } from '../utils/appError.js';

const SLUG_REGEX = /^[a-z0-9-]+$/;
const POLICY_FIELDS = ['name', 'description', 'allowedPermissions', 'maxDurationMinutes', 'maxUsageLimit', 'isActive'];

export function validateResourceIdParam(req, _res, next) {
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
    return next(new AppError(400, 'INVALID_ID', 'Invalid resource identifier'));
  }
  return next();
}

function normalizePermissions(value, errors) {
  if (!Array.isArray(value) || value.length === 0) {
    errors.push({
      field: 'allowedPermissions',
      message: 'allowedPermissions must be a non-empty array',
    });
    return null;
  }

  const invalid = value.some((p) => typeof p !== 'string' || !RESOURCE_PERMISSIONS.includes(p));
  if (invalid) {
    errors.push({
      field: 'allowedPermissions',
      message: 'allowedPermissions may only contain READ and UPDATE',
    });
    return null;
  }

  return [...new Set(value)];
}

export function validateCreateResource(req, _res, next) {
  const body = req.body;
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return next(new AppError(400, 'VALIDATION_ERROR', 'Request body must be a JSON object'));
  }

  const errors = [];
  if (Object.keys(body).some((field) => field !== 'key' && !POLICY_FIELDS.includes(field))) {
    return next(new AppError(400, 'VALIDATION_ERROR', 'Unexpected resource field'));
  }
  const key = typeof body.key === 'string' ? body.key.trim().toLowerCase() : '';
  const name = typeof body.name === 'string' ? body.name.trim() : '';
  const description = typeof body.description === 'string' ? body.description.trim() : '';

  if (!SLUG_REGEX.test(key) || key.length < 2 || key.length > 64) {
    errors.push({
      field: 'key',
      message: 'key must be a lowercase alphanumeric slug (2-64 chars)',
    });
  }
  if (name.length < 3 || name.length > 100) {
    errors.push({ field: 'name', message: 'name must be between 3 and 100 characters' });
  }
  if (!description || description.length > 500) {
    errors.push({
      field: 'description',
      message: 'description is required and must not exceed 500 characters',
    });
  }

  const allowedPermissions = normalizePermissions(body.allowedPermissions, errors);

  const maxDurationMinutes =
    body.maxDurationMinutes !== undefined ? body.maxDurationMinutes : 120;
  if (
    !Number.isInteger(maxDurationMinutes) ||
    maxDurationMinutes < 1 ||
    maxDurationMinutes > 1440
  ) {
    errors.push({
      field: 'maxDurationMinutes',
      message: 'maxDurationMinutes must be an integer between 1 and 1440',
    });
  }

  const maxUsageLimit = body.maxUsageLimit !== undefined ? body.maxUsageLimit : 100;
  if (!Number.isInteger(maxUsageLimit) || maxUsageLimit < 1 || maxUsageLimit > 1000) {
    errors.push({
      field: 'maxUsageLimit',
      message: 'maxUsageLimit must be an integer between 1 and 1000',
    });
  }

  const isActive = body.isActive !== undefined ? body.isActive : true;
  if (typeof isActive !== 'boolean') {
    errors.push({ field: 'isActive', message: 'isActive must be a boolean' });
  }

  if (errors.length > 0) {
    return next(new AppError(400, 'VALIDATION_ERROR', 'Invalid resource configuration', errors));
  }

  req.validatedBody = {
    key,
    name,
    description,
    allowedPermissions,
    maxDurationMinutes,
    maxUsageLimit,
    isActive,
  };
  return next();
}

export function validateUpdateResource(req, _res, next) {
  const body = req.body;
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return next(new AppError(400, 'VALIDATION_ERROR', 'Request body must be a JSON object'));
  }
  if (Object.keys(body).some((field) => !POLICY_FIELDS.includes(field))) {
    return next(new AppError(400, 'VALIDATION_ERROR', 'Unexpected resource field'));
  }

  const errors = [];
  const update = {};

  if ('name' in body) {
    const name = typeof body.name === 'string' ? body.name.trim() : '';
    if (name.length < 3 || name.length > 100) {
      errors.push({ field: 'name', message: 'name must be between 3 and 100 characters' });
    } else {
      update.name = name;
    }
  }

  if ('description' in body) {
    const description = typeof body.description === 'string' ? body.description.trim() : '';
    if (!description || description.length > 500) {
      errors.push({
        field: 'description',
        message: 'description must be non-empty and at most 500 characters',
      });
    } else {
      update.description = description;
    }
  }

  if ('allowedPermissions' in body) {
    const perms = normalizePermissions(body.allowedPermissions, errors);
    if (perms) update.allowedPermissions = perms;
  }

  if ('maxDurationMinutes' in body) {
    if (
      !Number.isInteger(body.maxDurationMinutes) ||
      body.maxDurationMinutes < 1 ||
      body.maxDurationMinutes > 1440
    ) {
      errors.push({
        field: 'maxDurationMinutes',
        message: 'maxDurationMinutes must be an integer between 1 and 1440',
      });
    } else {
      update.maxDurationMinutes = body.maxDurationMinutes;
    }
  }

  if ('maxUsageLimit' in body) {
    if (
      !Number.isInteger(body.maxUsageLimit) ||
      body.maxUsageLimit < 1 ||
      body.maxUsageLimit > 1000
    ) {
      errors.push({
        field: 'maxUsageLimit',
        message: 'maxUsageLimit must be an integer between 1 and 1000',
      });
    } else {
      update.maxUsageLimit = body.maxUsageLimit;
    }
  }

  if ('isActive' in body) {
    if (typeof body.isActive !== 'boolean') {
      errors.push({ field: 'isActive', message: 'isActive must be a boolean' });
    } else {
      update.isActive = body.isActive;
    }
  }

  if (errors.length > 0) {
    return next(new AppError(400, 'VALIDATION_ERROR', 'Invalid resource update input', errors));
  }

  if (Object.keys(update).length === 0) {
    return next(new AppError(400, 'VALIDATION_ERROR', 'At least one updatable field is required'));
  }

  req.validatedBody = update;
  return next();
}
