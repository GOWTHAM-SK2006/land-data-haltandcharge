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

export type PotentialBand = 'high' | 'medium' | 'low' | 'very_low';

export type SiteVisitSort =
  | 'newest'
  | 'oldest'
  | 'rental_desc'
  | 'rental_asc'
  | 'score_desc';

export interface SiteVisitQueryFilters {
  search?: string;
  lead_owner?: string;
  date_from?: string;
  date_to?: string;
  potential?: PotentialBand;
  min_rental?: number;
  max_rental?: number;
  location?: string;
  sort?: SiteVisitSort;
}

export interface SiteVisitListOptions extends SiteVisitQueryFilters {
  limit: number;
  offset: number;
}

export interface SiteVisitListResult {
  items: SiteVisitListItem[];
  total: number;
  limit: number;
  offset: number;
  hasMore: boolean;
}

export interface SiteVisitFilterOptions {
  owners: string[];
  locations: string[];
}

export interface SiteVisitService {
  createSiteVisit(input: ValidatedSiteVisitInput): Promise<CreatedSiteVisit>;
  getSummary(today: string): Promise<SiteVisitSummary>;
  getFilterOptions(): Promise<SiteVisitFilterOptions>;
  listSiteVisits(options: SiteVisitListOptions): Promise<SiteVisitListResult>;
  getSiteVisitsForReport(
    filters: SiteVisitQueryFilters & { id?: string; maxRecords?: number }
  ): Promise<SiteVisitRecord[]>;
  getSiteVisitById(id: string): Promise<SiteVisitRecord | null>;
  deleteSiteVisit(id: string): Promise<{ id: string; site_photos: string[] } | null>;
}

const POTENTIAL_RANGES: Record<PotentialBand, [number, number]> = {
  high: [80, 100],
  medium: [50, 79],
  low: [25, 49],
  very_low: [0, 24],
};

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
  const score = toNullableNumber(row.site_potential_score);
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
    site_potential_score:
      score === null ? 50 : Math.min(100, Math.max(0, Math.round(score))),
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

function escapeLikePattern(raw: string): string {
  return raw.replace(/[\\%_]/g, '\\$&');
}

function buildPgWhereClause(
  filters: SiteVisitQueryFilters & { id?: string }
): { whereSql: string; params: unknown[] } {
  const conditions: string[] = [];
  const params: unknown[] = [];

  if (filters.id) {
    params.push(filters.id);
    conditions.push(`id = $${params.length}::uuid`);
  }

  if (filters.search) {
    const pattern = `%${escapeLikePattern(filters.search)}%`;
    params.push(pattern);
    const p = `$${params.length}`;
    conditions.push(
      `(COALESCE(property_name, '') ILIKE ${p} ESCAPE '\\'
        OR COALESCE(customer_name, '') ILIKE ${p} ESCAPE '\\'
        OR COALESCE(mobile_number, '') ILIKE ${p} ESCAPE '\\'
        OR lead_owner ILIKE ${p} ESCAPE '\\'
        OR location ILIKE ${p} ESCAPE '\\')`
    );
  }

  if (filters.lead_owner) {
    params.push(filters.lead_owner.trim().toLowerCase());
    conditions.push(`LOWER(BTRIM(lead_owner)) = $${params.length}`);
  }

  if (filters.location) {
    params.push(`%${escapeLikePattern(filters.location)}%`);
    conditions.push(`location ILIKE $${params.length} ESCAPE '\\'`);
  }

  if (filters.date_from) {
    params.push(filters.date_from);
    conditions.push(`visit_date >= $${params.length}::date`);
  }

  if (filters.date_to) {
    params.push(filters.date_to);
    conditions.push(`visit_date <= $${params.length}::date`);
  }

  if (filters.potential) {
    const [min, max] = POTENTIAL_RANGES[filters.potential];
    params.push(min, max);
    conditions.push(
      `site_potential_score >= $${params.length - 1} AND site_potential_score <= $${params.length}`
    );
  }

  if (filters.min_rental !== undefined) {
    params.push(filters.min_rental);
    conditions.push(`rental_amount IS NOT NULL AND rental_amount >= $${params.length}`);
  }

  if (filters.max_rental !== undefined) {
    params.push(filters.max_rental);
    conditions.push(`rental_amount IS NOT NULL AND rental_amount <= $${params.length}`);
  }

  return {
    whereSql: conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '',
    params,
  };
}

