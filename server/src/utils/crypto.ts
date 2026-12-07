import crypto from 'node:crypto';
import argon2 from 'argon2';
import { getEnv } from '../config/env.js';

export const GENESIS_HASH = '0'.repeat(64);

// Precomputed Argon2id dummy hash used to prevent user-enumeration timing attacks on login
const DUMMY_PASSWORD_HASH =
  '$argon2id$v=19$m=65536,t=3,p=1$c29tZXJhbmRvbXNhbHR2YWx1ZQ$1q2w3e4r5t6y7u8i9o0p1a2s3d4f5g6h7j8k9l0z1x2';

export async function hashPassword(password: string): Promise<string> {
  return argon2.hash(password, {
    type: argon2.argon2id,
    memoryCost: 65536,
    timeCost: 3,
    parallelism: 1,
  });
}

export async function verifyPassword(hash: string, password: string): Promise<boolean> {
  try {
    return await argon2.verify(hash, password);
  } catch {
    return false;
  }
}

export async function verifyDummyPassword(password: string): Promise<void> {
  try {
    await argon2.verify(DUMMY_PASSWORD_HASH, password);
  } catch {
    // Ignore errors on dummy verification
  }
}

export function generateSessionToken(): string {
  return crypto.randomBytes(32).toString('base64url');
}

export function sha256Hex(input: string | Buffer): string {
  return crypto.createHash('sha256').update(input).digest('hex');
}

export function generateCsrfToken(sessionId: string): string {
  const secret = getEnv().CSRF_SECRET;
  return crypto.createHmac('sha256', secret).update(sessionId).digest('hex');
}

export function verifyCsrfToken(sessionId: string, providedToken: string | undefined): boolean {
  if (!providedToken) return false;
  const expected = generateCsrfToken(sessionId);
  const expectedBuf = Buffer.from(expected, 'utf8');
  const providedBuf = Buffer.from(providedToken, 'utf8');
  if (expectedBuf.length !== providedBuf.length) return false;
  return crypto.timingSafeEqual(expectedBuf, providedBuf);
}

/**
 * Recursively sorts object keys so canonical JSON serialization matches
 * regardless of PostgreSQL JSONB key reordering.
 */
export function canonicalizeJson(value: unknown): unknown {
  if (value === null || value === undefined) {
    return null;
  }
  if (Array.isArray(value)) {
    return value.map((item) => canonicalizeJson(item));
  }
  if (typeof value === 'object') {
    const record = value as Record<string, unknown>;
    const sorted: Record<string, unknown> = {};
    for (const key of Object.keys(record).sort()) {
      const val = record[key];
      if (val !== undefined) {
        sorted[key] = canonicalizeJson(val);
      }
    }
    return sorted;
  }
  return value;
}

export interface AuditHashInput {
  sequenceNumber: bigint;
  id: string;
  actorUserId: string | null;
  action: string;
  documentId: string | null;
  targetUserId: string | null;
  createdAt: Date;
  metadata: unknown;
  previousHash: string;
}

export function computeAuditHash(input: AuditHashInput): string {
  const canonicalPayload = JSON.stringify({
    sequenceNumber: input.sequenceNumber.toString(),
    id: input.id,
    actorUserId: input.actorUserId ?? null,
    action: input.action,
    documentId: input.documentId ?? null,
    targetUserId: input.targetUserId ?? null,
    createdAt: input.createdAt.toISOString(),
    metadata: canonicalizeJson(input.metadata ?? {}),
    previousHash: input.previousHash,
  });

  return sha256Hex(canonicalPayload);
}
