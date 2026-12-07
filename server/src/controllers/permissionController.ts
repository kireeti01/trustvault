import { NextFunction, Request, Response } from 'express';
import { getClientIp } from '../middleware/auth.js';
import {
  listDocumentPermissions,
  revokeDocumentPermission,
  shareDocument,
} from '../services/permissionService.js';
import { UnauthorizedError } from '../utils/errors.js';
import { shareDocumentSchema } from '../validators/schemas.js';

export async function shareDocumentController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) throw new UnauthorizedError();
    const parsed = shareDocumentSchema.parse(req.body);
    const permission = await shareDocument({
      actor: req.user,
      documentId: req.params.id,
      recipientEmail: parsed.email,
      permissionLevel: parsed.permissionLevel,
      ipAddress: getClientIp(req),
    });
    res.status(201).json({ permission });
  } catch (err) {
    next(err);
  }
}

export async function listPermissionsController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) throw new UnauthorizedError();
    const permissions = await listDocumentPermissions({
      actor: req.user,
      documentId: req.params.id,
      ipAddress: getClientIp(req),
    });
    res.status(200).json({ permissions });
  } catch (err) {
    next(err);
  }
}

export async function revokePermissionController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) throw new UnauthorizedError();
    await revokeDocumentPermission({
      actor: req.user,
      documentId: req.params.id,
      targetUserId: req.params.userId,
      ipAddress: getClientIp(req),
    });
    res.status(200).json({ message: 'Document permission revoked immediately' });
  } catch (err) {
    next(err);
  }
}
