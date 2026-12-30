import { redirect } from 'next/navigation';

export default async function LegacyReportDetailRedirect({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  redirect(`/leads/${encodeURIComponent(id)}`);
}
