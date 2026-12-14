import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import config from '../config/env.js';
import User from '../models/User.js';
import { AppError } from '../utils/appError.js';
import { recordAuditEvent } from './auditService.js';

function formatUser(userDoc) {
  return {
    id: userDoc._id.toString(),
    name: userDoc.name,
    email: userDoc.email,
    role: userDoc.role,
    isActive: userDoc.isActive,
    createdAt: userDoc.createdAt,
    updatedAt: userDoc.updatedAt,
  };
}

function signToken(userDoc) {
  const expiresIn = userDoc.role === 'ADMIN' ? config.jwtAdminExpiresIn : config.jwtExpiresIn;
  return jwt.sign(
    {
      sub: userDoc._id.toString(),
      role: userDoc.role,
    },
    config.jwtSecret,
    {
      algorithm: 'HS256',
      expiresIn,
    },
  );
}

export async function registerDeveloper({ name, email, password, ipAddress }) {
  const existing = await User.findOne({ email });
  if (existing) {
    throw new AppError(409, 'CONFLICT', 'An account with this email already exists');
  }

  const passwordHash = await bcrypt.hash(password, config.bcryptSaltRounds);

  const user = await User.create({
    name,
    email,
    passwordHash,
    role: 'DEVELOPER',
    isActive: true,
  });

  const token = signToken(user);

  await recordAuditEvent({
    actorId: user._id,
    actorRole: user.role,
    action: 'AUTH_REGISTER',
    outcome: 'SUCCESS',
    targetType: 'USER',
    targetId: user._id,
    ipAddress,
    metadata: { email: user.email },
  });

  return {
    user: formatUser(user),
    token,
  };
}

export async function loginUser({ email, password, ipAddress }) {
  const user = await User.findOne({ email }).select('+passwordHash');

  if (!user) {
    await recordAuditEvent({
      actorId: null,
      actorRole: 'ANONYMOUS',
      action: 'AUTH_LOGIN_FAILED',
      outcome: 'FAILURE',
      targetType: 'USER',
      reason: 'INVALID_CREDENTIALS',
      ipAddress,
      metadata: { email },
    });
    throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password');
  }

  if (!user.isActive) {
    await recordAuditEvent({
      actorId: user._id,
      actorRole: user.role,
      action: 'AUTH_LOGIN_FAILED',
      outcome: 'DENIED',
      targetType: 'USER',
      targetId: user._id,
      reason: 'ACCOUNT_INACTIVE',
      ipAddress,
      metadata: { email: user.email },
    });
    throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password');
  }

  const passwordMatches = await bcrypt.compare(password, user.passwordHash);
  if (!passwordMatches) {
    await recordAuditEvent({
      actorId: user._id,
      actorRole: user.role,
      action: 'AUTH_LOGIN_FAILED',
      outcome: 'FAILURE',
      targetType: 'USER',
      targetId: user._id,
      reason: 'INVALID_CREDENTIALS',
      ipAddress,
      metadata: { email: user.email },
    });
    throw new AppError(401, 'INVALID_CREDENTIALS', 'Invalid email or password');
  }

  const token = signToken(user);

  await recordAuditEvent({
    actorId: user._id,
    actorRole: user.role,
    action: 'AUTH_LOGIN_SUCCESS',
    outcome: 'SUCCESS',
    targetType: 'USER',
    targetId: user._id,
    ipAddress,
    metadata: { email: user.email },
  });

  return {
    user: formatUser(user),
    token,
  };
}

export async function getAuthenticatedProfile(userId) {
  const user = await User.findById(userId);
  if (!user || !user.isActive) {
    throw new AppError(401, 'UNAUTHORIZED', 'Authenticated user not found or inactive');
  }
  return formatUser(user);
}
