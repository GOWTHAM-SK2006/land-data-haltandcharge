import { getSupabaseClient } from '../config/supabase';
import {
  ensurePostgresSchema,
  getPgPool,
  mapPgError,
} from '../config/postgres';
import { getDatabaseMode } from '../config/env';
import { AppError } from '../middleware/errorHandler';
import type { ValidatedSiteVisitInput } from './validation.service';

export interface CreatedSiteVisit {
  id: string;
  visit_date: string;
  created_at: string;
  photo_count: number;
}

export interface SiteVisitSummary {
  totalSiteVisits: number;
  todaysVisits: number;
  totalProperties: number;
  totalRentalAmount: number;
}

export interface SiteVisitRecord {
  id: string;
  visit_date: string;
  lead_owner: string;
  location: string;
  google_maps_link: string;
  latitude: number | null;
  longitude: number | null;
  customer_name: string | null;
  mobile_number: string | null;
  property_name: string | null;
  site_photos: string[];
  remarks: string;
  rental_amount: number | null;
  site_potential_score: number;
  created_at: string;
}

export interface SiteVisitListItem {
  id: string;
  visit_date: string;
  lead_owner: string;
  location: string;
  google_maps_link: string;
  latitude: number | null;
  longitude: number | null;
  customer_name: string | null;
  mobile_number: string | null;
  property_name: string | null;
  photo_count: number;
  remarks: string;
  rental_amount: number | null;
  site_potential_score: number;
  created_at: string;
}

export interface SiteVisitListResult {
  items: SiteVisitListItem[];
  total: number;
  limit: number;
  offset: number;
  hasMore: boolean;
}

export interface SiteVisitService {
  createSiteVisit(input: ValidatedSiteVisitInput): Promise<CreatedSiteVisit>;
  getSummary(today: string): Promise<SiteVisitSummary>;
  listSiteVisits(options: {
    limit: number;
    offset: number;
  }): Promise<SiteVisitListResult>;
  getSiteVisitById(id: string): Promise<SiteVisitRecord | null>;
}

function toNullableNumber(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  const num = Number(value);
  return Number.isFinite(num) ? num : null;
}

function toStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === 'string');
}

function toIsoString(value: Date | string): string {
  if (value instanceof Date) return value.toISOString();
  return String(value);
}

function mapRowToRecord(row: Record<string, unknown>): SiteVisitRecord {
  return {
    id: String(row.id),
    visit_date: String(row.visit_date).slice(0, 10),
    lead_owner: String(row.lead_owner ?? ''),
    location: String(row.location ?? ''),
    google_maps_link: String(row.google_maps_link ?? ''),
    latitude: toNullableNumber(row.latitude),
    longitude: toNullableNumber(row.longitude),
    customer_name:
      typeof row.customer_name === 'string' && row.customer_name.trim()
        ? row.customer_name
        : null,
    mobile_number:
      typeof row.mobile_number === 'string' && row.mobile_number.trim()
        ? row.mobile_number
        : null,
    property_name:
      typeof row.property_name === 'string' && row.property_name.trim()
        ? row.property_name
        : null,
    site_photos: toStringArray(row.site_photos),
    remarks: String(row.remarks ?? ''),
    rental_amount: toNullableNumber(row.rental_amount),
    site_potential_score: (() => {
      const score = toNullableNumber(row.site_potential_score);
      if (score === null) return 50;
      return Math.min(100, Math.max(0, Math.round(score)));
    })(),
    created_at: toIsoString(row.created_at as Date | string),
  };
}

function toListItem(record: SiteVisitRecord): SiteVisitListItem {
  return {
    id: record.id,
    visit_date: record.visit_date,
    lead_owner: record.lead_owner,
    location: record.location,
    google_maps_link: record.google_maps_link,
    latitude: record.latitude,
    longitude: record.longitude,
    customer_name: record.customer_name,
    mobile_number: record.mobile_number,
    property_name: record.property_name,
    photo_count: record.site_photos.length,
    remarks: record.remarks,
    rental_amount: record.rental_amount,
    site_potential_score: record.site_potential_score,
    created_at: record.created_at,
  };
}

const UNCONFIGURED_MSG =
  'Database service is not configured yet. Set PGHOST/PGPORT/PGDATABASE/PGUSER/PGPASSWORD or SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY.';

