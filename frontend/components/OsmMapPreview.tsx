'use client';

import { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

interface Coordinates {
  latitude: number;
  longitude: number;
}

interface OsmMapPreviewProps {
  latitude: number | null;
  longitude: number | null;
  interactive?: boolean;
  heightClassName?: string;
  onSelectLocation?: (coords: Coordinates) => void;
}

const DEFAULT_CENTER: [number, number] = [13.0827, 80.2707];
const DEFAULT_ZOOM = 10;
const SELECTED_ZOOM = 16;

const PIN_ICON = L.divIcon({
  className: 'osm-pin-marker',
  html: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 28 36" width="32" height="40" fill="none">
    <path d="M14 1.5C7.096 1.5 1.5 7.022 1.5 13.835c0 8.59 12.5 20.665 12.5 20.665s12.5-12.075 12.5-20.665C26.5 7.022 20.904 1.5 14 1.5Z" fill="#15803D" stroke="#FFFFFF" stroke-width="2.5"/>
    <circle cx="14" cy="13.5" r="4.5" fill="#FFFFFF"/>
  </svg>`,
  iconSize: [32, 40],
  iconAnchor: [16, 38],
});

function roundCoord(value: number): number {
  return Math.round(value * 1_000_000) / 1_000_000;
}

/**
 * Preview & pin-picker OpenStreetMap map rendered with Leaflet.
 * Strictly for visual display and marker selection — never used as the
 * saved, opened, or copied GPS link (always Google Maps URL).
 */
export function OsmMapPreview({
  latitude,
  longitude,
  interactive = false,
  heightClassName,
  onSelectLocation,
}: OsmMapPreviewProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.Marker | null>(null);
  const onSelectRef = useRef(onSelectLocation);
  const interactiveRef = useRef(interactive);

  onSelectRef.current = onSelectLocation;
  interactiveRef.current = interactive;

  const hasCoords = latitude !== null && longitude !== null;
  const resolvedHeight =
    heightClassName ?? (interactive ? 'h-[240px]' : 'h-[190px]');

  const attachMarker = (map: L.Map, lat: number, lng: number) => {
    if (markerRef.current) {
      markerRef.current.setLatLng([lat, lng]);
      return;
    }

    const marker = L.marker([lat, lng], {
      icon: PIN_ICON,
      draggable: interactiveRef.current,
      interactive: interactiveRef.current,
      autoPan: interactiveRef.current,
    }).addTo(map);

    if (interactiveRef.current) {
      marker.on('dragend', () => {
        const pos = marker.getLatLng();
        onSelectRef.current?.({
          latitude: roundCoord(pos.lat),
          longitude: roundCoord(pos.lng),
        });
      });
    }

    markerRef.current = marker;
  };

  useEffect(() => {
    const container = containerRef.current;
    if (!container || mapRef.current) return;

    const initialCenter: [number, number] =
      latitude !== null && longitude !== null
        ? [latitude, longitude]
        : DEFAULT_CENTER;
    const initialZoom =
      latitude !== null && longitude !== null ? SELECTED_ZOOM : DEFAULT_ZOOM;

    const map = L.map(container, {
      center: initialCenter,
      zoom: initialZoom,
      zoomControl: true,
      touchZoom: true,
      dragging: true,
      scrollWheelZoom: false,
      attributionControl: true,
    });

    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap contributors',
    }).addTo(map);

    mapRef.current = map;

    if (latitude !== null && longitude !== null) {
      attachMarker(map, latitude, longitude);
    }

    if (interactiveRef.current) {
      map.on('click', (event: L.LeafletMouseEvent) => {
        const lat = roundCoord(event.latlng.lat);
        const lng = roundCoord(event.latlng.lng);
        attachMarker(map, lat, lng);
        onSelectRef.current?.({ latitude: lat, longitude: lng });
      });
    }

    const timer = setTimeout(() => {
      map.invalidateSize();
    }, 100);

    return () => {
      clearTimeout(timer);
      map.remove();
      mapRef.current = null;
      markerRef.current = null;
    };
    // Initialize map once; coordinate updates are synced in the effect below
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (latitude === null || longitude === null) {
      if (markerRef.current) {
        markerRef.current.remove();
        markerRef.current = null;
      }
      return;
    }

    const existing = markerRef.current?.getLatLng();
    const moved =
      !existing ||
      Math.abs(existing.lat - latitude) > 1e-7 ||
      Math.abs(existing.lng - longitude) > 1e-7;

    attachMarker(map, latitude, longitude);

    if (moved) {
      map.setView([latitude, longitude], Math.max(map.getZoom(), SELECTED_ZOOM), {
        animate: false,
      });
    }
  }, [latitude, longitude]);

  return (
    <div className="isolate relative z-0 overflow-hidden rounded-xl border border-gray-200 bg-gray-100 shadow-field">
      <div
        ref={containerRef}
        className={`${resolvedHeight} w-full ${interactive ? 'cursor-crosshair' : ''}`}
        aria-label={
          interactive
            ? 'Interactive OpenStreetMap location selector'
            : 'OpenStreetMap location preview'
        }
      />
      <span className="pointer-events-none absolute left-2 bottom-2 z-[400] rounded bg-white/90 px-1.5 py-0.5 text-[10px] font-medium text-gray-700 shadow-sm">
        {interactive
          ? hasCoords
            ? 'Tap map or drag pin'
            : 'Tap map to drop pin'
          : 'Preview only'}
      </span>
    </div>
  );
}

export default OsmMapPreview;
