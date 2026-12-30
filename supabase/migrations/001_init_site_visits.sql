-- =============================================================================
-- Site Visit Tracker - Supabase Database & Storage Setup
-- Run this migration in the Supabase SQL Editor (or via Supabase CLI).
-- =============================================================================

-- Ensure pgcrypto is available for gen_random_uuid()
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Create the site_visits table (strictly aligned with the 10-field form)
CREATE TABLE IF NOT EXISTS public.site_visits (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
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

-- Index for chronological queries if needed later
CREATE INDEX IF NOT EXISTS idx_site_visits_visit_date
  ON public.site_visits (visit_date DESC);

CREATE INDEX IF NOT EXISTS idx_site_visits_created_at
  ON public.site_visits (created_at DESC);

-- 2. Auto-update updated_at on row modification
CREATE OR REPLACE FUNCTION public.set_site_visits_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_site_visits_updated_at ON public.site_visits;
CREATE TRIGGER trg_site_visits_updated_at
  BEFORE UPDATE ON public.site_visits
  FOR EACH ROW
  EXECUTE FUNCTION public.set_site_visits_updated_at();

-- 3. Enable Row Level Security (RLS)
-- All reads/writes go exclusively through the Express.js backend using the
-- Supabase Service Role Key, which bypasses RLS. No direct anon/public access
-- is permitted.
ALTER TABLE public.site_visits ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.site_visits FROM anon, authenticated;

-- 3b. Binary photo fallback table used when connecting via PG* credentials
-- without SUPABASE_SERVICE_ROLE_KEY.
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

ALTER TABLE public.site_visit_photos ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.site_visit_photos FROM anon, authenticated;

-- 3c. Admin authentication tables (all access strictly through Express backend)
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

REVOKE ALL ON TABLE public.admin_users FROM anon, authenticated;
REVOKE ALL ON TABLE public.admin_sessions FROM anon, authenticated;

-- 4. Create the private Supabase Storage bucket for site photographs
INSERT INTO storage.buckets (
  id,
  name,
  public,
  file_size_limit,
  allowed_mime_types
)
VALUES (
  'site-visit-photos',
  'site-visit-photos',
  FALSE,
  10485760, -- 10 MB per photograph
  ARRAY[
    'image/jpeg',
    'image/png',
    'image/webp',
    'image/heic',
    'image/heif'
  ]
)
ON CONFLICT (id) DO UPDATE SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

-- NOTE: Because the bucket is private (public = FALSE) and no anon/authenticated
-- storage.objects policies are created, direct public URLs and unauthenticated
-- uploads are blocked. Only the Express backend (using SUPABASE_SERVICE_ROLE_KEY)
-- can upload objects or generate short-lived signed URLs.
