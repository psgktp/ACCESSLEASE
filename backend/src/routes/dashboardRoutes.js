import { Router } from 'express';
import { authenticate } from '../middleware/auth.js';
import { dashboardStats } from '../services/dashboardService.js';
import { endpoint } from '../utils/apiInputs.js';

const router = Router();
router.get('/stats', authenticate, endpoint(async (req) => ({ data: await dashboardStats(req.user) })));

export default router;
