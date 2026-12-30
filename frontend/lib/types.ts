export interface LocalPhoto {
  id: string;
  file: File;
  previewUrl: string;
  uploadedPath?: string;
}

export interface SiteVisitFormValues {
  visit_date: string;
  lead_owner: string;
  location: string;
  google_maps_link: string;
  latitude: number | null;
  longitude: number | null;
  customer_name: string;
  mobile_number: string;
  property_name: string;
  remarks: string;
  rental_amount: string;
  site_potential_score: number;
}

export type FieldName =
  | 'visit_date'
  | 'lead_owner'
  | 'location'
  | 'google_maps_link'
  | 'customer_name'
  | 'mobile_number'
  | 'property_name'
  | 'site_photos'
  | 'remarks'
  | 'rental_amount'
  | 'site_potential_score';

export type SiteVisitFormErrors = Partial<Record<FieldName, string>>;

export interface UploadPhotosResponse {
  submissionId: string;
  paths: string[];
}

export interface SubmitSiteVisitPayload {
  submission_id: string;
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
  rental_amount: string | null;
  site_potential_score: number;
}

export interface SubmitSiteVisitResponse {
  id: string;
  visit_date: string;
  created_at: string;
  photo_count: number;
  message: string;
}

export interface SubmissionConfirmation extends SubmitSiteVisitResponse {
  lead_owner: string;
  location: string;
}

export interface SiteVisitSummary {
  totalSiteVisits: number;
  todaysVisits: number;
  totalProperties: number;
  totalRentalAmount: number;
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

export interface SiteVisitListResponse {
  items: SiteVisitListItem[];
  total: number;
  limit: number;
  offset: number;
  hasMore: boolean;
}

export interface SiteVisitDetail extends SiteVisitListItem {
  photos: Array<{
    index: number;
    url: string;
  }>;
}

export type PotentialBand = 'high' | 'medium' | 'low' | 'very_low';

export type SiteVisitSort =
  | 'newest'
  | 'oldest'
  | 'rental_desc'
  | 'rental_asc'
  | 'score_desc';

export interface SiteVisitFilterOptions {
  owners: string[];
  locations: string[];
}

export interface SiteVisitQueryParams {
  search?: string;
  lead_owner?: string;
  date_from?: string;
  date_to?: string;
  potential?: PotentialBand;
  min_rental?: string;
  max_rental?: string;
  location?: string;
  sort?: SiteVisitSort;
  limit?: number;
  offset?: number;
}

export type ReportType =
  | 'lead'
  | 'single'
  | 'date_range'
  | 'owner'
  | 'location'
  | 'all';

export interface AuthUser {
  id: string;
  email: string;
  role: string;
}
