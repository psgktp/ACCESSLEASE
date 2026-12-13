import { Router } from 'express';
import { getUser, getUsers, patchUserStatus } from '../controllers/userController.js';
import { authenticate } from '../middleware/auth.js';
import { requireRole } from '../middleware/authorize.js';
import {
  validateUpdateUserStatus,
  validateUserIdParam,
  validateUserListQuery,
} from '../validators/userValidators.js';

const router = Router();

router.use(authenticate, requireRole('ADMIN'));

router.get('/', validateUserListQuery, getUsers);
router.get('/:id', validateUserIdParam, getUser);
router.patch('/:id/status', validateUserIdParam, validateUpdateUserStatus, patchUserStatus);

export default router;
