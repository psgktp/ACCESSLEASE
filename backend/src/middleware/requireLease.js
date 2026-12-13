import Resource from '../models/Resource.js';
import { AppError } from '../utils/appError.js';
import { objectId } from '../utils/apiInputs.js';
import { auditActor, recordAuditEvent } from '../services/auditService.js';
import { consumeUsage, HISTORICAL_STATES, leaseSummaryPipeline } from '../services/leaseService.js';
import AccessLease from '../models/AccessLease.js';

const DENIALS = {
  LEASE_REQUIRED: 'An access lease is required',
  INVALID_LEASE: 'The selected lease cannot authorize this operation',
  RESOURCE_UNAVAILABLE: 'The protected resource is unavailable',
  PERMISSION_DENIED: 'The required operation is not permitted',
  LEASE_REVOKED: 'The access lease has been revoked',
  LEASE_EXPIRED: 'The access lease has expired',
  LEASE_EXHAUSTED: 'The access lease has no remaining usage',
  LEASE_NOT_STARTED: 'The access lease has not started',
};

function selectLease(req) {
  const header = req.get('x-lease-id');
  const query = req.query.leaseId;
  if (header === undefined && query === undefined) return { code: 'LEASE_REQUIRED' };
  try {
    const leaseId = objectId(header ?? query);
    if (header !== undefined && query !== undefined && !leaseId.equals(objectId(query))) {
      return { code: 'INVALID_LEASE' };
    }
    return { leaseId };
  } catch {
    return { code: 'INVALID_LEASE' };
  }
}

export function auditProtected(req, action, outcome, context = {}) {
  const { lease, resource, permission, reason } = context;
  return recordAuditEvent({
    ...auditActor(req), action, outcome, reason,
    resourceId: resource?._id, leaseId: lease?._id,
    targetType: lease ? 'ACCESS_LEASE' : 'RESOURCE',
    targetId: lease?._id ?? resource?._id,
    metadata: permission ? { requiredPermission: permission } : {},
  });
}

export function requireLease(resourceKey, permission) {
  return async (req, _res, next) => {
    try {
      const selection = selectLease(req);
      let code = selection.code;
      let resource;
      let lease;

      if (!code) {
        resource = await Resource.findOne({ key: resourceKey, isActive: true });
        if (!resource) code = 'RESOURCE_UNAVAILABLE';
        else if (!resource.allowedPermissions.includes(permission)) code = 'PERMISSION_DENIED';
        else {
          ({ code, lease } = await consumeUsage({
            leaseId: selection.leaseId, userId: req.user._id, resourceId: resource._id, permission,
          }));
        }
      }

      const context = { lease, resource, permission };
      if (code) {
        await auditProtected(req, 'RESOURCE_ACCESS_DENIED', 'DENIED', { ...context, reason: code });
        return next(new AppError(403, code, DENIALS[code]));
      }

      req.leaseAccess = context;
      await auditProtected(req, 'RESOURCE_ACCESS_ADMITTED', 'SUCCESS', context);
      return next();
    } catch (err) {
      await auditProtected(req, 'RESOURCE_AUTHORIZATION_FAILED', 'FAILURE', { permission, reason: 'AUTHORIZATION_ERROR' });
      return next(err);
    }
  };
}

export function checkTerminalDenial(resourceKey) {
  return async (req, _res, next) => {
    try {
      const { code, leaseId } = selectLease(req);
      if (code) return next(new AppError(403, code, DENIALS[code]));
      const resource = await Resource.findOne({ key: resourceKey }).select('_id');
      if (!resource) return next(new AppError(403, 'INVALID_LEASE', DENIALS.INVALID_LEASE));
      const [lease] = await AccessLease.aggregate(leaseSummaryPipeline({
        _id: leaseId, userId: req.user._id, resourceId: resource._id,
      }));
      if (!lease) return next(new AppError(403, 'INVALID_LEASE', DENIALS.INVALID_LEASE));
      if (!HISTORICAL_STATES.includes(lease.effectiveState)) {
        return next(new AppError(409, 'LEASE_NOT_TERMINAL', 'The lease is not expired, exhausted, or revoked'));
      }
      const denial = `LEASE_${lease.effectiveState}`;
      await auditProtected(req, 'LEASE_DENIAL_CONFIRMED', 'DENIED', { lease, resource, reason: denial });
      return next(new AppError(403, denial, DENIALS[denial]));
    } catch (err) {
      return next(err);
    }
  };
}
