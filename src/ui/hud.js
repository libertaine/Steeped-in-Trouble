// DOM heads-up display: status pills, the side panels, the spoon upgrade
// offer shown during some readings, and the Tea Shortage's three answers.
//
// update() runs every frame but only writes text that actually changed. It
// also marks the page with what is going on (body[data-mode]: 'cup',
// 'shortage', or 'day'), so the stylesheet can show the right touch controls.

import { CONFIG } from '../config.js';
import { DAY_CAPTIONS, cupOfDay, dayOf, maxHeatFor } from '../gameplay/days.js';
import { readingReadyAt, restockOpen } from '../core/game.js';
import { PHASE } from '../core/state.js';
import { havocInProgress } from '../gameplay/chocolate.js';
import { FORTUNES } from '../gameplay/fortunes.js';
import { readingMemory } from '../gameplay/memory.js';
import { SECRETS } from '../gameplay/secrets.js';
import { grindInProgress } from '../gameplay/grind.js';
import { managerInProgress } from '../gameplay/mycelium.js';
import { LADDERS, RUNG_LABELS, bossInProgress } from '../gameplay/bosses.js';
import { multiplier } from '../gameplay/kettle.js';
import { canBuyTea } from '../gameplay/shortage.js';
import { TEAS } from '../gameplay/teas.js';
import { UPGRADES, strainerCapacity } from '../gameplay/upgrades.js';
import { TRAY } from '../gameplay/teaTray.js';
import { cupCondition } from '../gameplay/porcelain.js';
import { milkCapacity, modeConfig, sugarCapacity } from '../gameplay/weapons.js';
import { createResources } from './resources.js';
import { buttonLabel, flameHint, inputSource } from './inputPrompts.js';

const COPY = {
  status: {
    [PHASE.READY]: 'READY TO BREW',
    [PHASE.PLAYING]: 'DEFEND THE RIM',
    [PHASE.PAUSED]: 'PAUSED',
    [PHASE.READING]: 'READING THE LEAVES',
    [PHASE.DAY]: 'TOMORROW IS YOURS',
    [PHASE.CHOCOLATE]: 'HOT CHOCOLATE HAVOC',
    [PHASE.GRIND]: 'THE DAILY GRIND',
    [PHASE.MANAGER]: 'THE MYCELIUM MANAGER',
    [PHASE.BOSS]: 'A NEW ACT',
    [PHASE.SHORTAGE]: 'THE TEA SHORTAGE',
    [PHASE.GAME_OVER]: 'THE CUP RUNNETH OVER',
  },
  title: {
    [PHASE.READY]: () => 'The kettle waits',
    [PHASE.PLAYING]: (s) => `Cup ${s.round}: ${TEAS[s.tea].title}`,
    [PHASE.PAUSED]: () => 'A moment to steep',
    [PHASE.READING]: () => 'The leaves have spoken',
    [PHASE.DAY]: () => 'Another day, another brew',
    [PHASE.CHOCOLATE]: () => HAVOC.title.play,
    [PHASE.GRIND]: () => GRIND.title.fight,
    [PHASE.MANAGER]: () => MANAGER.title.fight,
    [PHASE.BOSS]: (s) => (s.boss ? BOSS_WORDS[s.boss.id].title.fight : 'A new act'),
    [PHASE.SHORTAGE]: () => 'The tea tin is empty!',
    [PHASE.GAME_OVER]: () => 'The last drop',
  },
  button: {
    [PHASE.READY]: 'Brew the first cup →',
    [PHASE.PLAYING]: 'Pause / resume (P)',
    [PHASE.PAUSED]: 'Resume cup →',
    [PHASE.READING]: 'Brew the next cup →',
    [PHASE.DAY]: 'Choose tomorrow (1 / 2)',
    [PHASE.CHOCOLATE]: 'Pause / resume (P)',
    [PHASE.GRIND]: 'Pause / resume (P)',
    [PHASE.MANAGER]: 'Pause / resume (P)',
    [PHASE.BOSS]: 'Pause / resume (P)',
    [PHASE.SHORTAGE]: 'Buy or skip (1 / 3)',
    [PHASE.GAME_OVER]: 'Start a fresh pot →',
  },
  tip: {
    [PHASE.READY]: 'Defend the rim. Your defeated leaves are the seeds of the next fortune.',
    [PHASE.DAY]: 'Days control difficulty. Chapters control content. Either choice keeps your progress and next fortune.',
    [PHASE.PLAYING]: 'Keep tea leaves from escaping the rim. Every defeated leaf joins your final reading.',
    [PHASE.PAUSED]: 'The kettle is on hold.',
    [PHASE.CHOCOLATE]: '',
    [PHASE.GRIND]: '',
    [PHASE.MANAGER]: '',
    [PHASE.BOSS]: '',
    [PHASE.SHORTAGE]: `Buy a tin with Tea Cash or carry on without. A restock means ${CONFIG.shortage.restockSugar} extra sugar burst next cup; skipping costs nothing. Your cups, spoon, and next fortune wait for you either way.`,
    [PHASE.READING]: 'The pattern was made by the leaves you defeated, though the leaves have opinions of their own. The omen applies to the next cup.',
    [PHASE.GAME_OVER]: 'Three spills end the pot. Brew again to rewrite the future.',
  },
};

