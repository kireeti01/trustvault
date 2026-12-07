import { NextFunction, Request, Response } from 'express';
import { getClientIp } from '../middleware/auth.js';
import { getUserOwnedAuditLogs } from '../services/adminService.js';
import {
  deleteDocument,
  getDocumentForDownload,
  getDocumentForView,
  getDocumentMetadata,
  listOwnedDocuments,
  listSharedWithUserDocuments,
  uploadDocument,
} from '../services/documentService.js';
import { BadRequestError, UnauthorizedError } from '../utils/errors.js';
import { auditQuerySchema } from '../validators/schemas.js';

function encodeSafeHeaderFilename(filename: string): string {
  return filename.replace(/["\\\r\n]/g, '_');
}

export async function uploadDocumentController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) throw new UnauthorizedError();
    if (!req.file) {
      throw new BadRequestError('A document file must be provided under the "file" field');
    }

    const doc = await uploadDocument({
      actor: req.user,
      originalName: req.file.originalname,
      declaredMimeType: req.file.mimetype,
      buffer: req.file.buffer,
      ipAddress: getClientIp(req),
    });

    res.status(201).json({ document: doc });
  } catch (err) {
    next(err);
  }
}

export async function listOwnedDocumentsController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) throw new UnauthorizedError();
    const documents = await listOwnedDocuments(req.user.id);
    res.status(200).json({ documents });
  } catch (err) {
    next(err);
  }
}

export async function listSharedDocumentsController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) throw new UnauthorizedError();
    const documents = await listSharedWithUserDocuments(req.user.id);
    res.status(200).json({ documents });
  } catch (err) {
    next(err);
  }
}

export async function getDocumentMetadataController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) throw new UnauthorizedError();
    const document = await getDocumentMetadata({
      actor: req.user,
      documentId: req.params.id,
      ipAddress: getClientIp(req),
    });
    res.status(200).json({ document });
  } catch (err) {
    next(err);
  }
}

export async function viewDocumentController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) throw new UnauthorizedError();
    const payload = await getDocumentForView({
      actor: req.user,
      documentId: req.params.id,
      ipAddress: getClientIp(req),
    });

    const safeName = encodeSafeHeaderFilename(payload.filename);
    res.setHeader('Content-Type', payload.mimeType);
    res.setHeader('Content-Disposition', `inline; filename="${safeName}"`);
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");
    res.status(200).send(payload.buffer);
  } catch (err) {
    next(err);
  }
}

export async function downloadDocumentController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) throw new UnauthorizedError();
    const payload = await getDocumentForDownload({
      actor: req.user,
      documentId: req.params.id,
      ipAddress: getClientIp(req),
    });

    const safeName = encodeSafeHeaderFilename(payload.filename);
    res.setHeader('Content-Type', payload.mimeType);
    res.setHeader('Content-Disposition', `attachment; filename="${safeName}"`);
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.status(200).send(payload.buffer);
  } catch (err) {
    next(err);
  }
}

export async function deleteDocumentController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) throw new UnauthorizedError();
    await deleteDocument({
      actor: req.user,
      documentId: req.params.id,
      ipAddress: getClientIp(req),
    });
    res.status(200).json({ message: 'Document deleted permanently' });
  } catch (err) {
    next(err);
  }
}

export async function listMyAuditLogsController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user) throw new UnauthorizedError();
    const filters = auditQuerySchema.parse(req.query);
    const logs = await getUserOwnedAuditLogs({
      userId: req.user.id,
      filters,
    });
    res.status(200).json({ logs });
  } catch (err) {
    next(err);
  }
}
