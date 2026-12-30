'use client';

import { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

interface OsmMapPreviewProps {
  latitude: number;
  longitude: number;
  heightClassName?: string;
}

const PIN_ICON = L.divIcon({
  className: 'osm-pin-marker',
  html: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 28 36" width="28" height="36" fill="none">
    <path d="M14 1.5C7.096 1.5 1.5 7.022 1.5 13.835c0 8.59 12.5 20.665 12.5 20.665s12.5-12.075 12.5-20.665C26.5 7.022 20.904 1.5 14 1.5Z" fill="#15803D" stroke="#FFFFFF" stroke-width="2.5"/>
    <circle cx="14" cy="13.5" r="4.5" fill="#FFFFFF"/>
  </svg>`,
  iconSize: [28, 36],
  iconAnchor: [14, 34],
});

/**
 * Preview-only OpenStreetMap map rendered with Leaflet.
 * Never used as the saved, opened, or copied GPS link.
 */
export function OsmMapPreview({
  latitude,
  longitude,
  heightClassName = 'h-[190px]',
}: OsmMapPreviewProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.Marker | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container || mapRef.current) return;

    const map = L.map(container, {
      center: [latitude, longitude],
      zoom: 16,
      zoomControl: true,
      scrollWheelZoom: false,
      attributionControl: true,
    });

    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap contributors',
    }).addTo(map);

    const marker = L.marker([latitude, longitude], {
      icon: PIN_ICON,
      interactive: false,
    }).addTo(map);

    mapRef.current = map;
    markerRef.current = marker;

    // Ensure tiles size cleanly inside responsive mobile containers
    const timer = setTimeout(() => {
      map.invalidateSize();
    }, 100);

    return () => {
      clearTimeout(timer);
      map.remove();
      mapRef.current = null;
      markerRef.current = null;
    };
    // Initialize once; subsequent coordinate updates are handled in the effect below
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const marker = markerRef.current;
    if (!map || !marker) return;

    marker.setLatLng([latitude, longitude]);
    map.setView([latitude, longitude], Math.max(map.getZoom(), 16), {
      animate: false,
    });
  }, [latitude, longitude]);

  return (
    <div className="isolate relative z-0 overflow-hidden rounded-xl border border-gray-200 bg-gray-100 shadow-field">
      <div
        ref={containerRef}
        className={`${heightClassName} w-full`}
        aria-label="OpenStreetMap location preview"
      />
      <span className="pointer-events-none absolute left-2 bottom-2 z-[400] rounded bg-white/90 px-1.5 py-0.5 text-[10px] font-medium text-gray-600 shadow-sm">
        Preview only
      </span>
    </div>
  );
}

export default OsmMapPreview;
