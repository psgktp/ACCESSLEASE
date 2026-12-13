import AccessRequest from '../models/AccessRequest.js';
import AccessLease from '../models/AccessLease.js';
import Resource from '../models/Resource.js';
import { AppError } from '../utils/appError.js';
import { invalid } from '../utils/apiInputs.js';
import { recordAuditEvent } from './auditService.js';

function requestMissing() {
  return new AppError(404, 'NOT_FOUND', 'Access request not found');
}

function conflict(message = 'Access request is no longer pending') {
  return new AppError(409, 'REQUEST_CONFLICT', message);
}

async function activeResource(id) {
  const resource = await Resource.findOne({ _id: id, isActive: true });
  if (!resource) throw new AppError(404, 'NOT_FOUND', 'Active resource not found');
  return resource;
}

function checkTerms({ permissions, durationMinutes, maxUsage }, allowed, durationCap, usageCap) {
  if (permissions.some((permission) => !allowed.includes(permission))) {
    throw invalid('Permissions exceed the permitted scope');
  }
  if (durationMinutes > durationCap || maxUsage > usageCap) {
    throw invalid('Duration or usage exceeds the permitted limits');
  }
}

function auditRequest(action, entry, actor) {
  return recordAuditEvent({
    ...actor, action, outcome: 'SUCCESS', targetType: 'ACCESS_REQUEST', targetId: entry._id,
    resourceId: entry.resourceId,
  });
}

export async function submitRequest(input, actor) {
  const resource = await activeResource(input.resourceId);
  checkTerms({
    permissions: input.requestedPermissions,
    durationMinutes: input.requestedDurationMinutes,
    maxUsage: input.requestedMaxUsage,
  }, resource.allowedPermissions, resource.maxDurationMinutes, resource.maxUsageLimit);

  const entry = await AccessRequest.create({ ...input, userId: actor.actorId });
  await auditRequest('REQUEST_SUBMITTED', entry, actor);
  return entry;
}

export async function requestDetails(filter) {
  const entry = await AccessRequest.findOne(filter);
  if (!entry) throw requestMissing();
  return entry;
}

export async function closeRequest(filter, status, actor, reviewNote) {
  const update = status === 'REJECTED'
    ? { status, reviewedBy: actor.actorId, reviewedAt: new Date(), reviewNote }
    : { status };
  const entry = await AccessRequest.findOneAndUpdate(
    { ...filter, status: 'PENDING' }, { $set: update }, { returnDocument: 'after', runValidators: true },
  );
  if (!entry) {
    await requestDetails(filter);
    throw conflict();
  }
  await auditRequest(status === 'REJECTED' ? 'REQUEST_REJECTED' : 'REQUEST_CANCELLED', entry, actor);
  return entry;
}

function verifyRetry(entry, input) {
  const terms = entry.approvedTerms;
  const changesPermissions = input.permissions && (!terms ||
    input.permissions.length !== terms.permissions.length ||
    input.permissions.some((permission) => !terms.permissions.includes(permission)));
  if (changesPermissions ||
      (input.durationMinutes !== undefined && input.durationMinutes !== terms?.durationMinutes) ||
      (input.maxUsage !== undefined && input.maxUsage !== terms?.maxUsage) ||
      (input.reviewNote !== undefined && input.reviewNote !== entry.reviewNote)) {
    throw conflict('Approval is already recorded with different terms');
  }
}

async function ensureLease(entry, actor) {
  const filter = { requestId: entry._id };
  let lease = await AccessLease.findOne(filter);
  if (!lease && (entry.leaseId || !entry.approvedTerms || !entry.reviewedAt || !entry.reviewedBy)) {
    throw conflict('Recorded approval cannot be recovered automatically');
  }

  if (!lease) {
    await AccessLease.init();
    const { permissions, durationMinutes, maxUsage } = entry.approvedTerms;
    const startsAt = entry.reviewedAt;
    let inserted = false;
    try {
      const result = await AccessLease.updateOne(filter, {
        $setOnInsert: {
          userId: entry.userId, resourceId: entry.resourceId, grantedBy: entry.reviewedBy,
          permissions, startsAt, expiresAt: new Date(startsAt.getTime() + durationMinutes * 60_000),
          maxUsage, usedCount: 0, createdAt: startsAt, updatedAt: startsAt,
        },
      }, { upsert: true, runValidators: true, timestamps: false });
      inserted = result.upsertedCount === 1;
    } catch (err) {
      if (err.code !== 11000 || !err.keyPattern?.requestId) throw err;
    }
    lease = await AccessLease.findOne(filter).orFail();
    if (inserted) {
      await recordAuditEvent({
        ...actor, action: 'LEASE_CREATED', outcome: 'SUCCESS',
        targetType: 'ACCESS_LEASE', targetId: lease._id, leaseId: lease._id, resourceId: entry.resourceId,
      });
    }
  }

  if (entry.leaseId && !entry.leaseId.equals(lease._id)) throw conflict('Approval has a conflicting lease link');
  if (!entry.leaseId) {
    await AccessRequest.updateOne(
      { _id: entry._id, status: 'APPROVED', leaseId: null }, { $set: { leaseId: lease._id } },
    );
    entry = await requestDetails({ _id: entry._id });
    if (!entry.leaseId?.equals(lease._id)) throw conflict('Approval has a conflicting lease link');
  }
  return { request: entry, lease };
}

export async function approveRequest(id, input, actor) {
  const filter = { _id: id };
  let entry = await requestDetails(filter);
  if (entry.userId.equals(actor.actorId)) {
    throw new AppError(403, 'FORBIDDEN', 'You cannot approve your own access request');
  }

  if (entry.status === 'PENDING') {
    const approvedTerms = {
      permissions: input.permissions ?? entry.requestedPermissions,
      durationMinutes: input.durationMinutes ?? entry.requestedDurationMinutes,
      maxUsage: input.maxUsage ?? entry.requestedMaxUsage,
    };
    checkTerms(approvedTerms, entry.requestedPermissions, entry.requestedDurationMinutes, entry.requestedMaxUsage);
    const resource = await activeResource(entry.resourceId);
    checkTerms(approvedTerms, resource.allowedPermissions, resource.maxDurationMinutes, resource.maxUsageLimit);
    const approved = await AccessRequest.findOneAndUpdate(
      { ...filter, status: 'PENDING' },
      { $set: {
        status: 'APPROVED', approvedTerms, reviewedBy: actor.actorId,
        reviewedAt: new Date(), reviewNote: input.reviewNote ?? null,
      } },
      { returnDocument: 'after', runValidators: true },
    );
    if (approved) await auditRequest('REQUEST_APPROVED', approved, actor);
    entry = approved ?? await requestDetails(filter);
  }
  if (entry.status !== 'APPROVED') throw conflict();
  verifyRetry(entry, input);
  return ensureLease(entry, actor);
}
