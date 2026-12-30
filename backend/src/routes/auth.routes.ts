import { Router } from 'express';
import { createAuthController } from '../controllers/auth.controller';
import type { AuthService } from '../services/auth.service';

export function createAuthRouter(authService: AuthService): Router {
  const router = Router();
  const controller = createAuthController(authService);

  router.post('/login', controller.login);
  router.post('/logout', controller.logout);
  router.get('/me', controller.me);

  return router;
}
