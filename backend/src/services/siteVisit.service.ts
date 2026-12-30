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

export interface SiteVisitService {
  createSiteVisit(input: ValidatedSiteVisitInput): Promise<CreatedSiteVisit>;
}

export const supabaseSiteVisitService: SiteVisitService = {
  async createSiteVisit(
    input: ValidatedSiteVisitInput
  ): Promise<CreatedSiteVisit> {
    const mode = getDatabaseMode();

    if (mode === 'unconfigured') {
      throw new AppError(
        503,
        'Database service is not configured yet. Set PGHOST/PGPORT/PGDATABASE/PGUSER/PGPASSWORD or SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY.'
      );
    }

    // Direct PostgreSQL mode (works using only PG* variables)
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
            rental_amount
          ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11::jsonb,$12,$13)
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
          created_at:
            row.created_at instanceof Date
              ? row.created_at.toISOString()
              : String(row.created_at),
          photo_count: input.site_photos.length,
        };
      } catch (err) {
        throw mapPgError(
          err,
          'Unable to save the site visit report to PostgreSQL. Please try again.'
        );
      }
    }

    // Supabase JS SDK mode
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
};
