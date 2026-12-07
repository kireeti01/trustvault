import { PermissionLevel, Prisma } from '@prisma/client';
import { z } from 'zod';
import { prisma } from '../config/prisma.js';
import { BadRequestError, NotFoundError } from '../utils/errors.js';
import { recordAuditEvent } from './auditService.js';
import { AuthenticatedActor, authorizeDocumentAccess } from './authorizationService.js';

const uuidSchema = z.string().uuid();

export async function shareDocument(params: {
  actor: AuthenticatedActor;
  documentId: string;
  recipientEmail: string;
  permissionLevel: PermissionLevel;
  ipAddress?: string;
}) {
  const authz = await authorizeDocumentAccess({
    actor: params.actor,
    documentId: params.documentId,
    action: 'SHARE',
    ipAddress: params.ipAddress,
  });

  const normalizedEmail = params.recipientEmail.trim().toLowerCase();
  const recipient = await prisma.user.findUnique({
    where: { email: normalizedEmail },
    select: {
      id: true,
      fullName: true,
      email: true,
    },
  });

  if (!recipient) {
    throw new NotFoundError('No registered user found with that email address');
  }

  if (recipient.id === params.actor.id) {
    throw new BadRequestError('Document owners already have full access and cannot share with themselves');
  }

  const permission = await prisma.$transaction(async (tx: Prisma.TransactionClient) => {
    // Serialize concurrent share/revoke operations on the same document
    await tx.$executeRaw`SELECT id FROM documents WHERE id = ${authz.document.id}::uuid FOR UPDATE`;

    const now = new Date();
    await tx.documentPermission.updateMany({
      where: {
        documentId: authz.document.id,
        grantedUserId: recipient.id,
        isActive: true,
      },
      data: {
        isActive: false,
        revokedAt: now,
      },
    });

    const created = await tx.documentPermission.create({
      data: {
        documentId: authz.document.id,
        grantedUserId: recipient.id,
        grantedById: params.actor.id,
        permissionLevel: params.permissionLevel,
        isActive: true,
        revokedAt: null,
      },
      include: {
        grantedUser: {
          select: {
            id: true,
            fullName: true,
            email: true,
          },
        },
      },
    });

    await recordAuditEvent(
      {
        actorUserId: params.actor.id,
        action: 'SHARE',
        documentId: authz.document.id,
        targetUserId: recipient.id,
        metadata: {
          filename: authz.document.originalFilename,
          recipientEmail: recipient.email,
          permissionLevel: params.permissionLevel,
          ipAddress: params.ipAddress ?? null,
        },
      },
      tx
    );

    return created;
  });

  return {
    id: permission.id,
    documentId: permission.documentId,
    grantedUserId: permission.grantedUserId,
    grantedUser: permission.grantedUser,
    permissionLevel: permission.permissionLevel,
    isActive: permission.isActive,
    createdAt: permission.createdAt,
  };
}

export async function listDocumentPermissions(params: {
  actor: AuthenticatedActor;
  documentId: string;
  ipAddress?: string;
}) {
  const authz = await authorizeDocumentAccess({
    actor: params.actor,
    documentId: params.documentId,
    action: 'LIST_PERMISSIONS',
    ipAddress: params.ipAddress,
  });

  const permissions = await prisma.documentPermission.findMany({
    where: {
      documentId: authz.document.id,
      isActive: true,
    },
    orderBy: { createdAt: 'desc' },
    include: {
      grantedUser: {
        select: {
          id: true,
          fullName: true,
          email: true,
        },
      },
      grantedBy: {
        select: {
          id: true,
          fullName: true,
          email: true,
        },
      },
    },
  });

  return permissions.map((p) => ({
    id: p.id,
    documentId: p.documentId,
    grantedUserId: p.grantedUserId,
    grantedUser: p.grantedUser,
    grantedBy: p.grantedBy,
    permissionLevel: p.permissionLevel,
    isActive: p.isActive,
    createdAt: p.createdAt,
    revokedAt: p.revokedAt,
  }));
}

export async function revokeDocumentPermission(params: {
  actor: AuthenticatedActor;
  documentId: string;
  targetUserId: string;
  ipAddress?: string;
}): Promise<void> {
  const authz = await authorizeDocumentAccess({
    actor: params.actor,
    documentId: params.documentId,
    action: 'REVOKE',
    ipAddress: params.ipAddress,
  });

  if (!uuidSchema.safeParse(params.targetUserId).success) {
    throw new NotFoundError('Active permission not found for target user');
  }

  await prisma.$transaction(async (tx: Prisma.TransactionClient) => {
    await tx.$executeRaw`SELECT id FROM documents WHERE id = ${authz.document.id}::uuid FOR UPDATE`;

    const result = await tx.documentPermission.updateMany({
      where: {
        documentId: authz.document.id,
        grantedUserId: params.targetUserId,
        isActive: true,
      },
      data: {
        isActive: false,
        revokedAt: new Date(),
      },
    });

    if (result.count === 0) {
      throw new NotFoundError('No active permission found for this user on this document');
    }

    await recordAuditEvent(
      {
        actorUserId: params.actor.id,
        action: 'REVOKE',
        documentId: authz.document.id,
        targetUserId: params.targetUserId,
        metadata: {
          filename: authz.document.originalFilename,
          revokedByRole: params.actor.role,
          ipAddress: params.ipAddress ?? null,
        },
      },
      tx
    );
  });
}
