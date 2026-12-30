'use client';

import { useState, useEffect, useCallback, useMemo } from 'react';
import Link from 'next/link';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertCircle,
  ClipboardList,
  Loader2,
  Plus,
  RefreshCw,
  Search,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { VisitCard } from './VisitCard';
import { LeadsTable } from './LeadsTable';
import { FAST_EASE } from './MotionPrimitives';
import { getSiteVisitFilterOptions, listSiteVisits } from '@/lib/api';
import type {
  PotentialBand,
  SiteVisitFilterOptions,
  SiteVisitListItem,
  SiteVisitSort,
} from '@/lib/types';

const PAGE_SIZE = 20;

interface FilterState {
  lead_owner: string;
  date_from: string;
  date_to: string;
  potential: '' | PotentialBand;
  min_rental: string;
  max_rental: string;
  location: string;
  sort: SiteVisitSort;
}

const DEFAULT_FILTERS: FilterState = {
  lead_owner: '',
  date_from: '',
  date_to: '',
  potential: '',
  min_rental: '',
  max_rental: '',
  location: '',
  sort: 'newest',
};

const POTENTIAL_OPTIONS: Array<{ value: '' | PotentialBand; label: string }> = [
  { value: '', label: 'All Potential Levels' },
  { value: 'high', label: 'High Potential (80–100%)' },
  { value: 'medium', label: 'Medium Potential (50–79%)' },
  { value: 'low', label: 'Low Potential (25–49%)' },
  { value: 'very_low', label: 'Very Low Potential (0–24%)' },
];

const SORT_OPTIONS: Array<{ value: SiteVisitSort; label: string }> = [
  { value: 'newest', label: 'Newest First' },
  { value: 'oldest', label: 'Oldest First' },
  { value: 'rental_desc', label: 'Rental Amount – High to Low' },
  { value: 'rental_asc', label: 'Rental Amount – Low to High' },
  { value: 'score_desc', label: 'Potential Score – High to Low' },
];

function countActiveFilters(filters: FilterState): number {
  let count = 0;
  if (filters.lead_owner) count += 1;
  if (filters.date_from) count += 1;
  if (filters.date_to) count += 1;
  if (filters.potential) count += 1;
  if (filters.min_rental) count += 1;
  if (filters.max_rental) count += 1;
  if (filters.location) count += 1;
  if (filters.sort !== 'newest') count += 1;
  return count;
}

