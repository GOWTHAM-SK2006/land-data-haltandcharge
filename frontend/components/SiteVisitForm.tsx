'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertCircle,
  Building2,
  Calendar,
  FileText,
  IndianRupee,
  Loader2,
  MapPin,
  Phone,
  Send,
  User,
  UserCheck,
} from 'lucide-react';
import { GpsLocationField } from './GpsLocationField';
import { PhotoUploadField } from './PhotoUploadField';
import { PotentialScoreField } from './PotentialScoreField';
import { SubmissionSuccess } from './SubmissionSuccess';
import { ApiError, submitSiteVisit, uploadSitePhotos } from '@/lib/api';
import { compressImageIfNeeded } from '@/lib/imageCompression';
import {
  generateUuid,
  getTodayLocalDate,
  validateSiteVisitForm,
} from '@/lib/validation';
import type {
  FieldName,
  LocalPhoto,
  SiteVisitFormErrors,
  SiteVisitFormValues,
  SubmissionConfirmation,
} from '@/lib/types';

function createEmptyValues(visitDate = ''): SiteVisitFormValues {
  return {
    visit_date: visitDate,
    lead_owner: '',
    location: '',
    google_maps_link: '',
    latitude: null,
    longitude: null,
    customer_name: '',
    mobile_number: '',
    property_name: '',
    remarks: '',
    rental_amount: '',
    site_potential_score: 50,
  };
}

const FIELD_ORDER: FieldName[] = [
  'visit_date',
  'lead_owner',
  'location',
  'google_maps_link',
  'customer_name',
  'mobile_number',
  'property_name',
  'site_photos',
  'remarks',
  'rental_amount',
  'site_potential_score',
];

