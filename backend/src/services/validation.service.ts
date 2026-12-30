import { z } from 'zod';
import {
  extractCoordinatesFromGoogleMapsUrl,
  isValidGoogleMapsUrl,
} from './maps.service';
import { AppError } from '../middleware/errorHandler';
import { env } from '../config/env';

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const PHOTO_PATH_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/[a-zA-Z0-9._-]+\.(jpe?g|png|webp|heic|heif)$/i;

const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

export function isValidCalendarDate(dateString: string): boolean {
  if (!DATE_REGEX.test(dateString)) return false;
  const [yearStr, monthStr, dayStr] = dateString.split('-');
  const year = Number.parseInt(yearStr, 10);
  const month = Number.parseInt(monthStr, 10);
  const day = Number.parseInt(dayStr, 10);

  if (year < 2000 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) {
    return false;
  }

  const parsed = new Date(Date.UTC(year, month - 1, day));
  return (
    parsed.getUTCFullYear() === year &&
    parsed.getUTCMonth() === month - 1 &&
    parsed.getUTCDate() === day
  );
}

export function isValidUuid(value: string): boolean {
  return UUID_REGEX.test(value.trim());
}

export function isSafePhotoPath(value: string): boolean {
  const cleaned = value.trim();
  return !cleaned.includes('..') && PHOTO_PATH_REGEX.test(cleaned);
}

function normalizeOptionalText(
  raw: unknown,
  fieldLabel: string,
  maxLength: number
): { value: string | null; error?: string } {
  if (raw === undefined || raw === null) {
    return { value: null };
  }
  if (typeof raw !== 'string') {
    return { value: null, error: `${fieldLabel} must be text.` };
  }
  const trimmed = raw.trim();
  if (!trimmed) {
    return { value: null };
  }
  if (trimmed.length > maxLength) {
    return {
      value: null,
      error: `${fieldLabel} must be ${maxLength} characters or fewer.`,
    };
  }
  return { value: trimmed };
}

function normalizeMobileNumber(
  raw: unknown
): { value: string | null; error?: string } {
  if (raw === undefined || raw === null) {
    return { value: null };
  }
  if (typeof raw !== 'string') {
    return { value: null, error: 'Mobile number must be text.' };
  }
  const trimmed = raw.trim();
  if (!trimmed) {
    return { value: null };
  }

  if (!/^[+\d\s().-]+$/.test(trimmed)) {
    return {
      value: null,
      error: 'Enter a valid mobile number using digits only (optional leading +).',
    };
  }

  const hasLeadingPlus = trimmed.startsWith('+');
  const digits = trimmed.replace(/\D/g, '');
  if (digits.length < 10 || digits.length > 15) {
    return {
      value: null,
      error: 'Mobile number must contain between 10 and 15 digits.',
    };
  }

  return { value: hasLeadingPlus ? `+${digits}` : digits };
}

function normalizeRentalAmount(
  raw: unknown
): { value: number | null; error?: string } {
  if (raw === undefined || raw === null) {
    return { value: null };
  }

  if (typeof raw === 'string') {
    const trimmed = raw.trim().replace(/,/g, '');
    if (!trimmed) {
      return { value: null };
    }
    if (!/^\d+(?:\.\d{1,2})?$/.test(trimmed)) {
      return {
        value: null,
        error: 'Enter a valid non-negative amount with up to 2 decimal places.',
      };
    }
    const parsed = Number(trimmed);
    if (!Number.isFinite(parsed) || parsed < 0 || parsed > 9_999_999_999.99) {
      return {
        value: null,
        error: 'Rental amount must be between ₹0 and ₹9,99,99,99,999.99.',
      };
    }
    return { value: Math.round(parsed * 100) / 100 };
  }

  if (typeof raw === 'number') {
    if (!Number.isFinite(raw) || raw < 0 || raw > 9_999_999_999.99) {
      return {
        value: null,
        error: 'Rental amount must be between ₹0 and ₹9,99,99,99,999.99.',
      };
    }
    const asFixed = raw.toFixed(2);
    if (Math.abs(raw - Number(asFixed)) > 1e-9) {
      return {
        value: null,
        error: 'Rental amount supports up to 2 decimal places.',
      };
    }
    return { value: Number(asFixed) };
  }

  return { value: null, error: 'Enter a valid numeric rental amount.' };
}

function normalizeCoordinate(
  raw: unknown,
  min: number,
  max: number,
  label: string
): { value: number | null; error?: string } {
  if (raw === undefined || raw === null || raw === '') {
    return { value: null };
  }
  const num = typeof raw === 'string' ? Number(raw.trim()) : raw;
  if (typeof num !== 'number' || !Number.isFinite(num) || num < min || num > max) {
    return { value: null, error: `${label} must be between ${min} and ${max}.` };
  }
  return { value: Math.round(num * 1_000_000) / 1_000_000 };
}