export const supabaseSiteVisitService: SiteVisitService = {
  async createSiteVisit(
    input: ValidatedSiteVisitInput
  ): Promise<CreatedSiteVisit> {
    const mode = getDatabaseMode();

    if (mode === 'unconfigured') {
      throw new AppError(503, UNCONFIGURED_MSG);
    }

    if (mode === 'postgres') {
      await ensurePostgresSchema();
      const pool = getPgPool();

      try {
        const result = await pool.query<{
          id: string;
          visit_date: string;
          created_at: Date | string;
        }>(
          `INSERT INTO public.site_visits (
            id,
            visit_date,
            lead_owner,
            location,
            google_maps_link,
            latitude,
            longitude,
            customer_name,
            mobile_number,
            property_name,
            site_photos,
            remarks,
            rental_amount,
            site_potential_score
          ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11::jsonb,$12,$13,$14)
          RETURNING id, visit_date::text AS visit_date, created_at`,
          [
            input.id,
            input.visit_date,
            input.lead_owner,
            input.location,
            input.google_maps_link,
            input.latitude,
            input.longitude,
            input.customer_name,
            input.mobile_number,
            input.property_name,
            JSON.stringify(input.site_photos),
            input.remarks,
            input.rental_amount,
            input.site_potential_score,
          ]
        );

        const row = result.rows[0];
        if (!row?.id) {
          throw new AppError(
            502,
            'Database did not confirm the site visit record. Please try again.'
          );
        }

        return {
          id: row.id,
          visit_date: row.visit_date,
          created_at: toIsoString(row.created_at),
          photo_count: input.site_photos.length,
        };
      } catch (err) {
        throw mapPgError(
          err,
          'Unable to save the site visit report to PostgreSQL. Please try again.'
        );
      }
    }

    const supabase = getSupabaseClient();
    const record = {
      id: input.id,
      visit_date: input.visit_date,
      lead_owner: input.lead_owner,
      location: input.location,
      google_maps_link: input.google_maps_link,
      latitude: input.latitude,
      longitude: input.longitude,
      customer_name: input.customer_name,
      mobile_number: input.mobile_number,
      property_name: input.property_name,
      site_photos: input.site_photos,
      remarks: input.remarks,
      rental_amount: input.rental_amount,
      site_potential_score: input.site_potential_score,
    };

    const { data, error } = await supabase
      .from('site_visits')
      .insert(record)
      .select('id, visit_date, created_at')
      .single();

    if (error) {
      if (error.code === '23505') {
        throw new AppError(
          409,
          'This site visit report has already been submitted.'
        );
      }
      if (error.code === '23514' || error.code === '22P02') {
        throw new AppError(
          400,
          'One or more fields failed database validation. Please check your entries and try again.'
        );
      }
      throw new AppError(
        502,
        'Unable to save the site visit report to the database. Please try again.'
      );
    }

    if (!data?.id) {
      throw new AppError(
        502,
        'Database did not confirm the site visit record. Please try again.'
      );
    }

    return {
      id: data.id,
      visit_date: data.visit_date,
      created_at: data.created_at,
      photo_count: input.site_photos.length,
    };
  },

  async getSummary(today: string): Promise<SiteVisitSummary> {
    const mode = getDatabaseMode();

    if (mode === 'unconfigured') {
      throw new AppError(503, UNCONFIGURED_MSG);
    }

    if (mode === 'postgres') {
      await ensurePostgresSchema();
      const pool = getPgPool();

      try {
        const result = await pool.query<{
          total_site_visits: number;
          todays_visits: number;
          total_properties: number;
          total_rental_amount: number;
        }>(
          `SELECT
            COUNT(*)::int AS total_site_visits,
            COUNT(*) FILTER (WHERE visit_date = $1::date)::int AS todays_visits,
            COUNT(DISTINCT LOWER(BTRIM(property_name)))
              FILTER (WHERE property_name IS NOT NULL AND BTRIM(property_name) <> '')::int AS total_properties,
            COALESCE(SUM(rental_amount), 0)::float8 AS total_rental_amount
          FROM public.site_visits`,
          [today]
        );

        const row = result.rows[0];
        return {
          totalSiteVisits: Number(row?.total_site_visits ?? 0),
          todaysVisits: Number(row?.todays_visits ?? 0),
          totalProperties: Number(row?.total_properties ?? 0),
          totalRentalAmount: Math.round(Number(row?.total_rental_amount ?? 0) * 100) / 100,
        };
      } catch (err) {
        throw mapPgError(
          err,
          'Unable to load dashboard statistics from PostgreSQL.'
        );
      }
    }

    const supabase = getSupabaseClient();
    const pageSize = 1000;
    let offset = 0;
    let totalSiteVisits = 0;
    let todaysVisits = 0;
    let totalRentalAmount = 0;
    const properties = new Set<string>();

    while (true) {
      const { data, error } = await supabase
        .from('site_visits')
        .select('visit_date, property_name, rental_amount')
        .order('created_at', { ascending: false })
        .range(offset, offset + pageSize - 1);

      if (error) {
        throw new AppError(
          502,
          'Unable to load dashboard statistics from the database.'
        );
      }

      const rows = data ?? [];
      totalSiteVisits += rows.length;

      for (const row of rows) {
        if (String(row.visit_date).slice(0, 10) === today) {
          todaysVisits += 1;
        }
        if (typeof row.property_name === 'string') {
          const normalized = row.property_name.trim().toLowerCase();
          if (normalized) {
            properties.add(normalized);
          }
        }
        const rental = toNullableNumber(row.rental_amount);
        if (rental !== null) {
          totalRentalAmount += rental;
        }
      }

      if (rows.length < pageSize) {
        break;
      }
      offset += pageSize;
    }

    return {
      totalSiteVisits,
      todaysVisits,
      totalProperties: properties.size,
      totalRentalAmount: Math.round(totalRentalAmount * 100) / 100,
    };
  },

  async listSiteVisits({
    limit,
    offset,
  }: {
    limit: number;
    offset: number;
  }): Promise<SiteVisitListResult> {
    const mode = getDatabaseMode();

    if (mode === 'unconfigured') {
      throw new AppError(503, UNCONFIGURED_MSG);
    }

    if (mode === 'postgres') {
      await ensurePostgresSchema();
      const pool = getPgPool();

      try {
        const [countResult, listResult] = await Promise.all([
          pool.query<{ total: number }>(
            'SELECT COUNT(*)::int AS total FROM public.site_visits'
          ),
          pool.query<Record<string, unknown>>(
            `SELECT
              id,
              visit_date::text AS visit_date,
              lead_owner,
              location,
              google_maps_link,
              latitude,
              longitude,
              customer_name,
              mobile_number,
              property_name,
              site_photos,
              remarks,
              rental_amount,
              site_potential_score,
              created_at
            FROM public.site_visits
            ORDER BY created_at DESC, id DESC
            LIMIT $1 OFFSET $2`,
            [limit, offset]
          ),
        ]);

        const total = Number(countResult.rows[0]?.total ?? 0);
        const items = listResult.rows.map((row) =>
          toListItem(mapRowToRecord(row))
        );

        return {
          items,
          total,
          limit,
          offset,
          hasMore: offset + items.length < total,
        };
      } catch (err) {
        throw mapPgError(
          err,
          'Unable to load site visits from PostgreSQL.'
        );
      }
    }

    const supabase = getSupabaseClient();
    const { data, error, count } = await supabase
      .from('site_visits')
      .select(
        'id, visit_date, lead_owner, location, google_maps_link, latitude, longitude, customer_name, mobile_number, property_name, site_photos, remarks, rental_amount, site_potential_score, created_at',
        { count: 'exact' }
      )
      .order('created_at', { ascending: false })
      .order('id', { ascending: false })
      .range(offset, offset + limit - 1);

    if (error) {
      throw new AppError(502, 'Unable to load site visits from the database.');
    }

    const items = (data ?? []).map((row) =>
      toListItem(mapRowToRecord(row as Record<string, unknown>))
    );
    const total = count ?? items.length;

    return {
      items,
      total,
      limit,
      offset,
      hasMore: offset + items.length < total,
    };
  },

  async getSiteVisitById(id: string): Promise<SiteVisitRecord | null> {
    const mode = getDatabaseMode();

    if (mode === 'unconfigured') {
      throw new AppError(503, UNCONFIGURED_MSG);
    }

    if (mode === 'postgres') {
      await ensurePostgresSchema();
      const pool = getPgPool();

      try {
        const result = await pool.query<Record<string, unknown>>(
          `SELECT
            id,
            visit_date::text AS visit_date,
            lead_owner,
            location,
            google_maps_link,
            latitude,
            longitude,
            customer_name,
            mobile_number,
            property_name,
            site_photos,
            remarks,
            rental_amount,
            site_potential_score,
            created_at
          FROM public.site_visits
          WHERE id = $1`,
          [id]
        );
        const row = result.rows[0];
        return row ? mapRowToRecord(row) : null;
      } catch (err) {
        throw mapPgError(
          err,
          'Unable to load site visit details from PostgreSQL.'
        );
      }
    }

    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from('site_visits')
      .select(
        'id, visit_date, lead_owner, location, google_maps_link, latitude, longitude, customer_name, mobile_number, property_name, site_photos, remarks, rental_amount, site_potential_score, created_at'
      )
      .eq('id', id)
      .maybeSingle();

    if (error) {
      throw new AppError(
        502,
        'Unable to load site visit details from the database.'
      );
    }

    return data ? mapRowToRecord(data as Record<string, unknown>) : null;
  },
};
