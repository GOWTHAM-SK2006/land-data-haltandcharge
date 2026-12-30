# Site Visit Tracker

**Lead Management & Location Mapping**

A mobile-first site visit reporting web application built with **Next.js**, **Express.js**, and **Supabase** (PostgreSQL + Storage).

## Architecture (Single-Service, Zero CORS)

- **`frontend/`**: Next.js (App Router), React, TypeScript, Tailwind CSS, Lucide React.
- **`backend/`**: Node.js, Express.js, TypeScript, Multer v2, Zod, `@supabase/supabase-js`.
- **`supabase/migrations/`**: PostgreSQL schema (`site_visits` table with RLS enabled) and private Storage bucket (`site-visit-photos`).
- **Root [`package.json`](package.json) & [`railway.json`](railway.json)**: Serves **both** the Next.js UI and the Express `/api/*` endpoints from one single Node.js process and one Railway domain — **no `CORS_ORIGIN` or `NEXT_PUBLIC_API_URL` required**.

All database inserts and photograph uploads run exclusively through the Express.js backend. The Supabase service role key is never exposed to the browser.

## Project Structure

```text
Land-data/
├── package.json              # Unified install, build, dev, start scripts
├── railway.json              # Single-service Railway auto-deploy config
├── frontend/
│   ├── app/
│   ├── components/
│   ├── lib/
│   ├── public/
│   ├── .env.example
│   └── package.json
├── backend/
│   ├── src/
│   │   ├── config/
│   │   ├── controllers/
│   │   ├── middleware/
│   │   ├── routes/
│   │   ├── services/
│   │   ├── app.ts
│   │   └── server.ts
│   ├── tests/
│   ├── .env.example
│   └── package.json
├── supabase/
│   └── migrations/
│       └── 001_init_site_visits.sql
└── README.md
```

## 1. Supabase Setup

1. Open your Supabase project **SQL Editor** and run [`supabase/migrations/001_init_site_visits.sql`](supabase/migrations/001_init_site_visits.sql).
   - Creates `public.site_visits` with constraints and an `updated_at` trigger.
   - Enables Row Level Security (RLS) with no public `anon`/`authenticated` policies.
   - Creates the private `site-visit-photos` storage bucket (10 MB per file; JPEG, PNG, WebP, HEIC, HEIF).
2. Copy your **Project URL** and **Service Role Key** from **Project Settings -> API**.

## 2. One-Click Auto-Deployment on Railway (No CORS Needed)

Both `frontend/` and `backend/` deploy together automatically on every push to `main`:

1. Create a **single Railway service** connected to this GitHub repository (leave **Root Directory** as default `/` — repo root).
2. Add **either** set of variables in Railway (do **not** set `PORT`, `CORS_ORIGIN`, or `NEXT_PUBLIC_API_URL`):

   - **Option A — PostgreSQL variables only (no `SUPABASE_SERVICE_ROLE_KEY` required):**
     `PGHOST`, `PGPORT`, `PGDATABASE`, `PGUSER`, `PGPASSWORD` (tables `public.site_visits` and `public.site_visit_photos` are auto-created if missing). If Railway reports `ENETUNREACH`, switch `PGHOST` and `PGUSER` to Supabase's **Session pooler** values.
   - **Option B — Supabase HTTPS SDK (uses `site-visit-photos` Storage bucket):**
     ```env
     SUPABASE_URL=https://udvcwruveabwcwmrqevt.supabase.co
     SUPABASE_SERVICE_ROLE_KEY=<your-service-role-secret-key>
     SUPABASE_STORAGE_BUCKET=site-visit-photos
     ```

3. Railway automatically builds the multi-stage [`Dockerfile`](Dockerfile) (`builder: "DOCKERFILE"` in [`railway.json`](railway.json)), runs `node backend/dist/server.js` as a non-root `node` user, and checks `GET /api/health`.
4. Generate a public domain in Railway — both the mobile UI (`/`) and REST API (`/api/*`) work on that single HTTPS URL with zero CORS configuration.

### Local Docker Build & Run

```powershell
docker build -t site-visit-tracker .
docker run --rm -p 3000:3000 `
  -e SUPABASE_URL=https://udvcwruveabwcwmrqevt.supabase.co `
  -e SUPABASE_SERVICE_ROLE_KEY=<your-service-role-secret-key> `
  -e SUPABASE_STORAGE_BUCKET=site-visit-photos `
  site-visit-tracker