function normalizePotentialScore(
  raw: unknown
): { value: number; error?: string } {
  if (raw === undefined || raw === null || raw === '') {
    return { value: 50 };
  }

  let parsed: number;
  if (typeof raw === 'number') {
    parsed = raw;
  } else if (typeof raw === 'string' && /^\d+$/.test(raw.trim())) {
    parsed = Number.parseInt(raw.trim(), 10);
  } else {
    return {
      value: 50,
      error: 'Site Potential Score must be a whole number between 0 and 100.',
    };
  }

  if (!Number.isInteger(parsed) || parsed < 0 || parsed > 100) {
    return {
      value: 50,
      error: 'Site Potential Score must be a whole number between 0 and 100.',
    };
  }

  return { value: parsed };
}

export interface ValidatedSiteVisitInput {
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
  photo_folder_id: string;
}

const rawSubmissionSchema = z.object({
  submission_id: z.string().nullable().optional(),
  visit_date: z.unknown(),
  lead_owner: z.unknown(),
  location: z.unknown(),
  google_maps_link: z.unknown(),
  latitude: z.unknown().optional(),
  longitude: z.unknown().optional(),
  customer_name: z.unknown().optional(),
  mobile_number: z.unknown().optional(),
  property_name: z.unknown().optional(),
  site_photos: z.unknown(),
  remarks: z.unknown(),
  rental_amount: z.unknown().optional(),
  site_potential_score: z.unknown().optional(),
});

export function validateSubmissionId(raw: unknown): string | undefined {
  if (raw === undefined || raw === null || raw === '') {
    return undefined;
  }
  if (typeof raw !== 'string' || !UUID_REGEX.test(raw.trim())) {
    throw new AppError(400, 'Invalid submission ID format.', {
      submission_id: 'Submission ID must be a valid UUID.',
    });
  }
  return raw.trim().toLowerCase();
}

