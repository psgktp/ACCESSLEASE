import { Router } from 'express';
import {
  getResource,
  getResources,
  patchResource,
  postResource,
} from '../controllers/resourceController.js';
import { authenticate } from '../middleware/auth.js';
import { requireRole } from '../middleware/authorize.js';
import {
  validateCreateResource,
  validateResourceIdParam,
  validateUpdateResource,
} from '../validators/resourceValidators.js';

const router = Router();

router.use(authenticate);

router.get('/', getResources);
router.get('/:id', validateResourceIdParam, getResource);
router.post('/', requireRole('ADMIN'), validateCreateResource, postResource);
router.patch(
  '/:id',
  requireRole('ADMIN'),
  validateResourceIdParam,
  validateUpdateResource,
  patchResource,
);

export default router;
