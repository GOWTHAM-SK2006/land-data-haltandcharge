import { memo } from 'react';
import Link from 'next/link';
import {
  Building2,
  Calendar,
  ChevronRight,
  MapPin,
  User,
  UserCheck,
} from 'lucide-react';
import { formatCurrencyINR, formatDisplayDate } from '@/lib/format';
import { getPotentialScoreCategory } from '@/lib/potentialScore';
import type { SiteVisitListItem } from '@/lib/types';

interface VisitCardProps {
  visit: SiteVisitListItem;
  ctaLabel?: string;
}

export const VisitCard = memo(function VisitCard({
  visit,
  ctaLabel = 'View Lead Details',
}: VisitCardProps) {
  const title = visit.property_name?.trim() || 'Unnamed Property';
  const hasRental =
    visit.rental_amount !== null && Number.isFinite(visit.rental_amount);
  const hasScore =
    typeof visit.site_potential_score === 'number' &&
    Number.isFinite(visit.site_potential_score);
  const score = hasScore
    ? Math.min(100, Math.max(0, Math.round(visit.site_potential_score)))
    : null;
  const category = score !== null ? getPotentialScoreCategory(score) : null;

  return (
    <article className="rounded-2xl border border-gray-200/90 bg-white p-3.5 shadow-card transition-[border-color,box-shadow,transform] duration-150 hover:border-brand-200 hover:shadow-card-hover">
      <div className="flex items-start justify-between gap-2.5">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <Building2
              className="h-3.5 w-3.5 shrink-0 text-brand-700"
              aria-hidden="true"
            />
            <h3
              className={`truncate text-[14px] font-semibold leading-snug ${
                visit.property_name ? 'text-gray-900' : 'text-gray-500 italic'
              }`}
            >
              {title}
            </h3>
          </div>

          <p className="mt-1 flex items-start gap-1.5 text-xs text-gray-600 leading-snug">
            <MapPin
              className="mt-0.5 h-3.5 w-3.5 shrink-0 text-gray-400"
              aria-hidden="true"
            />
            <span className="line-clamp-1 break-words">{visit.location}</span>
          </p>
        </div>

        {hasRental && (
          <span className="inline-flex shrink-0 items-center rounded-lg border border-brand-200 bg-brand-50 px-2 py-1 text-[11px] font-bold text-brand-800 tabular-nums">
            {formatCurrencyINR(visit.rental_amount as number)}
          </span>
        )}
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-[11px] font-medium text-gray-500">
        <span className="inline-flex items-center gap-1 tabular-nums">
          <Calendar className="h-3.5 w-3.5 text-gray-400" aria-hidden="true" />
          {formatDisplayDate(visit.visit_date)}
        </span>
        <span className="inline-flex min-w-0 items-center gap-1">
          <UserCheck
            className="h-3.5 w-3.5 shrink-0 text-gray-400"
            aria-hidden="true"
          />
          <span className="truncate max-w-[130px]">{visit.lead_owner}</span>
        </span>
        {visit.customer_name && (
          <span className="inline-flex min-w-0 items-center gap-1">
            <User
              className="h-3.5 w-3.5 shrink-0 text-gray-400"
              aria-hidden="true"
            />
            <span className="truncate max-w-[130px]">
              {visit.customer_name}
            </span>
          </span>
        )}
      </div>

      {score !== null && category && (
        <div className="mt-2.5 flex items-center gap-2">
          <span
            className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold tabular-nums transition-colors duration-150 ${category.badgeClassName}`}
          >
            {score}% &middot; {category.label}
          </span>
        </div>
      )}

      <div className="mt-3 border-t border-gray-100 pt-2.5">
        <Link
          href={`/leads/${visit.id}`}
          className="inline-flex min-h-[36px] w-full items-center justify-between rounded-lg px-2 text-xs font-semibold text-brand-700 transition-colors hover:bg-brand-50 active:bg-brand-100"
        >
          <span>{ctaLabel}</span>
          <ChevronRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      </div>
    </article>
  );
});
