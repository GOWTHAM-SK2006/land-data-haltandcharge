# Site Visit Tracker

**Lead Management & Location Mapping**

A mobile-first site visit reporting web application built with **Next.js**, **Express.js**, and **Supabase** (PostgreSQL + Storage).

## Architecture

- **`frontend/`**: Next.js (App Router), React, TypeScript, Tailwind CSS, Lucide React.
- **`backend/`**: Node.js, Express.js, TypeScript, Multer, Zod, `@supabase/supabase-js`.
- **`supabase/migrations/`**: PostgreSQL schema (`site_visits` table with RLS enabled) and private Storage bucket (`site-visit-photos`).

All database inserts and photograph uploads run exclusively through the Express.js backend. The Supabase service role key is never exposed to the browser.

## Project Structure

```text
Land-data/
├── frontend/
│   ├── app/
│   ├── components/
│   ├── lib/
│   ├── public/
│   ├── .env.example
│   ├── .env.local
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
│   ├── .env
│   └── package.json
├── supabase/
│   └── migrations/
│       └── 001_init_site_visits.sql
└── README.md
```

## 1. Supabase Setup

1. Create a Supabase project (or open your existing project).
2. Open the **SQL Editor** in Supabase and run [`supabase/migrations/001_init_site_visits.sql`](supabase/migrations/001_init_site_visits.sql).
   - Creates the `public.site_visits` table with constraints and an `updated_at` trigger.
   - Enables Row Level Security (RLS) with no public `anon`/`authenticated` policies.
   - Creates the private `site-visit-photos` storage bucket (10 MB per file; JPEG, PNG, WebP, HEIC, HEIF).
3. Copy your **Project URL** and **Service Role Key** from **Project Settings -> API**.

## 2. Environment Configuration

### Backend (`backend/.env`)

```env
PORT=5000
SUPABASE_URL=https://udvcwruveabwcwmrqevt.supabase.co
SUPABASE_SERVICE_ROLE_KEY=your_supabase_service_role_key
SUPABASE_STORAGE_BUCKET=site-visit-photos
CORS_ORIGIN=http://localhost:3000,http://127.0.0.1:3000
# Optional direct PostgreSQL URL (for psql migrations only; see Railway section below)
DATABASE_URL=postgresql://postgres:[YOUR-DATABASE-PASSWORD]@db.udvcwruveabwcwmrqevt.supabase.co:5432/postgres
```

### Frontend (`frontend/.env.local`)

```env
NEXT_PUBLIC_API_URL=http://localhost:5000/api
```

> Never commit `.env` or `.env.local` files to version control.

## 3. Deploying Backend on Railway + Supabase

The Express backend includes [`backend/railway.json`](backend/railway.json), binds to `0.0.0.0`, trusts proxy headers (`trust proxy`), supports graceful `SIGTERM`/`SIGINT` shutdown, and exposes `/api/health` for Railway healthchecks.

1. In Railway, create a new service from this repo and set **Root Directory** to `backend`.
2. In the Railway service **Variables** tab, add:

```env
SUPABASE_URL=https://udvcwruveabwcwmrqevt.supabase.co
SUPABASE_SERVICE_ROLE_KEY=<your-service-role-secret-key>
SUPABASE_STORAGE_BUCKET=site-visit-photos
CORS_ORIGIN=https://<your-deployed-frontend-domain>
```

   - Do **not** hardcode `PORT` — Railway injects `PORT` automatically.
   - Copy `SUPABASE_SERVICE_ROLE_KEY` from Supabase **Project Settings -> API** (keep it strictly on Railway, never in the frontend).
   - **Important about the `postgresql://...@db.udvcwruveabwcwmrqevt.supabase.co:5432/postgres` connection string:**
     - This Express backend connects to Supabase **PostgreSQL and Storage over HTTPS** via `@supabase/supabase-js` (`SUPABASE_URL` + `SUPABASE_SERVICE_ROLE_KEY`), which works reliably over IPv4 on Railway and is required for Storage photo uploads.
     - Direct `db.<ref>.supabase.co:5432` connections are **IPv6-only** on Supabase by default and may fail from Railway unless you switch the Supabase **Connect** modal to **Session pooler** (IPv4) if you ever run a direct Postgres client.
3. Generate a public domain in Railway (e.g. `https://your-service.up.railway.app`) and verify `GET https://your-service.up.railway.app/api/health` returns `"supabaseConfigured": true`.
4. Point the frontend deployment environment variable to the Railway backend:

```env
NEXT_PUBLIC_API_URL=https://your-service.up.railway.app/api
```

## 4. Running Locally

### Start the Express.js backend

```powershell
cd backend
npm install
npm run dev
```

The API runs at `http://localhost:5000`. Check `GET http://localhost:5000/api/health`.

### Start the Next.js frontend

```powershell
cd frontend
npm install
npm run dev
```

Open `http://localhost:3000` (on mobile devices on the same LAN, configure `NEXT_PUBLIC_API_URL` and `CORS_ORIGIN` accordingly; note browser geolocation requires HTTPS or `localhost`).

## 5. API Endpoints

| Method | Path | Description |
| --- | --- | --- |
| `GET` | `/api/health` | Health check and Supabase configuration status |
| `POST` | `/api/site-visits/upload-photos` | Multipart upload (`photos`, optional `submissionId`) with MIME and magic-byte validation to `site-visit-photos/{submissionId}/...` |
| `POST` | `/api/site-visits` | Validates all 10 form fields, verifies uploaded photos exist in Storage, inserts into `site_visits`, and returns the confirmed `id` |

## 6. Verification Commands

```powershell
# Backend
cd backend
npm run typecheck
npm test
npm run build

# Frontend
cd frontend
npm run typecheck
npm run build
```

## Form Fields (Exact Order)

1. **Date of Visit** (required, defaults to today)
2. **Lead Owner** (required)
3. **Location** (required)
4. **Google Maps GPS Link** (required, supports GPS capture, open, and copy)
5. **Customer Name (if known)** (optional)
6. **Mobile Number (if known)** (optional, numeric keyboard, validated when provided)
7. **Hotel / Property Name (if known)** (optional)
8. **Upload Site Photographs** (required, camera + gallery, multiple previews, remove, client compression, max 10 photos / 10 MB each)
9. **Remarks / Site Observations** (required)
10. **Rental Amount (if applicable)** (optional, `₹` indicator, decimal support, validated when provided)
