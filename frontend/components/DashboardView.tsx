'use client';

import { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import {
  AlertCircle,
  Building2,
  CalendarCheck2,
  CalendarDays,
  ChevronRight,
  ClipboardList,
  IndianRupee,
  Plus,
  RefreshCw,
} from 'lucide-react';
import { VisitCard } from './VisitCard';
import { getSiteVisitSummary, listSiteVisits } from '@/lib/api';
import { formatCurrencyINR, formatTodayHeader } from '@/lib/format';
import { getTodayLocalDate } from '@/lib/validation';
import type { SiteVisitListItem, SiteVisitSummary } from '@/lib/types';

export function DashboardView() {
  const [todayLabel, setTodayLabel] = useState<string>('');
  const [summary, setSummary] = useState<SiteVisitSummary | null>(null);
  const [recentVisits, setRecentVisits] = useState<SiteVisitListItem[]>([]);
  const [totalCount, setTotalCount] = useState<number>(0);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      const todayIso = getTodayLocalDate();
      const [summaryData, listData] = await Promise.all([
        getSiteVisitSummary(todayIso),
        listSiteVisits({ limit: 5, offset: 0 }),
      ]);
      setSummary(summaryData);
      setRecentVisits(listData.items);
      setTotalCount(listData.total);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to load dashboard data right now.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    setTodayLabel(formatTodayHeader());
    void loadDashboard();
  }, [loadDashboard]);

  const kpiCards = summary
    ? [
        {
          label: 'Total Site Visits',
          value: String(summary.totalSiteVisits),
          icon: ClipboardList,
        },
        {
          label: "Today's Visits",
          value: String(summary.todaysVisits),
          icon: CalendarCheck2,
        },
        {
          label: 'Total Properties',
          value: String(summary.totalProperties),
          icon: Building2,
        },
        {
          label: 'Total Rental Amount',
          value: formatCurrencyINR(summary.totalRentalAmount),
          icon: IndianRupee,
          isCurrency: true,
        },
      ]
    : [];

  return (
    <div className="space-y-5 px-4 pt-4 pb-4 sm:px-5 sm:pt-5">
      {/* 2. Welcome Section */}
      <section aria-label="Welcome" className="space-y-1">
        <div className="flex items-center justify-between gap-2">
          <h1 className="text-lg font-bold tracking-tight text-gray-900">
            Dashboard
          </h1>
          {todayLabel && (
            <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-gray-200 bg-gray-50 px-2.5 py-1 text-[11px] font-medium text-gray-600">
              <CalendarDays className="h-3 w-3 text-brand-700" aria-hidden="true" />
              {todayLabel}
            </span>
          )}
        </div>
        <p className="text-[13px] text-gray-600">Welcome back, Admin</p>
      </section>

      {/* 3. Dashboard KPI Cards (2-column grid) */}
      <section aria-label="Key performance indicators">
        {loading && !summary ? (
          <div className="grid grid-cols-2 gap-2.5">
            {Array.from({ length: 4 }).map((_, index) => (
              <div
                key={index}
                className="h-[92px] animate-pulse rounded-2xl border border-gray-200 bg-gray-50 p-3.5"
              >
                <div className="h-7 w-7 rounded-lg bg-gray-200/80" />
                <div className="mt-2.5 h-5 w-16 rounded bg-gray-200/80" />
                <div className="mt-1.5 h-3 w-24 rounded bg-gray-200/70" />
              </div>
            ))}
          </div>
        ) : error && !summary ? (
          <div
            role="alert"
            className="rounded-2xl border border-red-200 bg-red-50/70 p-4 text-center"
          >
            <AlertCircle
              className="mx-auto h-6 w-6 text-red-600"
              aria-hidden="true"
            />
            <p className="mt-2 text-xs font-medium text-red-800">{error}</p>
            <button
              type="button"
              onClick={() => void loadDashboard()}
              className="mt-3 inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border border-red-200 bg-white px-4 py-2 text-xs font-semibold text-red-700 shadow-field hover:bg-red-50"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              Retry
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-2.5">
            {kpiCards.map(({ label, value, icon: Icon, isCurrency }) => (
              <div
                key={label}
                className="min-w-0 rounded-2xl border border-gray-200/90 bg-white p-3.5 shadow-field"
              >
                <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-brand-50 text-brand-700">
                  <Icon className="h-4 w-4" strokeWidth={2.1} aria-hidden="true" />
                </div>
                <p
                  className={`mt-2.5 font-bold tracking-tight text-gray-900 tabular-nums leading-tight ${
                    isCurrency
                      ? 'text-[16px] sm:text-[18px] break-words'
                      : 'text-[22px]'
                  }`}
                >
                  {value}
                </p>
                <p className="mt-0.5 text-[11px] font-medium text-gray-500 leading-snug">
                  {label}
                </p>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* 4. Primary Action */}
      <Link
        href="/new"
        className="inline-flex min-h-[50px] w-full items-center justify-center gap-2 rounded-xl bg-brand-700 px-4 py-3 text-[15px] font-semibold text-white shadow-sm transition-colors hover:bg-brand-800 active:bg-brand-900"
      >
        <Plus className="h-5 w-5" strokeWidth={2.4} aria-hidden="true" />
        <span>New Site Visit</span>
      </Link>

      {/* 5. Recent Site Visits (latest 5) */}
      <section aria-labelledby="recent-visits-heading" className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2
            id="recent-visits-heading"
            className="text-[15px] font-bold tracking-tight text-gray-900"
          >
            Recent Site Visits
          </h2>
          {totalCount > 0 && (
            <Link
              href="/reports"
              className="inline-flex items-center gap-0.5 text-xs font-semibold text-brand-700 hover:text-brand-800"
            >
              <span>View all</span>
              <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          )}
        </div>

        {loading && recentVisits.length === 0 ? (
          <div className="space-y-2.5">
            {Array.from({ length: 3 }).map((_, index) => (
              <div
                key={index}
                className="h-[118px] animate-pulse rounded-2xl border border-gray-200 bg-gray-50 p-3.5"
              >
                <div className="h-4 w-2/3 rounded bg-gray-200/80" />
                <div className="mt-2 h-3 w-4/5 rounded bg-gray-200/70" />
                <div className="mt-4 h-3 w-1/2 rounded bg-gray-200/60" />
              </div>
            ))}
          </div>
        ) : error && recentVisits.length === 0 ? null : recentVisits.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-gray-300 bg-gray-50/70 px-4 py-8 text-center">
            <ClipboardList
              className="mx-auto h-7 w-7 text-gray-400"
              aria-hidden="true"
            />
            <p className="mt-2 text-sm font-semibold text-gray-800">
              No site visits yet
            </p>
            <p className="mt-1 text-xs text-gray-500">
              Tap &ldquo;+ New Site Visit&rdquo; above to submit your first report.
            </p>
          </div>
        ) : (
          <div className="space-y-2.5">
            {recentVisits.map((visit) => (
              <VisitCard key={visit.id} visit={visit} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
