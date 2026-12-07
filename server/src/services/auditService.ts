import crypto from 'node:crypto';
import { AuditAction, AuditLog, Prisma } from '@prisma/client';
import { prisma } from '../config/prisma.js';
import { canonicalizeJson, computeAuditHash, GENESIS_HASH } from '../utils/crypto.js';

const AUDIT_ADVISORY_LOCK_KEY = 78249103;

export interface RecordAuditParams {
  actorUserId?: string | null;
  action: AuditAction;
  documentId?: string | null;
  targetUserId?: string | null;
  metadata?: Record<string, unknown>;
}

export interface AuditVerificationIssue {
  sequenceNumber: string;
  eventId: string;
  reason: string;
}

export interface AuditVerificationResult {
  valid: boolean;
  totalEntries: number;
  verifiedEntries: number;
  lastHash: string | null;
  firstInvalidSequence: string | null;
  issues: AuditVerificationIssue[];
  verifiedAt: string;
}

export async function recordAuditEvent(
  params: RecordAuditParams,
  tx?: Prisma.TransactionClient
) {
  const execute = async (client: Prisma.TransactionClient) => {
    // Serialize concurrent hash-chain writes across all transactions
    await client.$executeRawUnsafe(
      `SELECT pg_advisory_xact_lock(${AUDIT_ADVISORY_LOCK_KEY})`
    );

    const latest = await client.auditLog.findFirst({
      orderBy: { sequenceNumber: 'desc' },
      select: { sequenceNumber: true, currentHash: true },
    });

    const sequenceNumber = latest ? latest.sequenceNumber + 1n : 1n;
    const previousHash = latest ? latest.currentHash : GENESIS_HASH;
    const id = crypto.randomUUID();
    const createdAt = new Date();
    const sanitizedMeta = (canonicalizeJson(params.metadata ?? {}) ?? {}) as Prisma.InputJsonValue;

    const currentHash = computeAuditHash({
      sequenceNumber,
      id,
      actorUserId: params.actorUserId ?? null,
      action: params.action,
      documentId: params.documentId ?? null,
      targetUserId: params.targetUserId ?? null,
      createdAt,
      metadata: sanitizedMeta,
      previousHash,
    });

    return client.auditLog.create({
      data: {
        id,
        sequenceNumber,
        actorUserId: params.actorUserId ?? null,
        action: params.action,
        documentId: params.documentId ?? null,
        targetUserId: params.targetUserId ?? null,
        createdAt,
        metadata: sanitizedMeta,
        previousHash,
        currentHash,
      },
    });
  };

  if (tx) {
    return execute(tx);
  }

  return prisma.$transaction((innerTx) => execute(innerTx));
}

export async function verifyAuditChain(): Promise<AuditVerificationResult> {
  const batchSize = 500;
  let lastSeenSeq: bigint | null = null;
  let expectedSeq = 1n;
  let expectedPreviousHash = GENESIS_HASH;
  let totalEntries = 0;
  let verifiedEntries = 0;
  let lastHash: string | null = null;
  const issues: AuditVerificationIssue[] = [];

  while (true) {
    const rows: AuditLog[] = await prisma.auditLog.findMany({
      where: lastSeenSeq !== null ? { sequenceNumber: { gt: lastSeenSeq } } : undefined,
      orderBy: { sequenceNumber: 'asc' },
      take: batchSize,
    });

    if (rows.length === 0) break;

    for (const row of rows) {
      totalEntries += 1;
      let rowValid = true;

      if (row.sequenceNumber !== expectedSeq) {
        rowValid = false;
        issues.push({
          sequenceNumber: row.sequenceNumber.toString(),
          eventId: row.id,
          reason: `Sequence gap or reordering detected: expected ${expectedSeq.toString()}, found ${row.sequenceNumber.toString()}`,
        });
      }

      if (row.previousHash !== expectedPreviousHash) {
        rowValid = false;
        issues.push({
          sequenceNumber: row.sequenceNumber.toString(),
          eventId: row.id,
          reason: 'Previous hash mismatch: chain linkage broken',
        });
      }

      const recomputed = computeAuditHash({
        sequenceNumber: row.sequenceNumber,
        id: row.id,
        actorUserId: row.actorUserId,
        action: row.action,
        documentId: row.documentId,
        targetUserId: row.targetUserId,
        createdAt: row.createdAt,
        metadata: row.metadata,
        previousHash: row.previousHash,
      });

      if (recomputed !== row.currentHash) {
        rowValid = false;
        issues.push({
          sequenceNumber: row.sequenceNumber.toString(),
          eventId: row.id,
          reason: 'Event hash mismatch: record payload was modified',
        });
      }

      if (rowValid) {
        verifiedEntries += 1;
      }

      expectedSeq = row.sequenceNumber + 1n;
      expectedPreviousHash = row.currentHash;
      lastHash = row.currentHash;
      lastSeenSeq = row.sequenceNumber;
    }

    if (rows.length < batchSize) break;
  }

  return {
    valid: issues.length === 0,
    totalEntries,
    verifiedEntries,
    lastHash,
    firstInvalidSequence: issues.length > 0 ? issues[0].sequenceNumber : null,
    issues,
    verifiedAt: new Date().toISOString(),
  };
}
