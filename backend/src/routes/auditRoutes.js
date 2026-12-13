import { Router } from 'express';
import { authenticate } from '../middleware/auth.js';
import AuditLog, { AUDIT_OUTCOMES } from '../models/AuditLog.js';
import { choice, endpoint, invalid, listPage, objectId, pagination } from '../utils/apiInputs.js';

const router = Router();
router.use(authenticate);

router.get('/', endpoint(async (req) => {
  const isAdmin = req.user.role === 'ADMIN';
  const fields = ['action', 'outcome', 'resourceId', 'leaseId'];
  if (isAdmin) fields.push('actorId');
  const page = pagination(req.query, fields);
  const filter = isAdmin ? {} : { actorId: req.user._id };
  const { action, outcome, resourceId, leaseId, actorId } = req.query;
  if (action !== undefined) {
    if (typeof action !== 'string' || !/^[A-Z][A-Z0-9_]{0,99}$/.test(action)) throw invalid('Invalid action filter');
    filter.action = action;
  }
  if (outcome !== undefined) filter.outcome = choice(outcome, AUDIT_OUTCOMES, 'outcome');
  if (resourceId !== undefined) filter.resourceId = objectId(resourceId);
  if (leaseId !== undefined) filter.leaseId = objectId(leaseId);
  if (actorId !== undefined) filter.actorId = objectId(actorId);
  return listPage(AuditLog, filter, page);
}));

export default router;
