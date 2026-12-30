'use client';

import { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import {
  AlertCircle,
  ClipboardList,
  Loader2,
  Plus,
  RefreshCw,
} from 'lucide-react';
import { VisitCard } from './VisitCard';
import { listSiteVisits } from '@/lib/api';
import type { SiteVisitListItem } from '@/lib/types';

const PAGE_SIZE = 20;

export function ReportsView() {
  const [items, setItems] = useState<SiteVisitListItem[]>([]);
  const [total, setTotal] = useState<number>(0);
  const [hasMore, setHasMore] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(true);
  const [loadingMore, setLoadingMore] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const loadInitial = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      const data = await listSiteVisits({ limit: PAGE_SIZE, offset: 0 });
      setItems(data.items);
      setTotal(data.total);
      setHasMore(data.hasMore);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to load submitted reports.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadInitial();
  }, [loadInitial]);

  const handleLoadMore = useCallback(async () => {
    if (loadingMore || !hasMore) return;
    setLoadingMore(true);
    setError(null);

    try {
      const data = await listSiteVisits({
        limit: PAGE_SIZE,
        offset: items.length,
      });
      setItems((prev) => [...prev, ...data.items]);
      setTotal(data.total);
      setHasMore(data.hasMore);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to load more reports.'
      );
    } finally {
      setLoadingMore(false);
    }
  }, [hasMore, items.length, loadingMore]);

  return (
    <div className="space-y-4 px-4 pt-4 pb-4 sm:px-5 sm:pt-5">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h1 className="text-lg font-bold tracking-tight text-gray-900">
            Reports
          </h1>
          <p className="text-xs text-gray-500">
            {loading
              ? 'Loading submitted visits...'
              : `${total} ${total === 1 ? 'report' : 'reports'} submitted`}
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadInitial()}
          disabled={loading}
          className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-xl border border-gray-200 bg-white px-3 py-1.5 text-xs font-semibold text-gray-700 shadow-field hover:bg-gray-50 disabled:opacity-60"
          aria-label="Refresh reports"
        >
          <RefreshCw
            className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`}
            aria-hidden="true"
          />
          <span>Refresh</span>
        </button>
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-800"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" aria-hidden="true" />
          <div className="flex-1">
            <p>{error}</p>
            <button
              type="button"
              onClick={() => void loadInitial()}
              className="mt-1.5 font-semibold underline"
            >
              Try again
            </button>
          </div>
        </div>
      )}

      {loading ? (
        <div className="space-y-2.5">
          {Array.from({ length: 4 }).map((_, index) => (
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
      ) : items.length === 0 && !error ? (
        <div className="rounded-2xl border border-dashed border-gray-300 bg-gray-50/70 px-4 py-10 text-center">
          <ClipboardList
            className="mx-auto h-8 w-8 text-gray-400"
            aria-hidden="true"
          />
          <p className="mt-2.5 text-sm font-semibold text-gray-800">
            No submitted reports yet
          </p>
          <p className="mt-1 text-xs text-gray-500">
            Start by recording your first site visit.
          </p>
          <Link
            href="/new"
            className="mt-4 inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-brand-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-800"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            New Site Visit
          </Link>
        </div>
      ) : (
        <div className="space-y-2.5">
          {items.map((visit) => (
            <VisitCard key={visit.id} visit={visit} />
          ))}

          {hasMore && (
            <button
              type="button"
              onClick={() => void handleLoadMore()}
              disabled={loadingMore}
              className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl border border-gray-200 bg-white px-4 py-2.5 text-sm font-semibold text-gray-800 shadow-field hover:bg-gray-50 disabled:opacity-60"
            >
              {loadingMore ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  Loading more...
                </>
              ) : (
                `Load More (${total - items.length} remaining)`
              )}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
