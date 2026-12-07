import { Role } from '@prisma/client';
import { getEnv } from '../config/env.js';
import { prisma } from '../config/prisma.js';
import {
  generateCsrfToken,
  generateSessionToken,
  hashPassword,
  sha256Hex,
  verifyDummyPassword,
  verifyPassword,
} from '../utils/crypto.js';
import { ConflictError, UnauthorizedError } from '../utils/errors.js';
import { recordAuditEvent } from './auditService.js';

export interface SafeUserDto {
  id: string;
  fullName: string;
  email: string;
  role: Role;
  createdAt: Date;
}

export interface AuthResult {
  user: SafeUserDto;
  sessionToken: string;
  sessionExpiresAt: Date;
  csrfToken: string;
}

export async function registerUser(params: {
  fullName: string;
  email: string;
  password: string;
  ipAddress?: string;
  userAgent?: string;
}): Promise<AuthResult> {
  const normalizedEmail = params.email.trim().toLowerCase();
  const existing = await prisma.user.findUnique({
    where: { email: normalizedEmail },
    select: { id: true },
  });

  if (existing) {
    throw new ConflictError('An account with this email already exists');
  }

  const passwordHash = await hashPassword(params.password);
  const sessionToken = generateSessionToken();
  const tokenHash = sha256Hex(sessionToken);
  const ttlMs = getEnv().SESSION_TTL_HOURS * 60 * 60 * 1000;
  const sessionExpiresAt = new Date(Date.now() + ttlMs);

  const { user, session } = await prisma.$transaction(async (tx) => {
    const createdUser = await tx.user.create({
      data: {
        fullName: params.fullName.trim(),
        email: normalizedEmail,
        passwordHash,
        role: Role.USER,
      },
      select: {
        id: true,
        fullName: true,
        email: true,
        role: true,
        createdAt: true,
      },
    });

    const createdSession = await tx.session.create({
      data: {
        userId: createdUser.id,
        tokenHash,
        expiresAt: sessionExpiresAt,
        ipAddress: params.ipAddress?.slice(0, 64) ?? null,
        userAgent: params.userAgent?.slice(0, 512) ?? null,
      },
    });

    await recordAuditEvent(
      {
        actorUserId: createdUser.id,
        action: 'LOGIN',
        metadata: {
          method: 'register',
          ipAddress: params.ipAddress ?? null,
        },
      },
      tx
    );

    return { user: createdUser, session: createdSession };
  });

  return {
    user,
    sessionToken,
    sessionExpiresAt,
    csrfToken: generateCsrfToken(session.id),
  };
}

export async function loginUser(params: {
  email: string;
  password: string;
  ipAddress?: string;
  userAgent?: string;
}): Promise<AuthResult> {
  const normalizedEmail = params.email.trim().toLowerCase();

  const userRecord = await prisma.user.findUnique({
    where: { email: normalizedEmail },
  });

  if (!userRecord) {
    await verifyDummyPassword(params.password);
    await recordAuditEvent({
      actorUserId: null,
      action: 'FAILED_ACCESS_ATTEMPT',
      metadata: {
        reason: 'invalid_login_credentials',
        attemptedEmail: normalizedEmail,
        ipAddress: params.ipAddress ?? null,
      },
    });
    throw new UnauthorizedError('Invalid email or password', 'INVALID_CREDENTIALS');
  }

  const passwordValid = await verifyPassword(userRecord.passwordHash, params.password);
  if (!passwordValid) {
    await recordAuditEvent({
      actorUserId: userRecord.id,
      action: 'FAILED_ACCESS_ATTEMPT',
      metadata: {
        reason: 'invalid_login_password',
        ipAddress: params.ipAddress ?? null,
      },
    });
    throw new UnauthorizedError('Invalid email or password', 'INVALID_CREDENTIALS');
  }

  const sessionToken = generateSessionToken();
  const tokenHash = sha256Hex(sessionToken);
  const ttlMs = getEnv().SESSION_TTL_HOURS * 60 * 60 * 1000;
  const sessionExpiresAt = new Date(Date.now() + ttlMs);

  // Always issue a fresh session to prevent session fixation
  const session = await prisma.$transaction(async (tx) => {
    const createdSession = await tx.session.create({
      data: {
        userId: userRecord.id,
        tokenHash,
        expiresAt: sessionExpiresAt,
        ipAddress: params.ipAddress?.slice(0, 64) ?? null,
        userAgent: params.userAgent?.slice(0, 512) ?? null,
      },
    });

    await recordAuditEvent(
      {
        actorUserId: userRecord.id,
        action: 'LOGIN',
        metadata: {
          method: 'password',
          ipAddress: params.ipAddress ?? null,
        },
      },
      tx
    );

    return createdSession;
  });

  return {
    user: {
      id: userRecord.id,
      fullName: userRecord.fullName,
      email: userRecord.email,
      role: userRecord.role,
      createdAt: userRecord.createdAt,
    },
    sessionToken,
    sessionExpiresAt,
    csrfToken: generateCsrfToken(session.id),
  };
}

export async function logoutSession(params: {
  sessionId: string;
  userId: string;
  ipAddress?: string;
}): Promise<void> {
  await prisma.$transaction(async (tx) => {
    await tx.session.updateMany({
      where: { id: params.sessionId, revokedAt: null },
      data: { revokedAt: new Date() },
    });

    await recordAuditEvent(
      {
        actorUserId: params.userId,
        action: 'LOGOUT',
        metadata: {
          ipAddress: params.ipAddress ?? null,
        },
      },
      tx
    );
  });
}

export async function validateSessionToken(rawToken: string) {
  if (!rawToken || rawToken.length < 16) {
    return null;
  }

  const tokenHash = sha256Hex(rawToken);
  const session = await prisma.session.findUnique({
    where: { tokenHash },
    include: {
      user: {
        select: {
          id: true,
          fullName: true,
          email: true,
          role: true,
          createdAt: true,
        },
      },
    },
  });

  if (!session) return null;
  if (session.revokedAt !== null) return null;
  if (session.expiresAt <= new Date()) return null;

  return {
    session: {
      id: session.id,
      expiresAt: session.expiresAt,
      createdAt: session.createdAt,
    },
    user: session.user,
  };
}
