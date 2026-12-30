'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertCircle,
  CalendarRange,
  Check,
  FileDown,
  FileText,
  Layers,
  Loader2,
  MapPin,
  User,
  UserCheck,
} from 'lucide-react';
import {
  downloadPdfReport,
  getSiteVisitFilterOptions,
  getSiteVisitSummary,
  listSiteVisits,
} from '@/lib/api';
import { formatDisplayDate } from '@/lib/format';
import { getTodayLocalDate } from '@/lib/validation';
import { FAST_EASE } from './MotionPrimitives';
import type {
  ReportType,
  SiteVisitFilterOptions,
  SiteVisitListItem,
} from '@/lib/types';

const REPORT_TYPES: Array<{
  id: ReportType;
  title: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  {
    id: 'lead',
    title: 'Individual Lead Report',
    description: 'Complete PDF for one selected lead.',
    icon: User,
  },
  {
    id: 'single',
    title: 'Single Site Visit Report',
    description: 'Detailed report for a specific visit.',
    icon: FileText,
  },
  {
    id: 'date_range',
    title: 'Date Range Report',
    description: 'All visits between two dates.',
    icon: CalendarRange,
  },
  {
    id: 'owner',
    title: 'Lead Owner-wise Report',
    description: 'Visits handled by a Lead Owner.',
    icon: UserCheck,
  },
  {
    id: 'location',
    title: 'Location-wise Report',
    description: 'Visits matching an area or address.',
    icon: MapPin,
  },
  {
    id: 'all',
    title: 'All Site Visits Report',
    description: 'Full structured PDF of all records.',
    icon: Layers,
  },
];

