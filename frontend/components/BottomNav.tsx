'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { FileText, Home, PlusCircle } from 'lucide-react';

const NAV_ITEMS = [
  { href: '/', label: 'Home', icon: Home },
  { href: '/new', label: 'New Visit', icon: PlusCircle },
  { href: '/reports', label: 'Reports', icon: FileText },
] as const;

export function BottomNav() {
  const pathname = usePathname();

  return (
    <nav
      aria-label="Primary navigation"
      className="fixed inset-x-0 bottom-0 z-30 border-t border-gray-200/90 bg-white/95 shadow-footer backdrop-blur-sm pb-[env(safe-area-inset-bottom)] sm:mx-auto sm:max-w-lg sm:rounded-b-2xl sm:border-x"
    >
      <div className="mx-auto grid max-w-lg grid-cols-3">
        {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
          const isActive =
            href === '/'
              ? pathname === '/'
              : pathname === href || pathname.startsWith(`${href}/`);

          return (
            <Link
              key={href}
              href={href}
              aria-current={isActive ? 'page' : undefined}
              className={`flex min-h-[58px] flex-col items-center justify-center gap-0.5 px-2 py-1.5 text-[11px] font-semibold transition-colors ${
                isActive
                  ? 'text-brand-700'
                  : 'text-gray-500 hover:text-gray-800 active:text-brand-700'
              }`}
            >
              <span
                className={`flex h-7 w-12 items-center justify-center rounded-full transition-colors ${
                  isActive ? 'bg-brand-50 text-brand-700' : ''
                }`}
              >
                <Icon
                  className="h-[19px] w-[19px]"
                  strokeWidth={isActive ? 2.3 : 1.9}
                  aria-hidden="true"
                />
              </span>
              <span className="leading-none">{label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
