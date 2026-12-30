import Link from 'next/link';
import { User } from 'lucide-react';

export function Header() {
  return (
    <header className="sticky top-0 z-20 border-b border-gray-200/80 bg-white/95 backdrop-blur-sm sm:rounded-t-2xl">
      <div className="flex items-center justify-between gap-3 px-4 py-3 sm:px-5">
        <Link
          href="/"
          className="flex min-w-0 items-center gap-2.5 rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-700/30"
        >
          <div className="h-9 w-9 shrink-0 overflow-hidden rounded-xl border border-gray-200/80 bg-[#222222] shadow-sm">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/logo.jpg"
              alt="Halt & Charge"
              className="h-full w-full scale-[1.08] object-cover object-center"
            />
          </div>
          <div className="min-w-0">
            <p className="truncate text-[15px] font-bold tracking-[-0.01em] text-gray-900 leading-tight">
              Halt &amp; Charge
            </p>
            <p className="mt-0.5 truncate text-[11px] font-medium text-brand-700 leading-tight">
              Site Visit Tracker
            </p>
          </div>
        </Link>

        <div
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-gray-200 bg-gray-50 text-gray-600"
          title="Admin"
          aria-label="Admin profile"
        >
          <User className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
        </div>
      </div>
    </header>
  );
}
