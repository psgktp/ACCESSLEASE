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

export async function listUsers({ role, isActive, page, limit }) {
  const filter = {};
  if (role !== undefined) filter.role = role;
  if (isActive !== undefined) filter.isActive = isActive;

  const skip = (page - 1) * limit;
  const [users, total] = await Promise.all([
    User.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit),
    User.countDocuments(filter),
  ]);

  return {
    users: users.map(formatUser),
    meta: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit) || 1,
    },
  };
}

export async function getUserById(userId) {
  const user = await User.findById(userId);
  if (!user) {
    throw new AppError(404, 'NOT_FOUND', 'User not found');
  }
  return formatUser(user);
}

export async function updateUserStatus({ userId, isActive, actor, ipAddress }) {
  if (userId === actor.id && isActive === false) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Administrators cannot deactivate their own account');
  }

  const user = await User.findById(userId);
  if (!user) {
    throw new AppError(404, 'NOT_FOUND', 'User not found');
  }

  const previousStatus = user.isActive;
  user.isActive = isActive;
  await user.save();

  await recordAuditEvent({
    actorId: actor._id,
    actorRole: actor.role,
    action: 'USER_STATUS_UPDATED',
    outcome: 'SUCCESS',
    targetType: 'USER',
    targetId: user._id,
    ipAddress,
    metadata: {
      previousStatus,
      newStatus: isActive,
    },
  });

  return formatUser(user);
}
