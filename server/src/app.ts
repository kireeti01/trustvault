import cookieParser from 'cookie-parser';
import cors from 'cors';
import express, { Express } from 'express';
import helmet from 'helmet';
import { getEnv } from './config/env.js';
import { errorHandler } from './middleware/errorHandler.js';
import { createApiRateLimiter } from './middleware/rateLimit.js';
import { createAdminRouter } from './routes/adminRoutes.js';
import { createAuthRouter } from './routes/authRoutes.js';
import { createDocumentRouter } from './routes/documentRoutes.js';

export interface CreateAppOptions {
  loginRateLimitMax?: number;
  apiRateLimitMax?: number;
}

export function createApp(options?: CreateAppOptions): Express {
  const env = getEnv();
  const app = express();

  app.set('trust proxy', 1);
  app.disable('x-powered-by');

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'none'"],
          frameAncestors: ["'none'"],
        },
      },
    })
  );

  const allowedOrigins = env.CORS_ORIGIN.split(',')
    .map((o) => o.trim())
    .filter(Boolean);

  app.use(
    cors({
      origin(origin, callback) {
        // Allow requests with no Origin (e.g., server-to-server, curl, Supertest)
        if (!origin || allowedOrigins.includes(origin)) {
          callback(null, true);
          return;
        }
        callback(new Error('CORS origin not allowed'));
      },
      credentials: true,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'X-CSRF-Token'],
      exposedHeaders: ['Content-Disposition'],
    })
  );

  app.use(express.json({ limit: '64kb' }));
  app.use(cookieParser());
  app.use('/api', createApiRateLimiter(options?.apiRateLimitMax));

  app.get('/api/health', (_req, res) => {
    res.status(200).json({ status: 'ok', service: 'trustvault-api' });
  });

  app.use('/api/auth', createAuthRouter(options?.loginRateLimitMax));
  app.use('/api/documents', createDocumentRouter());
  app.use('/api/admin', createAdminRouter());

  app.use('/api', (_req, res) => {
    res.status(404).json({
      error: {
        code: 'NOT_FOUND',
        message: 'API endpoint not found',
      },
    });
  });

  app.use(errorHandler);

  return app;
}
