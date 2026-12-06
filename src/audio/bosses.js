// Boss sound effects and soundtrack mood: Maestro Kettleby's waltz,
// The Great Steepini's vaudeville cues, and Grind / Manager rematch audio.
// Warnings keep priority: musical feedback ducks to 1/3 gain briefly after
// any warning sound, while warnings themselves are never ducked.

const WARNINGS = new Set([
  'whistleWarn', 'sweepWarn', 'sawWarn', 'doves', 'cards', 'cremaShield', 'decoyOpen',
  'agenda', 'envelope', 'goldBarrage', 'spitWarn', 'circular',
]);
const QUIET = 0.35;

const hz = (midi) => 440 * 2 ** ((midi - 69) / 12);

/** Soundtrack mood during PHASE.BOSS (used by audio/music.js). */
export function bossMood(state) {
  const b = state.boss;
  const quiet = { section: 'reading', tempo: 70, tension: 0, golden: false, stormy: false, chocolate: true };
  if (!b) return quiet;
  if (b.stage === 'intro') return { section: 'grindIntro', tempo: b.id === 'kettle' ? 84 : 100, tension: 0, golden: false, stormy: false };
  if (b.stage !== 'fight') return quiet;
  // Maestro Kettleby conducts his own waltz, so the background band rests.
  if (b.id === 'kettle') return { section: 'silent', tempo: 76, tension: 0, golden: false, stormy: false };
  const fury = 1 - b.health / b.maxHealth;
  const guessing = b.trick?.stage === 'guess' ? 0.3 + 0.7 * Math.min(1, b.trick.time / b.trick.length) : 0;
  return { section: 'grind', tempo: 92 + 20 * fury, tension: fury * 0.6, pressure: guessing * 0.6, golden: state.goldenSpoon > 0, stormy: false };
}

