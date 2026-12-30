'use client';

import { useState, useCallback } from 'react';
import { Check, CheckCircle2, Copy, Plus } from 'lucide-react';
import type { SubmissionConfirmation } from '@/lib/types';

interface SubmissionSuccessProps {
  confirmation: SubmissionConfirmation;
  onReset: () => void;
}

export function SubmissionSuccess({
  confirmation,
  onReset,
}: SubmissionSuccessProps) {
  const [copiedId, setCopiedId] = useState(false);

  const handleCopyId = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(confirmation.id);
      setCopiedId(true);
      setTimeout(() => setCopiedId(false), 2000);
    } catch {
      // Ignore clipboard failures on restricted contexts
    }
  }, [confirmation.id]);

  return (
    <div className="flex flex-1 flex-col justify-between px-4 py-10 sm:px-6">
      <div className="my-auto text-center">
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-brand-100 text-brand-700">
          <CheckCircle2 className="h-9 w-9" strokeWidth={2} aria-hidden="true" />
        </div>

        <h2 className="mt-5 text-xl font-bold tracking-tight text-gray-900">
          Site Visit Report Submitted
        </h2>
        <p className="mt-2 text-sm text-gray-600">
          Your site visit record and {confirmation.photo_count}{' '}
          {confirmation.photo_count === 1 ? 'photograph have' : 'photographs have'}{' '}
          been saved successfully.
        </p>

        <dl className="mt-6 space-y-3 rounded-2xl border border-gray-200 bg-gray-50/70 p-4 text-left text-sm">
          <div className="flex items-start justify-between gap-4">
            <dt className="font-medium text-gray-500">Reference ID</dt>
            <dd className="flex items-center gap-1.5 font-mono text-xs font-semibold text-gray-900">
              <span>{confirmation.id.slice(0, 8)}&hellip;{confirmation.id.slice(-4)}</span>
              <button
                type="button"
                onClick={handleCopyId}
                className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-gray-200 bg-white text-gray-600 hover:bg-gray-50"
                aria-label="Copy full reference ID"
              >
                {copiedId ? (
                  <Check className="h-3.5 w-3.5 text-brand-700" aria-hidden="true" />
                ) : (
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                )}
              </button>
            </dd>
          </div>
          <div className="flex items-start justify-between gap-4 border-t border-gray-200/70 pt-3">
            <dt className="font-medium text-gray-500">Date of Visit</dt>
            <dd className="font-semibold text-gray-900">
              {confirmation.visit_date}
            </dd>
          </div>
          <div className="flex items-start justify-between gap-4 border-t border-gray-200/70 pt-3">
            <dt className="font-medium text-gray-500">Lead Owner</dt>
            <dd className="text-right font-semibold text-gray-900">
              {confirmation.lead_owner}
            </dd>
          </div>
          <div className="flex items-start justify-between gap-4 border-t border-gray-200/70 pt-3">
            <dt className="font-medium text-gray-500">Location</dt>
            <dd className="max-w-[60%] text-right font-semibold text-gray-900 break-words">
              {confirmation.location}
            </dd>
          </div>
        </dl>
      </div>

      <div className="pt-8 pb-[env(safe-area-inset-bottom)]">
        <button
          type="button"
          onClick={onReset}
          className="inline-flex min-h-[52px] w-full items-center justify-center gap-2 rounded-xl bg-brand-700 px-5 py-3 text-base font-semibold text-white shadow-sm transition-colors hover:bg-brand-800 active:bg-brand-900"
        >
          <Plus className="h-5 w-5" aria-hidden="true" />
          Submit Another Report
        </button>
      </div>
    </div>
  );
}