const HAVOC = {
  status: { intro: () => 'THE CHOCOLATE PROPHECY', play: (c) => `HOT CHOCOLATE HAVOC · ${Math.ceil(c.left)}s`, outro: () => 'BACK TO TEA' },
  title: { intro: 'Something is brewing…', play: 'Bonus: Hot Chocolate Havoc', outro: 'A sweeter interlude' },
  button: { intro: 'Skip to the marshmallows →', play: 'Pause / resume (P)', outro: 'Back to the tea →' },
  tip: {
    intro: 'This is not tea.',
    play: 'Toast, don’t torch: give each marshmallow a few well-spaced flames. Heat one too fast and it catches fire. Perfect ones pop out by themselves; the rest are scooped up at the rim. Nothing here costs a cup.',
    outro: 'Your spoon, your cups, and the next fortune are exactly as you left them.',
  },
};

// The Daily Grind, stage by stage. The outro depends on how it went.
const GRIND = {
  status: {
    intro: () => 'SOMEONE ORDERED TROUBLE',
    fight: (g) => `THE DAILY GRIND · ${Math.ceil(g.left)}s`,
    outro: (g) => (g.result === 'victory' ? 'ORDER UP' : 'THE MACHINE ESCAPES'),
  },
  title: { intro: 'Something is percolating…', fight: 'Boss: The Daily Grind', outro: 'Back to the tea' },
  button: { intro: 'Skip the entrance →', fight: 'Pause / resume (P)', outro: 'Back to the tea →' },
  tip: {
    intro: 'A double shot of trouble.',
    fight: 'Steam the safety valve while it’s open. Dodge the glowing lanes before the pressure blows, and shoot or sidestep the beans. Milk washes beans back and makes the machine sputter; sugar hits the valve hard. Three scalds and it gets away, but it can’t cost you a cup.',
    outro: 'Your cups, your spoon, and the next fortune are exactly as you left them.',
  },
  // Until it is first beaten, the machine stands between the pot and its next chapter.
  milestone: {
    victory: 'The next brew awaits: new teas are on the shelf, and the leaves are a little livelier. Your spoon comes too.',
    escaped: `It will be back after ${CONFIG.grind.retryAfter} more cups. Until then the tea stays as you know it, and your cups, spoon, and fortune are safe.`,
  },
};

// The Mycelium Manager, stage by stage, likewise.
const MANAGER = {
  status: {
    intro: () => 'A MEETING HAS BEEN SCHEDULED',
    fight: (m) => `THE MYCELIUM MANAGER · ${Math.ceil(m.left)}s`,
    outro: (m) => (m.result === 'victory' ? 'MEETING ADJOURNED' : 'TAKEN OFFLINE'),
  },
  title: { intro: 'Quick sync?', fight: 'Boss: The Mycelium Manager', outro: 'Back to the tea' },
  button: { intro: 'Skip the entrance →', fight: 'Pause / resume (P)', outro: 'Back to the tea →' },
  tip: {
    intro: 'Middle management has arrived.',
    fight: 'Pop the memos: their spores are the only thing that hurts it. Steam root tips to cut them back (sugar clears seven lanes; milk stops them growing). At an all-hands meeting, leave the invited lanes or cut their roots. Three scalds and it gets away, but it can’t cost you a cup.',
    outro: 'Your cups, your spoon, and the next fortune are exactly as you left them.',
  },
  milestone: {
    victory: 'The cup has gone fungal: Chapter 3 begins with a cup of Mushroom Tea, and the leaves are livelier still. Your spoon comes too.',
    escaped: `It will be back after ${CONFIG.manager.retryAfter} more cups. Until then the tea stays as you know it, and your cups, spoon, and fortune are safe.`,
  },
};

