import { CookieOptions, NextFunction, Request, Response } from 'express';
import { getEnv } from '../config/env.js';
import { getClientIp, SESSION_COOKIE_NAME } from '../middleware/auth.js';
import { loginUser, logoutSession, registerUser } from '../services/authService.js';
import { generateCsrfToken } from '../utils/crypto.js';
import { UnauthorizedError } from '../utils/errors.js';
import { loginSchema, registerSchema } from '../validators/schemas.js';

function getSessionCookieOptions(expiresAt?: Date): CookieOptions {
  const env = getEnv();
  return {
    httpOnly: true,
    secure: env.NODE_ENV === 'production' || env.COOKIE_SECURE,
    sameSite: env.COOKIE_SAME_SITE,
    path: '/',
    ...(expiresAt ? { expires: expiresAt } : {}),
  };
}

export async function registerController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const parsed = registerSchema.parse(req.body);
    const result = await registerUser({
      fullName: parsed.fullName,
      email: parsed.email,
      password: parsed.password,
      ipAddress: getClientIp(req),
      userAgent: req.headers['user-agent'],
    });

    res.cookie(SESSION_COOKIE_NAME, result.sessionToken, getSessionCookieOptions(result.sessionExpiresAt));
    res.status(201).json({
      user: result.user,
      csrfToken: result.csrfToken,
    });
  } catch (err) {
    next(err);
  }
}

export async function loginController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const parsed = loginSchema.parse(req.body);
    const result = await loginUser({
      email: parsed.email,
      password: parsed.password,
      ipAddress: getClientIp(req),
      userAgent: req.headers['user-agent'],
    });

    res.cookie(SESSION_COOKIE_NAME, result.sessionToken, getSessionCookieOptions(result.sessionExpiresAt));
    res.status(200).json({
      user: result.user,
      csrfToken: result.csrfToken,
    });
  } catch (err) {
    next(err);
  }
}

export async function logoutController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user || !req.session) {
      throw new UnauthorizedError('Authentication required');
    }

    await logoutSession({
      sessionId: req.session.id,
      userId: req.user.id,
      ipAddress: getClientIp(req),
    });

    res.clearCookie(SESSION_COOKIE_NAME, getSessionCookieOptions());
    res.status(200).json({ message: 'Logged out successfully' });
  } catch (err) {
    next(err);
  }
}

export async function meController(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (!req.user || !req.session) {
      throw new UnauthorizedError('Authentication required');
    }

    res.status(200).json({
      user: req.user,
      session: {
        expiresAt: req.session.expiresAt,
        createdAt: req.session.createdAt,
      },
      csrfToken: generateCsrfToken(req.session.id),
    });
  } catch (err) {
    next(err);
  }
}
