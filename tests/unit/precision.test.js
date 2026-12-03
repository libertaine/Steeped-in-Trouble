import { expect, it, vi } from 'vitest';
import { createAudio } from '../../src/audio/audio.js';
import { caromNote, createPrecisionVoice, precisionChord } from '../../src/audio/precision.js';
import { isPrecisionArrival, precisionTier, tierProgress } from '../../src/gameplay/precision.js';

function audioFixture() {
  const tones = [];
  const param = () => ({ setValueAtTime: vi.fn(), linearRampToValueAtTime: vi.fn(),
    exponentialRampToValueAtTime: vi.fn() });
  const node = () => ({ connect: vi.fn(), disconnect: vi.fn() });
  const ctx = {
    currentTime: 0, state: 'running',
    createOscillator() {
      const osc = { ...node(), start: vi.fn(), stop: vi.fn(), frequency: param() };
      tones.push(osc);
      return osc;
    },
    createGain: () => ({ ...node(), gain: param() }),
  };
  const voice = createPrecisionVoice(() => ctx, node);
  const play = (streak) => voice.handle({ type: 'precisionHit', streak, arrival: isPrecisionArrival(streak) });
  return { ctx, voice, play, tones };
}

it('starts H1 on hit two, keeps the harmony in D minor and brings in a four-note Cadence', () => {
  expect(precisionChord(1)).toEqual([]);
  expect([2, 3, 4, 5].map(precisionChord)).toEqual([[523.25], [659.25], [783.99], [880]]);
  expect(precisionChord(6)).toEqual([523.25, 659.25]);
  expect(precisionChord(11)).toEqual([523.25, 659.25, 783.99]);
  expect(precisionChord(16)).toEqual([523.25, 659.25, 783.99, 1046.50]);
  expect(precisionChord(20)).toEqual(precisionChord(16));
  const dMinor = [523.25, 587.33, 659.25, 698.46, 783.99, 880, 1046.50, 1174.66];
  for (let streak = 2; streak < 90; streak++) {
    expect(precisionChord(streak).every((hz) => dMinor.includes(hz))).toBe(true);
  }
});

it('keeps the accepted tier thresholds, progress and recurring arrivals', () => {
  expect([0, 1, 5, 6, 10, 11, 15, 16].map(precisionTier)).toEqual([0, 1, 1, 2, 2, 3, 3, 4]);
  expect([0, 1, 5, 6, 9, 10, 11, 15, 16].map((n) => tierProgress(n)))
    .toEqual([0, 0.2, 1, 0.2, 0.8, 1, 0.2, 1, 1]);
  expect(Array.from({ length: 25 }, (_, n) => n).filter(isPrecisionArrival)).toEqual([6, 11, 16, 20, 24]);
});

it('answers with one tuned rebound 50 ms after a carom, without the secondary hit pop', () => {
  const { ctx, tones } = audioFixture();
  expect([0, 1, 2, 6, 11, 16].map(caromNote)).toEqual([880, 880, 659.25, 698.46, 880, 1174.66]);
  const audio = createAudio({ win: { AudioContext: class { constructor() { return ctx; } } } });
  audio.setEnabled(true);
  audio.handle({ type: 'saucerCarom', streak: 6 });
  audio.handle({ type: 'kill', by: 'carom' });
  expect(tones).toHaveLength(1);
  expect(tones[0].type).toBe('triangle');
  expect(tones[0].frequency.setValueAtTime).toHaveBeenCalledWith(698.46, 0.05);
  expect(tones[0].stop).toHaveBeenCalledWith(0.19);
});

it('rate limits ordinary notes and delays an arrival with the accepted aggregate gain and tail', () => {
  const { play, tones, ctx } = audioFixture();
  const gains = [];
  const createGain = ctx.createGain;
  ctx.createGain = () => { const gain = createGain(); gains.push(gain); return gain; };
  play(1);
  expect(tones).toHaveLength(0);
  play(15);
  ctx.currentTime = 0.05;
  play(15);
  expect(tones).toHaveLength(3);
  play(16);
  const arrival = tones.slice(3);
  expect(arrival).toHaveLength(4);
  expect(arrival.map((tone) => tone.start.mock.calls[0][0])).toEqual(Array(4).fill(0.195));
  expect(arrival.map((tone) => tone.stop.mock.calls[0][0])).toEqual(Array(4).fill(0.395));
  for (const chord of [gains.slice(0, 3), gains.slice(3)]) {
    expect(chord.reduce((sum, voice) => sum + voice.gain.linearRampToValueAtTime.mock.calls[0][0], 0)).toBeCloseTo(0.018);
  }
});

it('cuts a pending Cadence and drops arrivals in the 0.25 s warning window', () => {
  const { ctx, voice, play, tones } = audioFixture();
  play(15);
  ctx.currentTime = 0.05;
  play(16);
  expect(tones).toHaveLength(7);
  ctx.currentTime = 0.1;
  voice.handle({ type: 'puffWarn' });
  expect(tones.slice(3).every((t) => t.stop.mock.calls.length === 2 && t.disconnect.mock.calls.length === 1)).toBe(true);
  ctx.currentTime = 0.349;
  play(20);
  expect(tones).toHaveLength(7);
  ctx.currentTime = 0.35;
  play(24);
  expect(tones).toHaveLength(11);
});

it.each(['paused', 'reading', 'roundStart', 'rewindReverse', 'mute', 'hidden', 'dispose'])(
  'disconnects queued and sounding precision notes on %s', (reason) => {
    const { ctx, tones } = audioFixture();
    const doc = Object.assign(new EventTarget(), { visibilityState: 'visible' });
    const audio = createAudio({ enabled: true, win: { document: doc, AudioContext: class { constructor() { return ctx; } } } });
    const cadence = { type: 'precisionHit', streak: 16, arrival: true };
    audio.handle(cadence);
    expect(tones).toHaveLength(0);
    audio.unlock();
    audio.handle(cadence);
    const notes = tones.slice();
    expect(notes).toHaveLength(4);
    if (reason === 'mute') audio.setEnabled(false);
    else if (reason === 'hidden') {
      doc.visibilityState = 'hidden';
      doc.dispatchEvent(new Event('visibilitychange'));
      audio.handle(cadence);
      expect(tones).toHaveLength(4);
    } else if (reason === 'dispose') audio.dispose();
    else audio.handle({ type: reason });
    expect(notes.every((t) => t.disconnect.mock.calls.length === 1)).toBe(true);
    audio.dispose();
  },
);