const BOSS_WORDS = {
  kettle: {
    status: {
      intro: () => 'THE ORCHESTRA IS TUNING',
      fight: (b) => `MAESTRO KETTLEBY · ${Math.ceil(b.left)}s`,
      outro: (b) => (b.result === 'victory' ? 'STANDING OVATION' : 'EXIT, STAGE LEFT'),
    },
    title: { intro: 'Places, everyone…', fight: 'Boss: Maestro Kettleby', outro: 'Back to the tea' },
    tip: {
      intro: 'A copper kettle in tails has taken the podium.',
      fight: 'Steam each glowing note as its beat lands: four in a row double the damage, eight treble it, and any shot that plays nothing halves the run. Follow the notes out of the whistle wedge; from the rematch, steam the open spout to cork it. Milk slows the waltz; sugar plays every note it crosses.',
      outro: 'Your cups, your spoon, and the next fortune are exactly as you left them.',
    },
    meter: 'Maestro’s composure',
    tea: 'A waltz in a teacup',
  },
  magician: {
    status: {
      intro: () => 'LADIES AND GENTLEMEN…',
      fight: (b) => `THE GREAT STEEPINI · ${Math.ceil(b.left)}s`,
      outro: (b) => (b.result === 'victory' ? 'THE TRICK IS ON HIM' : 'AND NOW HE VANISHES'),
    },
    title: { intro: 'Nothing up his sleeve…', fight: 'Boss: The Great Steepini', outro: 'Back to the tea' },
    tip: {
      intro: 'A teapot in a top hat, and Gerald, the sugar cube in a cape.',
      fight: 'Watch which cup Gerald is under. When Steepini says “Choose!”, your first Steam dart to reach a cup is your guess: the right cup hurts him and leaves him bowing, open to Steam. A wrong cup lets doves out. From the rematch, steam the gold-backed card to send it back and make Gerald peek. Milk slows the shuffle; sugar lifts every cup it reaches.',
      outro: 'Your cups, your spoon, and the next fortune are exactly as you left them.',
    },
    meter: 'Steepini’s mystique',
    tea: 'Now you see it…',
  },
};
const BOSS_BUTTON = { intro: 'Skip the entrance →', fight: 'Pause / resume (P)', outro: 'Back to the tea →' };
const rungLine = (boss, rung, debut) => `${debut ? 'First meeting' : RUNG_LABELS[rung]} · ${LADDERS[boss][rung].name}`;

const pad = (n, width) => String(n).padStart(width, '0');
const pips = (level, max) => '●'.repeat(level) + '○'.repeat(max - level);

/** The status pill: the phase, or during play the Golden Spoon or a recovering cup. */
function statusText(state) {
  if (state.phase === PHASE.CHOCOLATE) return HAVOC.status[state.chocolate.stage](state.chocolate);
  if (state.phase === PHASE.GRIND) return GRIND.status[state.grind.stage](state.grind);
  if (state.phase === PHASE.MANAGER) return MANAGER.status[state.manager.stage](state.manager);
  if (state.phase === PHASE.BOSS && state.boss) return BOSS_WORDS[state.boss.id].status[state.boss.stage](state.boss);
  if (state.phase === PHASE.PLAYING) {
    if (state.goldenSpoon > 0) return `✦ GOLDEN SPOON ${Math.ceil(state.goldenSpoon)}s`;
    if (state.graceTime > 0) return 'THE CUP RECOVERS';
    if (state.goldenLeaf) return `✦ GOLDEN LEAF · STEAM IT TO MEND ${Math.ceil(state.goldenLeaf.time)}s`;
  }
  return COPY.status[state.phase];
}

/** The spoon's upgrades in a compact line, e.g. "✦ Polished ●○○ · ◎ Strainer ●●". */
export function spoonKitText(state) {
  const parts = Object.values(UPGRADES)
    .filter((u) => state.spoon[u.id] > 0)
    .map((u) => `${u.icon} ${u.short} ${pips(state.spoon[u.id], u.max)}`);
  if (state.goldenSpoon > 0) parts.push('✶ golden, for now');
  return parts.length ? parts.join(' · ') : 'An ordinary silver spoon.';
}

const OFFER_NOTES = Object.freeze({ cupboard: 'The cupboard offers assistance.', tray: 'The Tea Tray comes round.' });

/**
 * The upgrade cards to show, or null while no offer is open. Each shows the
 * level the upgrade would reach; a Tea Tray treat shows only its name.
 */
export function offerCards(state) {
  if (state.phase !== PHASE.READING || !state.offer || state.readingTime < readingReadyAt(state)) return null;
  return state.offer.map((id) => {
    if (Object.hasOwn(TRAY, id)) return { id, title: TRAY[id].name, info: TRAY[id].info, tray: true };
    const u = UPGRADES[id];
    return { id, title: `${u.name} ${pips(state.spoon[id] + 1, u.max)}`, info: u.info };
  });
}

