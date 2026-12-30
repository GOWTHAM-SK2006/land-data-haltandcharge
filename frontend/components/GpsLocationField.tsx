'use client';

import { useState, useCallback, useRef, useEffect } from 'react';
import {
  Check,
  Copy,
  ExternalLink,
  Link2,
  Loader2,
  LocateFixed,
  AlertCircle,
} from 'lucide-react';
import {
  buildOpenStreetMapEmbedUrl,
  buildOpenStreetMapUrl,
  extractCoordinatesFromOpenStreetMapUrl,
  isValidOpenStreetMapUrl,
  roundCoordinate,
} from '@/lib/maps';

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

  const hasValidLink = isValidOpenStreetMapUrl(value);

  const handleInputChange = useCallback(
    (nextUrl: string) => {
      setGeoError(null);
      setAccuracyMeters(null);
      const parsedCoords = extractCoordinatesFromOpenStreetMapUrl(nextUrl);
      onChange({
        google_maps_link: nextUrl,
        latitude: parsedCoords?.latitude ?? null,
        longitude: parsedCoords?.longitude ?? null,
      });
    },
    [onChange]
  );

  const handleGetCurrentLocation = useCallback(() => {
    if (disabled || locating) return;
    setGeoError(null);

    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGeoError(
        'Geolocation is not supported on this device or browser. Please paste an OpenStreetMap link manually.'
      );
      return;
    }

    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const lat = roundCoordinate(position.coords.latitude);
        const lng = roundCoordinate(position.coords.longitude);
        const osmUrl = buildOpenStreetMapUrl(lat, lng);

        setAccuracyMeters(
          Number.isFinite(position.coords.accuracy)
            ? Math.round(position.coords.accuracy)
            : null
        );
        setLocating(false);
        onChange({
          google_maps_link: osmUrl,
          latitude: lat,
          longitude: lng,
        });
      },
      (err) => {
        setLocating(false);
        if (err.code === err.PERMISSION_DENIED) {
          setGeoError(
            'Location permission denied. Enable location access in your browser settings, or paste an OpenStreetMap link.'
          );
        } else if (err.code === err.POSITION_UNAVAILABLE) {
          setGeoError(
            'Unable to determine GPS position right now. Try moving outdoors or paste an OpenStreetMap link.'
          );
        } else if (err.code === err.TIMEOUT) {
          setGeoError(
            'Location request timed out. Please try again or paste an OpenStreetMap link.'
          );
        } else {
          setGeoError(
            'Could not capture your location. Please try again or paste an OpenStreetMap link.'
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

  const handleCopyLink = useCallback(async () => {
    const text = value.trim();
    if (!text) return;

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
      copyTimerRef.current = setTimeout(() => setCopied(false), 2000);
    } catch {
      setGeoError('Could not copy automatically. Please copy the link manually.');
    }
  }, [value]);

  const displayError = error || geoError;

  return (
    <div className="space-y-2" id="field-google_maps_link">
      <label htmlFor="google_maps_link" className="field-label">
        4. OpenStreetMap GPS Link <span className="text-red-600">*</span>
      </label>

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
          placeholder="https://www.openstreetmap.org/?mlat=...&mlon=..."
          value={value}
          onChange={(e) => handleInputChange(e.target.value)}
          disabled={disabled}
          aria-invalid={Boolean(error)}
          aria-describedby={displayError ? 'google_maps_link-error' : undefined}
          className={`field-input pl-10 ${error ? 'field-input-error' : ''}`}
        />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={handleGetCurrentLocation}
          disabled={disabled || locating}
          className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl border border-brand-200 bg-brand-50 px-4 py-2.5 text-sm font-semibold text-brand-800 shadow-field transition-colors hover:bg-brand-100 active:bg-brand-100 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {locating ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              Getting Location...
            </>
          ) : (
            <>
              <LocateFixed className="h-4 w-4" aria-hidden="true" />
              Get Current Location
            </>
          )}
        </button>

        {hasValidLink && (
          <>
            <a
              href={value.trim()}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-gray-200 bg-white px-3.5 py-2.5 text-sm font-medium text-gray-700 shadow-field transition-colors hover:bg-gray-50 active:bg-gray-100"
              aria-label="Open OpenStreetMap link in a new tab"
            >
              <ExternalLink className="h-4 w-4" aria-hidden="true" />
              <span>Open</span>
            </a>

            <button
              type="button"
              onClick={handleCopyLink}
              disabled={disabled}
              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-gray-200 bg-white px-3.5 py-2.5 text-sm font-medium text-gray-700 shadow-field transition-colors hover:bg-gray-50 active:bg-gray-100 disabled:cursor-not-allowed disabled:opacity-60"
              aria-label="Copy OpenStreetMap link"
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
          </>
        )}
      </div>

      {latitude !== null && longitude !== null && (
        <div className="space-y-2 pt-0.5">
          <p className="flex flex-wrap items-center gap-x-2 gap-y-0.5 rounded-lg border border-brand-200/80 bg-brand-50/70 px-3 py-1.5 text-xs font-medium text-brand-900">
            <span>
              GPS: {latitude.toFixed(6)}, {longitude.toFixed(6)}
            </span>
            {accuracyMeters !== null && (
              <span className="text-brand-700">(&plusmn;{accuracyMeters} m)</span>
            )}
          </p>
          <div className="overflow-hidden rounded-xl border border-gray-200 bg-gray-50 shadow-field">
            <iframe
              title="OpenStreetMap location preview"
              src={buildOpenStreetMapEmbedUrl(latitude, longitude)}
              loading="lazy"
              referrerPolicy="no-referrer-when-downgrade"
              className="block h-[180px] w-full border-0"
            />
          </div>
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
