import crypto from 'node:crypto';
import { getSupabaseClient } from '../config/supabase';
import {
  ensurePostgresSchema,
  getPgPool,
  mapPgError,
} from '../config/postgres';
import { env, getDatabaseMode } from '../config/env';
import { AppError } from '../middleware/errorHandler';

export interface AuthUser {
  id: string;
  email: string;
  role: string;
}

export interface LoginResult {
  user: AuthUser;
  sessionToken: string;
  expiresAt: Date;
}

export interface AuthService {
  login(email: string, password: string): Promise<LoginResult | null>;
  verifySession(token: string | undefined): Promise<AuthUser | null>;
  logout(token: string | undefined): Promise<void>;
}

const SCRYPT_KEY_LENGTH = 64;

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto
    .scryptSync(password, salt, SCRYPT_KEY_LENGTH)
    .toString('hex');
  return `scrypt$${salt}$${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') {
    return false;
  }
  const [, salt, hashHex] = parts;
  if (!salt || !hashHex) {
    return false;
  }

  try {
    const expected = Buffer.from(hashHex, 'hex');
    const actual = crypto.scryptSync(password, salt, expected.length);
    if (actual.length !== expected.length) {
      return false;
    }
    return crypto.timingSafeEqual(actual, expected);
  } catch {
    return false;
  }
}

export function hashSessionToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export function parseCookieValue(
  cookieHeader: string | undefined,
  name: string
): string | undefined {
  if (!cookieHeader) return undefined;
  const pairs = cookieHeader.split(';');
  for (const pair of pairs) {
    const eqIndex = pair.indexOf('=');
    if (eqIndex < 0) continue;
    const key = pair.slice(0, eqIndex).trim();
    if (key === name) {
      const value = pair.slice(eqIndex + 1).trim();
      try {
        return decodeURIComponent(value);
      } catch {
        return value;
      }
    }
  }
  return undefined;
}

const UNCONFIGURED_MSG =
  'Database service is not configured yet. Set PGHOST/PGPORT/PGDATABASE/PGUSER/PGPASSWORD or SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY.';

let seedPromise: Promise<void> | null = null;

async function ensureInitialAdminSeeded(): Promise<void> {
  if (seedPromise) {
    return seedPromise;
  }

  seedPromise = (async () => {
    const mode = getDatabaseMode();
    if (mode === 'unconfigured') {
      throw new AppError(503, UNCONFIGURED_MSG);
    }

    const email = env.initialAdminEmail;
    const passwordHash = hashPassword(env.initialAdminPassword);

    if (mode === 'postgres') {
      await ensurePostgresSchema();
      const pool = getPgPool();
      const countRes = await pool.query<{ total: number }>(
        'SELECT COUNT(*)::int AS total FROM public.admin_users'
      );
      if (Number(countRes.rows[0]?.total ?? 0) === 0) {
        await pool.query(
          `INSERT INTO public.admin_users (email, password_hash, role)
           VALUES ($1, $2, 'admin')
           ON CONFLICT (email) DO NOTHING`,
          [email, passwordHash]
        );
      }
      return;
    }

    const supabase = getSupabaseClient();
    const { count, error } = await supabase
      .from('admin_users')
      .select('id', { count: 'exact', head: true });

    if (error) {
      throw new AppError(502, 'Unable to verify administrator account.');
    }

    if ((count ?? 0) === 0) {
      const { error: insertError } = await supabase
        .from('admin_users')
        .insert({
          email,
          password_hash: passwordHash,
          role: 'admin',
        });
      if (insertError && insertError.code !== '23505') {
        throw new AppError(502, 'Unable to initialize administrator account.');
      }
    }
  })().catch((err) => {
    seedPromise = null;
    throw mapPgError(err, 'Unable to initialize authentication service.');
  });

  return seedPromise;
}

export const databaseAuthService: AuthService = {
  async login(email: string, password: string): Promise<LoginResult | null> {
    const mode = getDatabaseMode();
    if (mode === 'unconfigured') {
      throw new AppError(503, UNCONFIGURED_MSG);
    }

    await ensureInitialAdminSeeded();

    const normalizedEmail = email.trim().toLowerCase();
    const sessionToken = crypto.randomBytes(32).toString('hex');
    const tokenHash = hashSessionToken(sessionToken);
    const expiresAt = new Date(
      Date.now() + env.sessionTtlDays * 24 * 60 * 60 * 1000
    );

    if (mode === 'postgres') {
      await ensurePostgresSchema();
      const pool = getPgPool();

      try {
        const userRes = await pool.query<{
          id: string;
          email: string;
          password_hash: string;
          role: string;
        }>(
          `SELECT id, email, password_hash, role
             FROM public.admin_users
            WHERE LOWER(email) = $1
            LIMIT 1`,
          [normalizedEmail]
        );

        const row = userRes.rows[0];
        if (!row || !verifyPassword(password, row.password_hash)) {
          return null;
        }

        // Remove expired sessions opportunistically and persist new session
        await pool.query(
          'DELETE FROM public.admin_sessions WHERE expires_at <= NOW()'
        );
        await pool.query(
          `INSERT INTO public.admin_sessions (token_hash, user_id, expires_at)
           VALUES ($1, $2, $3)`,
          [tokenHash, row.id, expiresAt.toISOString()]
        );

        return {
          user: { id: row.id, email: row.email, role: row.role },
          sessionToken,
          expiresAt,
        };
      } catch (err) {
        throw mapPgError(err, 'Unable to sign in right now. Please try again.');
      }
    }

    const supabase = getSupabaseClient();
    const { data: user, error: userErr } = await supabase
      .from('admin_users')
      .select('id, email, password_hash, role')
      .eq('email', normalizedEmail)
      .maybeSingle();

    if (userErr) {
      throw new AppError(502, 'Unable to sign in right now. Please try again.');
    }

    if (!user || !verifyPassword(password, String(user.password_hash))) {
      return null;
    }

    const { error: sessionErr } = await supabase
      .from('admin_sessions')
      .insert({
        token_hash: tokenHash,
        user_id: user.id,
        expires_at: expiresAt.toISOString(),
      });

    if (sessionErr) {
      throw new AppError(502, 'Unable to create session. Please try again.');
    }

    return {
      user: {
        id: String(user.id),
        email: String(user.email),
        role: String(user.role),
      },
      sessionToken,
      expiresAt,
    };
  },

  async verifySession(token: string | undefined): Promise<AuthUser | null> {
    if (!token || token.length < 32) {
      return null;
    }

    const mode = getDatabaseMode();
    if (mode === 'unconfigured') {
      throw new AppError(503, UNCONFIGURED_MSG);
    }

    const tokenHash = hashSessionToken(token);

    if (mode === 'postgres') {
      await ensurePostgresSchema();
      const pool = getPgPool();

      try {
        const res = await pool.query<{
          id: string;
          email: string;
          role: string;
        }>(
          `SELECT u.id, u.email, u.role
             FROM public.admin_sessions s
             JOIN public.admin_users u ON u.id = s.user_id
            WHERE s.token_hash = $1 AND s.expires_at > NOW()
            LIMIT 1`,
          [tokenHash]
        );
        const row = res.rows[0];
        return row ? { id: row.id, email: row.email, role: row.role } : null;
      } catch (err) {
        throw mapPgError(err, 'Unable to verify session.');
      }
    }

    const supabase = getSupabaseClient();
    const { data: session, error: sessionErr } = await supabase
      .from('admin_sessions')
      .select('user_id, expires_at')
      .eq('token_hash', tokenHash)
      .maybeSingle();

    if (sessionErr) {
      throw new AppError(502, 'Unable to verify session.');
    }

    if (!session || new Date(String(session.expires_at)).getTime() <= Date.now()) {
      return null;
    }

    const { data: user, error: userErr } = await supabase
      .from('admin_users')
      .select('id, email, role')
      .eq('id', session.user_id)
      .maybeSingle();

    if (userErr || !user) {
      return null;
    }

    return {
      id: String(user.id),
      email: String(user.email),
      role: String(user.role),
    };
  },

  async logout(token: string | undefined): Promise<void> {
    if (!token) return;
    const mode = getDatabaseMode();
    if (mode === 'unconfigured') return;

    const tokenHash = hashSessionToken(token);

    if (mode === 'postgres') {
      await ensurePostgresSchema();
      const pool = getPgPool();
      await pool
        .query('DELETE FROM public.admin_sessions WHERE token_hash = $1', [
          tokenHash,
        ])
        .catch(() => undefined);
      return;
    }

    const supabase = getSupabaseClient();
    await supabase
      .from('admin_sessions')
      .delete()
      .eq('token_hash', tokenHash);
  },
};
