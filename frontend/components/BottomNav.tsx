'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { motion } from 'framer-motion';
import { FileDown, Home, PlusCircle, Users } from 'lucide-react';
import { FAST_EASE } from './MotionPrimitives';

const NAV_ITEMS = [
  { href: '/', label: 'Home', icon: Home },
  { href: '/leads', label: 'Leads', icon: Users },
  { href: '/new', label: 'New Visit', icon: PlusCircle },
  { href: '/reports', label: 'Reports', icon: FileDown },
] as const;

export function BottomNav() {
  const pathname = usePathname();

  return (
    <nav
      aria-label="Primary navigation"
      className="fixed inset-x-0 bottom-0 z-30 border-t border-gray-200/90 bg-white/95 shadow-footer backdrop-blur-sm pb-[env(safe-area-inset-bottom)] lg:hidden"
    >
      <div className="mx-auto grid max-w-lg grid-cols-4">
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
              className={`flex min-h-[58px] flex-col items-center justify-center gap-0.5 px-1 py-1.5 text-[11px] font-semibold transition-colors ${
                isActive
                  ? 'text-brand-700'
                  : 'text-gray-500 hover:text-gray-800 active:text-brand-700'
              }`}
            >
              <span className="relative flex h-7 w-12 items-center justify-center">
                {isActive && (
                  <motion.span
                    layoutId="mobile-nav-pill"
                    transition={{ duration: 0.2, ease: FAST_EASE }}
                    className="absolute inset-0 rounded-full bg-brand-50"
                  />
                )}
                <motion.span
                  animate={isActive ? { scale: 1.06 } : { scale: 1 }}
                  transition={{ duration: 0.16, ease: FAST_EASE }}
                  className="relative z-10 flex items-center justify-center"
                >
                  <Icon
                    className="h-[19px] w-[19px]"
                    strokeWidth={isActive ? 2.3 : 1.9}
                    aria-hidden="true"
                  />
                </motion.span>
              </span>
              <span className="truncate leading-none">{label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