/** A live detail for the omen pill, for fortunes with something to count down. */
function omenStatus(state) {
  const { modifiers } = state;
  if (modifiers.sugarRegenInterval && state.sugarLeft < sugarCapacity(state)) {
    return `next lump ${Math.ceil(state.sugarRegenTimer)}s`;
  }
  if (modifiers.goldenCube) {
    if (state.golden) return `GOLD! ${Math.ceil(state.golden.time)}s`;
    if (state.goldenTimer === null) return 'spent';
  }
  return 'this cup';
}

/** The small in-play indicator of the fortune shaping this round. */
function omenText(state, fortune) {
  if (!fortune || havocInProgress(state) || grindInProgress(state) || managerInProgress(state) || bossInProgress(state)) return '';
  if (state.phase !== PHASE.PLAYING && state.phase !== PHASE.PAUSED) return '';
  return `✦ ${fortune.name} · ${fortune.tag} · ${omenStatus(state)}`;
}

/** The small in-play indicator of the tea brewed for this round. */
function teaText(state) {
  if (state.phase !== PHASE.PLAYING && state.phase !== PHASE.PAUSED) return '';
  if (havocInProgress(state) || grindInProgress(state) || managerInProgress(state) || bossInProgress(state)) return '';
  const tea = TEAS[state.tea];
  return `☕ ${tea.name} · ${tea.tag}`;
}

/** What is in the cup right now, for the side panel. */
function teaName(state) {
  if (havocInProgress(state)) return 'Hot chocolate';
  if (grindInProgress(state)) return 'Espresso, apparently';
  if (managerInProgress(state)) return 'Tea, under new management';
  const boss = bossInProgress(state);
  if (boss) return BOSS_WORDS[boss.id].tea;
  return TEAS[state.tea].name;
}

/** The Leaves Lie keeps up appearances until it changes its mind. */
const stillLying = (state) => state.phase === PHASE.READING && state.nextFortune === 'lie'
  && state.readingTime < CONFIG.fortunes.lieRetractAt;

/** The Auto Steam pill, shown while it can fire: in a round or the boss fight. */
function autoText(state) {
  if (!state.autoSteam) return '';
  const from = state.phase === PHASE.PAUSED ? state.pausedFrom : state.phase;
  return from === PHASE.PLAYING || from === PHASE.GRIND || from === PHASE.MANAGER || from === PHASE.BOSS ? 'AUTO STEAM' : '';
}

/** What the page is showing, for the touch controls: the cup, the shortage's choice, or the Day choice. */
export function pageMode(state) {
  if (state.phase === PHASE.DAY) return 'day';
  if (state.phase === PHASE.SHORTAGE) return 'shortage';
  return 'cup';
}

/**
 * The Tea Shortage's buttons, or null while they are not on show. Buying is
 * offered (and disabled) even when the Tea Cash doesn't run to it, so the
 * price is always clear.
 */
export function errandView(state) {
  if (state.phase !== PHASE.SHORTAGE || state.shortage.time < CONFIG.shortage.chooseAt) return null;
  const price = CONFIG.shortage.teaPrice;
  const affordable = canBuyTea(state);
  return {
    buy: { enabled: affordable, info: affordable ? `${price} Tea Cash of your ${state.teaCash}` : `Needs ${price} Tea Cash (you have ${state.teaCash})` },
    skip: { enabled: true, info: 'Carry on without' },
  };
}

/**
 * Between-round Tea Cash supply restock view (Milk: 10 Tea Cash, Sugar: 25 Tea Cash),
 * or null outside a ready reading (the engine's restockOpen rule).
 */
export function restockView(state, source = 'keyboard') {
  if (!restockOpen(state)) return null;
  const milkPrice = CONFIG.teaCash.milkPrice;
  const sugarPrice = CONFIG.teaCash.sugarPrice;
  const milkCap = milkCapacity(state);
  const sugarCap = sugarCapacity(state);
  const milkFull = state.milkLeft >= milkCap;
  const sugarFull = state.sugarLeft >= sugarCap;
  const sugarName = source === 'gamepad' ? 'Multishot' : 'Sugar';
  return {
    cash: state.teaCash,
    milk: {
      enabled: !milkFull && state.teaCash >= milkPrice,
      label: milkFull ? `Milk full (${state.milkLeft}/${milkCap})` : `+Milk · ${milkPrice} Cash`,
    },
    sugar: {
      enabled: !sugarFull && state.teaCash >= sugarPrice,
      label: sugarFull ? `${sugarName} full (${state.sugarLeft}/${sugarCap})` : `+${sugarName} · ${sugarPrice} Cash`,
      ariaLabel: `Buy 1 ${sugarName.toLowerCase()} charge for ${sugarPrice} Tea Cash`,
    },
  };
}

