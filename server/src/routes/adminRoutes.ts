import { Role } from '@prisma/client';
import { Router } from 'express';
import {
  adminAuditController,
  adminAuditVerifyController,
  adminStatsController,
} from '../controllers/adminController.js';
import { authenticate, requireRole } from '../middleware/auth.js';

export function createAdminRouter(): Router {
  const router = Router();

  router.use(authenticate);
  router.use(requireRole(Role.ADMIN));

  router.get('/stats', adminStatsController);
  router.get('/audit', adminAuditController);
  router.get('/audit/verify', adminAuditVerifyController);

  return router;
}
