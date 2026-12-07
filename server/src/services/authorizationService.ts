import { PermissionLevel, Role } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../config/prisma.js';
import { ForbiddenError, NotFoundError } from '../utils/errors.js';
import { recordAuditEvent } from './auditService.js';

export type DocumentAction =
  | 'METADATA'
  | 'VIEW'
  | 'DOWNLOAD'
  | 'SHARE'
  | 'REVOKE'
  | 'LIST_PERMISSIONS'
  | 'DELETE'
  | 'AUDIT';

export interface AuthenticatedActor {
  id: string;
  email: string;
  fullName: string;
  role: Role;
}

export interface AuthorizedDocumentContext {
  document: {
    id: string;
    originalFilename: string;
    storageKey: string;
    fileSize: number;
    mimeType: string;
    sha256Checksum: string;
    ownerId: string;
    createdAt: Date;
    updatedAt: Date;
    owner: {
      id: string;
      fullName: string;
      email: string;
    };
  };
  accessLevel: 'OWNER' | 'ADMIN' | PermissionLevel;
  isOwner: boolean;
}

const uuidSchema = z.string().uuid();

function isOperationAllowed(
  action: DocumentAction,
  isOwner: boolean,
  isAdmin: boolean,
  permissionLevel: PermissionLevel | null
): boolean {
  switch (action) {
    case 'METADATA':
    case 'VIEW':
      return isOwner || permissionLevel === 'VIEW' || permissionLevel === 'DOWNLOAD';
    case 'DOWNLOAD':
      return isOwner || permissionLevel === 'DOWNLOAD';
    case 'SHARE':
      // Only the document owner can grant new sharing permissions
      return isOwner;
    case 'LIST_PERMISSIONS':
    case 'REVOKE':
    case 'DELETE':
    case 'AUDIT':
      // Owner or explicitly authorized ADMIN can manage/audit/revoke/delete
      return isOwner || isAdmin;
    default:
      return false;
  }
}

/**
 * Centralized server-side authorization enforcement (G1, G2, G3, G4).
 * Re-queries current PostgreSQL ownership and active permission state on every request.
 */
export async function authorizeDocumentAccess(params: {
  actor: AuthenticatedActor;
  documentId: string;
  action: DocumentAction;
  ipAddress?: string;
}): Promise<AuthorizedDocumentContext> {
  const { actor, documentId, action, ipAddress } = params;

  const uuidParsed = uuidSchema.safeParse(documentId);
  if (!uuidParsed.success) {
    await recordAuditEvent({
      actorUserId: actor.id,
      action: 'FAILED_ACCESS_ATTEMPT',
      documentId: null,
      metadata: {
        requestedAction: action,
        attemptedDocumentId: documentId.slice(0, 64),
        reason: 'malformed_document_id',
        ipAddress: ipAddress ?? null,
      },
    });
    throw new NotFoundError('Document not found');
  }

  const doc = await prisma.document.findUnique({
    where: { id: documentId },
    include: {
      owner: {
        select: {
          id: true,
          fullName: true,
          email: true,
        },
      },
      permissions: {
        where: {
          grantedUserId: actor.id,
          isActive: true,
        },
        take: 1,
      },
    },
  });

  if (!doc) {
    await recordAuditEvent({
      actorUserId: actor.id,
      action: 'FAILED_ACCESS_ATTEMPT',
      documentId: documentId,
      metadata: {
        requestedAction: action,
        reason: 'document_not_found',
        ipAddress: ipAddress ?? null,
      },
    });
    throw new NotFoundError('Document not found');
  }

  const isOwner = doc.ownerId === actor.id;
  const isAdmin = actor.role === Role.ADMIN;
  const activePermission = doc.permissions[0]?.permissionLevel ?? null;

  const allowed = isOperationAllowed(action, isOwner, isAdmin, activePermission);

  if (!allowed) {
    await recordAuditEvent({
      actorUserId: actor.id,
      action: 'FAILED_ACCESS_ATTEMPT',
      documentId: doc.id,
      metadata: {
        requestedAction: action,
        reason: 'unauthorized_document_access',
        actorRole: actor.role,
        activePermission,
        ipAddress: ipAddress ?? null,
      },
    });
    throw new ForbiddenError('You do not have permission to perform this action on the document');
  }

  let accessLevel: 'OWNER' | 'ADMIN' | PermissionLevel = 'OWNER';
  if (!isOwner) {
    if (activePermission) {
      accessLevel = activePermission;
    } else if (isAdmin) {
      accessLevel = 'ADMIN';
    }
  }

  return {
    document: {
      id: doc.id,
      originalFilename: doc.originalFilename,
      storageKey: doc.storageKey,
      fileSize: doc.fileSize,
      mimeType: doc.mimeType,
      sha256Checksum: doc.sha256Checksum,
      ownerId: doc.ownerId,
      createdAt: doc.createdAt,
      updatedAt: doc.updatedAt,
      owner: doc.owner,
    },
    accessLevel,
    isOwner,
  };
}
