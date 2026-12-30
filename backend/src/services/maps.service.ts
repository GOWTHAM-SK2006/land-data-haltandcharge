export interface Coordinates {
  latitude: number;
  longitude: number;
}

const OSM_HOSTS = new Set([
  'openstreetmap.org',
  'www.openstreetmap.org',
  'osm.org',
  'www.osm.org',
]);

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

function roundCoord(value: number): number {
  return Math.round(value * 1_000_000) / 1_000_000;
}

export function isValidOpenStreetMapUrl(rawUrl: string): boolean {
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

  return OSM_HOSTS.has(parsed.hostname.toLowerCase());
}

export function extractCoordinatesFromOpenStreetMapUrl(
  rawUrl: string
): Coordinates | null {
  if (!isValidOpenStreetMapUrl(rawUrl)) {
    return null;
  }

  const parsed = new URL(rawUrl.trim());

  // ?mlat=12.9716&mlon=77.5946 (standard OpenStreetMap pin URL)
  const mlat = parsed.searchParams.get('mlat');
  const mlon = parsed.searchParams.get('mlon');
  if (mlat !== null && mlon !== null) {
    const lat = Number.parseFloat(mlat);
    const lng = Number.parseFloat(mlon);
    if (isValidLatLng(lat, lng)) {
      return { latitude: roundCoord(lat), longitude: roundCoord(lng) };
    }
  }

  // ?lat=12.9716&lon=77.5946
  const qLat = parsed.searchParams.get('lat');
  const qLon = parsed.searchParams.get('lon');
  if (qLat !== null && qLon !== null) {
    const lat = Number.parseFloat(qLat);
    const lng = Number.parseFloat(qLon);
    if (isValidLatLng(lat, lng)) {
      return { latitude: roundCoord(lat), longitude: roundCoord(lng) };
    }
  }

  // ?marker=12.9716,77.5946 (embed URL)
  const marker = parsed.searchParams.get('marker');
  if (marker) {
    const markerMatch = marker
      .trim()
      .match(/^(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)$/);
    if (markerMatch) {
      const lat = Number.parseFloat(markerMatch[1]);
      const lng = Number.parseFloat(markerMatch[2]);
      if (isValidLatLng(lat, lng)) {
        return { latitude: roundCoord(lat), longitude: roundCoord(lng) };
      }
    }
  }

  // #map=17/12.971600/77.594600
  let decodedHash = parsed.hash;
  try {
    decodedHash = decodeURIComponent(parsed.hash);
  } catch {
    decodedHash = parsed.hash;
  }

  const hashMatch = decodedHash.match(
    /#map=\d+(?:\.\d+)?\/(-?\d+(?:\.\d+)?)\/(-?\d+(?:\.\d+)?)/i
  );
  if (hashMatch) {
    const lat = Number.parseFloat(hashMatch[1]);
    const lng = Number.parseFloat(hashMatch[2]);
    if (isValidLatLng(lat, lng)) {
      return { latitude: roundCoord(lat), longitude: roundCoord(lng) };
    }
  }

  return null;
}
