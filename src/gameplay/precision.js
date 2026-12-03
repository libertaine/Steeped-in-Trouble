export const PRECISION_BADGE_START = 2;
export const PRECISION_PULSE = 0.34;
export const PRECISION_FADE = 0.5;

export const TIER_NAMES = ['Precision', 'Single', 'Duet', 'Trio', 'Cadence'];
const TIER_STARTS = [0, 1, 6, 11, 16];

export const precisionTier = (streak) => streak >= 16 ? 4 : streak >= 11 ? 3 : streak >= 6 ? 2 : streak > 0 ? 1 : 0;

export function tierProgress(streak, tier = precisionTier(streak)) {
  if (tier === 4) return 1;
  const start = TIER_STARTS[tier];
  return tier ? (streak - start + 1) / (TIER_STARTS[tier + 1] - start) : 0;
}

export function isPrecisionArrival(streak) {
  return streak === 6 || streak === 11 || (streak >= 16 && (streak - 16) % 4 === 0);
}
