import { AuditAction, Prisma } from '@prisma/client';
import { prisma } from '../config/prisma.js';
import { verifyAuditChain } from './auditService.js';
import { AuthenticatedActor, authorizeDocumentAccess } from './authorizationService.js';

export interface AuditFilterOptions {
  action?: AuditAction;
  documentId?: string;
  fromDate?: Date;
  toDate?: Date;
  limit?: number;
  offset?: number;
}

async function enrichAuditRows(
  rows: Array<{
    id: string;
    sequenceNumber: bigint;
    actorUserId: string | null;
    action: AuditAction;
    documentId: string | null;
    targetUserId: string | null;
    createdAt: Date;
    metadata: Prisma.JsonValue;
    previousHash: string;
    currentHash: string;
  }>
) {
  const userIds = new Set<string>();
  const docIds = new Set<string>();

  for (const r of rows) {
    if (r.actorUserId) userIds.add(r.actorUserId);
    if (r.targetUserId) userIds.add(r.targetUserId);
    if (r.documentId) docIds.add(r.documentId);
  }

  const [users, docs] = await Promise.all([
    userIds.size > 0
      ? prisma.user.findMany({
          where: { id: { in: Array.from(userIds) } },
          select: { id: true, fullName: true, email: true },
        })
      : Promise.resolve([]),
    docIds.size > 0
      ? prisma.document.findMany({
          where: { id: { in: Array.from(docIds) } },
          select: { id: true, originalFilename: true },
        })
      : Promise.resolve([]),
  ]);

  const userMap = new Map(users.map((u) => [u.id, u]));
  const docMap = new Map(docs.map((d) => [d.id, d]));

  return rows.map((r) => {
    const metaObj =
      r.metadata && typeof r.metadata === 'object' && !Array.isArray(r.metadata)
        ? (r.metadata as Record<string, unknown>)
        : {};
    const docRecord = r.documentId ? docMap.get(r.documentId) : undefined;
    const fallbackFilename =
      typeof metaObj.filename === 'string' ? metaObj.filename : undefined;

    return {
      id: r.id,
      sequenceNumber: r.sequenceNumber.toString(),
      actorUserId: r.actorUserId,
      actor: r.actorUserId ? userMap.get(r.actorUserId) ?? null : null,
      action: r.action,
      documentId: r.documentId,
      documentFilename: docRecord?.originalFilename ?? fallbackFilename ?? null,
      targetUserId: r.targetUserId,
      targetUser: r.targetUserId ? userMap.get(r.targetUserId) ?? null : null,
      createdAt: r.createdAt,
      metadata: r.metadata,
      previousHash: r.previousHash,
      currentHash: r.currentHash,
    };
  });
}

function buildDateWhere(fromDate?: Date, toDate?: Date): Prisma.DateTimeFilter | undefined {
  if (!fromDate && !toDate) return undefined;
  const filter: Prisma.DateTimeFilter = {};
  if (fromDate) filter.gte = fromDate;
  if (toDate) filter.lte = toDate;
  return filter;
}

export async function getDocumentAuditLogs(params: {
  actor: AuthenticatedActor;
  documentId: string;
  filters: AuditFilterOptions;
  ipAddress?: string;
}) {
  await authorizeDocumentAccess({
    actor: params.actor,
    documentId: params.documentId,
    action: 'AUDIT',
    ipAddress: params.ipAddress,
  });

  const where: Prisma.AuditLogWhereInput = {
    documentId: params.documentId,
    ...(params.filters.action ? { action: params.filters.action } : {}),
    ...(buildDateWhere(params.filters.fromDate, params.filters.toDate)
      ? { createdAt: buildDateWhere(params.filters.fromDate, params.filters.toDate) }
      : {}),
  };

  const rows = await prisma.auditLog.findMany({
    where,
    orderBy: { sequenceNumber: 'desc' },
    take: params.filters.limit ?? 100,
    skip: params.filters.offset ?? 0,
  });

  return enrichAuditRows(rows);
}

export async function getUserOwnedAuditLogs(params: {
  userId: string;
  filters: AuditFilterOptions;
}) {
  const ownedDocs = await prisma.document.findMany({
    where: { ownerId: params.userId },
    select: { id: true },
  });
  const ownedDocIds = ownedDocs.map((d) => d.id);

  const scopeFilter: Prisma.AuditLogWhereInput = params.filters.documentId
    ? {
        documentId: ownedDocIds.includes(params.filters.documentId)
          ? params.filters.documentId
          : '00000000-0000-0000-0000-000000000000',
      }
    : {
        OR: [
          ...(ownedDocIds.length > 0 ? [{ documentId: { in: ownedDocIds } }] : []),
          { actorUserId: params.userId, documentId: null },
        ],
      };

  const where: Prisma.AuditLogWhereInput = {
    AND: [
      scopeFilter,
      ...(params.filters.action ? [{ action: params.filters.action }] : []),
      ...(buildDateWhere(params.filters.fromDate, params.filters.toDate)
        ? [{ createdAt: buildDateWhere(params.filters.fromDate, params.filters.toDate) }]
        : []),
    ],
  };

  const rows = await prisma.auditLog.findMany({
    where,
    orderBy: { sequenceNumber: 'desc' },
    take: params.filters.limit ?? 100,
    skip: params.filters.offset ?? 0,
  });

  return enrichAuditRows(rows);
}

export async function getAdminAuditLogs(filters: AuditFilterOptions) {
  const where: Prisma.AuditLogWhereInput = {
    ...(filters.action ? { action: filters.action } : {}),
    ...(filters.documentId ? { documentId: filters.documentId } : {}),
    ...(buildDateWhere(filters.fromDate, filters.toDate)
      ? { createdAt: buildDateWhere(filters.fromDate, filters.toDate) }
      : {}),
  };

  const [rows, total] = await Promise.all([
    prisma.auditLog.findMany({
      where,
      orderBy: { sequenceNumber: 'desc' },
      take: filters.limit ?? 100,
      skip: filters.offset ?? 0,
    }),
    prisma.auditLog.count({ where }),
  ]);

  const enriched = await enrichAuditRows(rows);
  return {
    logs: enriched,
    total,
  };
}

export async function getAdminDashboardStats() {
  const since24h = new Date(Date.now() - 24 * 60 * 60 * 1000);

  const [
    totalUsers,
    totalDocuments,
    activeShares,
    totalAuditEvents,
    failedAccessAttempts24h,
    recentSecurityRows,
  ] = await Promise.all([
    prisma.user.count(),
    prisma.document.count(),
    prisma.documentPermission.count({ where: { isActive: true } }),
    prisma.auditLog.count(),
    prisma.auditLog.count({
      where: {
        action: 'FAILED_ACCESS_ATTEMPT',
        createdAt: { gte: since24h },
      },
    }),
    prisma.auditLog.findMany({
      where: {
        action: { in: ['FAILED_ACCESS_ATTEMPT', 'REVOKE', 'DELETE', 'SHARE'] },
      },
      orderBy: { sequenceNumber: 'desc' },
      take: 15,
    }),
  ]);

  const recentSecurityEvents = await enrichAuditRows(recentSecurityRows);

  return {
    totalUsers,
    totalDocuments,
    activeShares,
    totalAuditEvents,
    failedAccessAttempts24h,
    recentSecurityEvents,
  };
}

export { verifyAuditChain };
