import AccessLease from '../models/AccessLease.js';
import Resource from '../models/Resource.js';
import { AppError } from '../utils/appError.js';
import { recordAuditEvent } from './auditService.js';

export const HISTORICAL_STATES = ['REVOKED', 'EXPIRED', 'EXHAUSTED'];
export const LEASE_STATES = [...HISTORICAL_STATES, 'SCHEDULED', 'UNAVAILABLE', 'ACTIVE'];

export function validTimeWindow(now = '$$NOW') {
  return [
    { $lte: ['$startsAt', now] },
    { $gt: ['$expiresAt', now] },
  ];
}

export function leaseSummaryPipeline(filter, now = '$$NOW') {
  return [
    { $match: filter },
    { $lookup: {
      from: Resource.collection.name, localField: 'resourceId', foreignField: '_id',
      pipeline: [{ $project: {
        _id: 0, id: '$_id', key: 1, name: 1, description: 1, isActive: 1, allowedPermissions: 1,
      } }],
      as: 'resource',
    } },
    { $set: { resource: { $ifNull: [{ $first: '$resource' }, null] } } },
    { $set: {
      effectiveState: { $switch: {
        branches: [
          { case: { $ne: [{ $ifNull: ['$revokedAt', null] }, null] }, then: 'REVOKED' },
          { case: { $lte: ['$expiresAt', now] }, then: 'EXPIRED' },
          { case: { $gte: ['$usedCount', '$maxUsage'] }, then: 'EXHAUSTED' },
          { case: { $gt: ['$startsAt', now] }, then: 'SCHEDULED' },
          { case: { $or: [
            { $ne: ['$resource.isActive', true] },
            { $eq: [
              { $size: { $setIntersection: ['$permissions', { $ifNull: ['$resource.allowedPermissions', []] }] } },
              0,
            ] },
          ] }, then: 'UNAVAILABLE' },
        ],
        default: 'ACTIVE',
      } },
      remainingUsage: { $max: [0, { $subtract: ['$maxUsage', '$usedCount'] }] },
      remainingSeconds: { $max: [0, { $ceil: { $divide: [{ $subtract: ['$expiresAt', now] }, 1000] } }] },
    } },
    { $unset: '__v' },
  ];
}

export async function leaseDetails(filter) {
  const [lease] = await AccessLease.aggregate(leaseSummaryPipeline(filter));
  if (!lease) throw new AppError(404, 'NOT_FOUND', 'Access lease not found');
  return lease;
}

export async function listLeases(filter, effectiveState, { page, limit, skip }) {
  const pipeline = leaseSummaryPipeline(filter);
  if (effectiveState) pipeline.push({ $match: { effectiveState } });
  const [{ data, count }] = await AccessLease.aggregate([
    ...pipeline,
    { $facet: {
      data: [{ $sort: { createdAt: -1, _id: -1 } }, { $skip: skip }, { $limit: limit }],
      count: [{ $count: 'total' }],
    } },
  ]);
  return { data, meta: { page, limit, total: count[0]?.total ?? 0 } };
}

export async function revokeLease(id, reason, actor) {
  const lease = await AccessLease.findOneAndUpdate(
    { _id: id, revokedAt: null },
    { $currentDate: { revokedAt: true }, $set: { revokedBy: actor.actorId, revocationReason: reason } },
    { returnDocument: 'after', runValidators: true },
  );
  if (!lease) {
    await leaseDetails({ _id: id });
    throw new AppError(409, 'LEASE_ALREADY_REVOKED', 'Access lease is already revoked');
  }
  await recordAuditEvent({
    ...actor, action: 'LEASE_REVOKED', outcome: 'SUCCESS', targetType: 'ACCESS_LEASE',
    targetId: id, leaseId: id, resourceId: lease.resourceId,
  });
  return leaseDetails({ _id: id });
}

export async function consumeUsage({ leaseId, userId, resourceId, permission }) {
  const identity = { _id: leaseId, userId, resourceId };
  const lease = await AccessLease.findOneAndUpdate({
    ...identity, permissions: permission, revokedAt: null,
    $expr: { $and: [
      ...validTimeWindow(),
      { $lt: ['$usedCount', '$maxUsage'] },
    ] },
  }, [{
    $set: { usedCount: { $add: ['$usedCount', 1] }, lastUsedAt: '$$NOW', updatedAt: '$$NOW' },
  }], { returnDocument: 'after', timestamps: false, updatePipeline: true });
  if (lease) return { lease };

  // The diagnostic read is scoped to the caller and never admits an operation.
  const current = await AccessLease.findOne(identity);
  if (!current) return { code: 'INVALID_LEASE' };
  const now = new Date();
  if (current.revokedAt) return { code: 'LEASE_REVOKED', lease: current };
  if (current.expiresAt <= now) return { code: 'LEASE_EXPIRED', lease: current };
  if (!current.permissions.includes(permission)) return { code: 'PERMISSION_DENIED', lease: current };
  if (current.usedCount >= current.maxUsage) return { code: 'LEASE_EXHAUSTED', lease: current };
  if (current.startsAt > now) return { code: 'LEASE_NOT_STARTED', lease: current };
  return { code: 'INVALID_LEASE', lease: current };
}
