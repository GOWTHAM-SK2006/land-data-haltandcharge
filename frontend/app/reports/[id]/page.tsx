import { AppShell } from '@/components/AppShell';
import { VisitDetailView } from '@/components/VisitDetailView';

export default async function ReportDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  return (
    <AppShell>
      <VisitDetailView id={id} />
    </AppShell>
  );
}
