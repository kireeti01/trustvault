import { Prisma } from '@prisma/client';
import { getEnv } from '../config/env.js';
import { prisma } from '../config/prisma.js';
import { sha256Hex } from '../utils/crypto.js';
import { validateUploadedFile } from '../utils/fileValidation.js';
import { recordAuditEvent } from './auditService.js';
import { AuthenticatedActor, authorizeDocumentAccess } from './authorizationService.js';
import { generateUnpredictableStorageKey, getStorageProvider } from './storageService.js';

export interface SafeDocumentDto {
  id: string;
  originalFilename: string;
  fileSize: number;
  mimeType: string;
  ownerId: string;
  createdAt: Date;
  updatedAt: Date;
  activeShareCount?: number;
  owner?: {
    id: string;
    fullName: string;
    email: string;
  };
}

export async function uploadDocument(params: {
  actor: AuthenticatedActor;
  originalName: string;
  declaredMimeType: string;
  buffer: Buffer;
  ipAddress?: string;
}): Promise<SafeDocumentDto> {
  const env = getEnv();
  const validated = validateUploadedFile(
    params.originalName,
    params.declaredMimeType,
    params.buffer,
    env.MAX_FILE_SIZE_BYTES
  );

  const storageKey = generateUnpredictableStorageKey(validated.extension);
  const sha256Checksum = sha256Hex(params.buffer);
  const storage = getStorageProvider();

  await storage.uploadObject(storageKey, params.buffer, validated.canonicalMimeType);

  try {
    const doc = await prisma.$transaction(async (tx) => {
      const created = await tx.document.create({
        data: {
          originalFilename: validated.sanitizedFilename,
          storageKey,
          fileSize: params.buffer.length,
          mimeType: validated.canonicalMimeType,
          sha256Checksum,
          ownerId: params.actor.id,
        },
        select: {
          id: true,
          originalFilename: true,
          fileSize: true,
          mimeType: true,
          ownerId: true,
          createdAt: true,
          updatedAt: true,
        },
      });

      await recordAuditEvent(
        {
          actorUserId: params.actor.id,
          action: 'UPLOAD',
          documentId: created.id,
          metadata: {
            filename: created.originalFilename,
            mimeType: created.mimeType,
            fileSize: created.fileSize,
            sha256Checksum,
            ipAddress: params.ipAddress ?? null,
          },
        },
        tx
      );

      return created;
    });

    return {
      ...doc,
      activeShareCount: 0,
    };
  } catch (err) {
    // Prevent orphaned objects in private storage if DB transaction fails
    await storage.deleteObject(storageKey).catch(() => undefined);
    throw err;
  }
}

export async function listOwnedDocuments(ownerId: string): Promise<SafeDocumentDto[]> {
  const docs = await prisma.document.findMany({
    where: { ownerId },
    orderBy: { createdAt: 'desc' },
    select: {
      id: true,
      originalFilename: true,
      fileSize: true,
      mimeType: true,
      ownerId: true,
      createdAt: true,
      updatedAt: true,
      _count: {
        select: {
          permissions: {
            where: { isActive: true },
          },
        },
      },
    },
  });

  return docs.map((d) => ({
    id: d.id,
    originalFilename: d.originalFilename,
    fileSize: d.fileSize,
    mimeType: d.mimeType,
    ownerId: d.ownerId,
    createdAt: d.createdAt,
    updatedAt: d.updatedAt,
    activeShareCount: d._count.permissions,
  }));
}

export async function listSharedWithUserDocuments(userId: string) {
  const grants = await prisma.documentPermission.findMany({
    where: {
      grantedUserId: userId,
      isActive: true,
    },
    orderBy: { createdAt: 'desc' },
    include: {
      document: {
        select: {
          id: true,
          originalFilename: true,
          fileSize: true,
          mimeType: true,
          ownerId: true,
          createdAt: true,
          updatedAt: true,
          owner: {
            select: {
              id: true,
              fullName: true,
              email: true,
            },
          },
        },
      },
    },
  });

  return grants.map((grant) => ({
    id: grant.document.id,
    originalFilename: grant.document.originalFilename,
    fileSize: grant.document.fileSize,
    mimeType: grant.document.mimeType,
    ownerId: grant.document.ownerId,
    owner: grant.document.owner,
    permissionLevel: grant.permissionLevel,
    sharedAt: grant.createdAt,
    createdAt: grant.document.createdAt,
    updatedAt: grant.document.updatedAt,
  }));
}

