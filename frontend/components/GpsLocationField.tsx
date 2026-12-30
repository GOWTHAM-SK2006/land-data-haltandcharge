'use client';

import { useState, useCallback, useRef, useEffect } from 'react';
import dynamic from 'next/dynamic';
import {
  AlertCircle,
  Check,
  Copy,
  ExternalLink,
  Link2,
  Loader2,
  LocateFixed,
  MapPin,
} from 'lucide-react';
import {
  buildGoogleMapsUrl,
  extractCoordinatesFromGoogleMapsUrl,
  isValidGoogleMapsUrl,
  roundCoordinate,
} from '@/lib/maps';

const OsmMapPreview = dynamic(() => import('./OsmMapPreview'), {
  ssr: false,
  loading: () => (
    <div className="flex h-[240px] w-full items-center justify-center rounded-xl border border-gray-200 bg-gray-50 text-xs text-gray-500">
      Loading OpenStreetMap...
    </div>
  ),
});

interface GpsLocationFieldProps {
  value: string;
  latitude: number | null;
  longitude: number | null;
  error?: string;
  disabled?: boolean;
  onChange: (next: {
    google_maps_link: string;
    latitude: number | null;
    longitude: number | null;
  }) => void;
}

export function GpsLocationField({
  value,
  latitude,
  longitude,
  error,
  disabled = false,
  onChange,
}: GpsLocationFieldProps) {
  const [locating, setLocating] = useState(false);
  const [showMapPicker, setShowMapPicker] = useState(false);
  const [selectionSource, setSelectionSource] = useState<
    'gps' | 'map' | 'manual' | null
  >(null);
  const [geoError, setGeoError] = useState<string | null>(null);
  const [accuracyMeters, setAccuracyMeters] = useState<number | null>(null);
  const [copied, setCopied] = useState(false);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) {
        clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const hasCoords = latitude !== null && longitude !== null;
  const hasValidLink = isValidGoogleMapsUrl(value);
  const isMapVisible = showMapPicker || hasCoords;

  const handleInputChange = useCallback(
    (nextUrl: string) => {
      setGeoError(null);
      setAccuracyMeters(null);
      setCopied(false);
      // Extract coordinates for the OpenStreetMap preview while preserving
      // the user's exact pasted Google Maps URL for saving.
      const parsedCoords = extractCoordinatesFromGoogleMapsUrl(nextUrl);
      setSelectionSource(parsedCoords ? 'manual' : null);
      onChange({
        google_maps_link: nextUrl,
        latitude: parsedCoords?.latitude ?? null,
        longitude: parsedCoords?.longitude ?? null,
      });
    },
    [onChange]
  );

  // Option 1: Browser Geolocation API -> Google Maps URL + OSM marker
  const handleGetCurrentLocation = useCallback(() => {
    if (disabled || locating) return;
    setGeoError(null);
    setCopied(false);

    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGeoError(
        'Geolocation is not supported on this device or browser. Use "Select Location on Map" or paste a Google Maps link.'
      );
      return;
    }

    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const lat = roundCoordinate(position.coords.latitude);
        const lng = roundCoordinate(position.coords.longitude);
        const googleMapsUrl = buildGoogleMapsUrl(lat, lng);

        setAccuracyMeters(
          Number.isFinite(position.coords.accuracy)
            ? Math.round(position.coords.accuracy)
            : null
        );
        setSelectionSource('gps');
        setShowMapPicker(true);
        setLocating(false);
        onChange({
          google_maps_link: googleMapsUrl,
          latitude: lat,
          longitude: lng,
        });
      },
      (err) => {
        setLocating(false);
        if (err.code === err.PERMISSION_DENIED) {
          setGeoError(
            'Location permission denied. Enable location access, or use "Select Location on Map".'
          );
        } else if (err.code === err.POSITION_UNAVAILABLE) {
          setGeoError(
            'Unable to determine GPS position right now. Try "Select Location on Map".'
          );
        } else if (err.code === err.TIMEOUT) {
          setGeoError(
            'Location request timed out. Please try again or use "Select Location on Map".'
          );
        } else {
          setGeoError(
            'Could not capture your location. Try "Select Location on Map" instead.'
          );
        }
      },
      {
        enableHighAccuracy: true,
        timeout: 15000,
        maximumAge: 0,
      }
    );
  }, [disabled, locating, onChange]);

  // Option 2: Interactive OpenStreetMap picker (tap map or drag marker) -> Google Maps URL
  const handleSelectOnMapClick = useCallback(() => {
    if (disabled) return;
    setGeoError(null);
    setShowMapPicker(true);
  }, [disabled]);

  const handleMapLocationChange = useCallback(
    (coords: { latitude: number; longitude: number }) => {
      if (disabled) return;
      const lat = roundCoordinate(coords.latitude);
      const lng = roundCoordinate(coords.longitude);
      const googleMapsUrl = buildGoogleMapsUrl(lat, lng);

      setGeoError(null);
      setAccuracyMeters(null);
      setCopied(false);
      setSelectionSource('map');
      onChange({
        google_maps_link: googleMapsUrl,
        latitude: lat,
        longitude: lng,
      });
    },
    [disabled, onChange]
  );

  const handleCopyLink = useCallback(async () => {
    const text = value.trim();
    if (!text || !hasValidLink) return;

    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        const temp = document.createElement('textarea');
        temp.value = text;
        temp.setAttribute('readonly', '');
        temp.style.position = 'fixed';
        temp.style.opacity = '0';
        document.body.appendChild(temp);
        temp.select();
        document.execCommand('copy');
        document.body.removeChild(temp);
      }

      setCopied(true);
      if (copyTimerRef.current) {
        clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = setTimeout(() => setCopied(false), 2500);
    } catch {
      setGeoError('Could not copy automatically. Please copy the link manually.');
    }
  }, [hasValidLink, value]);

  const displayError = error || geoError;

  return (
    <div className="space-y-2.5" id="field-google_maps_link">
      <label htmlFor="google_maps_link" className="field-label">
        4. Google Maps GPS Link <span className="text-red-600">*</span>
      </label>

      {/* Two clearly visible, separate location selection options */}
      <div className="grid grid-cols-1 gap-2">
        <button
          type="button"
          onClick={handleGetCurrentLocation}
          disabled={disabled || locating}
          className={`inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-semibold shadow-field transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${
            selectionSource === 'gps'
              ? 'border-brand-700 bg-brand-50 text-brand-900 ring-1 ring-brand-700/20'
              : 'border-brand-200 bg-brand-50 text-brand-800 hover:bg-brand-100 active:bg-brand-100'
          }`}
        >
          {locating ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              Getting Current Location...
            </>
          ) : (
            <>
              <LocateFixed className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Get Current Location</span>
            </>
          )}
        </button>

        <button
          type="button"
          onClick={handleSelectOnMapClick}
          disabled={disabled}
          className={`inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-semibold shadow-field transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${
            showMapPicker || selectionSource === 'map'
              ? 'border-brand-700 bg-brand-50 text-brand-900 ring-1 ring-brand-700/20'
              : 'border-gray-200 bg-white text-gray-800 hover:bg-gray-50 active:bg-gray-100'
          }`}
        >
          <MapPin className="h-4 w-4 shrink-0 text-brand-700" aria-hidden="true" />
          <span>Select Location on Map</span>
        </button>
      </div>

      {/* Interactive OpenStreetMap picker / preview (strictly display & pin selection) */}
      {isMapVisible && (
        <div className="space-y-1.5 pt-0.5">
          <p className="text-[11px] font-medium text-gray-500">
            Tap anywhere on the map or drag the marker to adjust the exact property location.
          </p>
          <OsmMapPreview
            latitude={latitude}
            longitude={longitude}
            interactive={!disabled}
            onSelectLocation={handleMapLocationChange}
          />
        </div>
      )}

      {/* Selected coordinates summary */}
      {hasCoords && (
        <p className="flex flex-wrap items-center gap-x-2 gap-y-0.5 rounded-lg border border-brand-200/80 bg-brand-50/70 px-3 py-1.5 text-xs font-medium text-brand-900 tabular-nums">
          <span>
            GPS: {latitude.toFixed(6)}, {longitude.toFixed(6)}
          </span>
          {selectionSource === 'gps' && accuracyMeters !== null && (
            <span className="text-brand-700">(&plusmn;{accuracyMeters} m)</span>
          )}
          {selectionSource === 'map' && (
            <span className="text-brand-700">(Selected on map)</span>
          )}
        </p>
      )}

      {/* Saved Google Maps URL input */}
      <div className="relative">
        <Link2
          className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400"
          aria-hidden="true"
        />
        <input
          id="google_maps_link"
          name="google_maps_link"
          type="url"
          inputMode="url"
          autoComplete="off"
          placeholder="https://www.google.com/maps?q=..."
          value={value}
          onChange={(e) => handleInputChange(e.target.value)}
          disabled={disabled}
          aria-invalid={Boolean(error)}
          aria-describedby={displayError ? 'google_maps_link-error' : undefined}
          className={`field-input pl-10 ${error ? 'field-input-error' : ''}`}
        />
      </div>

      {/* Open & Copy actions strictly for Google Maps URL */}
      {hasValidLink && (
        <div className="space-y-1.5">
          <div className="grid grid-cols-2 gap-2">
            <a
              href={value.trim()}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-gray-200 bg-white px-3.5 py-2 text-sm font-medium text-gray-800 shadow-field transition-colors hover:bg-gray-50 active:bg-gray-100"
              aria-label="Open Google Maps link"
            >
              <ExternalLink className="h-4 w-4" aria-hidden="true" />
              <span>Open</span>
            </a>

            <button
              type="button"
              onClick={handleCopyLink}
              disabled={disabled}
              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-gray-200 bg-white px-3.5 py-2 text-sm font-medium text-gray-800 shadow-field transition-colors hover:bg-gray-50 active:bg-gray-100 disabled:cursor-not-allowed disabled:opacity-60"
              aria-label="Copy Google Maps link"
            >
              {copied ? (
                <>
                  <Check
                    className="h-4 w-4 text-brand-700"
                    aria-hidden="true"
                  />
                  <span className="text-brand-700">Copied</span>
                </>
              ) : (
                <>
                  <Copy className="h-4 w-4" aria-hidden="true" />
                  <span>Copy</span>
                </>
              )}
            </button>
          </div>

          {copied && (
            <p
              role="status"
              className="flex items-center gap-1.5 text-xs font-medium text-brand-700"
            >
              <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>Google Maps link copied</span>
            </p>
          )}
        </div>
      )}

      {displayError && (
        <p
          id="google_maps_link-error"
          role="alert"
          className="flex items-start gap-1.5 text-xs font-medium text-red-700"
        >
          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>{displayError}</span>
        </p>
      )}
    </div>
  );
}
