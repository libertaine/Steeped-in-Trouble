import { angleDifference } from '../../src/gameplay/arena.js';

export const ORIENTATION_TOLERANCE = 1e-9;

export function angularError(actual, expected) {
  if (!Number.isFinite(actual) || !Number.isFinite(expected)) return NaN;
  return Math.abs(angleDifference(actual, expected));
}