export function LeadsView() {
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [appliedFilters, setAppliedFilters] =
    useState<FilterState>(DEFAULT_FILTERS);
  const [draftFilters, setDraftFilters] =
    useState<FilterState>(DEFAULT_FILTERS);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [filterOptions, setFilterOptions] = useState<SiteVisitFilterOptions>({
    owners: [],
    locations: [],
  });

  const [items, setItems] = useState<SiteVisitListItem[]>([]);
  const [total, setTotal] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    let active = true;
    getSiteVisitFilterOptions()
      .then((opts) => {
        if (active) setFilterOptions(opts);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  const buildQueryParams = useCallback(
    (offset: number) => ({
      search: debouncedSearch || undefined,
      lead_owner: appliedFilters.lead_owner || undefined,
      date_from: appliedFilters.date_from || undefined,
      date_to: appliedFilters.date_to || undefined,
      potential: appliedFilters.potential || undefined,
      min_rental: appliedFilters.min_rental || undefined,
      max_rental: appliedFilters.max_rental || undefined,
      location: appliedFilters.location || undefined,
      sort: appliedFilters.sort,
      limit: PAGE_SIZE,
      offset,
    }),
    [appliedFilters, debouncedSearch]
  );

  const loadLeads = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await listSiteVisits(buildQueryParams(0));
      setItems(data.items);
      setTotal(data.total);
      setHasMore(data.hasMore);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to load leads right now.'
      );
    } finally {
      setLoading(false);
    }
  }, [buildQueryParams]);

  useEffect(() => {
    void loadLeads();
  }, [loadLeads]);

  const handleLoadMore = useCallback(async () => {
    if (loadingMore || !hasMore) return;
    setLoadingMore(true);
    setError(null);
    try {
      const data = await listSiteVisits(buildQueryParams(items.length));
      setItems((prev) => [...prev, ...data.items]);
      setTotal(data.total);
      setHasMore(data.hasMore);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to load more leads.'
      );
    } finally {
      setLoadingMore(false);
    }
  }, [buildQueryParams, hasMore, items.length, loadingMore]);

  const handleToggleFilters = useCallback(() => {
    setFiltersOpen((prev) => {
      if (!prev) {
        setDraftFilters(appliedFilters);
      }
      return !prev;
    });
  }, [appliedFilters]);

  const handleApplyFilters = useCallback(() => {
    if (
      draftFilters.date_from &&
      draftFilters.date_to &&
      draftFilters.date_from > draftFilters.date_to
    ) {
      setError('From Date cannot be after To Date.');
      return;
    }
    setError(null);
    setAppliedFilters({ ...draftFilters });
    setFiltersOpen(false);
  }, [draftFilters]);

  const handleClearAllFilters = useCallback(() => {
    setSearchInput('');
    setDebouncedSearch('');
    setDraftFilters(DEFAULT_FILTERS);
    setAppliedFilters(DEFAULT_FILTERS);
    setFiltersOpen(false);
    setError(null);
  }, []);

  const activeFilterCount = useMemo(
    () => countActiveFilters(appliedFilters),
    [appliedFilters]
  );

  const hasAnyCriteria = Boolean(debouncedSearch) || activeFilterCount > 0;

  return (
    <div className="space-y-4 px-4 pt-4 pb-4 sm:px-5 sm:pt-5 lg:space-y-5 lg:px-0 lg:pt-0">
      {/* Page Title */}
      <div className="flex items-center justify-between gap-2">
        <div>
          <h1 className="text-lg font-bold tracking-[-0.02em] text-gray-900 lg:text-2xl">
            Leads
          </h1>
          <p className="text-xs text-gray-500 lg:text-sm">
            {loading
              ? 'Loading leads...'
              : `${total} ${total === 1 ? 'lead' : 'leads'} found`}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void loadLeads()}
            disabled={loading}
            className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border border-gray-200 bg-white px-3.5 py-2 text-xs font-semibold text-gray-700 shadow-field transition-colors hover:bg-gray-50 disabled:opacity-60"
            aria-label="Refresh leads"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            <span>Refresh</span>
          </button>

          <Link
            href="/new"
            className="hidden lg:inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl bg-brand-700 px-4 py-2 text-xs font-semibold text-white shadow-field transition-colors hover:bg-brand-800"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>New Site Visit</span>
          </Link>
        </div>
      </div>

      {/* Search Bar & Filter Trigger */}
      <div className="flex items-center gap-2.5">
        <div className="relative flex-1 min-w-0 lg:max-w-xl">
          <Search
            className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                setDebouncedSearch(searchInput.trim());
              }
            }}
            placeholder="Search property, customer, phone, owner, location"
            aria-label="Search leads"
            className="w-full min-h-[44px] rounded-xl border border-gray-200 bg-white pl-10 pr-9 py-2 text-sm text-gray-900 placeholder:text-gray-400 shadow-field transition-[border-color,box-shadow] duration-150 focus:border-brand-700 focus:outline-none focus:ring-2 focus:ring-brand-700/15"
          />
          <AnimatePresence>
            {searchInput && (
              <motion.button
                type="button"
                initial={{ opacity: 0, scale: 0.85 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.85 }}
                transition={{ duration: 0.14 }}
                onClick={() => {
                  setSearchInput('');
                  setDebouncedSearch('');
                }}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-full text-gray-400 hover:bg-gray-100 hover:text-gray-600"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </motion.button>
            )}
          </AnimatePresence>
        </div>

        <button
          type="button"
          onClick={handleToggleFilters}
          aria-expanded={filtersOpen}
          className={`inline-flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold shadow-field transition-colors duration-150 ${
            filtersOpen || activeFilterCount > 0
              ? 'border-brand-700 bg-brand-50 text-brand-800'
              : 'border-gray-200 bg-white text-gray-700 hover:bg-gray-50'
          }`}
        >
          <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
          <span>Filters</span>
          {activeFilterCount > 0 && (
            <span className="inline-flex h-5 min-w-[20px] items-center justify-center rounded-full bg-brand-700 px-1.5 text-[10px] font-bold text-white">
              {activeFilterCount}
            </span>
          )}
        </button>
      </div>

      {/* Animated Expandable Filter Panel */}
      <AnimatePresence initial={false}>
        {filtersOpen && (
          <motion.section
            key="filters-panel"
            aria-label="Filter and sort leads"
            initial={{ opacity: 0, height: 0, y: -6 }}
            animate={{ opacity: 1, height: 'auto', y: 0 }}
            exit={{ opacity: 0, height: 0, y: -6 }}
            transition={{ duration: 0.22, ease: FAST_EASE }}
            className="overflow-hidden"
          >
            <div className="rounded-2xl border border-gray-200/90 bg-white p-4 shadow-card space-y-4 lg:p-5">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-gray-900">
                  Filters &amp; Sorting
                </h2>
                <button
                  type="button"
                  onClick={() => setFiltersOpen(false)}
                  aria-label="Close filters"
                  className="flex h-7 w-7 items-center justify-center rounded-full text-gray-500 transition-colors hover:bg-gray-100"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {/* Lead Owner */}
                <div className="space-y-1">
                  <label
                    htmlFor="filter-owner"
                    className="block text-xs font-semibold text-gray-700"
                  >
                    Lead Owner
                  </label>
                  <select
                    id="filter-owner"
                    value={draftFilters.lead_owner}
                    onChange={(e) =>
                      setDraftFilters((p) => ({
                        ...p,
                        lead_owner: e.target.value,
                      }))
                    }
                    className="w-full min-h-[42px] rounded-xl border border-gray-200 bg-white px-3 text-sm text-gray-900 focus:border-brand-700 focus:outline-none focus:ring-2 focus:ring-brand-700/15"
                  >
                    <option value="">All Owners</option>
                    {filterOptions.owners.map((owner) => (
                      <option key={owner} value={owner}>
                        {owner}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Date From */}
                <div className="space-y-1">
                  <label
                    htmlFor="filter-from"
                    className="block text-xs font-semibold text-gray-700"
                  >
                    From Date
                  </label>
                  <input
                    id="filter-from"
                    type="date"
                    value={draftFilters.date_from}
                    onChange={(e) =>
                      setDraftFilters((p) => ({
                        ...p,
                        date_from: e.target.value,
                      }))
                    }
                    className="w-full min-h-[42px] rounded-xl border border-gray-200 bg-white px-2.5 text-sm text-gray-900 focus:border-brand-700 focus:outline-none focus:ring-2 focus:ring-brand-700/15"
                  />
                </div>

                {/* Date To */}
                <div className="space-y-1">
                  <label
                    htmlFor="filter-to"
                    className="block text-xs font-semibold text-gray-700"
                  >
                    To Date
                  </label>
                  <input
                    id="filter-to"
                    type="date"
                    value={draftFilters.date_to}
                    onChange={(e) =>
                      setDraftFilters((p) => ({
                        ...p,
                        date_to: e.target.value,
                      }))
                    }
                    className="w-full min-h-[42px] rounded-xl border border-gray-200 bg-white px-2.5 text-sm text-gray-900 focus:border-brand-700 focus:outline-none focus:ring-2 focus:ring-brand-700/15"
                  />
                </div>

                {/* Site Potential Score */}
                <div className="space-y-1">
                  <label
                    htmlFor="filter-potential"
                    className="block text-xs font-semibold text-gray-700"
                  >
                    Site Potential Score
                  </label>
                  <select
                    id="filter-potential"
                    value={draftFilters.potential}
                    onChange={(e) =>
                      setDraftFilters((p) => ({
                        ...p,
                        potential: e.target.value as '' | PotentialBand,
                      }))
                    }
                    className="w-full min-h-[42px] rounded-xl border border-gray-200 bg-white px-3 text-sm text-gray-900 focus:border-brand-700 focus:outline-none focus:ring-2 focus:ring-brand-700/15"
                  >
                    {POTENTIAL_OPTIONS.map((opt) => (
                      <option key={opt.value || 'all'} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Min Rental */}
                <div className="space-y-1">
                  <label
                    htmlFor="filter-min-rental"
                    className="block text-xs font-semibold text-gray-700"
                  >
                    Min Rental (&#8377;)
                  </label>
                  <input
                    id="filter-min-rental"
                    type="number"
                    inputMode="decimal"
                    min={0}
                    placeholder="0"
                    value={draftFilters.min_rental}
                    onChange={(e) =>
                      setDraftFilters((p) => ({
                        ...p,
                        min_rental: e.target.value,
                      }))
                    }
                    className="w-full min-h-[42px] rounded-xl border border-gray-200 bg-white px-3 text-sm text-gray-900 focus:border-brand-700 focus:outline-none focus:ring-2 focus:ring-brand-700/15"
                  />
                </div>

                {/* Max Rental */}
                <div className="space-y-1">
                  <label
                    htmlFor="filter-max-rental"
                    className="block text-xs font-semibold text-gray-700"
                  >
                    Max Rental (&#8377;)
                  </label>
                  <input
                    id="filter-max-rental"
                    type="number"
                    inputMode="decimal"
                    min={0}
                    placeholder="Any"
                    value={draftFilters.max_rental}
                    onChange={(e) =>
                      setDraftFilters((p) => ({
                        ...p,
                        max_rental: e.target.value,
                      }))
                    }
                    className="w-full min-h-[42px] rounded-xl border border-gray-200 bg-white px-3 text-sm text-gray-900 focus:border-brand-700 focus:outline-none focus:ring-2 focus:ring-brand-700/15"
                  />
                </div>

                {/* Location */}
                <div className="space-y-1">
                  <label
                    htmlFor="filter-location"
                    className="block text-xs font-semibold text-gray-700"
                  >
                    Location
                  </label>
                  <input
                    id="filter-location"
                    type="text"
                    list="leads-location-options"
                    placeholder="Filter by location or area"
                    value={draftFilters.location}
                    onChange={(e) =>
                      setDraftFilters((p) => ({
                        ...p,
                        location: e.target.value,
                      }))
                    }
                    className="w-full min-h-[42px] rounded-xl border border-gray-200 bg-white px-3 text-sm text-gray-900 focus:border-brand-700 focus:outline-none focus:ring-2 focus:ring-brand-700/15"
                  />
                  <datalist id="leads-location-options">
                    {filterOptions.locations.map((loc) => (
                      <option key={loc} value={loc} />
                    ))}
                  </datalist>
                </div>

                {/* Sorting */}
                <div className="space-y-1">
                  <label
                    htmlFor="filter-sort"
                    className="block text-xs font-semibold text-gray-700"
                  >
                    Sort By
                  </label>
                  <select
                    id="filter-sort"
                    value={draftFilters.sort}
                    onChange={(e) =>
                      setDraftFilters((p) => ({
                        ...p,
                        sort: e.target.value as SiteVisitSort,
                      }))
                    }
                    className="w-full min-h-[42px] rounded-xl border border-gray-200 bg-white px-3 text-sm text-gray-900 focus:border-brand-700 focus:outline-none focus:ring-2 focus:ring-brand-700/15"
                  >
                    {SORT_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  onClick={handleClearAllFilters}
                  className="min-h-[42px] rounded-xl border border-gray-200 bg-white px-4 py-2 text-xs font-semibold text-gray-700 transition-colors hover:bg-gray-50"
                >
                  Clear All Filters
                </button>
                <button
                  type="button"
                  onClick={handleApplyFilters}
                  className="min-h-[42px] rounded-xl bg-brand-700 px-5 py-2 text-xs font-semibold text-white shadow-field transition-colors hover:bg-brand-800"
                >
                  Apply Filters
                </button>
              </div>
            </div>
          </motion.section>
        )}
      </AnimatePresence>

      {/* Active filter chips */}
      <AnimatePresence initial={false}>
        {hasAnyCriteria && !filtersOpen && (
          <motion.div
            key="chips"
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.16, ease: FAST_EASE }}
            className="flex flex-wrap items-center gap-1.5"
          >
            {debouncedSearch && (
              <Chip
                label={`Search: "${debouncedSearch}"`}
                onRemove={() => {
                  setSearchInput('');
                  setDebouncedSearch('');
                }}
              />
            )}
            {appliedFilters.lead_owner && (
              <Chip
                label={`Owner: ${appliedFilters.lead_owner}`}
                onRemove={() =>
                  setAppliedFilters((p) => ({ ...p, lead_owner: '' }))
                }
              />
            )}
            {appliedFilters.date_from && (
              <Chip
                label={`From: ${appliedFilters.date_from}`}
                onRemove={() =>
                  setAppliedFilters((p) => ({ ...p, date_from: '' }))
                }
              />
            )}
            {appliedFilters.date_to && (
              <Chip
                label={`To: ${appliedFilters.date_to}`}
                onRemove={() =>
                  setAppliedFilters((p) => ({ ...p, date_to: '' }))
                }
              />
            )}
            {appliedFilters.potential && (
              <Chip
                label={
                  POTENTIAL_OPTIONS.find(
                    (o) => o.value === appliedFilters.potential
                  )?.label ?? appliedFilters.potential
                }
                onRemove={() =>
                  setAppliedFilters((p) => ({ ...p, potential: '' }))
                }
              />
            )}
            {appliedFilters.min_rental && (
              <Chip
                label={`Min ₹${appliedFilters.min_rental}`}
                onRemove={() =>
                  setAppliedFilters((p) => ({ ...p, min_rental: '' }))
                }
              />
            )}
            {appliedFilters.max_rental && (
              <Chip
                label={`Max ₹${appliedFilters.max_rental}`}
                onRemove={() =>
                  setAppliedFilters((p) => ({ ...p, max_rental: '' }))
                }
              />
            )}
            {appliedFilters.location && (
              <Chip
                label={`Location: ${appliedFilters.location}`}
                onRemove={() =>
                  setAppliedFilters((p) => ({ ...p, location: '' }))
                }
              />
            )}
            {appliedFilters.sort !== 'newest' && (
              <Chip
                label={
                  SORT_OPTIONS.find((o) => o.value === appliedFilters.sort)
                    ?.label ?? appliedFilters.sort
                }
                onRemove={() =>
                  setAppliedFilters((p) => ({ ...p, sort: 'newest' }))
                }
              />
            )}
            <button
              type="button"
              onClick={handleClearAllFilters}
              className="px-2 py-1 text-[11px] font-semibold text-red-700 hover:underline"
            >
              Clear all
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-800"
        >
          <AlertCircle
            className="mt-0.5 h-4 w-4 shrink-0 text-red-600"
            aria-hidden="true"
          />
          <div className="flex-1">
            <p>{error}</p>
            <button
              type="button"
              onClick={() => void loadLeads()}
              className="mt-1 font-semibold underline"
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
              className="h-[136px] animate-pulse rounded-2xl border border-gray-200 bg-white p-3.5 shadow-card lg:h-[74px]"
            >
              <div className="h-4 w-2/3 rounded bg-gray-100" />
              <div className="mt-2 h-3 w-4/5 rounded bg-gray-100" />
            </div>
          ))}
        </div>
      ) : items.length === 0 && !error ? (
        <div className="rounded-2xl border border-dashed border-gray-300 bg-white px-4 py-12 text-center">
          <ClipboardList
            className="mx-auto h-8 w-8 text-gray-400"
            aria-hidden="true"
          />
          <p className="mt-2.5 text-sm font-semibold text-gray-800">
            {hasAnyCriteria
              ? 'No matching leads found'
              : 'No submitted leads yet'}
          </p>
          <p className="mt-1 text-xs text-gray-500">
            {hasAnyCriteria
              ? 'Try clearing or adjusting your search and filters.'
              : 'Start by recording your first site visit.'}
          </p>
          {hasAnyCriteria ? (
            <button
              type="button"
              onClick={handleClearAllFilters}
              className="mt-4 inline-flex min-h-[42px] items-center justify-center rounded-xl border border-gray-200 bg-white px-4 py-2 text-xs font-semibold text-gray-800 shadow-field hover:bg-gray-50"
            >
              Clear All Filters
            </button>
          ) : (
            <Link
              href="/new"
              className="mt-4 inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-brand-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-800"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              New Site Visit
            </Link>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          <div className="space-y-2.5 lg:hidden">
            {items.map((visit) => (
              <VisitCard
                key={visit.id}
                visit={visit}
                ctaLabel="View Lead Details"
              />
            ))}
          </div>
          <LeadsTable visits={items} />

          {hasMore && (
            <button
              type="button"
              onClick={() => void handleLoadMore()}
              disabled={loadingMore}
              className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl border border-gray-200 bg-white px-4 py-2.5 text-sm font-semibold text-gray-800 shadow-field transition-colors hover:bg-gray-50 disabled:opacity-60 lg:mx-auto lg:w-auto lg:px-8"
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

function Chip({ label, onRemove }: { label: string; onRemove: () => void }) {
  return (
    <span className="inline-flex max-w-full items-center gap-1 rounded-full border border-brand-200 bg-brand-50 px-2.5 py-1 text-[11px] font-medium text-brand-800">
      <span className="truncate">{label}</span>
      <button
        type="button"
        onClick={onRemove}
        aria-label={`Remove filter ${label}`}
        className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full hover:bg-brand-100"
      >
        <X className="h-3 w-3" aria-hidden="true" />
      </button>
    </span>
  );
}