/**
 * All HUD text for a state, keyed by element id. Pure, for easy testing.
 * `source` is the input the prompts describe; keyboard copy is the default.
 */
export function hudText(state, source = 'keyboard') {
  const havoc = havocInProgress(state);
  const grind = grindInProgress(state);
  const manager = managerInProgress(state);
  const boss = bossInProgress(state);
  // Between rounds (a reading, the bonus, the boss, or a shortage) the panel looks ahead to the next cup.
  const between = state.phase === PHASE.DAY || state.phase === PHASE.READING || state.phase === PHASE.SHORTAGE
    || !!havoc || !!grind || !!manager || !!boss;
  const shown = between ? state.nextFortune : state.fortune;
  const fortune = shown ? FORTUNES[shown] : null;
  const offering = state.phase === PHASE.READING && !!state.offer;
  const strainer = `${state.strainerLeft}/${strainerCapacity(state.spoon)}`;
  const tea = TEAS[state.tea];
  const fresh = state.round > 1 && state.teaAge === 1 ? 'New on the shelf! ' : '';
  const teaTip = state.phase === PHASE.PLAYING && tea.id !== 'house' ? `${fresh}${tea.name}: ${tea.info}` : null;
  const modeLabel = modeConfig(state).label;
  const values = {
    hudMode: modeLabel.toUpperCase(),
    potMode: modeLabel,
    headerModeBtn: `MODE: ${modeLabel.toUpperCase()}`,
    hudStatus: statusText(state),
    hudDay: `DAY ${dayOf(state.round)} · CUP ${cupOfDay(state.round)}/${CONFIG.days.length} · HEAT ${state.heat}${state.heat >= maxHeatFor(state.mode) ? ' MAX' : ''}`,
    dayCompleted: `Day ${dayOf(state.round)} complete. Choose how tomorrow brews.`,
    dayCaption: DAY_CAPTIONS[(dayOf(state.round) - 1) % DAY_CAPTIONS.length],
    hudScore: `SCORE ${pad(state.score, 4)}`,
    // The teacup shows its condition, not a count (gameplay/porcelain.js); the adventures keep their own counters below.
    hudLives: cupCondition(state.lives).label,
    cupStatus: `Cup condition: ${cupCondition(state.lives).words}`,
    roundTitle: COPY.title[state.phase](state),
    roundNum: pad(state.round, 2),
    killCount: `${state.kills} / ${state.target}`,
    milkCount: String(state.milkLeft),
    sugarCount: String(state.sugarLeft),
    hudStrainer: `STRAINER ${strainer}`,
    strainerCount: strainer.replace('/', ' / '),
    spoonKit: spoonKitText(state),
    mainBtn: offering ? 'Choose a spoon upgrade (1 / 2)' : COPY.button[state.phase],
    gameTip: offering
      ? 'The cupboard offers assistance. Pick one spoon upgrade; it stays with you until the pot runs dry.'
      : teaTip ?? COPY.tip[state.phase],
    teaName: teaName(state),
    hudTea: teaText(state),
    fortuneLabel: between
      ? 'Fortune for the next cup'
      : fortune ? 'This cup’s omen' : 'Next cup’s omen',
    fortuneName: stillLying(state) ? 'Something Wonderful' : fortune ? fortune.name : 'Not yet written',
    fortuneDetail: stillLying(state)
      ? 'The leaves are unusually confident about this.'
      : fortune
        ? `“${fortune.quote}” ${fortune.info}`
        : 'Finish a round to read the leaves. How you play nudges what they foretell.',
    hudOmen: omenText(state, fortune),
    hudAuto: autoText(state),
    killLabel: 'Leaves cleared',
    teaCash: String(state.teaCash),
    chapterNum: String(state.progress.chapter),
    potScore: `Score: ${state.score}`,
    teaDetail: `${tea.name}: ${tea.info}`,
    compactRound: `Cup ${state.round}`,
    compactMilk: `Milk ${state.milkLeft}`,
    compactSugar: `Sugar ${state.sugarLeft}`,
    compactProgress: `${state.kills}/${state.target}`,
    easyHint: havoc ? 'Hold cup: flames' : 'Double-tap: milk\nHold: sugar',
  };
  const reading = state.phase === PHASE.READING;
  const ready = reading && state.readingTime >= readingReadyAt(state);
  const unrevealed = reading && state.readingTime < CONFIG.fortunes.revealAt;
  if (unrevealed) {
    values.fortuneName = 'The leaves are settling…';
    values.fortuneDetail = 'Let the cup have its moment.';
  }
  if (!between) {
    values.fortuneLabel = 'Fortune for the next cup';
    values.fortuneName = 'Not yet written';
    values.fortuneDetail = 'Finish this cup to read its leaves. The next fortune has not been drawn.';
  }
  const active = state.fortune ? FORTUNES[state.fortune] : null;
  values.activeFortuneLabel = between ? 'Completed cup’s fortune' : 'This cup’s fortune';
  values.activeFortune = active ? `${active.name}: ${active.effect}` : 'No fortune is active in this cup.';
  values.readingTitle = ready ? `Cup ${state.round} complete` : '';
  values.readingQuote = ready ? `“${FORTUNES[state.nextFortune].quote}”` : '';
  values.readingSecrets = ready ? state.secrets.map((id) => `${SECRETS[id].words} ${SECRETS[id].reward}.`).join(' ') : '';
  values.referenceSecrets = values.readingSecrets;
  values.temporaryUpgrades = [state.goldenSpoon > 0 ? `Golden Spoon: ${Math.ceil(state.goldenSpoon)} seconds remaining in play.` : '',
    state.extraSugar > 0 ? `Earned sugar for the next cup: +${state.extraSugar}.` : '',
    state.tray ? `From the Tea Tray, for the next cup: ${TRAY[state.tray].name}.` : ''].filter(Boolean).join(' ')
    || 'No temporary spoon effect is active.';
  values.upgradeProgression = `The cupboard offers help after cup ${CONFIG.upgrades.firstOffer}, then every ${CONFIG.upgrades.offerEvery} cups, Upgrades stack for this pot; once they run short, the Tea Tray fills the gaps with treats for the next cup only.`;
  if (state.phase === PHASE.SHORTAGE) values.roundNum = `${pad(state.round, 2)}½`;
  if (havoc) {
    const { tally, stage } = havoc;
    Object.assign(values, {
      roundTitle: HAVOC.title[stage],
      roundNum: `${pad(state.round, 2)}½`, // between cups, and not a cup of its own
      killLabel: 'Marshmallows toasted',
      killCount: `${tally.perfect} perfect · ${tally.toasted} toasted`,
      gameTip: HAVOC.tip[stage],
      compactProgress: `${tally.perfect} perfect · ${tally.toasted} toasted`,
    });
    if (state.phase === PHASE.CHOCOLATE) values.mainBtn = HAVOC.button[stage];
  }
  if (grind) {
    const left = CONFIG.grind.scalds - grind.scalds;
    const rung = grind.plus?.rung ?? 1;
    Object.assign(values, {
      roundTitle: rung > 1 ? `${GRIND.title[grind.stage]} · ${LADDERS.grind[rung].name}` : GRIND.title[grind.stage],
      roundNum: `${pad(state.round, 2)}½`,
      killLabel: 'Machine pressure',
      killCount: `${grind.health} / ${CONFIG.grind.health}`,
      hudStrainer: `SCALDS ${'● '.repeat(grind.scalds)}${'○ '.repeat(Math.max(0, left))}`.trim(),
      gameTip: grind.stage === 'outro' && grind.milestone ? GRIND.milestone[grind.result]
        : grind.stage === 'fight' && rung > 1 ? `${LADDERS.grind[rung].adds} ${GRIND.tip.fight}` : GRIND.tip[grind.stage],
      compactProgress: `Boss ${grind.health}/${CONFIG.grind.health}`,
    });
    if (state.phase === PHASE.GRIND) values.mainBtn = GRIND.button[grind.stage];
  }
  if (manager) {
    const left = CONFIG.grind.scalds - manager.scalds;
    const rung = manager.plus?.rung ?? 1;
    Object.assign(values, {
      roundTitle: rung > 1 ? `${MANAGER.title[manager.stage]} · ${LADDERS.manager[rung].name}` : MANAGER.title[manager.stage],
      roundNum: `${pad(state.round, 2)}½`,
      killLabel: 'Manager patience',
      killCount: `${manager.health} / ${CONFIG.manager.health}`,
      hudStrainer: `SCALDS ${'● '.repeat(manager.scalds)}${'○ '.repeat(Math.max(0, left))}`.trim(),
      gameTip: manager.stage === 'outro' && manager.milestone ? MANAGER.milestone[manager.result]
        : manager.stage === 'fight' && rung > 1 ? `${LADDERS.manager[rung].adds} ${MANAGER.tip.fight}` : MANAGER.tip[manager.stage],
      compactProgress: `Boss ${manager.health}/${CONFIG.manager.health}`,
    });
    if (state.phase === PHASE.MANAGER) values.mainBtn = MANAGER.button[manager.stage];
  }
  if (boss) {
    const left = CONFIG.grind.scalds - boss.scalds;
    const words = BOSS_WORDS[boss.id];
    const chain = boss.id === 'kettle' ? boss.ledger.chain : 0;
    const chainNote = chain >= 2 ? ` · run ${chain} (×${multiplier(chain)})` : '';
    Object.assign(values, {
      roundTitle: boss.rung > 1 ? `${words.title[boss.stage]} · ${LADDERS[boss.id][boss.rung].name}` : words.title[boss.stage],
      roundNum: `${pad(state.round, 2)}½`,
      killLabel: words.meter,
      killCount: `${boss.health} / ${boss.maxHealth}`,
      hudStrainer: `SCALDS ${'● '.repeat(boss.scalds)}${'○ '.repeat(Math.max(0, left))}`.trim(),
      gameTip: boss.stage === 'fight' ? `${words.tip.fight} (${rungLine(boss.id, boss.rung, boss.debut)}${chainNote})` : words.tip[boss.stage],
      compactProgress: `Boss ${boss.health}/${boss.maxHealth}`,
    });
    if (state.phase === PHASE.BOSS) values.mainBtn = BOSS_BUTTON[boss.stage];
  }
  // One reading explanation, with the same complete account in Tea Break.
  const memory = ready ? readingMemory(state) : null;
  values.readingMemory = memory ? memory.observations.map((o) => `${o.fact} ${o.influence}`).join(' ') : '';
  values.compactMemory = values.readingMemory;
  values.compactFortune = ready ? `Next cup: ${values.fortuneName}` : '';
  values.compactEffect = ready ? FORTUNES[state.nextFortune].effect : '';
  values.mainBtn = buttonLabel(values.mainBtn, source);
  values.flameHint = flameHint(source);
  values.readingAnnouncement = ready ? `${values.compactFortune}. ${values.compactEffect}`
    : reading && !unrevealed ? stillLying(state) ? 'The leaves foretell Something Wonderful.'
      : state.nextFortune === 'lie' ? 'The leaves reconsider…' : `The leaves foretell ${values.fortuneName}.` : '';
  return values;
}