export async function getDocumentMetadata(params: {
  actor: AuthenticatedActor;
  documentId: string;
  ipAddress?: string;
}) {
  const authz = await authorizeDocumentAccess({
    actor: params.actor,
    documentId: params.documentId,
    action: 'METADATA',
    ipAddress: params.ipAddress,
  });

  return {
    id: authz.document.id,
    originalFilename: authz.document.originalFilename,
    fileSize: authz.document.fileSize,
    mimeType: authz.document.mimeType,
    ownerId: authz.document.ownerId,
    owner: authz.document.owner,
    createdAt: authz.document.createdAt,
    updatedAt: authz.document.updatedAt,
    accessLevel: authz.accessLevel,
    isOwner: authz.isOwner,
  };
}

export async function getDocumentForView(params: {
  actor: AuthenticatedActor;
  documentId: string;
  ipAddress?: string;
}) {
  const authz = await authorizeDocumentAccess({
    actor: params.actor,
    documentId: params.documentId,
    action: 'VIEW',
    ipAddress: params.ipAddress,
  });

  const storage = getStorageProvider();
  const buffer = await storage.downloadObject(authz.document.storageKey);

  await recordAuditEvent({
    actorUserId: params.actor.id,
    action: 'VIEW',
    documentId: authz.document.id,
    metadata: {
      filename: authz.document.originalFilename,
      accessLevel: authz.accessLevel,
      ipAddress: params.ipAddress ?? null,
    },
  });

  return {
    buffer,
    mimeType: authz.document.mimeType,
    filename: authz.document.originalFilename,
    accessLevel: authz.accessLevel,
  };
}

export async function getDocumentForDownload(params: {
  actor: AuthenticatedActor;
  documentId: string;
  ipAddress?: string;
}) {
  const authz = await authorizeDocumentAccess({
    actor: params.actor,
    documentId: params.documentId,
    action: 'DOWNLOAD',
    ipAddress: params.ipAddress,
  });

  const storage = getStorageProvider();
  const buffer = await storage.downloadObject(authz.document.storageKey);

  await recordAuditEvent({
    actorUserId: params.actor.id,
    action: 'DOWNLOAD',
    documentId: authz.document.id,
    metadata: {
      filename: authz.document.originalFilename,
      accessLevel: authz.accessLevel,
      ipAddress: params.ipAddress ?? null,
    },
  });

  return {
    buffer,
    mimeType: authz.document.mimeType,
    filename: authz.document.originalFilename,
    accessLevel: authz.accessLevel,
  };
}

export async function deleteDocument(params: {
  actor: AuthenticatedActor;
  documentId: string;
  ipAddress?: string;
}): Promise<void> {
  const authz = await authorizeDocumentAccess({
    actor: params.actor,
    documentId: params.documentId,
    action: 'DELETE',
    ipAddress: params.ipAddress,
  });

  await prisma.$transaction(async (tx: Prisma.TransactionClient) => {
    await tx.$executeRaw`SELECT id FROM documents WHERE id = ${authz.document.id}::uuid FOR UPDATE`;

    await tx.document.delete({
      where: { id: authz.document.id },
    });

    await recordAuditEvent(
      {
        actorUserId: params.actor.id,
        action: 'DELETE',
        documentId: authz.document.id,
        metadata: {
          filename: authz.document.originalFilename,
          ownerId: authz.document.ownerId,
          deletedByRole: params.actor.role,
          ipAddress: params.ipAddress ?? null,
        },
      },
      tx
    );
  });

  const storage = getStorageProvider();
  await storage.deleteObject(authz.document.storageKey);
}
