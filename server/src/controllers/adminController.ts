import { NextFunction, Request, Response } from 'express';
import { getClientIp } from '../middleware/auth.js';
import {
  getAdminAuditLogs,
  getAdminDashboardStats,
  getDocumentAuditLogs,
  verifyAuditChain,
} from '../services/adminService.js';
import { UnauthorizedError } from '../utils/errors.js';
import { auditQuerySchema } from '../validators/schemas.js';

export async function getDocumentAuditController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) throw new UnauthorizedError();
    const filters = auditQuerySchema.parse(req.query);
    const logs = await getDocumentAuditLogs({
      actor: req.user,
      documentId: req.params.id,
      filters,
      ipAddress: getClientIp(req),
    });
    res.status(200).json({ logs });
  } catch (err) {
    next(err);
  }
}

export async function adminAuditController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const filters = auditQuerySchema.parse(req.query);
    const result = await getAdminAuditLogs(filters);
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
}

export async function adminAuditVerifyController(
  _req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const verification = await verifyAuditChain();
    res.status(200).json({ verification });
  } catch (err) {
    next(err);
  }
}

export async function adminStatsController(
  _req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const stats = await getAdminDashboardStats();
    res.status(200).json({ stats });
  } catch (err) {
    next(err);
  }
}
