import { Router } from 'express';
import {
  loginController,
  logoutController,
  meController,
  registerController,
} from '../controllers/authController.js';
import { authenticate, verifyCsrf } from '../middleware/auth.js';
import { createLoginRateLimiter } from '../middleware/rateLimit.js';

export function createAuthRouter(loginRateLimitMax?: number): Router {
  const router = Router();
  const loginLimiter = createLoginRateLimiter(loginRateLimitMax);

  router.post('/register', loginLimiter, verifyCsrf, registerController);
  router.post('/login', loginLimiter, verifyCsrf, loginController);
  router.post('/logout', authenticate, verifyCsrf, logoutController);
  router.get('/me', authenticate, meController);

  return router;
}