export function ReportsPdfView() {
  const [selectedType, setSelectedType] = useState<ReportType>('all');
  const [totalVisits, setTotalVisits] = useState<number | null>(null);
  const [options, setOptions] = useState<SiteVisitFilterOptions>({
    owners: [],
    locations: [],
  });
  const [loadingMeta, setLoadingMeta] = useState(true);

  // Lazy-loaded only when Individual Lead or Single Site Visit is selected
  const [visits, setVisits] = useState<SiteVisitListItem[]>([]);
  const [visitsLoaded, setVisitsLoaded] = useState(false);
  const [loadingVisits, setLoadingVisits] = useState(false);
  const loadingVisitsRef = useRef(false);

  const [selectedId, setSelectedId] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [selectedOwner, setSelectedOwner] = useState('');
  const [locationInput, setLocationInput] = useState('');

  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    Promise.all([
      getSiteVisitSummary(getTodayLocalDate()),
      getSiteVisitFilterOptions(),
    ])
      .then(([summaryData, optsData]) => {
        if (!active) return;
        setTotalVisits(summaryData.totalSiteVisits);
        setOptions(optsData);
        if (optsData.owners[0]) {
          setSelectedOwner(optsData.owners[0]);
        }
      })
      .catch((err) => {
        if (!active) return;
        setError(
          err instanceof Error
            ? err.message
            : 'Unable to load report metadata right now.'
        );
      })
      .finally(() => {
        if (active) setLoadingMeta(false);
      });

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (
      (selectedType !== 'lead' && selectedType !== 'single') ||
      visitsLoaded ||
      loadingVisitsRef.current
    ) {
      return;
    }

    loadingVisitsRef.current = true;
    setLoadingVisits(true);
    listSiteVisits({ limit: 50, offset: 0, sort: 'newest' })
      .then((data) => {
        setVisits(data.items);
        setVisitsLoaded(true);
        if (data.items[0]?.id) {
          setSelectedId((prev) => prev || data.items[0].id);
        }
      })
      .catch((err) => {
        setError(
          err instanceof Error
            ? err.message
            : 'Unable to load site visits list.'
        );
      })
      .finally(() => {
        loadingVisitsRef.current = false;
        setLoadingVisits(false);
      });
  }, [selectedType, visitsLoaded]);

  const handleGenerate = useCallback(async () => {
    setError(null);
    setSuccessMsg(null);

    if ((selectedType === 'lead' || selectedType === 'single') && !selectedId) {
      setError('Please select a lead or site visit first.');
      return;
    }

    if (selectedType === 'date_range') {
      if (!dateFrom && !dateTo) {
        setError('Please pick at least a From Date or To Date.');
        return;
      }
      if (dateFrom && dateTo && dateFrom > dateTo) {
        setError('From Date cannot be after To Date.');
        return;
      }
    }

    if (selectedType === 'owner' && !selectedOwner.trim()) {
      setError('Please select a Lead Owner.');
      return;
    }

    if (selectedType === 'location' && !locationInput.trim()) {
      setError('Please enter or select a Location.');
      return;
    }

    setGenerating(true);
    try {
      const filename = await downloadPdfReport({
        type: selectedType,
        id:
          selectedType === 'lead' || selectedType === 'single'
            ? selectedId
            : undefined,
        date_from: selectedType === 'date_range' ? dateFrom : undefined,
        date_to: selectedType === 'date_range' ? dateTo : undefined,
        lead_owner: selectedType === 'owner' ? selectedOwner : undefined,
        location: selectedType === 'location' ? locationInput : undefined,
      });
      setSuccessMsg(`Downloaded ${filename}`);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Could not generate PDF report.'
      );
    } finally {
      setGenerating(false);
    }
  }, [dateFrom, dateTo, locationInput, selectedId, selectedOwner, selectedType]);

  const activeConfig = REPORT_TYPES.find((r) => r.id === selectedType)!;

  return (
    <div className="space-y-4 px-4 pt-4 pb-6 sm:px-5 sm:pt-5 lg:space-y-6 lg:px-0 lg:pt-0">
      <div>
        <h1 className="text-lg font-bold tracking-[-0.02em] text-gray-900 lg:text-2xl">
          Reports
        </h1>
        <p className="text-xs text-gray-500 lg:text-sm">
          Generate and download branded Halt &amp; Charge PDF reports with embedded site photographs.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12 lg:items-start lg:gap-6">
        {/* 6 Report Types */}
        <section
          aria-label="Select report type"
          className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:col-span-7"
        >
          {REPORT_TYPES.map(({ id, title, description, icon: Icon }) => {
            const isSelected = selectedType === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setSelectedType(id);
                  setError(null);
                  setSuccessMsg(null);
                }}
                aria-pressed={isSelected}
                className={`flex items-start gap-3 rounded-2xl border p-4 text-left shadow-card transition-[border-color,background-color,box-shadow] duration-150 ${
                  isSelected
                    ? 'border-brand-700 bg-brand-50/70 ring-1 ring-brand-700/20'
                    : 'border-gray-200/90 bg-white hover:border-brand-200 hover:shadow-card-hover'
                }`}
              >
                <span
                  className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl transition-colors ${
                    isSelected
                      ? 'bg-brand-700 text-white'
                      : 'bg-brand-50 text-brand-700'
                  }`}
                >
                  <Icon className="h-4 w-4" aria-hidden="true" />
                </span>
                <span className="min-w-0">
                  <span className="block text-[13px] font-bold text-gray-900 leading-snug lg:text-sm">
                    {title}
                  </span>
                  <span className="mt-0.5 block text-[11px] text-gray-500 leading-snug lg:text-xs">
                    {description}
                  </span>
                </span>
              </button>
            );
          })}
        </section>

        {/* Report Parameters Panel */}
        <section className="rounded-2xl border border-gray-200/90 bg-white p-4 shadow-card space-y-4 lg:sticky lg:top-7 lg:col-span-5 lg:p-5">
          <div>
            <h2 className="text-sm font-bold text-gray-900 lg:text-base">
              {activeConfig.title}
            </h2>
            <p className="mt-0.5 text-[11px] text-gray-500 lg:text-xs">
              Includes Halt &amp; Charge branding, all visit fields, clickable Google Maps link, Potential Score, and site photographs.
            </p>
          </div>

          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={selectedType}
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.16, ease: FAST_EASE }}
            >
              {(selectedType === 'lead' || selectedType === 'single') && (
                <div className="space-y-1">
                  <label
                    htmlFor="report-visit-select"
                    className="block text-xs font-semibold text-gray-700"
                  >
                    {selectedType === 'lead' ? 'Select Lead' : 'Select Site Visit'}
                  </label>
                  <select
                    id="report-visit-select"
                    value={selectedId}
                    disabled={loadingVisits || visits.length === 0}
                    onChange={(e) => setSelectedId(e.target.value)}
                    className="w-full min-h-[44px] rounded-xl border border-gray-200 bg-white px-3 text-sm text-gray-900 focus:border-brand-700 focus:outline-none focus:ring-2 focus:ring-brand-700/15 disabled:bg-gray-50"
                  >
                    {visits.length === 0 ? (
                      <option value="">
                        {loadingVisits
                          ? 'Loading records...'
                          : 'No site visits available'}
                      </option>
                    ) : (
                      visits.map((item) => (
                        <option key={item.id} value={item.id}>
                          {item.property_name || 'Unnamed Property'} —{' '}
                          {formatDisplayDate(item.visit_date)} ({item.lead_owner})
                        </option>
                      ))
                    )}
                  </select>
                </div>
              )}

              {selectedType === 'date_range' && (
                <div className="grid grid-cols-2 gap-2.5">
                  <div className="space-y-1">
                    <label
                      htmlFor="report-from"
                      className="block text-xs font-semibold text-gray-700"
                    >
                      From Date
                    </label>
                    <input
                      id="report-from"
                      type="date"
                      value={dateFrom}
                      onChange={(e) => setDateFrom(e.target.value)}
                      className="w-full min-h-[44px] rounded-xl border border-gray-200 bg-white px-2.5 text-sm text-gray-900 focus:border-brand-700 focus:outline-none focus:ring-2 focus:ring-brand-700/15"
                    />
                  </div>
                  <div className="space-y-1">
                    <label
                      htmlFor="report-to"
                      className="block text-xs font-semibold text-gray-700"
                    >
                      To Date
                    </label>
                    <input
                      id="report-to"
                      type="date"
                      value={dateTo}
                      onChange={(e) => setDateTo(e.target.value)}
                      className="w-full min-h-[44px] rounded-xl border border-gray-200 bg-white px-2.5 text-sm text-gray-900 focus:border-brand-700 focus:outline-none focus:ring-2 focus:ring-brand-700/15"
                    />
                  </div>
                </div>
              )}

              {selectedType === 'owner' && (
                <div className="space-y-1">
                  <label
                    htmlFor="report-owner"
                    className="block text-xs font-semibold text-gray-700"
                  >
                    Lead Owner
                  </label>
                  <select
                    id="report-owner"
                    value={selectedOwner}
                    disabled={loadingMeta || options.owners.length === 0}
                    onChange={(e) => setSelectedOwner(e.target.value)}
                    className="w-full min-h-[44px] rounded-xl border border-gray-200 bg-white px-3 text-sm text-gray-900 focus:border-brand-700 focus:outline-none focus:ring-2 focus:ring-brand-700/15 disabled:bg-gray-50"
                  >
                    {options.owners.length === 0 ? (
                      <option value="">
                        {loadingMeta
                          ? 'Loading owners...'
                          : 'No owners available'}
                      </option>
                    ) : (
                      options.owners.map((owner) => (
                        <option key={owner} value={owner}>
                          {owner}
                        </option>
                      ))
                    )}
                  </select>
                </div>
              )}

              {selectedType === 'location' && (
                <div className="space-y-1">
                  <label
                    htmlFor="report-location"
                    className="block text-xs font-semibold text-gray-700"
                  >
                    Location or Area
                  </label>
                  <input
                    id="report-location"
                    type="text"
                    list="report-location-options"
                    placeholder="e.g. Medavakkam, Chennai"
                    value={locationInput}
                    onChange={(e) => setLocationInput(e.target.value)}
                    className="w-full min-h-[44px] rounded-xl border border-gray-200 bg-white px-3 text-sm text-gray-900 focus:border-brand-700 focus:outline-none focus:ring-2 focus:ring-brand-700/15"
                  />
                  <datalist id="report-location-options">
                    {options.locations.map((loc) => (
                      <option key={loc} value={loc} />
                    ))}
                  </datalist>
                </div>
              )}

              {selectedType === 'all' && (
                <p className="rounded-xl border border-brand-200/80 bg-brand-50/60 px-3 py-2.5 text-xs font-medium text-brand-900">
                  {totalVisits === null
                    ? 'Generates one structured PDF containing all submitted site visits.'
                    : `Generates one structured PDF containing ${totalVisits} ${
                        totalVisits === 1 ? 'visit' : 'visits'
                      } with an executive summary header.`}
                </p>
              )}
            </motion.div>
          </AnimatePresence>

          <AnimatePresence>
            {error && (
              <motion.div
                key="report-error"
                role="alert"
                initial={{ opacity: 0, y: -4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.16 }}
                className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-xs font-medium text-red-800"
              >
                <AlertCircle
                  className="mt-0.5 h-4 w-4 shrink-0 text-red-600"
                  aria-hidden="true"
                />
                <span>{error}</span>
              </motion.div>
            )}
          </AnimatePresence>

          <AnimatePresence>
            {successMsg && (
              <motion.div
                key="report-success"
                role="status"
                initial={{ opacity: 0, y: -4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.16 }}
                className="flex items-start gap-2 rounded-xl border border-brand-200 bg-brand-50 px-3 py-2.5 text-xs font-medium text-brand-800"
              >
                <Check
                  className="mt-0.5 h-4 w-4 shrink-0 text-brand-700"
                  aria-hidden="true"
                />
                <span className="break-all">{successMsg}</span>
              </motion.div>
            )}
          </AnimatePresence>

          <button
            type="button"
            onClick={() => void handleGenerate()}
            disabled={generating || loadingMeta || loadingVisits}
            className="inline-flex min-h-[50px] w-full items-center justify-center gap-2 rounded-xl bg-brand-700 px-4 py-3 text-[15px] font-semibold text-white shadow-card transition-colors hover:bg-brand-800 active:bg-brand-900 disabled:cursor-not-allowed disabled:opacity-65"
          >
            {generating ? (
              <>
                <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
                <span>Generating PDF...</span>
              </>
            ) : (
              <>
                <FileDown className="h-5 w-5" aria-hidden="true" />
                <span>Generate &amp; Download PDF</span>
              </>
            )}
          </button>
        </section>
      </div>
    </div>
  );
}
