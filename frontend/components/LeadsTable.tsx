import Link from 'next/link';
import { Building2, ChevronRight, MapPin } from 'lucide-react';
import { formatCurrencyINR, formatDisplayDate } from '@/lib/format';
import { getPotentialScoreCategory } from '@/lib/potentialScore';
import type { SiteVisitListItem } from '@/lib/types';

interface LeadsTableProps {
  visits: SiteVisitListItem[];
}

export function LeadsTable({ visits }: LeadsTableProps) {
  return (
    <div className="hidden overflow-hidden rounded-2xl border border-gray-200/90 bg-white shadow-card lg:block">
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-gray-200/80 bg-gray-50/80 text-[11px] font-semibold uppercase tracking-[0.06em] text-gray-500">
              <th className="px-5 py-3.5">Property &amp; Location</th>
              <th className="px-4 py-3.5 whitespace-nowrap">Visit Date</th>
              <th className="px-4 py-3.5">Lead Owner</th>
              <th className="px-4 py-3.5">Customer</th>
              <th className="px-4 py-3.5 text-right whitespace-nowrap">Rental</th>
              <th className="px-4 py-3.5 whitespace-nowrap">Potential</th>
              <th className="px-5 py-3.5 text-right whitespace-nowrap">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {visits.map((visit) => {
              const title = visit.property_name?.trim() || 'Unnamed Property';
              const score = Math.min(
                100,
                Math.max(0, Math.round(visit.site_potential_score ?? 50))
              );
              const category = getPotentialScoreCategory(score);

              return (
                <tr
                  key={visit.id}
                  className="transition-colors duration-150 hover:bg-brand-50/40"
                >
                  <td className="px-5 py-3.5 max-w-[300px]">
                    <div className="flex items-center gap-2">
                      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-brand-50 text-brand-700">
                        <Building2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </span>
                      <p
                        className={`truncate font-semibold ${
                          visit.property_name
                            ? 'text-gray-900'
                            : 'text-gray-500 italic'
                        }`}
                      >
                        {title}
                      </p>
                    </div>
                    <p className="mt-1 flex items-center gap-1 pl-9 text-xs text-gray-500">
                      <MapPin
                        className="h-3 w-3 shrink-0 text-gray-400"
                        aria-hidden="true"
                      />
                      <span className="truncate">{visit.location}</span>
                    </p>
                  </td>
                  <td className="px-4 py-3.5 whitespace-nowrap text-xs font-medium text-gray-700 tabular-nums">
                    {formatDisplayDate(visit.visit_date)}
                  </td>
                  <td className="px-4 py-3.5 text-xs font-medium text-gray-800">
                    {visit.lead_owner}
                  </td>
                  <td className="px-4 py-3.5 text-xs text-gray-600">
                    {visit.customer_name || (
                      <span className="text-gray-400">&mdash;</span>
                    )}
                  </td>
                  <td className="px-4 py-3.5 text-right whitespace-nowrap text-xs font-bold text-gray-900 tabular-nums">
                    {visit.rental_amount !== null ? (
                      formatCurrencyINR(visit.rental_amount)
                    ) : (
                      <span className="font-normal text-gray-400">&mdash;</span>
                    )}
                  </td>
                  <td className="px-4 py-3.5 whitespace-nowrap">
                    <span
                      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold tabular-nums transition-colors ${category.badgeClassName}`}
                    >
                      {score}% &middot; {category.label}
                    </span>
                  </td>
                  <td className="px-5 py-3.5 text-right whitespace-nowrap">
                    <Link
                      href={`/leads/${visit.id}`}
                      className="inline-flex items-center gap-1 rounded-lg border border-gray-200 bg-white px-3 py-1.5 text-xs font-semibold text-brand-700 shadow-field transition-colors hover:border-brand-200 hover:bg-brand-50"
                    >
                      <span>View</span>
                      <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </Link>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