function getPgOrderBy(sort: SiteVisitSort = 'newest'): string {
  switch (sort) {
    case 'oldest':
      return 'ORDER BY created_at ASC, id ASC';
    case 'rental_desc':
      return 'ORDER BY rental_amount DESC NULLS LAST, created_at DESC, id DESC';
    case 'rental_asc':
      return 'ORDER BY rental_amount ASC NULLS LAST, created_at DESC, id DESC';
    case 'score_desc':
      return 'ORDER BY site_potential_score DESC, created_at DESC, id DESC';
    case 'newest':
    default:
      return 'ORDER BY created_at DESC, id DESC';
  }
}

function matchesFiltersInMemory(
  record: SiteVisitRecord,
  filters: SiteVisitQueryFilters & { id?: string }
): boolean {
  if (filters.id && record.id !== filters.id) return false;

  if (filters.search) {
    const needle = filters.search.toLowerCase();
    const fields = [
      record.property_name ?? '',
      record.customer_name ?? '',
      record.mobile_number ?? '',
      record.lead_owner,
      record.location,
    ];
    if (!fields.some((f) => f.toLowerCase().includes(needle))) {
      return false;
    }
  }

  if (
    filters.lead_owner &&
    record.lead_owner.trim().toLowerCase() !==
      filters.lead_owner.trim().toLowerCase()
  ) {
    return false;
  }

  if (
    filters.location &&
    !record.location.toLowerCase().includes(filters.location.toLowerCase())
  ) {
    return false;
  }

  if (filters.date_from && record.visit_date < filters.date_from) return false;
  if (filters.date_to && record.visit_date > filters.date_to) return false;

  if (filters.potential) {
    const [min, max] = POTENTIAL_RANGES[filters.potential];
    if (record.site_potential_score < min || record.site_potential_score > max) {
      return false;
    }
  }

  if (filters.min_rental !== undefined) {
    if (record.rental_amount === null || record.rental_amount < filters.min_rental) {
      return false;
    }
  }

  if (filters.max_rental !== undefined) {
    if (record.rental_amount === null || record.rental_amount > filters.max_rental) {
      return false;
    }
  }

  return true;
}

function sortRecordsInMemory(
  records: SiteVisitRecord[],
  sort: SiteVisitSort = 'newest'
): SiteVisitRecord[] {
  const copy = [...records];
  copy.sort((a, b) => {
    switch (sort) {
      case 'oldest':
        return a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id);
      case 'rental_desc': {
        if (a.rental_amount === null && b.rental_amount === null) {
          return b.created_at.localeCompare(a.created_at);
        }
        if (a.rental_amount === null) return 1;
        if (b.rental_amount === null) return -1;
        return (
          b.rental_amount - a.rental_amount ||
          b.created_at.localeCompare(a.created_at)
        );
      }
      case 'rental_asc': {
        if (a.rental_amount === null && b.rental_amount === null) {
          return b.created_at.localeCompare(a.created_at);
        }
        if (a.rental_amount === null) return 1;
        if (b.rental_amount === null) return -1;
        return (
          a.rental_amount - b.rental_amount ||
          b.created_at.localeCompare(a.created_at)
        );
      }
      case 'score_desc':
        return (
          b.site_potential_score - a.site_potential_score ||
          b.created_at.localeCompare(a.created_at)
        );
      case 'newest':
      default:
        return b.created_at.localeCompare(a.created_at) || b.id.localeCompare(a.id);
    }
  });
  return copy;
}

