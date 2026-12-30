import { Pool } from 'pg';
import { env, isPostgresConfigured } from './env';
import { AppError } from '../middleware/errorHandler';

let cachedPool: Pool | null = null;
let schemaReadyPromise: Promise<void> | null = null;

function isLocalHost(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  return lower === 'localhost' || lower === '127.0.0.1' || lower === '::1';
}

export function getPgPool(): Pool {
  if (!isPostgresConfigured()) {
    throw new AppError(
      503,
      'Database service is not configured yet. Set PGHOST/PGPORT/PGDATABASE/PGUSER/PGPASSWORD or SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY.'
    );
  }

  if (!cachedPool) {
    if (env.pg.host && env.pg.database && env.pg.user && env.pg.password) {
      cachedPool = new Pool({
        host: env.pg.host,
        port: env.pg.port,
        database: env.pg.database,
        user: env.pg.user,
        password: env.pg.password,
        ssl: isLocalHost(env.pg.host)
          ? false
          : { rejectUnauthorized: false },
        max: 10,
        idleTimeoutMillis: 30_000,
        connectionTimeoutMillis: 15_000,
      });
    } else {
      const parsed = new URL(env.databaseUrl);
      cachedPool = new Pool({
        connectionString: env.databaseUrl,
        ssl: isLocalHost(parsed.hostname)
          ? false
          : { rejectUnauthorized: false },
        max: 10,
        idleTimeoutMillis: 30_000,
        connectionTimeoutMillis: 15_000,
      });
    }

    cachedPool.on('error', (err) => {
      console.error('[Postgres] Idle client error:', err.message);
    });
  }

  return cachedPool;
}

const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS public.site_visits (
  id UUID PRIMARY KEY,
  visit_date DATE NOT NULL,
  lead_owner TEXT NOT NULL,
  location TEXT NOT NULL,
  google_maps_link TEXT NOT NULL,
  latitude DECIMAL(9, 6) NULL,
  longitude DECIMAL(9, 6) NULL,
  customer_name TEXT NULL,
  mobile_number TEXT NULL,
  property_name TEXT NULL,
  site_photos JSONB NOT NULL DEFAULT '[]'::jsonb,
  remarks TEXT NOT NULL,
  rental_amount NUMERIC(12, 2) NULL,
  site_potential_score INTEGER NOT NULL DEFAULT 50,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT site_visits_latitude_range
    CHECK (latitude IS NULL OR (latitude >= -90 AND latitude <= 90)),
  CONSTRAINT site_visits_longitude_range
    CHECK (longitude IS NULL OR (longitude >= -180 AND longitude <= 180)),
  CONSTRAINT site_visits_rental_non_negative
    CHECK (rental_amount IS NULL OR rental_amount >= 0),
  CONSTRAINT site_visits_potential_score_range
    CHECK (site_potential_score >= 0 AND site_potential_score <= 100),
  CONSTRAINT site_visits_photos_non_empty_array
    CHECK (
      jsonb_typeof(site_photos) = 'array'
      AND jsonb_array_length(site_photos) > 0
    ),
  CONSTRAINT site_visits_required_text_non_empty
    CHECK (
      btrim(lead_owner) <> ''
      AND btrim(location) <> ''
      AND btrim(google_maps_link) <> ''
      AND btrim(remarks) <> ''
    )
);

CREATE TABLE IF NOT EXISTS public.site_visit_photos (
  path TEXT PRIMARY KEY,
  submission_id UUID NOT NULL,
  content_type TEXT NOT NULL,
  size_bytes INTEGER NOT NULL CHECK (size_bytes > 0),
  data BYTEA NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_site_visit_photos_submission_id
  ON public.site_visit_photos (submission_id);

CREATE INDEX IF NOT EXISTS idx_site_visits_visit_date
  ON public.site_visits (visit_date DESC);

CREATE INDEX IF NOT EXISTS idx_site_visits_created_at
  ON public.site_visits (created_at DESC);

ALTER TABLE public.site_visits
  ADD COLUMN IF NOT EXISTS site_potential_score INTEGER NOT NULL DEFAULT 50;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'site_visits_potential_score_range'
  ) THEN
    ALTER TABLE public.site_visits
      ADD CONSTRAINT site_visits_potential_score_range
      CHECK (site_potential_score >= 0 AND site_potential_score <= 100);
  END IF;
END;
$$;

ALTER TABLE public.site_visits ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.site_visit_photos ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS public.admin_users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'admin',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.admin_sessions (
  token_hash TEXT PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES public.admin_users(id) ON DELETE CASCADE,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_admin_sessions_user_id
  ON public.admin_sessions (user_id);

CREATE INDEX IF NOT EXISTS idx_admin_sessions_expires_at
  ON public.admin_sessions (expires_at);

ALTER TABLE public.admin_users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_sessions ENABLE ROW LEVEL SECURITY;
`;

export function mapPgError(err: unknown, fallbackMessage: string): AppError {
  if (err instanceof AppError) {
    return err;
  }

  const pgErr = err as { code?: string; message?: string };
  const code = pgErr?.code;

  if (code === '23505') {
    return new AppError(409, 'This site visit report has already been submitted.');
  }

  if (code === '23514' || code === '22P02') {
    return new AppError(
      400,
      'One or more fields failed database validation. Please check your entries and try again.'
    );
  }

  if (code === 'ENETUNREACH' || code === 'EHOSTUNREACH') {
    return new AppError(
      502,
      'Cannot reach PostgreSQL host over IPv6 from Railway. In Supabase Connect, switch from Direct connection to Session pooler and update PGHOST and PGUSER in Railway.'
    );
  }

  if (code === 'ECONNREFUSED' || code === 'ETIMEDOUT') {
    return new AppError(
      502,
      'Could not connect to PostgreSQL. Verify PGHOST and PGPORT in Railway.'
    );
  }

  if (code === '28P01') {
    return new AppError(
      502,
      'PostgreSQL authentication failed. Verify PGUSER and PGPASSWORD in Railway.'
    );
  }

  if (code === '3D000') {
    return new AppError(
      502,
      'PostgreSQL database not found. Verify PGDATABASE in Railway.'
    );
  }

  if (env.nodeEnv !== 'test') {
    console.error('[Postgres Error]', code ?? 'UNKNOWN', pgErr?.message ?? '');
  }

  return new AppError(502, fallbackMessage);
}

export async function ensurePostgresSchema(): Promise<void> {
  if (!schemaReadyPromise) {
    schemaReadyPromise = (async () => {
      const pool = getPgPool();
      await pool.query(SCHEMA_SQL);
    })().catch((err) => {
      schemaReadyPromise = null;
      throw mapPgError(
        err,
        'Unable to initialize PostgreSQL tables. Please check your database connection variables.'
      );
    });
  }

  return schemaReadyPromise;
}

export async function closePgPool(): Promise<void> {
  if (cachedPool) {
    await cachedPool.end().catch(() => undefined);
    cachedPool = null;
    schemaReadyPromise = null;
  }
}
