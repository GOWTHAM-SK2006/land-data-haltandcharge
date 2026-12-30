export interface Coordinates {
  latitude: number;
  longitude: number;
}

const GOOGLE_MAPS_HOST_PATTERN =
  /^(?:(?:www|maps)\.)?google\.(?:com|[a-z]{2}|co\.[a-z]{2}|com\.[a-z]{2})$/i;

function isValidLatLng(lat: number, lng: number): boolean {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180
  );
}

export function roundCoordinate(value: number): number {
  return Math.round(value * 1_000_000) / 1_000_000;
}

export function buildGoogleMapsUrl(latitude: number, longitude: number): string {
  const lat = roundCoordinate(latitude).toFixed(6);
  const lng = roundCoordinate(longitude).toFixed(6);
  return `https://www.google.com/maps?q=${lat},${lng}`;
}

export function isValidGoogleMapsUrl(rawUrl: string): boolean {
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > 2048) {
    return false;
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return false;
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return false;
  }

  const host = parsed.hostname.toLowerCase();
  const path = parsed.pathname.toLowerCase();

  if (host === 'maps.app.goo.gl') {
    return path.length > 1;
  }

  if (host === 'goo.gl') {
    return path.startsWith('/maps/');
  }

  if (GOOGLE_MAPS_HOST_PATTERN.test(host)) {
    if (host.startsWith('maps.')) {
      return true;
    }
    return path === '/maps' || path.startsWith('/maps/');
  }

  return false;
}

function parseCoordinatePair(raw: string): Coordinates | null {
  const cleaned = raw.replace(/^loc:/i, '').trim();
  const match = cleaned.match(/^(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)$/);
  if (!match) return null;

  const lat = Number.parseFloat(match[1]);
  const lng = Number.parseFloat(match[2]);
  if (!isValidLatLng(lat, lng)) return null;

  return {
    latitude: roundCoordinate(lat),
    longitude: roundCoordinate(lng),
  };
}

export function extractCoordinatesFromGoogleMapsUrl(
  rawUrl: string
): Coordinates | null {
  if (!isValidGoogleMapsUrl(rawUrl)) {
    return null;
  }

  const parsed = new URL(rawUrl.trim());

  const queryKeys = ['q', 'query', 'll', 'destination', 'center'];
  for (const key of queryKeys) {
    const value = parsed.searchParams.get(key);
    if (value) {
      const coords = parseCoordinatePair(value);
      if (coords) return coords;
    }
  }

  let decodedHref = parsed.href;
  try {
    decodedHref = decodeURIComponent(parsed.href);
  } catch {
    decodedHref = parsed.href;
  }

  const bangMatch = decodedHref.match(
    /!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/
  );
  if (bangMatch) {
    const lat = Number.parseFloat(bangMatch[1]);
    const lng = Number.parseFloat(bangMatch[2]);
    if (isValidLatLng(lat, lng)) {
      return {
        latitude: roundCoordinate(lat),
        longitude: roundCoordinate(lng),
      };
    }
  }

  const atMatch = decodedHref.match(/@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/);
  if (atMatch) {
    const lat = Number.parseFloat(atMatch[1]);
    const lng = Number.parseFloat(atMatch[2]);
    if (isValidLatLng(lat, lng)) {
      return {
        latitude: roundCoordinate(lat),
        longitude: roundCoordinate(lng),
      };
    }
  }

  const pathMatch = decodedHref.match(
    /\/maps\/(?:search|place)\/(-?\d+(?:\.\d+)?),\s*(-?\d+(?:\.\d+)?)/i
  );
  if (pathMatch) {
    const lat = Number.parseFloat(pathMatch[1]);
    const lng = Number.parseFloat(pathMatch[2]);
    if (isValidLatLng(lat, lng)) {
      return {
        latitude: roundCoordinate(lat),
        longitude: roundCoordinate(lng),
      };
    }
  }

  return null;
}

/**
 * Resolves the Google Maps URL to open or copy. For legacy records that may
 * have stored an OpenStreetMap URL alongside coordinates, derives the Google
 * Maps URL so "Open" and "Copy" always target Google Maps.
 */
export function resolveGoogleMapsUrl(
  savedUrl: string,
  latitude: number | null,
  longitude: number | null
): string {
  if (isValidGoogleMapsUrl(savedUrl)) {
    return savedUrl.trim();
  }
  if (latitude !== null && longitude !== null) {
    return buildGoogleMapsUrl(latitude, longitude);
  }
  return savedUrl.trim();
}
