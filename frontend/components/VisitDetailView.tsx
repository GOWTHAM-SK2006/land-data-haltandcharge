'use client';

import { useState, useEffect, useCallback } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertCircle,
  ArrowLeft,
  Building2,
  Calendar,
  Check,
  Copy,
  ExternalLink,
  FileDown,
  FileText,
  IndianRupee,
  Loader2,
  MapPin,
  Phone,
  RefreshCw,
  Trash2,
  User,
  UserCheck,
  X,
} from 'lucide-react';
import {
  ApiError,
  deleteSiteVisit,
  downloadPdfReport,
  getSiteVisitById,
} from '@/lib/api';
import {
  formatCurrencyINR,
  formatDisplayDate,
  formatDisplayDateTime,
} from '@/lib/format';
import { resolveGoogleMapsUrl } from '@/lib/maps';
import { getPotentialScoreCategory } from '@/lib/potentialScore';
import { FAST_EASE } from './MotionPrimitives';
import type { SiteVisitDetail } from '@/lib/types';

const OsmMapPreview = dynamic(() => import('./OsmMapPreview'), {
  ssr: false,
  loading: () => (
    <div className="flex h-[200px] w-full items-center justify-center rounded-xl border border-gray-200 bg-gray-50 text-xs text-gray-500">
      Loading OpenStreetMap preview...
    </div>
  ),
});

interface VisitDetailViewProps {
  id: string;
}