```

> **Note about `postgresql://...@db.udvcwruveabwcwmrqevt.supabase.co:5432/postgres`:**
> This Express backend connects to Supabase **PostgreSQL and Storage over HTTPS** via `@supabase/supabase-js` (`SUPABASE_URL` + `SUPABASE_SERVICE_ROLE_KEY`), which works reliably over IPv4 on Railway and is required for Storage uploads. Direct `db.<ref>.supabase.co:5432` hosts are IPv6-only on Supabase by default — if you ever run a direct Postgres CLI tool from Railway, use Supabase's **Session pooler** URL instead.

## 3. Running Locally (Single Command, Zero CORS)

1. Fill `SUPABASE_SERVICE_ROLE_KEY` in `backend/.env` (never commit `.env`).
2. From the repository root:

```powershell
npm run install:all
npm run dev
```

Open `http://localhost:3000` — both the Next.js UI and Express `/api/*` run on the same port.

For a production build locally:

```powershell
npm run build
npm run start
```

## 4. Pages & API Endpoints

### Frontend Pages (Mobile-First)

| Route | Description |
| --- | --- |
| `/` | Halt & Charge mobile dashboard (Welcome, 4 live KPI cards, `+ New Site Visit`, latest 5 visits) |
| `/leads` | Leads management — search, combined filters, sorting, pagination, and Lead cards |
| `/leads/[id]` | Full Lead details with OpenStreetMap preview, Google Maps actions, photos, Potential Score, and PDF download |
| `/new` | Existing Site Visit Form (10 fields + Site Potential Score %, dual GPS selector, Leaflet preview, photo upload) |
| `/reports` | Branded PDF report generator (Individual Lead, Single Visit, Date Range, Owner-wise, Location-wise, All Visits) |

### Express REST API

| Method | Path | Description |
| --- | --- | --- |
| `GET` | `/api/health` | Health check and database mode (`postgres`, `supabase-sdk`, `unconfigured`) |
| `GET` | `/api/site-visits/summary?today=YYYY-MM-DD` | Live KPI totals (`totalSiteVisits`, `todaysVisits`, `totalProperties`, `totalRentalAmount`) |
| `GET` | `/api/site-visits/filter-options` | Distinct sorted Lead Owners and Locations from real records |
| `GET` | `/api/site-visits` | Search, combined filters (`lead_owner`, `date_from`, `date_to`, `potential`, `min_rental`, `max_rental`, `location`), sorting, and pagination |
| `GET` | `/api/site-visits/:id` | Single site visit detail record with `/api/site-visits/:id/photos/:index` URLs |
| `GET` | `/api/site-visits/:id/photos/:index` | Streams validated photo bytes securely from PostgreSQL or Supabase Storage |
| `GET` | `/api/reports/pdf` | Generates branded Halt & Charge PDF reports (`type=lead\|single\|date_range\|owner\|location\|all`) with embedded photos |
| `POST` | `/api/site-visits/upload-photos` | Multipart upload (`photos`, optional `submissionId`) with MIME and magic-byte validation |
| `POST` | `/api/site-visits` | Validates all fields, verifies uploaded photos exist, inserts into `site_visits`, and returns the confirmed `id` |

## 5. Verification Commands

```powershell
npm run typecheck
npm test
npm run build
```

## Form Fields (Exact Order)

1. **Date of Visit** (required, defaults to today)
2. **Lead Owner** (required)
3. **Location** (required)
4. **Google Maps GPS Link** (required — Leaflet OpenStreetMap preview only; saved, opened, and copied link is Google Maps `https://www.google.com/maps?q=LAT,LNG`)
5. **Customer Name (if known)** (optional)
6. **Mobile Number (if known)** (optional, numeric keyboard, validated when provided)
7. **Hotel / Property Name (if known)** (optional)
8. **Upload Site Photographs** (required, camera + gallery, multiple previews, remove, client compression, max 10 photos / 10 MB each)
9. **Remarks / Site Observations** (required)
10. **Rental Amount (if applicable)** (optional, `₹` indicator, decimal support, validated when provided)
