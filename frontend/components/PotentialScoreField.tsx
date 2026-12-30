'use client';

import { AlertCircle } from 'lucide-react';
import { getPotentialScoreCategory } from '@/lib/potentialScore';

interface PotentialScoreFieldProps {
  value: number;
  error?: string;
  disabled?: boolean;
  onChange: (nextScore: number) => void;
}

export function PotentialScoreField({
  value,
  error,
  disabled = false,
  onChange,
}: PotentialScoreFieldProps) {
  const score = Math.min(100, Math.max(0, Math.round(value)));
  const category = getPotentialScoreCategory(score);

  return (
    <div className="space-y-2.5" id="field-site_potential_score">
      <label htmlFor="site_potential_score" className="field-label">
        11. Site Potential Score (%)
      </label>

      <div className="rounded-2xl border border-gray-200 bg-white p-4 shadow-field space-y-3">
        <div className="flex items-center justify-between gap-2">
          <span
            className="text-3xl font-bold tracking-tight text-gray-900 tabular-nums leading-none"
            aria-live="polite"
          >
            {score}%
          </span>
          <span
            className={`inline-flex shrink-0 items-center rounded-full border px-3 py-1 text-xs font-semibold transition-colors duration-200 ${category.badgeClassName}`}
          >
            {category.label}
          </span>
        </div>

        <div className="flex min-h-[40px] items-center">
          <input
            id="site_potential_score"
            name="site_potential_score"
            type="range"
            min={0}
            max={100}
            step={1}
            value={score}
            disabled={disabled}
            onChange={(e) => onChange(Number.parseInt(e.target.value, 10))}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={score}
            aria-valuetext={`${score} percent, ${category.label}`}
            style={{
              background: `linear-gradient(to right, #15803d 0%, #15803d ${score}%, #e5e7eb ${score}%, #e5e7eb 100%)`,
            }}
            className="potential-slider w-full"
          />
        </div>

        <div className="flex items-center justify-between text-[11px] font-medium text-gray-400 tabular-nums">
          <span>0%</span>
          <span>50%</span>
          <span>100%</span>
        </div>
      </div>

      {error && (
        <p
          id="site_potential_score-error"
          role="alert"
          className="flex items-start gap-1.5 text-xs font-medium text-red-700"
        >
          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </p>
      )}
    </div>
  );
}