export function VisitDetailView({ id }: VisitDetailViewProps) {
  const router = useRouter();
  const [visit, setVisit] = useState<SiteVisitDetail | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [notFound, setNotFound] = useState<boolean>(false);
  const [copiedMap, setCopiedMap] = useState<boolean>(false);
  const [downloadingPdf, setDownloadingPdf] = useState<boolean>(false);
  const [pdfError, setPdfError] = useState<string | null>(null);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState<boolean>(false);
  const [deleting, setDeleting] = useState<boolean>(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [activePhotoUrl, setActivePhotoUrl] = useState<string | null>(null);

  const loadDetail = useCallback(async () => {
    setLoading(true);
    setError(null);
    setNotFound(false);

    try {
      const data = await getSiteVisitById(id);
      setVisit(data);
    } catch (err) {
      if (err instanceof ApiError && err.statusCode === 404) {
        setNotFound(true);
      }
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to load site visit details.'
      );
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    void loadDetail();
  }, [loadDetail]);

  useEffect(() => {
    if (!activePhotoUrl && !confirmDeleteOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (activePhotoUrl) setActivePhotoUrl(null);
        else if (!deleting) setConfirmDeleteOpen(false);
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [activePhotoUrl, confirmDeleteOpen, deleting]);

  const googleMapsUrl = visit
    ? resolveGoogleMapsUrl(
        visit.google_maps_link,
        visit.latitude,
        visit.longitude
      )
    : '';

  const handleCopyMapLink = useCallback(async () => {
    if (!googleMapsUrl) return;
    try {
      await navigator.clipboard.writeText(googleMapsUrl);
      setCopiedMap(true);
      setTimeout(() => setCopiedMap(false), 2500);
    } catch {
      // Ignore clipboard failures
    }
  }, [googleMapsUrl]);

  const handleDownloadPdf = useCallback(async () => {
    if (!visit || downloadingPdf) return;
    setDownloadingPdf(true);
    setPdfError(null);
    try {
      await downloadPdfReport({ type: 'lead', id: visit.id });
    } catch (err) {
      setPdfError(
        err instanceof Error ? err.message : 'Unable to generate PDF report.'
      );
    } finally {
      setDownloadingPdf(false);
    }
  }, [downloadingPdf, visit]);

  const handleConfirmDelete = useCallback(async () => {
    if (!visit || deleting) return;
    setDeleting(true);
    setDeleteError(null);
    try {
      await deleteSiteVisit(visit.id);
      router.replace('/leads');
      router.refresh();
    } catch (err) {
      setDeleteError(
        err instanceof Error ? err.message : 'Unable to delete this lead.'
      );
      setDeleting(false);
    }
  }, [deleting, router, visit]);

  return (
    <div className="space-y-4 px-4 pt-4 pb-4 sm:px-5 sm:pt-5 lg:space-y-5 lg:px-0 lg:pt-0">
      <div className="flex items-center justify-between gap-2.5">
        <div className="flex min-w-0 items-center gap-3">
          <Link
            href="/leads"
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-gray-200 bg-white text-gray-700 shadow-field transition-colors hover:bg-gray-50"
            aria-label="Back to leads"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          </Link>
          <div className="min-w-0">
            <h1 className="truncate text-[17px] font-bold tracking-[-0.02em] text-gray-900 lg:text-2xl">
              Lead Details
            </h1>
            {visit && (
              <p className="truncate text-[11px] font-medium text-gray-500 lg:text-xs">
                Submitted {formatDisplayDateTime(visit.created_at)}
              </p>
            )}
          </div>
        </div>

        {visit && (
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={() => void handleDownloadPdf()}
              disabled={downloadingPdf || deleting}
              className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-xl bg-brand-700 px-3 py-2 text-xs font-semibold text-white shadow-card transition-colors hover:bg-brand-800 disabled:opacity-65 lg:px-4"
              aria-label="Download lead PDF report"
            >
              {downloadingPdf ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <FileDown className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span className="lg:hidden">PDF</span>
              <span className="hidden lg:inline">Download PDF</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setDeleteError(null);
                setConfirmDeleteOpen(true);
              }}
              disabled={downloadingPdf || deleting}
              className="inline-flex min-h-[40px] shrink-0 items-center justify-center gap-1.5 rounded-xl border border-red-200 bg-white px-3 py-2 text-xs font-semibold text-red-700 shadow-field transition-colors hover:bg-red-50 disabled:opacity-65"
              aria-label="Delete lead"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Delete</span>
            </button>
          </div>
        )}
      </div>

      {pdfError && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-800"
        >
          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-red-600" aria-hidden="true" />
          <span>{pdfError}</span>
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-1 gap-3.5 lg:grid-cols-12 lg:gap-6">
          <div className="space-y-3.5 lg:col-span-7">
            <div className="h-64 animate-pulse rounded-2xl border border-gray-200 bg-white shadow-card" />
            <div className="h-28 animate-pulse rounded-2xl border border-gray-200 bg-white shadow-card" />
          </div>
          <div className="space-y-3.5 lg:col-span-5">
            <div className="h-64 animate-pulse rounded-2xl border border-gray-200 bg-white shadow-card" />
            <div className="h-36 animate-pulse rounded-2xl border border-gray-200 bg-white shadow-card" />
          </div>
        </div>
      ) : error ? (
        <div
          role="alert"
          className="rounded-2xl border border-red-200 bg-red-50/70 p-6 text-center"
        >
          <AlertCircle className="mx-auto h-7 w-7 text-red-600" aria-hidden="true" />
          <p className="mt-2 text-sm font-semibold text-red-900">
            {notFound ? 'Report not found' : 'Could not load report'}
          </p>
          <p className="mt-1 text-xs text-red-700">{error}</p>
          <div className="mt-4 flex items-center justify-center gap-2">
            {!notFound && (
              <button
                type="button"
                onClick={() => void loadDetail()}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-red-200 bg-white px-4 py-2 text-xs font-semibold text-red-700 hover:bg-red-50"
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                Retry
              </button>
            )}
            <Link
              href="/leads"
              className="inline-flex min-h-[40px] items-center rounded-xl bg-brand-700 px-4 py-2 text-xs font-semibold text-white hover:bg-brand-800"
            >
              Back to Leads
            </Link>
          </div>
        </div>
      ) : visit ? (
        <div className="grid grid-cols-1 gap-3.5 lg:grid-cols-12 lg:items-start lg:gap-6">
          {/* Primary Info Column */}
          <div className="space-y-3.5 lg:col-span-7 lg:space-y-5">
            <section className="rounded-2xl border border-gray-200/90 bg-white p-4 shadow-card space-y-3 lg:p-6">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-brand-700">
                    Property
                  </p>
                  <h2 className="mt-0.5 text-base font-bold text-gray-900 break-words lg:text-xl">
                    {visit.property_name || 'Unnamed Property'}
                  </h2>
                </div>
                {visit.rental_amount !== null && (
                  <span className="inline-flex shrink-0 items-center rounded-xl border border-brand-200 bg-brand-50 px-3 py-1.5 text-xs font-bold text-brand-800 tabular-nums lg:text-sm">
                    {formatCurrencyINR(visit.rental_amount)}
                  </span>
                )}
              </div>

              <dl className="divide-y divide-gray-100 text-sm">
                <DetailRow
                  icon={Calendar}
                  label="Date of Visit"
                  value={formatDisplayDate(visit.visit_date)}
                />
                <DetailRow
                  icon={UserCheck}
                  label="Lead Owner"
                  value={visit.lead_owner}
                />
                <DetailRow
                  icon={MapPin}
                  label="Location"
                  value={visit.location}
                />
                {visit.customer_name && (
                  <DetailRow
                    icon={User}
                    label="Customer Name"
                    value={visit.customer_name}
                  />
                )}
                {visit.mobile_number && (
                  <div className="flex items-start gap-2.5 py-2.5">
                    <Phone
                      className="mt-0.5 h-4 w-4 shrink-0 text-gray-400"
                      aria-hidden="true"
                    />
                    <div className="min-w-0 flex-1">
                      <dt className="text-[11px] font-medium text-gray-500">
                        Mobile Number
                      </dt>
                      <dd className="mt-0.5 font-semibold text-brand-700">
                        <a
                          href={`tel:${visit.mobile_number}`}
                          className="underline decoration-brand-200 underline-offset-2"
                        >
                          {visit.mobile_number}
                        </a>
                      </dd>
                    </div>
                  </div>
                )}
                {visit.property_name && (
                  <DetailRow
                    icon={Building2}
                    label="Hotel / Property Name"
                    value={visit.property_name}
                  />
                )}
                {visit.rental_amount !== null && (
                  <DetailRow
                    icon={IndianRupee}
                    label="Rental Amount"
                    value={formatCurrencyINR(visit.rental_amount)}
                  />
                )}
              </dl>
            </section>

            {/* Site Potential Score Card */}
            <section className="rounded-2xl border border-gray-200/90 bg-white p-4 shadow-card space-y-2.5 lg:p-6">
              {(() => {
                const score = Math.min(
                  100,
                  Math.max(0, Math.round(visit.site_potential_score ?? 50))
                );
                const category = getPotentialScoreCategory(score);
                return (
                  <>
                    <h3 className="text-sm font-bold text-gray-900">
                      Site Potential Score (%)
                    </h3>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-2xl font-bold tracking-tight text-gray-900 tabular-nums leading-none lg:text-3xl">
                        {score}%
                      </span>
                      <span
                        className={`inline-flex shrink-0 items-center rounded-full border px-3 py-1 text-xs font-semibold transition-colors ${category.badgeClassName}`}
                      >
                        {category.label}
                      </span>
                    </div>
                    <div
                      className="h-2.5 w-full overflow-hidden rounded-full bg-gray-100"
                      role="progressbar"
                      aria-valuenow={score}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-label={`Site Potential Score: ${score}%`}
                    >
                      <motion.div
                        initial={{ width: 0 }}
                        animate={{ width: `${score}%` }}
                        transition={{ duration: 0.35, ease: FAST_EASE }}
                        className="h-full rounded-full bg-brand-700"
                      />
                    </div>
                  </>
                );
              })()}
            </section>

            {/* Remarks Card */}
            <section className="rounded-2xl border border-gray-200/90 bg-white p-4 shadow-card space-y-1.5 lg:p-6">
              <h3 className="flex items-center gap-1.5 text-sm font-bold text-gray-900">
                <FileText className="h-4 w-4 text-brand-700" aria-hidden="true" />
                Remarks / Site Observations
              </h3>
              <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-gray-700">
                {visit.remarks}
              </p>
            </section>

            <p className="px-1 text-center font-mono text-[10px] text-gray-400 lg:text-left">
              ID: {visit.id}
            </p>
          </div>

          {/* Map & Photos Side Column */}
          <div className="space-y-3.5 lg:col-span-5 lg:space-y-5">
            <section className="rounded-2xl border border-gray-200/90 bg-white p-4 shadow-card space-y-2.5 lg:p-5">
              <h3 className="text-sm font-bold text-gray-900">GPS Location</h3>

              {visit.latitude !== null && visit.longitude !== null && (
                <>
                  <p className="rounded-lg border border-brand-200/80 bg-brand-50/70 px-3 py-1.5 text-xs font-medium text-brand-900 tabular-nums">
                    GPS: {visit.latitude.toFixed(6)}, {visit.longitude.toFixed(6)}
                  </p>
                  <OsmMapPreview
                    latitude={visit.latitude}
                    longitude={visit.longitude}
                    heightClassName="h-[200px]"
                  />
                </>
              )}

              <div className="flex items-center gap-2">
                <a
                  href={googleMapsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-brand-700 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-brand-800"
                >
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                  Open in Google Maps
                </a>
                <button
                  type="button"
                  onClick={() => void handleCopyMapLink()}
                  className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-gray-200 bg-white px-3.5 py-2 text-xs font-semibold text-gray-700 transition-colors hover:bg-gray-50"
                >
                  {copiedMap ? (
                    <>
                      <Check
                        className="h-3.5 w-3.5 text-brand-700"
                        aria-hidden="true"
                      />
                      <span className="text-brand-700">Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Copy</span>
                    </>
                  )}
                </button>
              </div>

              <AnimatePresence>
                {copiedMap && (
                  <motion.p
                    role="status"
                    initial={{ opacity: 0, y: -2 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.14 }}
                    className="flex items-center gap-1.5 text-xs font-medium text-brand-700"
                  >
                    <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>Google Maps link copied</span>
                  </motion.p>
                )}
              </AnimatePresence>
            </section>

            {/* Site Photographs Card */}
            <section className="rounded-2xl border border-gray-200/90 bg-white p-4 shadow-card space-y-2.5 lg:p-5">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-gray-900">
                  Site Photographs
                </h3>
                <span className="text-xs font-medium text-gray-500">
                  {visit.photo_count}{' '}
                  {visit.photo_count === 1 ? 'photo' : 'photos'}
                </span>
              </div>

              {visit.photos.length > 0 ? (
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-2">
                  {visit.photos.map((photo) => (
                    <button
                      key={photo.index}
                      type="button"
                      onClick={() => setActivePhotoUrl(photo.url)}
                      className="group relative aspect-square overflow-hidden rounded-xl border border-gray-200 bg-gray-100 focus:outline-none focus:ring-2 focus:ring-brand-700/30"
                      aria-label={`View site photograph ${photo.index + 1}`}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={photo.url}
                        alt={`Site photograph ${photo.index + 1}`}
                        loading="lazy"
                        decoding="async"
                        className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-[1.03]"
                      />
                    </button>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-gray-500">No photographs attached.</p>
              )}
            </section>
          </div>
        </div>
      ) : null}

      <AnimatePresence>
        {confirmDeleteOpen && visit && (
          <motion.div
            key="delete-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-modal-title"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-[2px]"
            onClick={() => {
              if (!deleting) setConfirmDeleteOpen(false);
            }}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 8 }}
              transition={{ duration: 0.18, ease: FAST_EASE }}
              className="w-full max-w-sm rounded-2xl border border-gray-200 bg-white p-5 shadow-sheet space-y-4"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-start gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-red-50 text-red-600">
                  <Trash2 className="h-5 w-5" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <h2
                    id="delete-modal-title"
                    className="text-base font-bold text-gray-900"
                  >
                    Delete Lead?
                  </h2>
                  <p className="mt-1 text-xs leading-relaxed text-gray-600">
                    This will permanently delete{' '}
                    <span className="font-semibold text-gray-900">
                      {visit.property_name || 'this site visit'}
                    </span>{' '}
                    and all attached photographs. This action cannot be undone.
                  </p>
                </div>
              </div>

              {deleteError && (
                <div
                  role="alert"
                  className="flex items-start gap-1.5 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-800"
                >
                  <AlertCircle
                    className="mt-0.5 h-3.5 w-3.5 shrink-0 text-red-600"
                    aria-hidden="true"
                  />
                  <span>{deleteError}</span>
                </div>
              )}

              <div className="grid grid-cols-2 gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => setConfirmDeleteOpen(false)}
                  disabled={deleting}
                  className="min-h-[44px] rounded-xl border border-gray-200 bg-white px-4 py-2 text-sm font-semibold text-gray-700 transition-colors hover:bg-gray-50 disabled:opacity-60"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => void handleConfirmDelete()}
                  disabled={deleting}
                  className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-red-600 px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-red-700 disabled:opacity-70"
                >
                  {deleting ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                      <span>Deleting...</span>
                    </>
                  ) : (
                    <span>Delete</span>
                  )}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {activePhotoUrl && (
          <motion.div
            key="photo-lightbox"
            role="dialog"
            aria-modal="true"
            aria-label="Photograph preview"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-4"
            onClick={() => setActivePhotoUrl(null)}
          >
            <button
              type="button"
              onClick={() => setActivePhotoUrl(null)}
              aria-label="Close photograph preview"
              className="absolute right-4 top-4 flex h-10 w-10 items-center justify-center rounded-full bg-white/15 text-white transition-colors hover:bg-white/25"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
            <motion.img
              src={activePhotoUrl}
              alt="Full-size site photograph"
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              transition={{ duration: 0.18, ease: FAST_EASE }}
              className="max-h-[85dvh] max-w-full rounded-xl object-contain"
              onClick={(e) => e.stopPropagation()}
            />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function DetailRow({
  icon: Icon,
  label,
  value,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  value: string;
}) {
  return (
    <div className="flex items-start gap-2.5 py-2.5">
      <Icon
        className="mt-0.5 h-4 w-4 shrink-0 text-gray-400"
        aria-hidden="true"
      />
      <div className="min-w-0 flex-1">
        <dt className="text-[11px] font-medium text-gray-500">{label}</dt>
        <dd className="mt-0.5 break-words font-semibold text-gray-900">
          {value}
        </dd>
      </div>
    </div>
  );
}
