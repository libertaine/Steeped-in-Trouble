const HZ = {
  C5: 523.25, D5: 587.33, E5: 659.25, F5: 698.46, G5: 783.99, A5: 880, C6: 1046.50, D6: 1174.66,
};
const SCALE = Object.values(HZ);
const ARRIVAL = [HZ.C5, HZ.E5, HZ.G5, HZ.C6];
const H1 = [
  [], [], [HZ.C5], [HZ.E5], [HZ.G5], [HZ.A5],
  [HZ.C5, HZ.E5], [HZ.E5, HZ.G5], [HZ.F5, HZ.A5], [HZ.G5, HZ.C6], [HZ.A5, HZ.C6],
  [HZ.C5, HZ.E5, HZ.G5], [HZ.C5, HZ.F5, HZ.A5], [HZ.D5, HZ.G5, HZ.A5],
  [HZ.E5, HZ.G5, HZ.C6], [HZ.E5, HZ.A5, HZ.C6],
];
const CADENCE = [ARRIVAL, H1[12], H1[13], H1[14]];

export function precisionChord(streak) {
  return streak < 16 ? H1[streak] : CADENCE[(streak - 16) % 4];
}

export function caromNote(streak) {
  if (streak < 2) return HZ.A5;
  const top = Math.max(...precisionChord(streak));
  // Keep the rebound at least as high as E5, clear of the direct hit's 560 Hz pop.
  return SCALE[Math.min(SCALE.length - 1, Math.max(2, SCALE.indexOf(top) + 1))];
}

const WARNINGS = new Set(['escape', 'gameover', 'scald', 'barrage', 'pressureBuild', 'meetingCall',
  'rewindReverse', 'rewindForward', 'strangeStart', 'darterTelegraph', 'wanderTelegraph', 'currentFlow']);
export const interruptsPrecision = (type) => WARNINGS.has(type) || /Warn$/.test(type);

const GAIN = 0.018;
const SPACING = 0.16;
const QUIET_AFTER_WARNING = 0.25;

export function createPrecisionVoice(audioContext, output) {
  const playing = new Set();
  let next = 0, quietUntil = 0;

  function release(voice) {
    playing.delete(voice);
    voice.osc.disconnect();
    voice.gain.disconnect();
  }

  function cancel() {
    for (const voice of playing) {
      voice.osc.stop();
      release(voice);
    }
  }

  function tone(ctx, hz, start, peak, hold, end, shape) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const voice = { osc, gain };
    osc.type = shape;
    osc.frequency.setValueAtTime(hz, start);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.linearRampToValueAtTime(peak, start + 0.005);
    gain.gain.setValueAtTime(peak, start + hold);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + end);
    osc.connect(gain);
    gain.connect(output());
    osc.onended = () => { if (playing.has(voice)) release(voice); };
    osc.start(start);
    playing.add(voice);
    osc.stop(start + end);
  }

  function chord(event) {
    const hz = precisionChord(event.streak);
    if (!hz.length) return;
    const ctx = audioContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    if (now < quietUntil || (now < next && !event.arrival)) return;
    cancel();
    // Arrivals wait for the next slot. Warnings drop arrivals in their quiet window.
    const slot = event.arrival ? Math.max(now, next) : now;
    next = slot + SPACING;
    for (const f of hz) tone(ctx, f, slot + 0.035, GAIN / hz.length,
      event.arrival ? 0.05 : 0.03, event.arrival ? 0.2 : 0.12, 'sine');
  }

  function handle(event) {
    if (event.type === 'paused' || event.type === 'reading' || event.type === 'roundStart') cancel();
    if (interruptsPrecision(event.type)) {
      cancel();
      const ctx = audioContext();
      if (ctx) quietUntil = Math.max(quietUntil, ctx.currentTime + QUIET_AFTER_WARNING);
    }
    if (event.type === 'precisionHit') chord(event);
    if (event.type === 'saucerCarom') {
      const ctx = audioContext();
      if (ctx) tone(ctx, caromNote(event.streak), ctx.currentTime + 0.05, 0.016, 0.02, 0.14, 'triangle');
    }
  }

  return { cancel, handle };
}
