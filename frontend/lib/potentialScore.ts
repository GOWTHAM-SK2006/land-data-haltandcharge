export interface PotentialScoreCategory {
  label:
    | 'High Potential'
    | 'Medium Potential'
    | 'Low Potential'
    | 'Very Low Potential';
  badgeClassName: string;
}

export function getPotentialScoreCategory(
  rawScore: number
): PotentialScoreCategory {
  const score = Math.min(100, Math.max(0, Math.round(rawScore)));

  if (score >= 80) {
    return {
      label: 'High Potential',
      badgeClassName: 'border-brand-200 bg-brand-50 text-brand-800',
    };
  }

  if (score >= 50) {
    return {
      label: 'Medium Potential',
      badgeClassName: 'border-amber-200 bg-amber-50 text-amber-800',
    };
  }

  if (score >= 25) {
    return {
      label: 'Low Potential',
      badgeClassName: 'border-orange-200 bg-orange-50 text-orange-800',
    };
  }

  return {
    label: 'Very Low Potential',
    badgeClassName: 'border-red-200 bg-red-50 text-red-700',
  };
}