async function fetchAllSupabaseRecords(): Promise<SiteVisitRecord[]> {
  const supabase = getSupabaseClient();
  const pageSize = 1000;
  let offset = 0;
  const all: SiteVisitRecord[] = [];

  while (true) {
    const { data, error } = await supabase
      .from('site_visits')
      .select(
        'id, visit_date, lead_owner, location, google_maps_link, latitude, longitude, customer_name, mobile_number, property_name, site_photos, remarks, rental_amount, site_potential_score, created_at'
      )
      .order('created_at', { ascending: false })
      .order('id', { ascending: false })
      .range(offset, offset + pageSize - 1);

    if (error) {
      throw new AppError(502, 'Unable to load site visits from the database.');
    }

    const rows = data ?? [];
    for (const row of rows) {
      all.push(mapRowToRecord(row as Record<string, unknown>));
    }

    if (rows.length < pageSize) break;
    offset += pageSize;
  }

  return all;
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
          totalRentalAmount:
            Math.round(Number(row?.total_rental_amount ?? 0) * 100) / 100,
        };
      } catch (err) {
        throw mapPgError(
          err,
          'Unable to load dashboard statistics from PostgreSQL.'
        );
      }
    }

    const records = await fetchAllSupabaseRecords();
    let todaysVisits = 0;
    let totalRentalAmount = 0;
    const properties = new Set<string>();

    for (const row of records) {
      if (row.visit_date === today) todaysVisits += 1;
      if (row.property_name) {
        const normalized = row.property_name.trim().toLowerCase();
        if (normalized) properties.add(normalized);
      }
      if (row.rental_amount !== null) {
        totalRentalAmount += row.rental_amount;
      }
    }

    return {
      totalSiteVisits: records.length,
      todaysVisits,
      totalProperties: properties.size,
      totalRentalAmount: Math.round(totalRentalAmount * 100) / 100,
    };
  },

  async getFilterOptions(): Promise<SiteVisitFilterOptions> {
    const mode = getDatabaseMode();

    if (mode === 'unconfigured') {
      throw new AppError(503, UNCONFIGURED_MSG);
    }

    if (mode === 'postgres') {
      await ensurePostgresSchema();
      const pool = getPgPool();

      try {
        const [ownersRes, locationsRes] = await Promise.all([
          pool.query<{ value: string }>(
            `SELECT DISTINCT BTRIM(lead_owner) AS value
               FROM public.site_visits
              WHERE BTRIM(lead_owner) <> ''
              ORDER BY value ASC`
          ),
          pool.query<{ value: string }>(
            `SELECT DISTINCT BTRIM(location) AS value
               FROM public.site_visits
              WHERE BTRIM(location) <> ''
              ORDER BY value ASC`
          ),
        ]);

        return {
          owners: ownersRes.rows.map((r) => r.value),
          locations: locationsRes.rows.map((r) => r.value),
        };
      } catch (err) {
        throw mapPgError(
          err,
          'Unable to load filter options from PostgreSQL.'
        );
      }
    }

    const records = await fetchAllSupabaseRecords();
    const ownerSet = new Map<string, string>();
    const locationSet = new Map<string, string>();

    for (const row of records) {
      const owner = row.lead_owner.trim();
      if (owner && !ownerSet.has(owner.toLowerCase())) {
        ownerSet.set(owner.toLowerCase(), owner);
      }
      const loc = row.location.trim();
      if (loc && !locationSet.has(loc.toLowerCase())) {
        locationSet.set(loc.toLowerCase(), loc);
      }
    }

    return {
      owners: Array.from(ownerSet.values()).sort((a, b) => a.localeCompare(b)),
      locations: Array.from(locationSet.values()).sort((a, b) =>
        a.localeCompare(b)
      ),
    };
  },

  async listSiteVisits(
    options: SiteVisitListOptions
  ): Promise<SiteVisitListResult> {
    const mode = getDatabaseMode();

    if (mode === 'unconfigured') {
      throw new AppError(503, UNCONFIGURED_MSG);
    }

    if (mode === 'postgres') {
      await ensurePostgresSchema();
      const pool = getPgPool();

      try {
        const { whereSql, params } = buildPgWhereClause(options);
        const orderBy = getPgOrderBy(options.sort);

        const countParams = [...params];
        const listParams = [...params, options.limit, options.offset];

        const [countResult, listResult] = await Promise.all([
          pool.query<{ total: number }>(
            `SELECT COUNT(*)::int AS total FROM public.site_visits ${whereSql}`,
            countParams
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
            ${whereSql}
            ${orderBy}
            LIMIT $${listParams.length - 1} OFFSET $${listParams.length}`,
            listParams
          ),
        ]);

        const total = Number(countResult.rows[0]?.total ?? 0);
        const items = listResult.rows.map((row) =>
          toListItem(mapRowToRecord(row))
        );

        return {
          items,
          total,
          limit: options.limit,
          offset: options.offset,
          hasMore: options.offset + items.length < total,
        };
      } catch (err) {
        throw mapPgError(err, 'Unable to load leads from PostgreSQL.');
      }
    }

    const all = await fetchAllSupabaseRecords();
    const filtered = all.filter((r) => matchesFiltersInMemory(r, options));
    const sorted = sortRecordsInMemory(filtered, options.sort);
    const sliced = sorted
      .slice(options.offset, options.offset + options.limit)
      .map(toListItem);

    return {
      items: sliced,
      total: sorted.length,
      limit: options.limit,
      offset: options.offset,
      hasMore: options.offset + sliced.length < sorted.length,
    };
  },

  async getSiteVisitsForReport(
    filters: SiteVisitQueryFilters & { id?: string; maxRecords?: number }
  ): Promise<SiteVisitRecord[]> {
    const mode = getDatabaseMode();
    const maxRecords = filters.maxRecords ?? 100;

    if (mode === 'unconfigured') {
      throw new AppError(503, UNCONFIGURED_MSG);
    }

    if (mode === 'postgres') {
      await ensurePostgresSchema();
      const pool = getPgPool();

      try {
        const { whereSql, params } = buildPgWhereClause(filters);
        const orderBy = getPgOrderBy(filters.sort ?? 'newest');
        const listParams = [...params, maxRecords + 1];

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
          ${whereSql}
          ${orderBy}
          LIMIT $${listParams.length}`,
          listParams
        );

        if (result.rows.length > maxRecords) {
          throw new AppError(
            400,
            `Too many records match this report (over ${maxRecords}). Please narrow the date range, lead owner, or location.`
          );
        }

        return result.rows.map(mapRowToRecord);
      } catch (err) {
        throw mapPgError(err, 'Unable to load report data from PostgreSQL.');
      }
    }

    const all = await fetchAllSupabaseRecords();
    const filtered = sortRecordsInMemory(
      all.filter((r) => matchesFiltersInMemory(r, filters)),
      filters.sort ?? 'newest'
    );

    if (filtered.length > maxRecords) {
      throw new AppError(
        400,
        `Too many records match this report (over ${maxRecords}). Please narrow the date range, lead owner, or location.`
      );
    }

    return filtered;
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

  async deleteSiteVisit(
    id: string
  ): Promise<{ id: string; site_photos: string[] } | null> {
    const mode = getDatabaseMode();

    if (mode === 'unconfigured') {
      throw new AppError(503, UNCONFIGURED_MSG);
    }

    if (mode === 'postgres') {
      await ensurePostgresSchema();
      const pool = getPgPool();
      const client = await pool.connect();

      try {
        await client.query('BEGIN');
        const result = await client.query<{
          id: string;
          site_photos: unknown;
        }>(
          'DELETE FROM public.site_visits WHERE id = $1 RETURNING id, site_photos',
          [id]
        );
        const row = result.rows[0];
        if (!row) {
          await client.query('ROLLBACK');
          return null;
        }

        const photos = toStringArray(row.site_photos);
        if (photos.length > 0) {
          await client.query(
            `DELETE FROM public.site_visit_photos
              WHERE submission_id = $1 OR path = ANY($2::text[])`,
            [id, photos]
          );
        } else {
          await client.query(
            'DELETE FROM public.site_visit_photos WHERE submission_id = $1',
            [id]
          );
        }

        await client.query('COMMIT');
        return { id: String(row.id), site_photos: photos };
      } catch (err) {
        await client.query('ROLLBACK').catch(() => undefined);
        throw mapPgError(err, 'Unable to delete the site visit from PostgreSQL.');
      } finally {
        client.release();
      }
    }

    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from('site_visits')
      .delete()
      .eq('id', id)
      .select('id, site_photos')
      .maybeSingle();

    if (error) {
      throw new AppError(
        502,
        'Unable to delete the site visit from the database.'
      );
    }

    if (!data?.id) {
      return null;
    }

    return {
      id: String(data.id),
      site_photos: toStringArray(data.site_photos),
    };
  },
};
