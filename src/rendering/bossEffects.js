// Boss visual effects and character quips for Maestro Kettleby, The Great
// Steepini, and The Daily Grind / Mycelium Manager rematch twists.

import { CONFIG } from '../config.js';
import { LANE_STEP } from '../gameplay/arena.js';

const RIM = CONFIG.arena.rimRadius;
const { centerX: CX, centerY: CY } = CONFIG.arena;
const GOLD = '#ffd45e';
const COPPER = '#f0b27a';
const MAESTRO = '#ffd9a8';
const STEEPINI = '#e7c6ff';
const MANAGER_VOICE = '#c9f7dc';
const CREMA = '#e0b48a';
const laneAngleOf = (lane) => -Math.PI / 2 + lane * LANE_STEP;

const KETTLE_LINES = {
  allegro: '“Allegro! Do keep up.”',
  fortissimo: '“And… fortissimo!”',
  mmmf: '“Mmmf!”',
  flat: '“Flat. Dreadfully flat.”',
};
const STEEPINI_LINES = {
  observe: '“Observe Gerald. Gerald, wave.”',
  choose: '“Choose!”',
  bravo: '“Bravo! Gerald, take a bow.”',
  tooSlow: '“Too slow! He was right there.”',
  orIsIt: '“…or is it?”',
  voila: '“Voilà!”',
  ahem: '“Ahem. Nobody saw that.”',
  heckler: '“A heckler! One more shuffle, for you.”',
};
const WRONG = ['“Not that one!”', '“Empty! Like my promises.”', '“A dove! How unexpected.”', '“Pick a cup, any cup. Not that cup.”'];
const MAESTRO_HITS = ['“Ow. In tune, though.”', '“Encore? No!”', '“Who taught you rhythm?”', '“Mind the varnish!”'];
const SOURCES = new Set(['whistle', 'sweep', 'dove', 'card', 'saw', 'spit']);

