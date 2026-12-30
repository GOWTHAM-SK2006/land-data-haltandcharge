'use client';

import { useState, useEffect, useCallback, useMemo } from 'react';
import Link from 'next/link';
import { motion } from 'framer-motion';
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
import { LeadsTable } from './LeadsTable';
import { CountUpValue, FAST_EASE } from './MotionPrimitives';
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

  const kpiCards = useMemo(() => {
    if (!summary) return [];
    return [
      {
        label: 'Total Site Visits',
        rawValue: summary.totalSiteVisits,
        icon: ClipboardList,
        isCurrency: false,
      },
      {
        label: "Today's Visits",
        rawValue: summary.todaysVisits,
        icon: CalendarCheck2,
        isCurrency: false,
      },
      {
        label: 'Total Properties',
        rawValue: summary.totalProperties,
        icon: Building2,
        isCurrency: false,
      },
      {
        label: 'Total Rental Amount',
        rawValue: summary.totalRentalAmount,
        icon: IndianRupee,
        isCurrency: true,
      },
    ];
  }, [summary]);

  return (
    <div className="space-y-5 px-4 pt-4 pb-4 sm:px-5 sm:pt-5 lg:space-y-6 lg:px-0 lg:pt-0">
      {/* Welcome Section + Desktop Primary Action */}
      <section
        aria-label="Welcome"
        className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between"
      >
        <div className="space-y-1">
          <div className="flex flex-wrap items-center justify-between gap-2 lg:justify-start lg:gap-3">
            <h1 className="text-lg font-bold tracking-[-0.02em] text-gray-900 lg:text-2xl">
              Dashboard
            </h1>
            {todayLabel && (
              <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-gray-200 bg-white px-2.5 py-1 text-[11px] font-medium text-gray-600 shadow-field">
                <CalendarDays
                  className="h-3 w-3 text-brand-700"
                  aria-hidden="true"
                />
                {todayLabel}
              </span>
            )}
          </div>
          <p className="text-[13px] text-gray-600 lg:text-sm">
            Welcome back, Admin
          </p>
        </div>

        {/* Desktop action button (mobile full-width button sits below KPIs) */}
        <Link
          href="/new"
          className="hidden lg:inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-xl bg-brand-700 px-5 py-2.5 text-sm font-semibold text-white shadow-card transition-colors duration-150 hover:bg-brand-800 active:bg-brand-900"
        >
          <Plus className="h-4 w-4" strokeWidth={2.5} aria-hidden="true" />
          <span>New Site Visit</span>
        </Link>
      </section>

      {/* Dashboard KPI Cards (2-col mobile, 4-col desktop/4K) */}
      <section aria-label="Key performance indicators">
        {loading && !summary ? (
          <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4 lg:gap-4">
            {Array.from({ length: 4 }).map((_, index) => (
              <div
                key={index}
                className="h-[96px] animate-pulse rounded-2xl border border-gray-200 bg-white p-3.5 shadow-card lg:h-[122px] lg:p-5"
              >
                <div className="h-8 w-8 rounded-xl bg-gray-100" />
                <div className="mt-3 h-5 w-16 rounded bg-gray-100 lg:h-6 lg:w-24" />
                <div className="mt-1.5 h-3 w-24 rounded bg-gray-100" />
              </div>
            ))}
          </div>
        ) : error && !summary ? (
          <div
            role="alert"
            className="rounded-2xl border border-red-200 bg-red-50/70 p-4 text-center lg:p-6"
          >
            <AlertCircle
              className="mx-auto h-6 w-6 text-red-600"
              aria-hidden="true"
            />
            <p className="mt-2 text-xs font-medium text-red-800 lg:text-sm">
              {error}
            </p>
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
          <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4 lg:gap-4">
            {kpiCards.map(
              ({ label, rawValue, icon: Icon, isCurrency }, idx) => (
                <motion.div
                  key={label}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{
                    duration: 0.24,
                    delay: idx * 0.04,
                    ease: FAST_EASE,
                  }}
                  className="min-w-0 rounded-2xl border border-gray-200/90 bg-white p-3.5 shadow-card transition-[border-color,box-shadow,transform] duration-150 hover:border-brand-200 hover:shadow-card-hover lg:p-5 lg:hover:-translate-y-0.5"
                >
                  <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-brand-50 text-brand-700 lg:h-9 lg:w-9">
                    <Icon
                      className="h-4 w-4 lg:h-[18px] lg:w-[18px]"
                      strokeWidth={2.1}
                      aria-hidden="true"
                    />
                  </div>
                  <p
                    className={`mt-2.5 font-bold tracking-tight text-gray-900 tabular-nums leading-tight lg:mt-3.5 ${
                      isCurrency
                        ? 'text-[16px] sm:text-[18px] lg:text-[22px] break-words'
                        : 'text-[22px] lg:text-[28px]'
                    }`}
                  >
                    <CountUpValue
                      value={rawValue}
                      formatter={
                        isCurrency
                          ? (n) => formatCurrencyINR(Math.round(n * 100) / 100)
                          : (n) => String(Math.round(n))
                      }
                    />
                  </p>
                  <p className="mt-0.5 text-[11px] font-medium text-gray-500 leading-snug lg:mt-1 lg:text-xs">
                    {label}
                  </p>
                </motion.div>
              )
            )}
          </div>
        )}
      </section>

      {/* Mobile Primary Action */}
      <Link
        href="/new"
        className="inline-flex min-h-[50px] w-full items-center justify-center gap-2 rounded-xl bg-brand-700 px-4 py-3 text-[15px] font-semibold text-white shadow-card transition-colors duration-150 hover:bg-brand-800 active:bg-brand-900 lg:hidden"
      >
        <Plus className="h-5 w-5" strokeWidth={2.4} aria-hidden="true" />
        <span>New Site Visit</span>
      </Link>

      {/* Recent Site Visits (latest 5 — cards on mobile, table on desktop/4K) */}
      <section aria-labelledby="recent-visits-heading" className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2
            id="recent-visits-heading"
            className="text-[15px] font-bold tracking-tight text-gray-900 lg:text-base"
          >
            Recent Site Visits
          </h2>
          {totalCount > 0 && (
            <Link
              href="/leads"
              className="inline-flex items-center gap-0.5 rounded-lg px-2 py-1 text-xs font-semibold text-brand-700 transition-colors hover:bg-brand-50 hover:text-brand-800"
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
                className="h-[118px] animate-pulse rounded-2xl border border-gray-200 bg-white p-3.5 shadow-card"
              >
                <div className="h-4 w-2/3 rounded bg-gray-100" />
                <div className="mt-2 h-3 w-4/5 rounded bg-gray-100" />
                <div className="mt-4 h-3 w-1/2 rounded bg-gray-100" />
              </div>
            ))}
          </div>
        ) : error && recentVisits.length === 0 ? null : recentVisits.length ===
          0 ? (
          <div className="rounded-2xl border border-dashed border-gray-300 bg-white px-4 py-10 text-center">
            <ClipboardList
              className="mx-auto h-7 w-7 text-gray-400"
              aria-hidden="true"
            />
            <p className="mt-2 text-sm font-semibold text-gray-800">
              No site visits yet
            </p>
            <p className="mt-1 text-xs text-gray-500">
              Tap &ldquo;+ New Site Visit&rdquo; to submit your first report.
            </p>
          </div>
        ) : (
          <>
            <div className="space-y-2.5 lg:hidden">
              {recentVisits.map((visit) => (
                <VisitCard key={visit.id} visit={visit} />
              ))}
            </div>
            <LeadsTable visits={recentVisits} />
          </>
        )}
      </section>
    </div>
  );
}