export function createHud(doc = document) {
  const resources = createResources(doc);
  const elements = {};
  const shown = {};
  const offer = doc.getElementById('upgradeOffer');
  const cards = offer ? [...offer.querySelectorAll('[data-choice]')] : [];
  let shownOffer = null;
  let inventoryKey = '';
  let acknowledgmentTimer;

  /** Show, fill, or hide the upgrade offer. */
  function updateOffer(state) {
    const view = offerCards(state);
    const key = view ? view.map((card) => card.title).join('|') : null;
    if (!offer || key === shownOffer) return;
    shownOffer = key;
    offer.hidden = !view;
    const note = offer.querySelector('.offer-head em');
    if (note) note.textContent = view?.some((card) => card.tray) ? OFFER_NOTES.tray : OFFER_NOTES.cupboard;
    cards.forEach((card, i) => {
      const choice = view?.[i];
      card.hidden = !choice;
      if (!choice) return;
      card.dataset.upgrade = choice.id;
      card.querySelector('strong').textContent = choice.title;
      card.querySelector('small').textContent = choice.info;
    });
  }

  const errand = doc.getElementById('errandOffer');
  const day = doc.getElementById('dayOffer');
  const errandButtons = errand ? [...errand.querySelectorAll('[data-errand]')] : [];
  let shownErrand = null;

  /** Show, fill, or hide the Tea Shortage's choice. */
  function updateErrand(state) {
    const view = errandView(state);
    const key = view ? JSON.stringify(view) : null;
    if (!errand || key === shownErrand) return;
    shownErrand = key;
    errand.hidden = !view;
    for (const button of errandButtons) {
      const choice = view?.[button.dataset.errand];
      if (!choice) continue;
      button.disabled = !choice.enabled;
      button.querySelector('small').textContent = choice.info;
    }
  }

  const restock = doc.getElementById('restockOffer');
  const restockCash = doc.getElementById('restockCash');
  const restockButtons = restock ? [...restock.querySelectorAll('[data-supply]')] : [];
  let shownRestock = null;

  /** Show, fill, or hide the between-round Tea Cash supply restock bar. */
  function updateRestock(state, source) {
    const view = doc.body?.dataset.training === 'true' ? null : restockView(state, source);
    const key = view ? `${view.cash}:${view.milk.enabled}:${view.milk.label}:${view.sugar.enabled}:${view.sugar.label}` : null;
    if (!restock || key === shownRestock) return;
    shownRestock = key;
    restock.hidden = !view;
    if (!view) return;
    if (restockCash) restockCash.textContent = `Cash: ${view.cash}`;
    for (const button of restockButtons) {
      const item = view[button.dataset.supply];
      if (!item) continue;
      button.disabled = !item.enabled;
      if (item.ariaLabel) button.setAttribute('aria-label', item.ariaLabel);
      const span = button.querySelector('span');
      if (span) span.textContent = item.label;
    }
  }

  return {
    handle(event) {
      resources.handle(event);
      if (event.type !== 'upgrade') return;
      const acknowledgment = doc.getElementById('upgradeAcknowledgment');
      if (!acknowledgment) return;
      doc.defaultView.clearTimeout(acknowledgmentTimer);
      acknowledgment.textContent = event.tray ? `${event.name} · next cup only` : `${event.name} acquired · level ${event.level}`;
      acknowledgment.hidden = false;
      acknowledgmentTimer = doc.defaultView.setTimeout(() => { acknowledgment.hidden = true; }, 2400);
    },
    update(state) {
      const source = inputSource(doc);
      updateOffer(state);
      updateErrand(state);
      updateRestock(state, source);
      if (day) day.hidden = state.phase !== PHASE.DAY || state.mode === 'arcade';
      const mode = pageMode(state);
      if (doc.body && doc.body.dataset.mode !== mode) doc.body.dataset.mode = mode;
      if (doc.body && doc.body.dataset.gameMode !== state.mode) doc.body.dataset.gameMode = state.mode;
      const values = hudText(state, source);
      const ready = state.phase === PHASE.READING && state.readingTime >= readingReadyAt(state);
      const presentation = doc.getElementById('readingPresentation');
      if (presentation) presentation.hidden = !ready;
      if (doc.body) doc.body.dataset.readingReady = String(ready);
      const primary = doc.getElementById('mainBtn');
      if (primary) primary.disabled = state.phase === PHASE.READING && (!ready || !!state.offer);
      const { spoon } = state;
      const key = `${spoon.polished}:${spoon.quickStir}:${spoon.sugarScoop}:${spoon.strainer}`;
      const inventory = doc.getElementById('spoonInventory');
      if (inventory && inventoryKey !== key) {
        inventoryKey = key;
        inventory.replaceChildren(...Object.values(UPGRADES).filter((u) => state.spoon[u.id] > 0).map((u) => {
          const item = doc.createElement('p');
          item.textContent = `${u.name} · level ${state.spoon[u.id]}/${u.max}. ${u.info} (per level)`;
          return item;
        }));
      }
      resources.update(state, values, source);
      const reference = doc.getElementById('referenceResources');
      if (reference) {
        const special = havocInProgress(state);
        const sugarWord = source === 'gamepad' ? 'multishot' : 'sugar';
        const label = special ? 'Normal pot resources suspended.' : grindInProgress(state) || managerInProgress(state) || bossInProgress(state)
          ? `Boss milk and ${sugarWord} are active; normal pot protection is suspended.` : 'Active cup resources.';
        if (reference.textContent !== label) reference.textContent = label;
      }
      // The omen pill takes its fortune's tone (good, trouble, odd) for colour.
      const omen = (elements.hudOmen ??= doc.getElementById('hudOmen'));
      const tone = values.hudOmen && state.fortune ? FORTUNES[state.fortune].tone : '';
      if (omen && omen.dataset.tone !== tone) omen.dataset.tone = tone;
      // The tea pill takes the tea's colour.
      // The condition pill takes the cup's condition for colour, while it shows it.
      const lives = (elements.hudLives ??= doc.getElementById('hudLives'));
      const condition = cupCondition(state.lives);
      const shownCondition = values.hudLives === condition.label ? condition.id : '';
      if (lives && lives.dataset.condition !== shownCondition) lives.dataset.condition = shownCondition;
      const teaPill = (elements.hudTea ??= doc.getElementById('hudTea'));
      const teaId = values.hudTea ? state.tea : '';
      if (teaPill && teaPill.dataset.tea !== teaId) teaPill.dataset.tea = teaId;
      for (const id in values) {
        if (shown[id] === values[id]) continue;
        elements[id] ??= doc.getElementById(id);
        if (elements[id]) elements[id].textContent = values[id];
        shown[id] = values[id];
      }
    },
  };
}
