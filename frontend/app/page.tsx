import { Header } from '@/components/Header';
import { SiteVisitForm } from '@/components/SiteVisitForm';

export default function HomePage() {
  return (
    <div className="min-h-dvh flex flex-col">
      <div className="mx-auto flex w-full max-w-lg flex-1 flex-col bg-white overflow-x-clip sm:my-6 sm:min-h-[calc(100dvh-3rem)] sm:rounded-2xl sm:border sm:border-gray-200/80 sm:shadow-sheet">
        <Header />
        <main className="flex flex-1 flex-col">
          <SiteVisitForm />
        </main>
      </div>
    </div>
  );
}
