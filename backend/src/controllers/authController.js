import {
  getAuthenticatedProfile,
  loginUser,
  registerDeveloper,
} from '../services/authService.js';
import { sendSuccess } from '../utils/apiResponse.js';

export async function register(req, res, next) {
  try {
    const result = await registerDeveloper({
      ...req.validatedBody,
      ipAddress: req.ip,
    });
    return sendSuccess(res, {
      statusCode: 201,
      message: 'User registered',
      data: result,
    });
  } catch (err) {
    return next(err);
  }
}

export async function login(req, res, next) {
  try {
    const result = await loginUser({
      ...req.validatedBody,
      ipAddress: req.ip,
    });
    return sendSuccess(res, {
      statusCode: 200,
      message: 'Login successful',
      data: result,
    });
  } catch (err) {
    return next(err);
  }
}

export async function getMe(req, res, next) {
  try {
    const user = await getAuthenticatedProfile(req.user.id);
    return sendSuccess(res, {
      statusCode: 200,
      message: 'Authenticated user',
      data: user,
    });
  } catch (err) {
    return next(err);
  }
}
