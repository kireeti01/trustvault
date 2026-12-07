import { Role } from '@prisma/client';
import { NextFunction, Request, Response } from 'express';
import { z } from 'zod';
import { getEnv } from '../config/env.js';
import { recordAuditEvent } from '../services/auditService.js';
import { validateSessionToken } from '../services/authService.js';
import { verifyCsrfToken } from '../utils/crypto.js';
import { ForbiddenError, UnauthorizedError } from '../utils/errors.js';

export const SESSION_COOKIE_NAME = 'tv_session';
const uuidCheck = z.string().uuid();

export function getClientIp(req: Request): string {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.length > 0) {
    return forwarded.split(',')[0].trim().slice(0, 64);
  }
  return (req.ip || req.socket.remoteAddress || 'unknown').slice(0, 64);
}

export async function authenticate(req: Request, _res: Response, next: NextFunction): Promise<void> {
  try {
    const rawToken = req.cookies?.[SESSION_COOKIE_NAME] as string | undefined;
    if (!rawToken) {
      const candidateDocId =
        typeof req.params?.id === 'string' && uuidCheck.safeParse(req.params.id).success
          ? req.params.id
          : null;
      await recordAuditEvent({
        actorUserId: null,
        action: 'FAILED_ACCESS_ATTEMPT',
        documentId: candidateDocId,
        metadata: {
          reason: 'missing_session_cookie',
          method: req.method,
          path: req.originalUrl,
          ipAddress: getClientIp(req),
        },
      });
      throw new UnauthorizedError('Authentication required');
    }

    const validated = await validateSessionToken(rawToken);
    if (!validated) {
      const candidateDocId =
        typeof req.params?.id === 'string' && uuidCheck.safeParse(req.params.id).success
          ? req.params.id
          : null;
      await recordAuditEvent({
        actorUserId: null,
        action: 'FAILED_ACCESS_ATTEMPT',
        documentId: candidateDocId,
        metadata: {
          reason: 'invalid_or_expired_session',
          method: req.method,
          path: req.originalUrl,
          ipAddress: getClientIp(req),
        },
      });
      throw new UnauthorizedError('Session is invalid or has expired');
    }

    req.user = validated.user;
    req.session = validated.session;
    next();
  } catch (err) {
    next(err);
  }
}

export function requireRole(role: Role) {
  return async (req: Request, _res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.user) {
        throw new UnauthorizedError('Authentication required');
      }
      if (req.user.role !== role) {
        await recordAuditEvent({
          actorUserId: req.user.id,
          action: 'FAILED_ACCESS_ATTEMPT',
          metadata: {
            reason: 'insufficient_role',
            requiredRole: role,
            actualRole: req.user.role,
            method: req.method,
            path: req.originalUrl,
            ipAddress: getClientIp(req),
          },
        });
        throw new ForbiddenError('Administrator privileges required');
      }
      next();
    } catch (err) {
      next(err);
    }
  };
}

export async function verifyCsrf(req: Request, _res: Response, next: NextFunction): Promise<void> {
  try {
    const safeMethods = ['GET', 'HEAD', 'OPTIONS'];
    if (safeMethods.includes(req.method.toUpperCase())) {
      return next();
    }

    // Verify Origin header if supplied by browser
    const origin = req.headers.origin;
    const allowedOrigins = getEnv()
      .CORS_ORIGIN.split(',')
      .map((o) => o.trim())
      .filter(Boolean);
    if (origin && !allowedOrigins.includes(origin)) {
      await recordAuditEvent({
        actorUserId: req.user?.id ?? null,
        action: 'FAILED_ACCESS_ATTEMPT',
        metadata: {
          reason: 'csrf_origin_mismatch',
          origin,
          path: req.originalUrl,
          ipAddress: getClientIp(req),
        },
      });
      throw new ForbiddenError('Cross-origin request rejected', 'CSRF_ORIGIN_INVALID');
    }

    if (!req.session) {
      return next();
    }

    const csrfHeader = req.headers['x-csrf-token'];
    const token = typeof csrfHeader === 'string' ? csrfHeader : undefined;
    if (!verifyCsrfToken(req.session.id, token)) {
      await recordAuditEvent({
        actorUserId: req.user?.id ?? null,
        action: 'FAILED_ACCESS_ATTEMPT',
        metadata: {
          reason: 'csrf_token_invalid',
          method: req.method,
          path: req.originalUrl,
          ipAddress: getClientIp(req),
        },
      });
      throw new ForbiddenError('Invalid or missing CSRF token', 'CSRF_INVALID');
    }

    next();
  } catch (err) {
    next(err);
  }
}