export function validateSiteVisitPayload(body: unknown): ValidatedSiteVisitInput {
  const parsedBody = rawSubmissionSchema.safeParse(body);
  if (!parsedBody.success) {
    throw new AppError(400, 'Invalid request payload.');
  }

  const input = parsedBody.data;
  const fieldErrors: Record<string, string> = {};

  // Optional submission_id (doubles as site visit UUID and photo folder)
  let submissionId: string | undefined;
  if (
    typeof input.submission_id === 'string' &&
    input.submission_id.trim() !== ''
  ) {
    const trimmedId = input.submission_id.trim().toLowerCase();
    if (!UUID_REGEX.test(trimmedId)) {
      fieldErrors.submission_id = 'Submission ID must be a valid UUID.';
    } else {
      submissionId = trimmedId;
    }
  }

  // 1. Date of Visit (required)
  const visitDate =
    typeof input.visit_date === 'string' ? input.visit_date.trim() : '';
  if (!visitDate) {
    fieldErrors.visit_date = 'Date of Visit is required.';
  } else if (!isValidCalendarDate(visitDate)) {
    fieldErrors.visit_date = 'Enter a valid date in YYYY-MM-DD format.';
  }

  // 2. Lead Owner (required)
  const leadOwner =
    typeof input.lead_owner === 'string' ? input.lead_owner.trim() : '';
  if (!leadOwner) {
    fieldErrors.lead_owner = 'Lead Owner is required.';
  } else if (leadOwner.length > 150) {
    fieldErrors.lead_owner = 'Lead Owner must be 150 characters or fewer.';
  }

  // 3. Location (required)
  const location =
    typeof input.location === 'string' ? input.location.trim() : '';
  if (!location) {
    fieldErrors.location = 'Location is required.';
  } else if (location.length > 300) {
    fieldErrors.location = 'Location must be 300 characters or fewer.';
  }

  // 4. Google Maps GPS Link (required; OpenStreetMap is preview-only)
  const googleMapsLink =
    typeof input.google_maps_link === 'string'
      ? input.google_maps_link.trim()
      : '';
  if (!googleMapsLink) {
    fieldErrors.google_maps_link = 'Google Maps GPS Link is required.';
  } else if (!isValidGoogleMapsUrl(googleMapsLink)) {
    fieldErrors.google_maps_link =
      'Enter a valid Google Maps URL or tap "Get Current Location".';
  }

  // Coordinates (optional; extracted from Google Maps URL if not provided)
  const latResult = normalizeCoordinate(input.latitude, -90, 90, 'Latitude');
  const lngResult = normalizeCoordinate(input.longitude, -180, 180, 'Longitude');
  if (latResult.error) fieldErrors.latitude = latResult.error;
  if (lngResult.error) fieldErrors.longitude = lngResult.error;

  let latitude = latResult.value;
  let longitude = lngResult.value;

  if ((latitude === null) !== (longitude === null)) {
    fieldErrors.google_maps_link =
      fieldErrors.google_maps_link ??
      'Both latitude and longitude must be provided together.';
  }

  if (
    latitude === null &&
    longitude === null &&
    googleMapsLink &&
    isValidGoogleMapsUrl(googleMapsLink)
  ) {
    const extracted = extractCoordinatesFromGoogleMapsUrl(googleMapsLink);
    if (extracted) {
      latitude = extracted.latitude;
      longitude = extracted.longitude;
    }
  }

  // 5. Customer Name (optional)
  const customerResult = normalizeOptionalText(
    input.customer_name,
    'Customer Name',
    150
  );
  if (customerResult.error) fieldErrors.customer_name = customerResult.error;

  // 6. Mobile Number (optional, validated when provided)
  const mobileResult = normalizeMobileNumber(input.mobile_number);
  if (mobileResult.error) fieldErrors.mobile_number = mobileResult.error;

  // 7. Hotel / Property Name (optional)
  const propertyResult = normalizeOptionalText(
    input.property_name,
    'Hotel / Property Name',
    200
  );
  if (propertyResult.error) fieldErrors.property_name = propertyResult.error;

  // 8. Site Photographs (required, at least 1 valid path)
  let sitePhotos: string[] = [];
  let photoFolderId = submissionId ?? '';
  if (!Array.isArray(input.site_photos) || input.site_photos.length === 0) {
    fieldErrors.site_photos = 'Upload at least one site photograph.';
  } else if (input.site_photos.length > env.maxPhotosPerRequest) {
    fieldErrors.site_photos = `You can attach up to ${env.maxPhotosPerRequest} photographs.`;
  } else {
    const uniquePaths = new Set<string>();
    const folderIds = new Set<string>();

    for (const item of input.site_photos) {
      if (typeof item !== 'string') {
        fieldErrors.site_photos = 'Invalid photograph path.';
        break;
      }
      const cleaned = item.trim();
      if (cleaned.includes('..') || !PHOTO_PATH_REGEX.test(cleaned)) {
        fieldErrors.site_photos = 'One or more photograph paths are invalid.';
        break;
      }
      const folder = cleaned.split('/')[0].toLowerCase();
      folderIds.add(folder);
      uniquePaths.add(cleaned);
    }

    if (!fieldErrors.site_photos) {
      if (folderIds.size > 1) {
        fieldErrors.site_photos =
          'All photographs must belong to the same site visit submission.';
      } else {
        const detectedFolder = Array.from(folderIds)[0];
        if (submissionId && detectedFolder !== submissionId) {
          fieldErrors.site_photos =
            'Uploaded photographs do not match this submission ID.';
        } else {
          photoFolderId = detectedFolder;
          sitePhotos = Array.from(uniquePaths);
        }
      }
    }
  }

  // 9. Remarks / Site Observations (required)
  const remarks =
    typeof input.remarks === 'string' ? input.remarks.trim() : '';
  if (!remarks) {
    fieldErrors.remarks = 'Remarks / Site Observations are required.';
  } else if (remarks.length > 5000) {
    fieldErrors.remarks =
      'Remarks / Site Observations must be 5000 characters or fewer.';
  }

  // 10. Rental Amount (optional, validated when provided)
  const rentalResult = normalizeRentalAmount(input.rental_amount);
  if (rentalResult.error) fieldErrors.rental_amount = rentalResult.error;

  // 11. Site Potential Score (0-100 integer, defaults to 50)
  const scoreResult = normalizePotentialScore(input.site_potential_score);
  if (scoreResult.error) fieldErrors.site_potential_score = scoreResult.error;

  if (Object.keys(fieldErrors).length > 0) {
    throw new AppError(
      400,
      'Please review and fix the highlighted fields.',
      fieldErrors
    );
  }

  return {
    id: submissionId ?? photoFolderId,
    visit_date: visitDate,
    lead_owner: leadOwner,
    location,
    google_maps_link: googleMapsLink,
    latitude,
    longitude,
    customer_name: customerResult.value,
    mobile_number: mobileResult.value,
    property_name: propertyResult.value,
    site_photos: sitePhotos,
    remarks,
    rental_amount: rentalResult.value,
    site_potential_score: scoreResult.value,
    photo_folder_id: photoFolderId,
  };
}
