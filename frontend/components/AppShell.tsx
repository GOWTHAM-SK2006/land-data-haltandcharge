import { Header } from './Header';
import { BottomNav } from './BottomNav';

interface AppShellProps {
  children: React.ReactNode;
}

export function AppShell({ children }: AppShellProps) {
  return (
    <div className="min-h-dvh flex flex-col overflow-x-clip">
      <div className="mx-auto flex w-full max-w-lg flex-1 flex-col bg-white sm:my-4 sm:min-h-[calc(100dvh-2rem)] sm:rounded-2xl sm:border sm:border-gray-200/80 sm:shadow-sheet">
        <Header />
        <main className="flex flex-1 flex-col pb-[calc(5.25rem+env(safe-area-inset-bottom))]">
          {children}
        </main>
      </div>
      <BottomNav />
    </div>
  );
}
