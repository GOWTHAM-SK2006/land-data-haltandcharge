'use client';

import { useEffect, useState, useCallback } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { Loader2 } from 'lucide-react';
import { DesktopSidebar } from './DesktopSidebar';
import { Header } from './Header';
import { BottomNav } from './BottomNav';
import { PageTransition } from './MotionPrimitives';
import { getCurrentUser, logoutSession } from '@/lib/api';
import type { AuthUser } from '@/lib/types';

interface AppShellProps {
  children: React.ReactNode;
}

export function AppShell({ children }: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [checking, setChecking] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    getCurrentUser()
      .then((currentUser) => {
        if (!active) return;
        if (!currentUser) {
          router.replace('/login');
          return;
        }
        setUser(currentUser);
        setChecking(false);
      })
      .catch((err) => {
        if (!active) return;
        setAuthError(
          err instanceof Error
            ? err.message
            : 'Unable to verify authentication.'
        );
        setChecking(false);
      });

    return () => {
      active = false;
    };
  }, [router]);

  const handleLogout = useCallback(async () => {
    await logoutSession();
    setUser(null);
    router.replace('/login');
    router.refresh();
  }, [router]);

  if (checking) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center gap-3 bg-white lg:bg-[#f6f8f7]">
        <div className="h-12 w-12 overflow-hidden rounded-2xl border border-gray-200 bg-[#222222] shadow-sm">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/logo.jpg"
            alt="Halt & Charge"
            className="h-full w-full scale-[1.08] object-cover object-center"
          />
        </div>
        <Loader2
          className="h-5 w-5 animate-spin text-brand-700"
          aria-label="Loading application"
        />
      </div>
    );
  }

  if (authError && !user) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-white px-4 lg:bg-[#f6f8f7]">
        <div className="w-full max-w-sm rounded-2xl border border-red-200 bg-red-50/70 p-6 text-center">
          <p className="text-sm font-semibold text-red-900">
            Could not verify session
          </p>
          <p className="mt-1 text-xs text-red-700">{authError}</p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="mt-4 inline-flex min-h-[40px] items-center justify-center rounded-xl bg-brand-700 px-4 py-2 text-xs font-semibold text-white hover:bg-brand-800"
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  if (!user) {
    return null;
  }

  return (
    <div className="min-h-dvh flex flex-col overflow-x-clip bg-white lg:bg-[#f6f8f7]">
      <DesktopSidebar user={user} onLogout={() => void handleLogout()} />

      <div className="flex flex-1 flex-col lg:pl-[252px]">
        <Header onLogout={() => void handleLogout()} />
        <main className="mx-auto flex w-full max-w-lg flex-1 flex-col pb-[calc(5.25rem+env(safe-area-inset-bottom))] lg:max-w-[1440px] lg:px-8 lg:py-7 lg:pb-10 xl:px-10 2xl:max-w-[1520px]">
          <PageTransition key={pathname} className="flex flex-1 flex-col">
            {children}
          </PageTransition>
        </main>
      </div>

      <BottomNav />
    </div>
  );
}