export function createBossVoice() {
  let quiet = 0;
  const log = [];
  const note = (type, warning, ducked) => {
    log.push({ type, warning, ducked });
    if (log.length > 40) log.shift();
  };

  function play(beep, list, type, warning = false) {
    const ducked = !warning && quiet > 0;
    note(type, warning, ducked);
    for (const s of list) beep(ducked ? [s[0], s[1], s[2], s[3] / 3, s[4] ?? 0, s[5] ?? 0.6] : s);
  }

  const SOUND = {
    // ── Maestro Kettleby ──
    kettleBeat(e) {
      if (e.kind === 'countIn') return { warning: true, list: [[1568 + 220 * e.at, 0.05, 'square', 0.012, 0, 1]] };
      if (e.kind === 'burst' || e.kind === 'intro') return { list: [[e.at === 0 ? 98 : 196, 0.08, 'triangle', 0.012, 0, 0.9]] };
      return e.at === 0
        ? { list: [[e.bar % 2 ? 73.4 : 98, 0.22, 'triangle', 0.03, 0, 0.98]] }
        : { list: [[247, 0.09, 'triangle', 0.008, 0, 1], [294, 0.09, 'triangle', 0.007, 0.005, 1]] };
    },
    notePlayed(e) {
      const f = hz(e.pitch);
      const gain = e.sugar ? 0.012 : 0.018 + 0.004 * Math.min(3, e.damage);
      const list = [[f, 0.32, 'triangle', gain, 0, 1]];
      if (!e.sugar && e.chain >= 4) list.push([f * 1.5, 0.3, 'sine', gain * 0.5, 0.01, 1]);
      if (!e.sugar && e.chain >= 8) list.push([f * 2, 0.28, 'sine', gain * 0.4, 0.02, 1]);
      return { list };
    },
    noteMissed: () => ({ list: [[180, 0.1, 'square', 0.006, 0, 0.85]] }),
    chainBreak: (e) => (e.chain >= 4 ? { list: [[520, 0.22, 'sawtooth', 0.007, 0, 0.6]] } : null),
    baton: () => ({ list: [[2400, 0.02, 'square', 0.003, 0, 1]] }),
    whistleWarn: () => ({ warning: true, swell: [1800, 0.7, 'sine', 0.012, 0, 1.35] }),
    spoutOpen: () => ({ warning: true, list: [[900, 0.06, 'sine', 0.012, 0, 1.5]] }),
    corked: () => ({ list: [[420, 0.09, 'square', 0.02, 0, 0.5], [140, 0.32, 'sawtooth', 0.012, 0.08, 0.8]] }),
    whistleBurst: () => ({ list: [[2350, 0.55, 'sine', 0.02, 0, 1.06], [300, 0.5, 'sawtooth', 0.008, 0, 0.5]] }),
    sweepWarn: () => ({ warning: true, list: [[300, 0.35, 'sawtooth', 0.01, 0, 1.8]] }),
    accelerando: () => ({ list: [[784, 0.08, 'triangle', 0.012], [880, 0.08, 'triangle', 0.012, 0.08], [988, 0.12, 'triangle', 0.014, 0.16]] }),
    rallentando: () => ({ list: [[660, 0.5, 'sine', 0.012, 0, 0.6]] }),

    // ── The Great Steepini ──
    trickShow: () => ({ list: [[1568, 0.12, 'sine', 0.01], [2093, 0.16, 'sine', 0.01, 0.08]] }),
    cupSwap: (e) => ({ list: e.pairs.map((_, i) => [i ? 300 : 360, 0.05, 'triangle', 0.012, i * 0.03, 0.7]) }),
    feint: () => ({ list: [[260, 0.18, 'sine', 0.014, 0, 1.9]] }),
    trickGuess: () => ({ warning: true, list: [[1175, 0.18, 'sine', 0.014, 0, 1]] }),
    trickRight: () => ({ list: [[523, 0.1, 'square', 0.014], [659, 0.1, 'square', 0.014, 0.1], [784, 0.22, 'square', 0.016, 0.2, 1]] }),
    trickWrong: () => ({ list: [[1400, 0.45, 'sine', 0.014, 0, 0.35]] }),
    trickTimeout: () => ({ list: [[400, 0.4, 'sine', 0.012, 0, 0.5]] }),
    doves: () => ({ warning: true, list: [0, 0.07, 0.14].map((d) => [1900, 0.04, 'square', 0.006, d, 0.7]) }),
    dovePop: () => ({ list: [[1100, 0.08, 'sine', 0.008, 0, 1.4]] }),
    cards: () => ({ warning: true, list: [0, 0.03, 0.06, 0.09].map((d) => [2600, 0.025, 'square', 0.004, d, 0.8]) }),
    cardCrunch: () => ({ list: [[1800, 0.03, 'square', 0.005, 0, 0.6]] }),
    cardReturn: () => ({ list: [[500, 0.2, 'sine', 0.012, 0, 2.2]] }),
    peek: () => ({ list: [[2637, 0.18, 'sine', 0.014, 0, 1]] }),
    sawWarn: () => ({ warning: true, swell: [180, 0.9, 'sawtooth', 0.012, 0, 1.15] }),
    sawCut: () => ({ list: [[140, 0.45, 'sawtooth', 0.018, 0, 1.3]] }),
    bow: () => ({ list: [0, 0.06, 0.13, 0.19, 0.27].map((d, i) => [900 + 140 * (i % 3), 0.04, 'triangle', 0.006, d, 0.6]) }),
    tink: () => ({ list: [[3100, 0.04, 'sine', 0.005, 0, 0.9]] }),
    heckle: () => ({ list: [[740, 0.08, 'square', 0.008], [554, 0.12, 'square', 0.008, 0.09]] }),
    slowShuffle: () => ({ list: [[500, 0.5, 'sine', 0.01, 0, 0.7]] }),

    // ── The Daily Grind, rematches ──
    goldBarrage: () => ({ warning: true, list: [[2093, 0.08, 'sine', 0.01], [2637, 0.12, 'sine', 0.01, 0.06]] }),
    beanReturn: () => ({ list: [[400, 0.16, 'triangle', 0.016, 0, 2]] }),
    cough: () => ({ list: [[120, 0.14, 'sawtooth', 0.016, 0, 0.7], [100, 0.12, 'sawtooth', 0.012, 0.16, 0.7]] }),
    beanBounce: () => ({ list: [[330, 0.12, 'sine', 0.01, 0, 1.6]] }),
    cremaShield: () => ({ warning: true, swell: [220, 0.6, 'triangle', 0.014, 0, 1.4] }),
    shieldMelt: () => ({ list: [[440, 0.4, 'sine', 0.01, 0, 0.6]] }),
    decoyOpen: () => ({ warning: true, list: [[1660, 0.2, 'sine', 0.007, 0.03, 1.18]] }),
    decoyHit: () => ({ list: [[220, 0.25, 'square', 0.014, 0, 0.8]] }),
    spitWarn: () => ({ warning: true, swell: [2400, 0.7, 'sawtooth', 0.006, 0, 0.55] }),
    spit: () => ({ list: [[150, 0.18, 'square', 0.016, 0, 0.6]] }),

    // ── The Mycelium Manager, rematches ──
    envelope: () => ({ warning: true, list: [[1319, 0.1, 'sine', 0.012], [1760, 0.14, 'sine', 0.012, 0.09]] }),
    envelopeReturn: () => ({ list: [[600, 0.18, 'sine', 0.012, 0, 2]] }),
    backfire: (e) => ({
      list: [
        [90, 0.3, 'sawtooth', 0.02, 0, 0.6],
        ...(e.cancelled ? [[880, 0.12, 'triangle', 0.012, 0.2], [660, 0.2, 'triangle', 0.012, 0.3]] : []),
      ],
    }),
    departmentCollapse: (e) => ({ list: e.lanes.map((_, i) => [700 - 60 * i, 0.07, 'triangle', 0.012, i * 0.06, 0.8]) }),
    agenda: () => ({ warning: true, list: [[988, 0.1, 'sine', 0.01], [1319, 0.1, 'sine', 0.01, 0.12]] }),
    circular: () => ({ warning: true, list: [0, 0.07, 0.14].map((d, i) => [1175 + 90 * i, 0.05, 'triangle', 0.009, d]) }),
    officeOpen: () => ({ list: [[160, 0.08, 'square', 0.016, 0, 0.6]] }),
    officeClosed: () => ({ list: [[200, 0.06, 'square', 0.012, 0, 1.4]] }),

    // ── Comings and goings ──
    bossStart: (e) => ({
      list: e.id === 'kettle'
        ? [[440, 0.9, 'triangle', 0.012, 0, 1], [442, 0.9, 'sawtooth', 0.004, 0.1, 1], [659, 0.6, 'triangle', 0.008, 0.6, 1]]
        : [0, 0.05, 0.1, 0.15, 0.2, 0.25, 0.3, 0.35].map((d) => [180, 0.05, 'square', 0.006, d, 0.5])
          .concat([[523, 0.12, 'square', 0.014, 0.5], [784, 0.3, 'square', 0.016, 0.62, 1]]),
    }),
    bossFight: (e) => ({ list: e.id === 'kettle' ? [[3000, 0.03, 'square', 0.008], [3000, 0.03, 'square', 0.008, 0.12]] : [[1568, 0.1, 'sine', 0.012]] }),
    bossDefeat: (e) => ({
      list: e.id === 'kettle'
        ? [[392, 0.25, 'triangle', 0.02], [494, 0.25, 'triangle', 0.02, 0.2], [587, 0.25, 'triangle', 0.02, 0.4], [784, 0.7, 'triangle', 0.024, 0.6, 1]]
        : [[784, 0.1, 'square', 0.014], [659, 0.1, 'square', 0.014, 0.1], [523, 0.1, 'square', 0.014, 0.2], [1047, 0.5, 'sine', 0.016, 0.35, 1]],
    }),
    bossEscape: (e) => ({ list: e.id === 'kettle' ? [[1800, 0.8, 'sine', 0.012, 0, 0.3]] : [[900, 0.5, 'sine', 0.012, 0, 2.4]] }),
  };

  return {
    /** Play the sound for a boss event. Returns true if handled. */
    handle(event, { beep, swell, enabled: on }) {
      const make = SOUND[event.type];
      if (!make) return false;
      if (on === false) return true;
      try {
        const sound = make(event);
        if (!sound) return true;
        if (sound.warning) quiet = QUIET;
        if (sound.swell) {
          note(event.type, !!sound.warning, false);
          swell(sound.swell);
        }
        if (sound.list) play(beep, sound.list, event.type, !!sound.warning);
      } catch {
        // Audio is optional.
      }
      return true;
    },
    update(dt) {
      quiet = Math.max(0, quiet - dt);
    },
    cancel() {
      quiet = 0;
    },
    snapshot: () => ({ quiet, recent: log.slice(-12) }),
  };
}

export { WARNINGS as BOSS_WARNINGS };
