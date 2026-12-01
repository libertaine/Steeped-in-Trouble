import { expect, it } from 'vitest';
import { angularError, ORIENTATION_TOLERANCE } from '../browser/angles.js';
import { TAU } from '../../src/gameplay/arena.js';

it('accepts the two representations sampled at the start of Cup 1', () => {
  expect(angularError(3 * Math.PI / 2, -Math.PI / 2)).toBeLessThan(ORIENTATION_TOLERANCE);
});

it('accepts equivalent negative angles one turn apart', () => {
  expect(angularError(-0.4 - TAU, -0.4)).toBeLessThan(ORIENTATION_TOLERANCE);
});

it('measures the small displacement across the normalization boundary', () => {
  expect(angularError(0, TAU)).toBeLessThan(ORIENTATION_TOLERANCE);
  expect(angularError(0.01, TAU - 0.01)).toBeCloseTo(0.02, 12);
});

it('rejects a change in orientation even after wrapping', () => {
  expect(angularError(TAU + 0.001, 0)).toBeGreaterThan(ORIENTATION_TOLERANCE);
});

it.each([NaN, Infinity, -Infinity, null, undefined, '0'])('rejects invalid angle %s', (invalid) => {
  expect(angularError(invalid, 0)).toBeNaN();
  expect(angularError(0, invalid)).toBeNaN();
});
