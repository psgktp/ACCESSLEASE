import { AppError } from '../utils/appError.js';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const BCRYPT_MAX_BYTES = 72;

export function validateRegister(req, _res, next) {
  const body = req.body;
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return next(new AppError(400, 'VALIDATION_ERROR', 'Request body must be a JSON object'));
  }

  if ('role' in body) {
    return next(
      new AppError(403, 'FORBIDDEN', 'Role cannot be specified during public registration'),
    );
  }

  if (Object.keys(body).some((field) => !['name', 'email', 'password'].includes(field))) {
    return next(
      new AppError(400, 'VALIDATION_ERROR', 'Privileged or internal fields are not permitted'),
    );
  }

  const errors = [];
  const name = typeof body.name === 'string' ? body.name.trim() : '';
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  const password = typeof body.password === 'string' ? body.password : '';

  if (name.length < 2 || name.length > 80) {
    errors.push({ field: 'name', message: 'Name must be between 2 and 80 characters' });
  }
  if (!EMAIL_REGEX.test(email) || email.length > 120) {
    errors.push({ field: 'email', message: 'A valid email address is required' });
  }
  if (password.length < 8 || Buffer.byteLength(password, 'utf8') > BCRYPT_MAX_BYTES) {
    errors.push({ field: 'password', message: 'Password must be at least 8 characters and at most 72 UTF-8 bytes' });
  }

  if (errors.length > 0) {
    return next(new AppError(400, 'VALIDATION_ERROR', 'Invalid registration input', errors));
  }

  req.validatedBody = { name, email, password };
  return next();
}

export function validateLogin(req, _res, next) {
  const body = req.body;
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return next(new AppError(400, 'VALIDATION_ERROR', 'Request body must be a JSON object'));
  }

  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  const password = typeof body.password === 'string' ? body.password : '';

  if (Object.keys(body).some((field) => !['email', 'password'].includes(field)) ||
      email.length > 120 || !EMAIL_REGEX.test(email) || !password ||
      Buffer.byteLength(password, 'utf8') > BCRYPT_MAX_BYTES) {
    return next(
      new AppError(400, 'VALIDATION_ERROR', 'Valid email and password are required'),
    );
  }

  req.validatedBody = { email, password };
  return next();
}
