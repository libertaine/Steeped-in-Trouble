import { describe, expect, it } from 'vitest';
import { createLocalProgress, MODE_RECORDS_KEY, POT_KEY } from '../../src/storage/localProgress.js';
import { checkpointAfter } from '../support/checkpoints.js';

export function fakeStorage(initial = {}) {
  const entries = new Map(Object.entries(initial));
  return { entries, getItem: (k) => entries.get(k) ?? null,
    setItem: (k, v) => entries.set(k, v), removeItem: (k) => entries.delete(k) };
}
const RECORDS_KEY = 'steeped-in-trouble:arcade-records';
const legacyRecords = '{"schemaVersion":1,"games":{"teaRun":{"plays":3,"bestScore":75}}}';

describe('independent pot storage', () => {
  it('saves a checkpoint and clears only that key, retaining records and unrelated settings', () => {
    const storage = fakeStorage({ unrelated: 'keep me', [RECORDS_KEY]: legacyRecords }), p = createLocalProgress(storage);
    p.recordPot({ round: 4, score: 250, mode: 'chill' }, { finished: true });
    const modeRecord = storage.getItem(MODE_RECORDS_KEY);
    const checkpoint = checkpointAfter(1).checkpoint;
    expect(p.saveCheckpoint(checkpoint)).toBe(true);
    const reload = createLocalProgress(storage);
    expect(reload.pot).toEqual(checkpoint);
    expect(storage.getItem(MODE_RECORDS_KEY)).toBe(modeRecord);
    expect(reload.clearPot()).toBe(true);
    expect(storage.getItem(POT_KEY)).toBeNull(); expect(reload.pot).toBeNull();
    expect(storage.getItem(RECORDS_KEY)).toBe(legacyRecords); expect(storage.getItem('unrelated')).toBe('keep me');
  });
  it('rejects bad saves without affecting the arcade book', () => {
    const storage = fakeStorage({ [RECORDS_KEY]: legacyRecords });
    storage.setItem(POT_KEY, '{"schemaVersion":0}');
    const reload = createLocalProgress(storage);
    expect(reload.pot).toBeNull(); expect(reload.status.pot).toContain('could not be resumed');
    expect(storage.getItem(RECORDS_KEY)).toBe(legacyRecords); expect(reload.saveCheckpoint({})).toBe(false);
  });
  it('reports failed writes and deletion, retaining the last usable checkpoint', () => {
    const storage = fakeStorage(), p = createLocalProgress(storage), checkpoint = checkpointAfter(1).checkpoint;
    p.saveCheckpoint(checkpoint);
    storage.setItem = storage.removeItem = () => { throw new Error('quota'); };
    expect(p.saveCheckpoint(checkpointAfter(2).checkpoint)).toBe(false);
    expect(p.clearPot()).toBe(false); expect(p.pot).toEqual(checkpoint);
    expect(p.status.pot).toContain('cannot be saved');
  });
});
