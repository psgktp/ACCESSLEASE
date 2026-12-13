import AuditLog from '../models/AuditLog.js';

const SENSITIVE_KEYS = new Set([
  'password',
  'passwordhash',
  'token',
  'jwt',
  'secret',
  'jwt_secret',
  'authorization',
  'cookie',
]);

/**
 * Recursively strip sensitive keys from audit metadata.
 */
function sanitizeMetadata(value) {
  if (value === null || value === undefined || typeof value !== 'object') {
    return value;
  }

  if (Array.isArray(value)) {
    return value.map(sanitizeMetadata);
  }

  const sanitized = Object.create(null);
  for (const [key, val] of Object.entries(value)) {
    if (SENSITIVE_KEYS.has(key.toLowerCase()) || ['__proto__', 'constructor', 'prototype'].includes(key)) {
      continue;
    }
    sanitized[key] = sanitizeMetadata(val);
  }
  return sanitized;
}

/**
 * Record an append-only security audit event.
 * Audit write failures are logged to stderr and do not crash the primary request flow.
 */
export async function recordAuditEvent({
  actorId = null,
  actorRole = 'ANONYMOUS',
  action,
  outcome,
  targetType = null,
  targetId = null,
  leaseId = null,
  resourceId = null,
  reason = null,
  ipAddress = null,
  metadata = {},
}) {
  try {
    return await AuditLog.create({
      actorId,
      actorRole,
      action,
      outcome,
      targetType,
      targetId,
      leaseId,
      resourceId,
      reason,
      ipAddress,
      metadata: sanitizeMetadata(metadata),
    });
  } catch (err) {
    console.error('[AuditLog] Failed to record audit event:', {
      action,
      outcome,
      errorType: err.name,
    });
    return null;
  }
}

export function auditActor(req) {
  return { actorId: req.user?._id, actorRole: req.user?.role, ipAddress: req.ip };
}
