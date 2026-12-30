import type { Request, Response, NextFunction } from 'express';
import { env } from '../config/env';
import { AppError } from '../middleware/errorHandler';
import { parseCookieValue, type AuthService } from '../services/auth.service';
import {
  clearFailedLogins,
  isLoginRateLimited,
  recordFailedLogin,
} from '../middleware/requireAuth';

function shouldUseSecureCookie(req: Request): boolean {
  const forwardedProto = req.headers['x-forwarded-proto'];
  if (typeof forwardedProto === 'string') {
    return forwardedProto.split(',')[0].trim() === 'https';
  }
  return req.secure;
}

export function createAuthController(authService: AuthService) {
  return {
    async login(
      req: Request,
      res: Response,
      next: NextFunction
    ): Promise<void> {
      try {
        const ip = req.ip || 'unknown';
        if (isLoginRateLimited(ip)) {
          throw new AppError(
            429,
            'Too many failed sign-in attempts. Please wait 15 minutes and try again.'
          );
        }

        const email =
          typeof req.body?.email === 'string' ? req.body.email.trim() : '';
        const password =
          typeof req.body?.password === 'string' ? req.body.password : '';

        if (!email || !password) {
          throw new AppError(
            400,
            'Please enter both your email address and password.'
          );
        }

        const result = await authService.login(email, password);
        if (!result) {
          recordFailedLogin(ip);
          throw new AppError(401, 'Invalid email address or password.');
        }

        clearFailedLogins(ip);

        res.cookie(env.sessionCookieName, result.sessionToken, {
          httpOnly: true,
          sameSite: 'lax',
          secure: shouldUseSecureCookie(req),
          path: '/',
          maxAge: env.sessionTtlDays * 24 * 60 * 60 * 1000,
        });

        res.status(200).json({
          user: result.user,
        });
      } catch (err) {
        next(err);
      }
    },

    async logout(
      req: Request,
      res: Response,
      next: NextFunction
    ): Promise<void> {
      try {
        const token = parseCookieValue(
          req.headers.cookie,
          env.sessionCookieName
        );
        await authService.logout(token);

        res.clearCookie(env.sessionCookieName, {
          httpOnly: true,
          sameSite: 'lax',
          secure: shouldUseSecureCookie(req),
          path: '/',
        });

        res.status(200).json({ loggedOut: true });
      } catch (err) {
        next(err);
      }
    },

    async me(
      req: Request,
      res: Response,
      next: NextFunction
    ): Promise<void> {
      try {
        const token = parseCookieValue(
          req.headers.cookie,
          env.sessionCookieName
        );
        const user = await authService.verifySession(token);
        if (!user) {
          throw new AppError(401, 'Authentication required.');
        }
        res.status(200).json({ user });
      } catch (err) {
        next(err);
      }
    },
  };
}
