import { MapPin } from 'lucide-react';

export function Header() {
  return (
    <header className="sticky top-0 z-20 border-b border-gray-200/80 bg-white/95 backdrop-blur-sm sm:rounded-t-2xl">
      <div className="flex items-center gap-3.5 px-4 py-3.5 sm:px-6 sm:py-4">
        <div
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-brand-700 text-white shadow-sm"
          aria-hidden="true"
        >
          <MapPin className="h-5 w-5" strokeWidth={2.25} />
        </div>
        <div className="min-w-0">
          <h1 className="text-[17px] font-bold tracking-[0.04em] text-gray-900 leading-tight">
            SITE VISIT TRACKER
          </h1>
          <p className="mt-0.5 text-xs font-medium text-gray-500 truncate">
            Lead Management &amp; Location Mapping
          </p>
        </div>
      </div>
    </header>
  );
}
