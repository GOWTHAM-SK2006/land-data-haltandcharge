import { getSupabaseClient } from '../config/supabase';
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
      // Unique constraint violation indicates duplicate submission for the same UUID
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
