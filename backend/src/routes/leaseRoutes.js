import { Router } from 'express';
import { authenticate } from '../middleware/auth.js';
import { requireRole } from '../middleware/authorize.js';
import { auditActor } from '../services/auditService.js';
import { HISTORICAL_STATES, LEASE_STATES, leaseDetails, listLeases, revokeLease } from '../services/leaseService.js';
import { allowFields, choice, endpoint, invalid, objectId, pagination, textField } from '../utils/apiInputs.js';

const router = Router();
router.use(authenticate);

router.get('/', endpoint(async (req) => {
  const isAdmin = req.user.role === 'ADMIN';
  const fields = ['effectiveState', 'history', 'resourceId'];
  if (isAdmin) fields.push('userId');
  const page = pagination(req.query, fields);
  const { effectiveState, history, resourceId, userId } = req.query;
  const filter = isAdmin ? {} : { userId: req.user._id };
  if (resourceId !== undefined) filter.resourceId = objectId(resourceId);
  if (userId !== undefined) filter.userId = objectId(userId);
  let state;
  if (effectiveState !== undefined) state = choice(effectiveState, LEASE_STATES, 'effectiveState');
  if (history !== undefined) {
    choice(history, ['true'], 'history');
    if (state) throw invalid('Use either history or effectiveState');
    state = { $in: HISTORICAL_STATES };
  }
  return listLeases(filter, state, page);
}));

router.get('/:id', endpoint(async (req) => {
  const filter = { _id: objectId(req.params.id) };
  if (req.user.role !== 'ADMIN') filter.userId = req.user._id;
  return { data: await leaseDetails(filter) };
}));

router.post('/:id/revoke', requireRole('ADMIN'), endpoint(async (req) => {
  const { reason } = allowFields(req.body, ['reason']);
  return {
    message: 'Access lease revoked',
    data: await revokeLease(objectId(req.params.id), textField(reason, 1, 500, 'reason'), auditActor(req)),
  };
}));

export default router;