export function installBossEffects(handlers, h) {
  const { fx, say, hush, burst, pulseLanes, popup, explainOnce, clearScene, steamCloud, spoonBurst, rnd, pick } = h;
  const baseScald = handlers.scald;
  let maestroHits = 0;

  const spray = (count, radius, angle, colors, speed = 1.3) => burst(count, () => radius + rnd(-6, 6), () => angle + rnd(-0.06, 0.06),
    (i) => colors[i % colors.length], () => rnd(0.25, 0.7), speed, [1.2, 3]);

  Object.assign(handlers, {
    scald(event) {
      baseScald(event);
      if (!SOURCES.has(event.by)) return;
      const colors = event.by === 'whistle' || event.by === 'sweep' ? ['#fff4e0', '#ffb36b'] : event.by === 'spit' ? ['#7a3e14', CREMA] : ['#ffffff', STEEPINI];
      spray(14, RIM - 6, event.angle, colors, 1.5);
    },

    // ── Comings and goings ──
    bossRung({ boss, rung, name, debut }) {
      if (debut || rung < 2 || boss === 'kettle' || boss === 'magician') return;
      fx.banner = { title: name.toUpperCase(), words: boss === 'grind' ? 'The machine has learned a new trick.' : 'The Manager has reorganised.', time: 2.6, life: 2.6 };
    },
    bossStart({ id }) {
      clearScene();
      hush();
      fx.shake = 0.3;
      maestroHits = 0;
      if (id === 'kettle') say('“Ladies, gentlemen, and loose-leaf…”', { color: MAESTRO, life: 3.2 });
      else say('“Behold! The Great Steepini!”', { color: STEEPINI, life: 3.2 });
    },
    bossFight({ id }) {
      if (id === 'kettle') say('“And-a one, two, three…”', { color: MAESTRO, life: 2 });
      else say('“Nothing up my spout!”', { color: STEEPINI, life: 2 });
    },
    bossSay({ id, line }) {
      const text = (id === 'kettle' ? KETTLE_LINES : STEEPINI_LINES)[line];
      if (text) say(text, { color: id === 'kettle' ? MAESTRO : STEEPINI, life: 1.8 });
    },
    bossHit({ id, angle, damage, counter, health, kind }) {
      const colors = id === 'kettle' ? [COPPER, '#fff1c4'] : [STEEPINI, '#fff8ff'];
      spray(counter ? 18 : 7, 84 + 8, angle, colors, counter ? 1.8 : 1.2);
      if (kind !== 'note') popup(`-${damage}`, 102, angle, counter ? GOLD : '#ffe1c0', 0.8);
      if (id === 'kettle' && health > 0 && ++maestroHits % 11 === 5) say(pick(MAESTRO_HITS), { color: MAESTRO, life: 1.6 });
    },
    bossRage({ id, level }) {
      fx.shake = 0.4;
      fx.banner = id === 'kettle'
        ? (level === 1 ? { title: 'CRESCENDO', words: 'The Maestro is coming to the boil.', time: 2.4, life: 2.4 }
          : { title: 'CODA', words: 'One last movement.', time: 2.4, life: 2.4 })
        : (level === 1 ? { title: 'THE PRESTIGE', words: 'Steepini rolls up his sleeves.', time: 2.4, life: 2.4 }
          : { title: 'NO MORE MR NICE TEAPOT', words: 'Gerald looks worried.', time: 2.4, life: 2.4 });
    },
    bossDefeat({ id, perfect }) {
      hush();
      fx.banner = null;
      fx.shake = 0.7;
      for (let i = 0; i < 70; i++) {
        const a = rnd(0, Math.PI * 2);
        const speed = rnd(60, 340);
        const life = rnd(0.6, 1.4);
        fx.particles.push({
          x: CX, y: CY, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, time: life, life,
          color: id === 'kettle' ? ['#f0b27a', '#fff1c4', '#c8752e', GOLD][i % 4] : ['#e7c6ff', '#ffffff', GOLD, '#8a5ab8'][i % 4],
          size: rnd(1.5, 4), kind: id === 'kettle' ? 'spark' : 'droplet',
        });
      }
      if (id === 'kettle') {
        steamCloud(30, CX, CY - 30, 30, 1.2);
        say('“Bravo… bravissimo…” He boils dry mid-bow.', { color: MAESTRO, life: 2.8 });
      } else {
        say('“For my final trick… I disappear!” He does.', { color: STEEPINI, life: 2.8 });
      }
      if (perfect) say('A flawless performance.', { color: GOLD, then: true, life: 2.6 });
    },
    bossEscape({ id }) {
      hush();
      fx.banner = null;
      steamCloud(60, CX, CY - 10, 55, 1);
      say(id === 'kettle' ? '“I have a matinée.” He steams off, stage left.' : '“And now… I vanish!” Only Gerald stays to bow.',
        { color: id === 'kettle' ? MAESTRO : STEEPINI, life: 3 });
    },

    // ── Maestro Kettleby ──
    notePlayed({ lane, chain, sugar }) {
      const angle = laneAngleOf(lane);
      spray(sugar ? 5 : 8 + Math.min(10, chain), 196, angle, chain >= 8 ? [GOLD, '#fff8d8'] : chain >= 4 ? ['#fff1c4', GOLD] : ['#ffe9c4', '#ffffff']);
      if (!sugar && (chain === 4 || chain === 8)) popup(chain === 4 ? 'HARMONY ×2' : 'SYMPHONY ×3', 210, angle, GOLD, 1.1);
      explainOnce('kettleNotes', 'Steam each glowing note as its beat lands. Four in a row double the damage.', MAESTRO);
    },
    noteMissed({ lane }) {
      burst(3, () => 196 + rnd(-4, 4), () => laneAngleOf(lane) + rnd(-0.04, 0.04), '#9a8a7a', () => rnd(0.2, 0.4), 0.6, [1, 2]);
    },
    chainBreak({ chain, why }) {
      if (chain >= 4) say(why === 'missed' ? 'The run is broken: a note went unplayed.' : 'The run is broken: that shot played nothing.',
        { color: '#e8c9a0', life: 1.6 });
    },
    baton({ angle }) {
      if (rnd(0, 1) < 0.6) return;
      burst(2, () => 86 + rnd(0, 6), () => angle + rnd(-0.04, 0.04), '#f4ece0', () => rnd(0.12, 0.3), 1.2, [1, 2]);
    },
    whistleWarn({ lanes, spout }) {
      pulseLanes(lanes, 'invite', 0.4);
      explainOnce('kettleWhistle', spout === null ? 'The count-in! Follow the notes out of the marked wedge before the whistle.'
        : 'The count-in! Leave the wedge… or hold the spout’s lane and cork it.', '#ffb36b');
    },
    spoutOpen({ lane }) {
      popup('CORK IT!', 120, laneAngleOf(lane), GOLD, 0.9);
    },
    corked({ lane }) {
      fx.shake = Math.max(fx.shake, 0.25);
      spray(20, 106, laneAngleOf(lane), ['#c8915a', '#fff1c4', GOLD], 1.6);
      popup('CORKED', 120, laneAngleOf(lane), GOLD, 1);
    },
    whistleBurst() {
      fx.shake = Math.max(fx.shake, 0.3);
    },
    sweepWarn({ pincer }) {
      explainOnce(pincer ? 'kettlePincer' : 'kettleSweep', pincer ? 'Pincers! Boiling arcs close from both sides: stay between them.'
        : 'A boiling sweep follows the melody, one lane a beat. Its next lanes are shown first.', '#ffb36b');
    },
    accelerando() {
      fx.banner = { title: 'ACCELERANDO', words: 'The tempo rises.', time: 2, life: 2 };
    },
    rallentando() {
      say('Milk! The waltz slows to a lullaby.', { color: '#e4eef0', life: 2 });
    },

    // ── The Great Steepini ──
    trickShow({ gerald, trick }) {
      spray(10, 158, laneAngleOf(gerald), [GOLD, '#ffffff'], 1);
      if (trick === 1) explainOnce('steepiniShow', 'Gerald is under that cup. Keep your eye on him.', STEEPINI);
    },
    trickGuess() {
      explainOnce('steepiniGuess', 'Your first Steam dart to reach a cup is your guess. Holding Steam guesses wherever you stand.', STEEPINI);
    },
    trickRight({ lane }) {
      spray(24, 158, laneAngleOf(lane), [GOLD, '#ffffff', STEEPINI], 1.8);
      popup('TA-DA!', 175, laneAngleOf(lane), GOLD, 1.2);
    },
    trickWrong({ lane }) {
      say(pick(WRONG), { color: STEEPINI, life: 1.6 });
      spray(8, 158, laneAngleOf(lane), ['#ffffff'], 0.8);
    },
    trickTimeout() {},
    doves({ lanes }) {
      pulseLanes(lanes, 'invite', 0.5);
    },
    dovePop({ angle, radius }) {
      spray(10, radius, angle, ['#ffffff', '#f0f0ff'], 1.2);
    },
    cards({ marked }) {
      if (marked !== null) explainOnce('steepiniCard', 'The gold-backed card! Steam it to send it back and make Gerald peek.', GOLD);
    },
    cardCrunch({ angle, radius }) {
      spray(5, radius, angle, ['#ffffff', '#c03030'], 1);
    },
    cardReturn({ angle, radius }) {
      spray(10, radius, angle, [GOLD], 1.4);
      popup('RETURNED', radius + 14, angle, GOLD, 0.9);
    },
    peek({ lane }) {
      popup('PEEK!', 178, laneAngleOf(lane), GOLD, 1);
    },
    sawWarn() {
      explainOnce('steepiniSaw', 'The saw! It slices across the cup along the marked line.', '#ffb36b');
    },
    sawCut() {
      fx.shake = Math.max(fx.shake, 0.2);
    },
    bow() {
      say('He’s taking a bow: Steam him!', { color: GOLD, life: 1.6 });
    },
    tink({ angle }) {
      if (rnd(0, 1) < 0.5) burst(2, () => 158 + rnd(-4, 4), () => angle, '#ffffff', () => rnd(0.1, 0.25), 1, [1, 1.8]);
    },
    wand() {},
    heckle({ extra }) {
      popup(`+${extra} SWAP`, 128, -Math.PI / 2, STEEPINI, 1);
      explainOnce('heckle', 'Steam on a cup mid-shuffle heckles Steepini: he adds a swap.', STEEPINI);
    },
    slowShuffle() {
      say('Milk! The shuffle slows down.', { color: '#e4eef0', life: 1.8 });
    },
    feint() {},
    flutter() {},
    cupSwap() {},
    cupLift() {},
    shuffle() {},
    bowEnd() {},
    kettleBeat() {},

    // ── The Daily Grind, rematches ──
    goldBarrage() {
      explainOnce('goldBean', 'A gold-diamond bean! Steam it to send it back.', GOLD);
    },
    beanReturn({ angle, radius }) {
      spray(12, radius, angle, [GOLD, '#fff1c4'], 1.4);
      popup('RETURN TO SENDER', radius + 14, angle, GOLD, 1);
    },
    cough() {
      steamCloud(10, CX, CY - 50, 14, 0.8);
      say('*cough* *splutter*', { color: CREMA, life: 1.2 });
    },
    beanBounce({ angle }) {
      explainOnce('ricochet', 'Ridged beans ricochet off the rim and come back out nearer you.', CREMA);
      spray(5, RIM - 8, angle, ['#c8915a'], 0.8);
    },
    cremaShield() {
      fx.banner = { title: 'CREMA SHIELD', words: 'The valve is sealed. Return the gold beans!', time: 2.4, life: 2.4 };
    },
    shieldMelt() {
      say('The crema melts. The valve is back in business.', { color: CREMA, life: 1.6 });
    },
    spitWarn() {
      explainOnce('backPressure', 'Back-pressure! Steam on the shut machine fills its dial. Step out of the hissing lane.', CREMA);
      say('*hisssss*', { color: CREMA, life: 0.8 });
    },
    spit() {},
    decoyOpen() {
      explainOnce('decoy', 'Two valves! Only the real one vents steam, and only it was seen turning.', CREMA);
    },
    decoyHit({ angle }) {
      popup('DECOY!', 110, angle, '#ff9a7a', 1);
      say('“Made you look.” The real valve slams shut.', { color: CREMA, life: 1.6 });
    },

    // ── The Mycelium Manager, rematches ──
    envelope() {
      explainOnce('replyAll', 'Reply All! Steam the envelope to send it back before the meeting.', GOLD);
    },
    envelopeReturn({ angle, radius }) {
      spray(10, radius, angle, [GOLD, '#ffffff'], 1.3);
    },
    envelopeFiled({ lane }) {
      popup('FILED', RIM - 30, laneAngleOf(lane), '#ffe066', 0.9);
    },
    backfire({ angle, cancelled, persistedAgenda }) {
      popup('REPLY ALL', 104, angle, GOLD, 1);
      if (persistedAgenda) fx.banner = { title: 'ITEM 1 CANCELLED', words: '“Item two still stands!”', time: 2.2, life: 2.2 };
      else if (cancelled) fx.banner = { title: 'MEETING CANCELLED', words: '“Who put me on this thread?”', time: 2.2, life: 2.2 };
      else say('“Who put me on this thread?”', { color: MANAGER_VOICE, life: 1.6 });
    },
    departmentCollapse({ lanes }) {
      for (const lane of lanes) spray(6, 150, laneAngleOf(lane), ['#9be8c0', GOLD], 1.1);
      popup('RESTRUCTURED', 150, laneAngleOf(lanes[0]), GOLD, 1.1);
      say('“My whole department?”', { color: MANAGER_VOICE, life: 1.6 });
    },
    circular() {
      explainOnce('circular', 'A circular: three memos at once. Pop what you can; the rest file as sticky notes.', '#9be8c0');
      say('“Per my last circular…”', { color: MANAGER_VOICE, life: 1.4 });
    },
    agenda() {
      explainOnce('agenda', 'An agenda! The lanes marked 2 meet straight after. Plan a route across both.', '#d8b8ff');
    },
    officeOpen({ lane }) {
      explainOnce('office', 'A branch office! It claims its lane for every meeting until one dart closes it.', '#ffe066');
      popup('BRANCH OFFICE', RIM - 34, laneAngleOf(lane), '#ffe066', 1);
    },
    officeClosed({ lane }) {
      spray(8, RIM - 26, laneAngleOf(lane), ['#ffe066', '#ffffff'], 1);
      popup('CLOSED', RIM - 34, laneAngleOf(lane), '#ffe066', 0.8);
    },
  });
  return spoonBurst;
}
