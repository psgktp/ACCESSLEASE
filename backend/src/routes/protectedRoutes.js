import { Router } from 'express';
import { authenticate } from '../middleware/auth.js';
import { auditProtected, checkTerminalDenial, requireLease } from '../middleware/requireLease.js';
import ResourceContent from '../models/ResourceContent.js';
import { AppError } from '../utils/appError.js';
import { endpoint } from '../utils/apiInputs.js';
import { validateConfigUpdate } from '../validators/accessValidators.js';

const router = Router();
router.use(authenticate);

function protectedOperation(action) {
  return endpoint(async (req) => {
    const { resource, lease } = req.leaseAccess;
    const filter = { resourceId: resource._id, resourceKey: resource.key };
    let result;
    try {
      result = await action(req, filter);
    } catch (err) {
      await auditProtected(req, 'RESOURCE_OPERATION_FAILED', 'FAILURE', {
        ...req.leaseAccess, reason: err instanceof AppError ? err.code : 'OPERATION_ERROR',
      });
      throw err;
    }
    await auditProtected(req, 'RESOURCE_OPERATION_COMPLETED', 'SUCCESS', req.leaseAccess);
    return {
      data: {
        ...result,
        lease: { id: lease._id, remainingUsage: lease.maxUsage - lease.usedCount, expiresAt: lease.expiresAt },
      },
    };
  });
}

const readRecords = protectedOperation(async (_req, filter) => ({
  records: await ResourceContent.find(filter).sort({ recordKey: 1 }),
}));

for (const key of ['system-logs', 'operational-reports', 'app-config']) {
  router.route(`/${key}`)
    .head((_req, res, next) => {
      res.set('Allow', key === 'app-config' ? 'GET, PATCH' : 'GET');
      next(new AppError(405, 'METHOD_NOT_ALLOWED', 'HEAD is not supported on protected records'));
    })
    .get(requireLease(key, 'READ'), readRecords);
  router.get(`/${key}/denial-check`, checkTerminalDenial(key));
}

router.patch('/app-config', validateConfigUpdate, requireLease('app-config', 'UPDATE'), protectedOperation(
  async (req, filter) => {
    const { recordKey, changes } = req.configUpdate;
    const record = await ResourceContent.findOneAndUpdate(
      { ...filter, recordKey },
      { $set: { ...changes, updatedBy: req.user._id }, $inc: { version: 1 } },
      { returnDocument: 'after', runValidators: true },
    );
    if (!record) throw new AppError(404, 'NOT_FOUND', 'Configuration record not found');
    return { record };
  },
));

router.use(async (err, req, _res, next) => {
  if (err.statusCode === 401) {
    await auditProtected(req, 'RESOURCE_ACCESS_DENIED', 'DENIED', { reason: err.code });
  }
  next(err);
});

export default router;
