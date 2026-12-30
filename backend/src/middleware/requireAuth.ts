import type { Request, Response, NextFunction } from 'express';
import { env } from '../config/env';
import {
  parseCookieValue,
  type AuthService,
  type AuthUser,
} from '../services/auth.service';

export interface AuthenticatedRequest extends Request {
  user?: AuthUser;
}

export function createRequireAuth(authService: AuthService) {
  return async function requireAuth(
    req: AuthenticatedRequest,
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
        res.status(401).json({
          error: 'Authentication required. Please sign in to continue.',
        });
        return;
      }
      req.user = user;
      next();
    } catch (err) {
      next(err);
    }
  };
}

// Lightweight per-IP sliding window limiter for failed sign-in attempts
const failedAttempts = new Map<string, number[]>();
const WINDOW_MS = 15 * 60 * 1000;
const MAX_FAILED_ATTEMPTS = 10;

export function isLoginRateLimited(ip: string): boolean {
  const now = Date.now();
  const timestamps = (failedAttempts.get(ip) ?? []).filter(
    (t) => now - t < WINDOW_MS
  );
  failedAttempts.set(ip, timestamps);
  return timestamps.length >= MAX_FAILED_ATTEMPTS;
}

export function recordFailedLogin(ip: string): void {
  const now = Date.now();
  const timestamps = (failedAttempts.get(ip) ?? []).filter(
    (t) => now - t < WINDOW_MS
  );
  timestamps.push(now);
  failedAttempts.set(ip, timestamps);
}

export function clearFailedLogins(ip: string): void {
  failedAttempts.delete(ip);
}
