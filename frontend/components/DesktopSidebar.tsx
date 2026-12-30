'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { motion } from 'framer-motion';
import {
  FileDown,
  Home,
  LogOut,
  PlusCircle,
  User,
  Users,
} from 'lucide-react';
import { FAST_EASE } from './MotionPrimitives';
import type { AuthUser } from '@/lib/types';

const NAV_ITEMS = [
  { href: '/', label: 'Home', icon: Home },
  { href: '/leads', label: 'Leads', icon: Users },
  { href: '/new', label: 'New Visit', icon: PlusCircle },
  { href: '/reports', label: 'Reports', icon: FileDown },
] as const;

interface DesktopSidebarProps {
  user?: AuthUser | null;
  onLogout?: () => void;
}

export function DesktopSidebar({ user, onLogout }: DesktopSidebarProps) {
  const pathname = usePathname();

  return (
    <aside
      aria-label="Sidebar navigation"
      className="hidden lg:flex lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:w-[252px] lg:flex-col lg:border-r lg:border-gray-200/90 lg:bg-white"
    >
      {/* Brand */}
      <div className="flex h-[72px] items-center gap-3 border-b border-gray-100 px-5">
        <Link
          href="/"
          className="flex min-w-0 items-center gap-3 rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-700/30"
        >
          <div className="h-10 w-10 shrink-0 overflow-hidden rounded-xl border border-gray-200 bg-[#222222] shadow-sm">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/logo.jpg"
              alt="Halt & Charge"
              className="h-full w-full scale-[1.08] object-cover object-center"
            />
          </div>
          <div className="min-w-0">
            <p className="truncate text-[15px] font-bold tracking-[-0.015em] text-gray-900 leading-tight">
              Halt &amp; Charge
            </p>
            <p className="mt-0.5 truncate text-[11px] font-semibold text-brand-700 leading-tight">
              Site Visit Tracker
            </p>
          </div>
        </Link>
      </div>

      {/* Navigation Links */}
      <nav className="flex-1 space-y-1 px-3 py-5" aria-label="Main">
        <p className="px-3 pb-2 text-[10px] font-semibold uppercase tracking-[0.08em] text-gray-400">
          Workspace
        </p>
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
              className={`relative flex min-h-[42px] items-center gap-3 rounded-xl px-3 py-2 text-sm font-semibold transition-colors ${
                isActive
                  ? 'text-brand-800'
                  : 'text-gray-600 hover:bg-gray-50 hover:text-gray-900'
              }`}
            >
              {isActive && (
                <motion.span
                  layoutId="sidebar-active-pill"
                  transition={{ duration: 0.2, ease: FAST_EASE }}
                  className="absolute inset-0 rounded-xl border border-brand-200/80 bg-brand-50"
                />
              )}
              <Icon
                className={`relative z-10 h-[18px] w-[18px] shrink-0 ${
                  isActive ? 'text-brand-700' : 'text-gray-400'
                }`}
                strokeWidth={isActive ? 2.25 : 1.9}
                aria-hidden="true"
              />
              <span className="relative z-10">{label}</span>
            </Link>
          );
        })}
      </nav>

      {/* Profile Footer + Sign Out */}
      <div className="space-y-2 border-t border-gray-100 p-4">
        <div className="flex items-center gap-3 rounded-xl border border-gray-200/80 bg-gray-50/70 px-3 py-2.5">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand-700 text-white">
            <User className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <p className="truncate text-xs font-bold text-gray-900">Admin</p>
            <p className="truncate text-[11px] text-gray-500">
              {user?.email || 'Halt & Charge'}
            </p>
          </div>
        </div>

        {onLogout && (
          <button
            type="button"
            onClick={onLogout}
            className="flex min-h-[38px] w-full items-center justify-center gap-2 rounded-xl border border-gray-200 bg-white px-3 py-2 text-xs font-semibold text-gray-700 shadow-field transition-colors hover:bg-gray-50 hover:text-red-700"
          >
            <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Sign Out</span>
          </button>
        )}
      </div>
    </aside>
  );
}
