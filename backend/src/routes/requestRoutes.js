import { Router } from 'express';
import AccessRequest, { REQUEST_STATUSES } from '../models/AccessRequest.js';
import { authenticate } from '../middleware/auth.js';
import { requireRole } from '../middleware/authorize.js';
import { auditActor } from '../services/auditService.js';
import { approveRequest, closeRequest, requestDetails, submitRequest } from '../services/requestService.js';
import { leaseDetails } from '../services/leaseService.js';
import { approvalInput, requestInput } from '../validators/accessValidators.js';
import { allowFields, choice, endpoint, listPage, objectId, pagination, textField } from '../utils/apiInputs.js';

const router = Router();
const adminOnly = requireRole('ADMIN');
router.use(authenticate);

router.post('/', endpoint(async (req) => ({
  message: 'Access request submitted',
  data: await submitRequest(requestInput(req.body), auditActor(req)),
}), 201));

router.get('/', endpoint(async (req) => {
  const isAdmin = req.user.role === 'ADMIN';
  const fields = ['status', 'resourceId'];
  if (isAdmin) fields.push('userId');
  const page = pagination(req.query, fields);
  const filter = isAdmin ? {} : { userId: req.user._id };
  if (req.query.status !== undefined) filter.status = choice(req.query.status, REQUEST_STATUSES, 'status');
  if (req.query.userId !== undefined) filter.userId = objectId(req.query.userId);
  if (req.query.resourceId !== undefined) filter.resourceId = objectId(req.query.resourceId);
  return listPage(AccessRequest, filter, page);
}));

router.get('/:id', endpoint(async (req) => {
  const filter = { _id: objectId(req.params.id) };
  if (req.user.role !== 'ADMIN') filter.userId = req.user._id;
  return { data: await requestDetails(filter) };
}));

router.patch('/:id/cancel', endpoint(async (req) => {
  allowFields(req.body, []);
  return {
    message: 'Access request cancelled',
    data: await closeRequest({ _id: objectId(req.params.id), userId: req.user._id }, 'CANCELLED', auditActor(req)),
  };
}));

router.post('/:id/approve', adminOnly, endpoint(async (req) => {
  const approved = await approveRequest(objectId(req.params.id), approvalInput(req.body), auditActor(req));
  return {
    message: 'Request approved and lease granted',
    data: { request: approved.request, lease: await leaseDetails({ _id: approved.lease._id }) },
  };
}));

router.post('/:id/reject', adminOnly, endpoint(async (req) => {
  const { reviewNote } = allowFields(req.body, ['reviewNote']);
  return {
    message: 'Access request rejected',
    data: await closeRequest(
      { _id: objectId(req.params.id) }, 'REJECTED', auditActor(req), textField(reviewNote, 1, 500, 'reviewNote'),
    ),
  };
}));

export default router;
