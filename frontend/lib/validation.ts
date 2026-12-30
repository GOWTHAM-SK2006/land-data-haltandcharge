import { isValidGoogleMapsUrl } from './maps';
import type {
  LocalPhoto,
  SiteVisitFormErrors,
  SiteVisitFormValues,
} from './types';

export const MAX_PHOTOS = 10;
export const MAX_PHOTO_BYTES = 10 * 1024 * 1024; // 10 MB

export const ALLOWED_IMAGE_EXTENSIONS = [
  '.jpg',
  '.jpeg',
  '.png',
  '.webp',
  '.heic',
  '.heif',
];

export const ALLOWED_IMAGE_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/heic',
  'image/heif',
]);

export function getTodayLocalDate(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function isAcceptedImageFile(file: File): boolean {
  const mime = file.type.toLowerCase();
  if (ALLOWED_IMAGE_MIME_TYPES.has(mime)) {
    return true;
  }
  const name = file.name.toLowerCase();
  return ALLOWED_IMAGE_EXTENSIONS.some((ext) => name.endsWith(ext));
}

function isValidCalendarDate(dateString: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateString)) return false;
  const [y, m, d] = dateString.split('-').map((part) => Number.parseInt(part, 10));
  if (y < 2000 || y > 2100 || m < 1 || m > 12 || d < 1 || d > 31) return false;
  const parsed = new Date(Date.UTC(y, m - 1, d));
  return (
    parsed.getUTCFullYear() === y &&
    parsed.getUTCMonth() === m - 1 &&
    parsed.getUTCDate() === d
  );
}

export function validateSiteVisitForm(
  values: SiteVisitFormValues,
  photos: LocalPhoto[]
): SiteVisitFormErrors {
  const errors: SiteVisitFormErrors = {};

  // 1. Date of Visit
  if (!values.visit_date.trim()) {
    errors.visit_date = 'Date of Visit is required.';
  } else if (!isValidCalendarDate(values.visit_date.trim())) {
    errors.visit_date = 'Enter a valid date.';
  }

  // 2. Lead Owner
  if (!values.lead_owner.trim()) {
    errors.lead_owner = 'Lead Owner is required.';
  } else if (values.lead_owner.trim().length > 150) {
    errors.lead_owner = 'Lead Owner must be 150 characters or fewer.';
  }

  // 3. Location
  if (!values.location.trim()) {
    errors.location = 'Location is required.';
  } else if (values.location.trim().length > 300) {
    errors.location = 'Location must be 300 characters or fewer.';
  }

  // 4. Google Maps GPS Link (OpenStreetMap is strictly preview-only)
  if (!values.google_maps_link.trim()) {
    errors.google_maps_link =
      'Paste a Google Maps link or tap "Get Current Location".';
  } else if (!isValidGoogleMapsUrl(values.google_maps_link)) {
    errors.google_maps_link =
      'Enter a valid Google Maps URL (not an OpenStreetMap link) or tap "Get Current Location".';
  }

  // 5. Customer Name (optional)
  if (values.customer_name.trim().length > 150) {
    errors.customer_name = 'Customer Name must be 150 characters or fewer.';
  }

  // 6. Mobile Number (optional)
  const mobile = values.mobile_number.trim();
  if (mobile) {
    if (!/^[+\d\s().-]+$/.test(mobile)) {
      errors.mobile_number = 'Use digits only (optional leading +).';
    } else {
      const digits = mobile.replace(/\D/g, '');
      if (digits.length < 10 || digits.length > 15) {
        errors.mobile_number = 'Enter a valid 10 to 15 digit mobile number.';
      }
    }
  }

  // 7. Hotel / Property Name (optional)
  if (values.property_name.trim().length > 200) {
    errors.property_name =
      'Hotel / Property Name must be 200 characters or fewer.';
  }

  // 8. Site Photographs (required)
  if (photos.length === 0) {
    errors.site_photos = 'Upload at least one site photograph.';
  } else if (photos.length > MAX_PHOTOS) {
    errors.site_photos = `You can attach up to ${MAX_PHOTOS} photographs.`;
  }

  // 9. Remarks / Site Observations (required)
  if (!values.remarks.trim()) {
    errors.remarks = 'Remarks / Site Observations are required.';
  } else if (values.remarks.trim().length > 5000) {
    errors.remarks =
      'Remarks / Site Observations must be 5000 characters or fewer.';
  }

  // 10. Rental Amount (optional)
  const rental = values.rental_amount.trim().replace(/,/g, '');
  if (rental) {
    if (!/^\d+(?:\.\d{1,2})?$/.test(rental)) {
      errors.rental_amount =
        'Enter a valid amount (non-negative, up to 2 decimal places).';
    } else {
      const amount = Number(rental);
      if (!Number.isFinite(amount) || amount < 0 || amount > 9_999_999_999.99) {
        errors.rental_amount = 'Enter an amount between ₹0 and ₹999 Cr.';
      }
    }
  }

  return errors;
}

export function generateUuid(): string {
  if (
    typeof crypto !== 'undefined' &&
    typeof crypto.randomUUID === 'function'
  ) {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (char) => {
    const rand = (Math.random() * 16) | 0;
    const value = char === 'x' ? rand : (rand & 0x3) | 0x8;
    return value.toString(16);
  });
}
