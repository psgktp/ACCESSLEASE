import mongoose from 'mongoose';
import { AppError } from './appError.js';
import { sendSuccess } from './apiResponse.js';

export function invalid(message) {
  return new AppError(400, 'VALIDATION_ERROR', message);
}

export function objectId(value) {
  if (typeof value !== 'string' || !mongoose.isObjectIdOrHexString(value)) {
    throw new AppError(400, 'INVALID_ID', 'Expected a 24-character hexadecimal identifier');
  }
  return new mongoose.Types.ObjectId(value);
}

export function allowFields(value, fields) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw invalid('Expected a JSON object');
  }
  if (Object.keys(value).some((key) => !fields.includes(key))) {
    throw invalid('Unexpected or unauthorized field');
  }
  return value;
}

export function integer(value, min, max, field) {
  if (!Number.isSafeInteger(value) || value < min || value > max) {
    throw invalid(`${field} must be an integer between ${min} and ${max}`);
  }
  return value;
}

export function textField(value, min, max, field) {
  if (typeof value !== 'string' || value.trim().length < min || value.trim().length > max) {
    throw invalid(`${field} must be text between ${min} and ${max} characters`);
  }
  return value.trim();
}

export function choice(value, values, field) {
  if (!values.includes(value)) throw invalid(`Invalid ${field}`);
  return value;
}

export function pagination(query, fields = []) {
  allowFields(query, ['page', 'limit', ...fields]);
  const read = (field, fallback, max) => {
    const value = query[field];
    if (value === undefined) return fallback;
    if (typeof value !== 'string' || !/^[0-9]+$/.test(value)) {
      throw invalid(`${field} must be a positive integer`);
    }
    return integer(Number(value), 1, max, field);
  };
  const page = read('page', 1, 10_000);
  const limit = read('limit', 20, 100);
  return { page, limit, skip: (page - 1) * limit };
}

export async function listPage(model, filter, { page, limit, skip }) {
  const [data, total] = await Promise.all([
    model.find(filter).sort({ createdAt: -1, _id: -1 }).skip(skip).limit(limit),
    model.countDocuments(filter),
  ]);
  return { data, meta: { page, limit, total } };
}

export function endpoint(handler, statusCode = 200) {
  return async (req, res, next) => {
    try {
      return sendSuccess(res, { statusCode, ...await handler(req) });
    } catch (err) {
      return next(err);
    }
  };
}
