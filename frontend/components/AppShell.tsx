'use client';

import { usePathname } from 'next/navigation';
import { DesktopSidebar } from './DesktopSidebar';
import { Header } from './Header';
import { BottomNav } from './BottomNav';
import { PageTransition } from './MotionPrimitives';

interface AppShellProps {
  children: React.ReactNode;
}

export function AppShell({ children }: AppShellProps) {
  const pathname = usePathname();

  return (
    <div className="min-h-dvh flex flex-col overflow-x-clip bg-white lg:bg-[#f6f8f7]">
      <DesktopSidebar />

      <div className="flex flex-1 flex-col lg:pl-[252px]">
        <Header />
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