export function SiteVisitForm() {
  const [values, setValues] = useState<SiteVisitFormValues>(() =>
    createEmptyValues('')
  );
  const [photos, setPhotos] = useState<LocalPhoto[]>([]);
  const [errors, setErrors] = useState<SiteVisitFormErrors>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitPhase, setSubmitPhase] = useState<
    'idle' | 'preparing' | 'uploading' | 'saving'
  >('idle');
  const [confirmation, setConfirmation] =
    useState<SubmissionConfirmation | null>(null);

  const submissionIdRef = useRef<string>('');
  const isSubmittingRef = useRef(false);
  const photosRef = useRef<LocalPhoto[]>([]);

  useEffect(() => {
    photosRef.current = photos;
  }, [photos]);

  // Set default visit date to user's local date and initialize submission UUID
  useEffect(() => {
    setValues((prev) =>
      prev.visit_date ? prev : { ...prev, visit_date: getTodayLocalDate() }
    );
    if (!submissionIdRef.current) {
      submissionIdRef.current = generateUuid();
    }
  }, []);

  // Revoke any active object URLs on unmount to avoid memory leaks
  useEffect(() => {
    return () => {
      for (const photo of photosRef.current) {
        URL.revokeObjectURL(photo.previewUrl);
      }
    };
  }, []);

  const isBusy = submitPhase !== 'idle';

  const clearFieldError = useCallback((field: FieldName) => {
    setErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
  }, []);

  const updateField = useCallback(
    <K extends keyof SiteVisitFormValues>(
      field: K,
      value: SiteVisitFormValues[K]
    ) => {
      setValues((prev) => ({ ...prev, [field]: value }));
      setSubmitError(null);
      if (field !== 'latitude' && field !== 'longitude') {
        clearFieldError(field as FieldName);
      }
    },
    [clearFieldError]
  );

  const handleAddPhotos = useCallback(
    (added: LocalPhoto[]) => {
      setPhotos((prev) => [...prev, ...added]);
      setSubmitError(null);
      clearFieldError('site_photos');
    },
    [clearFieldError]
  );

  const handleRemovePhoto = useCallback((photoId: string) => {
    setPhotos((prev) => {
      const target = prev.find((p) => p.id === photoId);
      if (target) {
        URL.revokeObjectURL(target.previewUrl);
      }
      return prev.filter((p) => p.id !== photoId);
    });
    setSubmitError(null);
  }, []);

  const scrollToFirstError = useCallback((fieldErrors: SiteVisitFormErrors) => {
    const firstField = FIELD_ORDER.find((name) => Boolean(fieldErrors[name]));
    if (!firstField) return;
    const container =
      document.getElementById(`field-${firstField}`) ??
      document.getElementById(firstField);
    if (container) {
      container.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, []);

  const handleSubmit = useCallback(
    async (e: React.FormEvent<HTMLFormElement>) => {
      e.preventDefault();

      // Synchronous guard prevents rapid double-taps from firing duplicate requests
      if (isSubmittingRef.current) return;

      setSubmitError(null);
      const clientErrors = validateSiteVisitForm(values, photos);
      if (Object.keys(clientErrors).length > 0) {
        setErrors(clientErrors);
        scrollToFirstError(clientErrors);
        return;
      }

      isSubmittingRef.current = true;
      setErrors({});

      const submissionId = submissionIdRef.current || generateUuid();
      submissionIdRef.current = submissionId;

      try {
        // Step 1: Upload only photographs that haven't already been uploaded
        const pendingPhotos = photos.filter((photo) => !photo.uploadedPath);
        let updatedPhotos = photos;

        if (pendingPhotos.length > 0) {
          setSubmitPhase('preparing');
          const compressedFiles = await Promise.all(
            pendingPhotos.map((photo) => compressImageIfNeeded(photo.file))
          );

          setSubmitPhase('uploading');
          const uploadResult = await uploadSitePhotos(
            compressedFiles,
            submissionId
          );

          const pathByPhotoId = new Map<string, string>();
          pendingPhotos.forEach((photo, index) => {
            pathByPhotoId.set(photo.id, uploadResult.paths[index]);
          });

          updatedPhotos = photos.map((photo) => {
            const uploadedPath = pathByPhotoId.get(photo.id);
            return uploadedPath ? { ...photo, uploadedPath } : photo;
          });
          setPhotos(updatedPhotos);
        }

        const photoPaths = updatedPhotos
          .map((photo) => photo.uploadedPath)
          .filter((p): p is string => Boolean(p));

        if (photoPaths.length !== updatedPhotos.length) {
          throw new Error(
            'Not all photographs finished uploading. Please try submitting again.'
          );
        }

        // Step 2: Persist site visit record in Supabase PostgreSQL via Express API
        setSubmitPhase('saving');
        const cleanedRental = values.rental_amount.trim().replace(/,/g, '');
        const response = await submitSiteVisit({
          submission_id: submissionId,
          visit_date: values.visit_date.trim(),
          lead_owner: values.lead_owner.trim(),
          location: values.location.trim(),
          google_maps_link: values.google_maps_link.trim(),
          latitude: values.latitude,
          longitude: values.longitude,
          customer_name: values.customer_name.trim() || null,
          mobile_number: values.mobile_number.trim() || null,
          property_name: values.property_name.trim() || null,
          site_photos: photoPaths,
          remarks: values.remarks.trim(),
          rental_amount: cleanedRental || null,
          site_potential_score: values.site_potential_score,
        });

        setConfirmation({
          ...response,
          lead_owner: values.lead_owner.trim(),
          location: values.location.trim(),
        });
        window.scrollTo({ top: 0, behavior: 'smooth' });
      } catch (err) {
        if (err instanceof ApiError) {
          if (err.fieldErrors?.site_photos && err.statusCode === 400) {
            setPhotos((prev) =>
              prev.map((photo) =>
                photo.uploadedPath
                  ? { id: photo.id, file: photo.file, previewUrl: photo.previewUrl }
                  : photo
              )
            );
          }
          if (err.fieldErrors && Object.keys(err.fieldErrors).length > 0) {
            setErrors(err.fieldErrors);
            scrollToFirstError(err.fieldErrors);
          }
          setSubmitError(err.message);
        } else if (err instanceof Error) {
          setSubmitError(err.message);
        } else {
          setSubmitError(
            'Unable to submit your site visit report. Please try again.'
          );
        }
      } finally {
        isSubmittingRef.current = false;
        setSubmitPhase('idle');
      }
    },
    [photos, scrollToFirstError, values]
  );

  const handleReset = useCallback(() => {
    for (const photo of photosRef.current) {
      URL.revokeObjectURL(photo.previewUrl);
    }
    submissionIdRef.current = generateUuid();
    setValues(createEmptyValues(getTodayLocalDate()));
    setPhotos([]);
    setErrors({});
    setSubmitError(null);
    setConfirmation(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  if (confirmation) {
    return (
      <SubmissionSuccess confirmation={confirmation} onReset={handleReset} />
    );
  }

  const submitLabel =
    submitPhase === 'preparing'
      ? 'Preparing Photos...'
      : submitPhase === 'uploading'
        ? `Uploading ${photos.filter((p) => !p.uploadedPath).length} ${
            photos.filter((p) => !p.uploadedPath).length === 1 ? 'Photo' : 'Photos'
          }...`
        : submitPhase === 'saving'
          ? 'Saving Report...'
          : 'Submit Site Visit Report';

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      className="flex flex-1 flex-col justify-between lg:mx-auto lg:w-full lg:max-w-2xl lg:overflow-hidden lg:rounded-2xl lg:border lg:border-gray-200/90 lg:bg-white lg:shadow-card"
    >
      <div className="space-y-6 px-4 pt-5 pb-8 sm:px-6 sm:pt-6 lg:p-7">
        <div className="hidden lg:block lg:border-b lg:border-gray-100 lg:pb-4">
          <h1 className="text-xl font-bold tracking-[-0.02em] text-gray-900">
            New Site Visit
          </h1>
          <p className="mt-0.5 text-sm text-gray-500">
            Capture visit details, GPS location, photographs, and site potential score.
          </p>
        </div>
        {/* 1. Date of Visit */}
        <div className="space-y-2" id="field-visit_date">
          <label htmlFor="visit_date" className="field-label">
            1. Date of Visit <span className="text-red-600">*</span>
          </label>
          <div className="relative">
            <Calendar
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400"
              aria-hidden="true"
            />
            <input
              id="visit_date"
              name="visit_date"
              type="date"
              value={values.visit_date}
              onChange={(e) => updateField('visit_date', e.target.value)}
              disabled={isBusy}
              required
              aria-invalid={Boolean(errors.visit_date)}
              aria-describedby={
                errors.visit_date ? 'visit_date-error' : undefined
              }
              className={`field-input pl-10 ${
                errors.visit_date ? 'field-input-error' : ''
              }`}
            />
          </div>
          {errors.visit_date && (
            <FieldError id="visit_date-error" message={errors.visit_date} />
          )}
        </div>

        {/* 2. Lead Owner */}
        <div className="space-y-2" id="field-lead_owner">
          <label htmlFor="lead_owner" className="field-label">
            2. Lead Owner <span className="text-red-600">*</span>
          </label>
          <div className="relative">
            <UserCheck
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400"
              aria-hidden="true"
            />
            <input
              id="lead_owner"
              name="lead_owner"
              type="text"
              autoComplete="name"
              placeholder="Enter lead owner name"
              value={values.lead_owner}
              onChange={(e) => updateField('lead_owner', e.target.value)}
              disabled={isBusy}
              required
              maxLength={150}
              aria-invalid={Boolean(errors.lead_owner)}
              aria-describedby={
                errors.lead_owner ? 'lead_owner-error' : undefined
              }
              className={`field-input pl-10 ${
                errors.lead_owner ? 'field-input-error' : ''
              }`}
            />
          </div>
          {errors.lead_owner && (
            <FieldError id="lead_owner-error" message={errors.lead_owner} />
          )}
        </div>

        {/* 3. Location */}
        <div className="space-y-2" id="field-location">
          <label htmlFor="location" className="field-label">
            3. Location <span className="text-red-600">*</span>
          </label>
          <div className="relative">
            <MapPin
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400"
              aria-hidden="true"
            />
            <input
              id="location"
              name="location"
              type="text"
              autoComplete="street-address"
              placeholder="Enter site address or area"
              value={values.location}
              onChange={(e) => updateField('location', e.target.value)}
              disabled={isBusy}
              required
              maxLength={300}
              aria-invalid={Boolean(errors.location)}
              aria-describedby={errors.location ? 'location-error' : undefined}
              className={`field-input pl-10 ${
                errors.location ? 'field-input-error' : ''
              }`}
            />
          </div>
          {errors.location && (
            <FieldError id="location-error" message={errors.location} />
          )}
        </div>

        {/* 4. Google Maps GPS Link */}
        <GpsLocationField
          value={values.google_maps_link}
          latitude={values.latitude}
          longitude={values.longitude}
          error={errors.google_maps_link}
          disabled={isBusy}
          onChange={({ google_maps_link, latitude, longitude }) => {
            setValues((prev) => ({
              ...prev,
              google_maps_link,
              latitude,
              longitude,
            }));
            setSubmitError(null);
            clearFieldError('google_maps_link');
          }}
        />

        {/* 5. Customer Name (if known) */}
        <div className="space-y-2" id="field-customer_name">
          <label htmlFor="customer_name" className="field-label">
            5. Customer Name{' '}
            <span className="font-normal text-gray-500">(if known)</span>
          </label>
          <div className="relative">
            <User
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400"
              aria-hidden="true"
            />
            <input
              id="customer_name"
              name="customer_name"
              type="text"
              autoComplete="off"
              placeholder="Enter customer name"
              value={values.customer_name}
              onChange={(e) => updateField('customer_name', e.target.value)}
              disabled={isBusy}
              maxLength={150}
              aria-invalid={Boolean(errors.customer_name)}
              aria-describedby={
                errors.customer_name ? 'customer_name-error' : undefined
              }
              className={`field-input pl-10 ${
                errors.customer_name ? 'field-input-error' : ''
              }`}
            />
          </div>
          {errors.customer_name && (
            <FieldError
              id="customer_name-error"
              message={errors.customer_name}
            />
          )}
        </div>

        {/* 6. Mobile Number (if known) */}
        <div className="space-y-2" id="field-mobile_number">
          <label htmlFor="mobile_number" className="field-label">
            6. Mobile Number{' '}
            <span className="font-normal text-gray-500">(if known)</span>
          </label>
          <div className="relative">
            <Phone
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400"
              aria-hidden="true"
            />
            <input
              id="mobile_number"
              name="mobile_number"
              type="tel"
              inputMode="numeric"
              autoComplete="tel"
              placeholder="Enter 10-digit mobile number"
              value={values.mobile_number}
              onChange={(e) => updateField('mobile_number', e.target.value)}
              disabled={isBusy}
              maxLength={20}
              aria-invalid={Boolean(errors.mobile_number)}
              aria-describedby={
                errors.mobile_number ? 'mobile_number-error' : undefined
              }
              className={`field-input pl-10 ${
                errors.mobile_number ? 'field-input-error' : ''
              }`}
            />
          </div>
          {errors.mobile_number && (
            <FieldError
              id="mobile_number-error"
              message={errors.mobile_number}
            />
          )}
        </div>

        {/* 7. Hotel / Property Name (if known) */}
        <div className="space-y-2" id="field-property_name">
          <label htmlFor="property_name" className="field-label">
            7. Hotel / Property Name{' '}
            <span className="font-normal text-gray-500">(if known)</span>
          </label>
          <div className="relative">
            <Building2
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400"
              aria-hidden="true"
            />
            <input
              id="property_name"
              name="property_name"
              type="text"
              autoComplete="off"
              placeholder="Enter hotel or property name"
              value={values.property_name}
              onChange={(e) => updateField('property_name', e.target.value)}
              disabled={isBusy}
              maxLength={200}
              aria-invalid={Boolean(errors.property_name)}
              aria-describedby={
                errors.property_name ? 'property_name-error' : undefined
              }
              className={`field-input pl-10 ${
                errors.property_name ? 'field-input-error' : ''
              }`}
            />
          </div>
          {errors.property_name && (
            <FieldError
              id="property_name-error"
              message={errors.property_name}
            />
          )}
        </div>

        {/* 8. Upload Site Photographs */}
        <PhotoUploadField
          photos={photos}
          error={errors.site_photos}
          disabled={isBusy}
          onAddPhotos={handleAddPhotos}
          onRemovePhoto={handleRemovePhoto}
        />

        {/* 9. Remarks / Site Observations */}
        <div className="space-y-2" id="field-remarks">
          <label htmlFor="remarks" className="field-label">
            9. Remarks / Site Observations{' '}
            <span className="text-red-600">*</span>
          </label>
          <div className="relative">
            <FileText
              className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-gray-400"
              aria-hidden="true"
            />
            <textarea
              id="remarks"
              name="remarks"
              rows={4}
              placeholder="Enter detailed observations about the site, access, surroundings, condition, etc."
              value={values.remarks}
              onChange={(e) => updateField('remarks', e.target.value)}
              disabled={isBusy}
              required
              maxLength={5000}
              aria-invalid={Boolean(errors.remarks)}
              aria-describedby={errors.remarks ? 'remarks-error' : undefined}
              className={`field-input min-h-[120px] resize-y pl-10 leading-relaxed ${
                errors.remarks ? 'field-input-error' : ''
              }`}
            />
          </div>
          {errors.remarks && (
            <FieldError id="remarks-error" message={errors.remarks} />
          )}
        </div>

        {/* 10. Rental Amount (if applicable) */}
        <div className="space-y-2" id="field-rental_amount">
          <label htmlFor="rental_amount" className="field-label">
            10. Rental Amount{' '}
            <span className="font-normal text-gray-500">(if applicable)</span>
          </label>
          <div className="relative">
            <span
              className="pointer-events-none absolute left-3.5 top-1/2 flex -translate-y-1/2 items-center text-gray-500"
              aria-hidden="true"
            >
              <IndianRupee className="h-4 w-4" strokeWidth={2.2} />
            </span>
            <input
              id="rental_amount"
              name="rental_amount"
              type="text"
              inputMode="decimal"
              autoComplete="off"
              placeholder="0.00"
              value={values.rental_amount}
              onChange={(e) => updateField('rental_amount', e.target.value)}
              disabled={isBusy}
              aria-invalid={Boolean(errors.rental_amount)}
              aria-describedby={
                errors.rental_amount ? 'rental_amount-error' : undefined
              }
              className={`field-input pl-10 ${
                errors.rental_amount ? 'field-input-error' : ''
              }`}
            />
          </div>
          {errors.rental_amount && (
            <FieldError
              id="rental_amount-error"
              message={errors.rental_amount}
            />
          )}
        </div>

        {/* 11. Site Potential Score (%) */}
        <PotentialScoreField
          value={values.site_potential_score}
          error={errors.site_potential_score}
          disabled={isBusy}
          onChange={(nextScore) =>
            updateField('site_potential_score', nextScore)
          }
        />
      </div>

      {/* Submit action sits cleanly in normal flow above the fixed bottom navigation bar */}
      <div className="border-t border-gray-200/80 bg-white px-4 pt-4 pb-5 sm:px-5">
        {submitError && (
          <div
            role="alert"
            className="mb-3 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-800"
          >
            <AlertCircle
              className="mt-0.5 h-4 w-4 shrink-0 text-red-600"
              aria-hidden="true"
            />
            <span>{submitError}</span>
          </div>
        )}

        <button
          type="submit"
          disabled={isBusy}
          className="inline-flex min-h-[52px] w-full items-center justify-center gap-2 rounded-xl bg-brand-700 px-5 py-3 text-base font-semibold text-white shadow-sm transition-colors hover:bg-brand-800 active:bg-brand-900 disabled:cursor-not-allowed disabled:opacity-70"
        >
          {isBusy ? (
            <>
              <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
              <span>{submitLabel}</span>
            </>
          ) : (
            <>
              <Send className="h-4 w-4" aria-hidden="true" />
              <span>{submitLabel}</span>
            </>
          )}
        </button>
      </div>
    </form>
  );
}

function FieldError({ id, message }: { id: string; message: string }) {
  return (
    <AnimatePresence initial={false}>
      <motion.p
        key={message}
        id={id}
        role="alert"
        initial={{ opacity: 0, y: -3 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -3 }}
        transition={{ duration: 0.16 }}
        className="flex items-start gap-1.5 text-xs font-medium text-red-700"
      >
        <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        <span>{message}</span>
      </motion.p>
    </AnimatePresence>
  );
}
