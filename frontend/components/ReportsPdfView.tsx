'use client';

import { useState, useEffect, useCallback } from 'react';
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
  listSiteVisits,
} from '@/lib/api';
import { formatDisplayDate } from '@/lib/format';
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
  const [leads, setLeads] = useState<SiteVisitListItem[]>([]);
  const [options, setOptions] = useState<SiteVisitFilterOptions>({
    owners: [],
    locations: [],
  });
  const [loadingMeta, setLoadingMeta] = useState(true);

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
      listSiteVisits({ limit: 100, offset: 0, sort: 'newest' }),
      getSiteVisitFilterOptions(),
    ])
      .then(([listData, optsData]) => {
        if (!active) return;
        setLeads(listData.items);
        setOptions(optsData);
        if (listData.items[0]?.id) {
          setSelectedId(listData.items[0].id);
        }
        if (optsData.owners[0]) {
          setSelectedOwner(optsData.owners[0]);
        }
      })
      .catch((err) => {
        if (!active) return;
        setError(
          err instanceof Error
            ? err.message
            : 'Unable to load records for PDF reports.'
        );
      })
      .finally(() => {
        if (active) setLoadingMeta(false);
      });

    return () => {
      active = false;
    };
  }, []);

  const handleGenerate = useCallback(async () => {
    setError(null);
    setSuccessMsg(null);

    if ((selectedType === 'lead' || selectedType === 'single') && !selectedId) {
      setError('Please select a lead / site visit first.');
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
    <div className="space-y-4 px-4 pt-4 pb-6 sm:px-5 sm:pt-5">
      <div>
        <h1 className="text-lg font-bold tracking-tight text-gray-900">
          Reports
        </h1>
        <p className="text-xs text-gray-500">
          Generate and download branded Halt &amp; Charge PDF reports with site photographs.
        </p>
      </div>

      {/* 6 Report Types */}
      <section aria-label="Select report type" className="grid grid-cols-1 gap-2 sm:grid-cols-2">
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
              className={`flex items-start gap-3 rounded-2xl border p-3.5 text-left shadow-field transition-colors ${
                isSelected
                  ? 'border-brand-700 bg-brand-50/70 ring-1 ring-brand-700/20'
                  : 'border-gray-200 bg-white hover:border-brand-200'
              }`}
            >
              <span
                className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                  isSelected
                    ? 'bg-brand-700 text-white'
                    : 'bg-brand-50 text-brand-700'
                }`}
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
              </span>
              <span className="min-w-0">
                <span className="block text-[13px] font-bold text-gray-900 leading-snug">
                  {title}
                </span>
                <span className="mt-0.5 block text-[11px] text-gray-500 leading-snug">
                  {description}
                </span>
              </span>
            </button>
          );
        })}
      </section>

      {/* Report Parameters Card */}
      <section className="rounded-2xl border border-gray-200 bg-white p-4 shadow-field space-y-3.5">
        <div>
          <h2 className="text-sm font-bold text-gray-900">
            {activeConfig.title}
          </h2>
          <p className="text-[11px] text-gray-500">
            Includes Halt &amp; Charge branding, all visit fields, Google Maps URL, Potential Score, and site photographs.
          </p>
        </div>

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
              disabled={loadingMeta || leads.length === 0}
              onChange={(e) => setSelectedId(e.target.value)}
              className="w-full min-h-[44px] rounded-xl border border-gray-200 bg-white px-3 text-sm text-gray-900 focus:border-brand-700 focus:outline-none focus:ring-2 focus:ring-brand-700/15 disabled:bg-gray-50"
            >
              {leads.length === 0 ? (
                <option value="">
                  {loadingMeta ? 'Loading records...' : 'No site visits available'}
                </option>
              ) : (
                leads.map((item) => (
                  <option key={item.id} value={item.id}>
                    {(item.property_name || 'Unnamed Property')} —{' '}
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
                  {loadingMeta ? 'Loading owners...' : 'No owners available'}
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
          <p className="rounded-xl border border-brand-200/80 bg-brand-50/60 px-3 py-2 text-xs font-medium text-brand-900">
            Generates one structured PDF containing all submitted site visits ({leads.length}{' '}
            loaded{leads.length >= 100 ? '+' : ''}) with an executive summary page header.
          </p>
        )}

        {error && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-xs font-medium text-red-800"
          >
            <AlertCircle
              className="mt-0.5 h-4 w-4 shrink-0 text-red-600"
              aria-hidden="true"
            />
            <span>{error}</span>
          </div>
        )}

        {successMsg && (
          <div
            role="status"
            className="flex items-start gap-2 rounded-xl border border-brand-200 bg-brand-50 px-3 py-2.5 text-xs font-medium text-brand-800"
          >
            <Check
              className="mt-0.5 h-4 w-4 shrink-0 text-brand-700"
              aria-hidden="true"
            />
            <span className="break-all">{successMsg}</span>
          </div>
        )}

        <button
          type="button"
          onClick={() => void handleGenerate()}
          disabled={generating || loadingMeta}
          className="inline-flex min-h-[50px] w-full items-center justify-center gap-2 rounded-xl bg-brand-700 px-4 py-3 text-[15px] font-semibold text-white shadow-sm transition-colors hover:bg-brand-800 active:bg-brand-900 disabled:cursor-not-allowed disabled:opacity-65"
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
  );
}
