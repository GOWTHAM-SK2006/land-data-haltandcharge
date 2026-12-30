import path from 'node:path';
import dotenv from 'dotenv';

// Load backend/.env reliably even when launched from the repository root
const backendRoot = path.resolve(__dirname, '..', '..');
dotenv.config({ path: path.join(backendRoot, '.env') });
dotenv.config();

const DEFAULT_PORT = 3000;
const DEFAULT_PG_PORT = 5432;
const DEFAULT_BUCKET = 'site-visit-photos';

function parsePort(raw: string | undefined, fallback: number): number {
  if (!raw) return fallback;
  const parsed = Number.parseInt(raw.trim(), 10);
  if (!Number.isFinite(parsed) || parsed < 1 || parsed > 65535) {
    return fallback;
  }
  return parsed;
}

export function normalizeOrigin(origin: string): string {
  return origin.trim().replace(/\/+$/, '');
}

function parseCorsOrigins(raw: string | undefined): string[] {
  if (!raw || raw.trim() === '') {
    return [];
  }
  return raw
    .split(',')
    .map(normalizeOrigin)
    .filter(Boolean);
}

const supabaseUrl = (process.env.SUPABASE_URL?.trim() ?? '').replace(/\/+$/, '');
const supabaseServiceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ?? '';
const databaseUrl = process.env.DATABASE_URL?.trim() ?? '';

const pgHost = process.env.PGHOST?.trim() ?? '';
const pgPort = parsePort(process.env.PGPORT, DEFAULT_PG_PORT);
const pgDatabase = process.env.PGDATABASE?.trim() ?? '';
const pgUser = process.env.PGUSER?.trim() ?? '';
const pgPassword = process.env.PGPASSWORD ?? '';

export const env = {
  port: parsePort(process.env.PORT, DEFAULT_PORT),
  host: process.env.HOST?.trim() || '0.0.0.0',
  nodeEnv: process.env.NODE_ENV ?? 'development',
  serveFrontend: process.env.SERVE_FRONTEND !== 'false',
  supabaseUrl,
  supabaseServiceRoleKey,
  databaseUrl,
  pg: {
    host: pgHost,
    port: pgPort,
    database: pgDatabase,
    user: pgUser,
    password: pgPassword,
  },
  storageBucket: process.env.SUPABASE_STORAGE_BUCKET?.trim() || DEFAULT_BUCKET,
  corsOrigins: parseCorsOrigins(process.env.CORS_ORIGIN),
  maxPhotoBytes: 10 * 1024 * 1024, // 10 MB per photograph
  maxPhotosPerRequest: 10,
  initialAdminEmail: (
    process.env.INITIAL_ADMIN_EMAIL?.trim() || 'haltandcharge@gmail.com'
  ).toLowerCase(),
  initialAdminPassword:
    process.env.INITIAL_ADMIN_PASSWORD || 'halt@123',
  sessionCookieName: 'hc_session',
  sessionTtlDays: 7,
} as const;

export function isSupabaseConfigured(): boolean {
  if (!env.supabaseUrl || !env.supabaseServiceRoleKey) {
    return false;
  }

  const placeholderMarkers = [
    'your_supabase_project_url',
    'your_supabase_service_role_key',
  ];

  if (
    placeholderMarkers.includes(env.supabaseUrl) ||
    placeholderMarkers.includes(env.supabaseServiceRoleKey)
  ) {
    return false;
  }

  try {
    const parsed = new URL(env.supabaseUrl);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function isPostgresConfigured(): boolean {
  if (
    env.pg.host &&
    env.pg.database &&
    env.pg.user &&
    env.pg.password &&
    !env.pg.password.includes('[YOUR-DATABASE-PASSWORD]')
  ) {
    return true;
  }

  if (
    env.databaseUrl &&
    !env.databaseUrl.includes('[YOUR-DATABASE-PASSWORD]')
  ) {
    try {
      const parsed = new URL(env.databaseUrl);
      return (
        parsed.protocol === 'postgres:' || parsed.protocol === 'postgresql:'
      );
    } catch {
      return false;
    }
  }

  return false;
}

export type DatabaseMode = 'supabase-sdk' | 'postgres' | 'unconfigured';

export function getDatabaseMode(): DatabaseMode {
  if (isSupabaseConfigured()) {
    return 'supabase-sdk';
  }
  if (isPostgresConfigured()) {
    return 'postgres';
  }
  return 'unconfigured';
}

export function isDirectSupabaseDbUrl(rawUrl: string): boolean {
  if (!rawUrl || rawUrl.includes('[YOUR-DATABASE-PASSWORD]')) {
    return false;
  }
  try {
    const parsed = new URL(rawUrl);
    return /^db\.[a-z0-9]+\.supabase\.co$/i.test(parsed.hostname);
  } catch {
    return false;
  }
}

export function isDirectSupabaseHost(hostname: string): boolean {
  return /^db\.[a-z0-9]+\.supabase\.co$/i.test(hostname.trim());
}
