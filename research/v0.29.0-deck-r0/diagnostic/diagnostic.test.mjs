// Automated unit & simulation verification for the DECK-R0 Gamepad adapter
// prototype against unmodified Steeped in Trouble v0.28.0 simulation modules.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createGame } from '../../../src/core/game.js';
import { laneAngle, laneOf } from '../../../src/gameplay/arena.js';
import { tabletop } from '../../../src/gameplay/tabletop.js';
import { createGamepadAdapter, DEFAULT_CONFIG, isEligibleStandardPad } from './gamepad-adapter.mjs';

function makePad({
  index = 0,
  id = 'Microsoft X-Box 360 pad (STANDARD GAMEPAD Vendor: 28de Product: 11ff)',
  mapping = 'standard',
  connected = true,
  axes = [0, 0, 0, 0],
  buttons = {},
  buttonCount = 17,
} = {}) {
  const btns = Array.from({ length: buttonCount }, (_, i) => {
    const spec = buttons[i];
    if (typeof spec === 'number') return { pressed: spec >= 0.5, touched: spec > 0, value: spec };
    if (spec && typeof spec === 'object') {
      return { pressed: Boolean(spec.pressed), touched: Boolean(spec.touched ?? spec.pressed), value: spec.value ?? (spec.pressed ? 1 : 0) };
    }
    return { pressed: false, touched: false, value: 0 };
  });
  return { index, id, mapping, connected, axes: [...axes], buttons: btns };
}

describe('DECK-R0 Gamepad adapter prototype', () => {
  it('accepts standard-mapped Steam Deck pads and rejects blank/short mappings', () => {
    assert.equal(isEligibleStandardPad(makePad()), true);
    assert.equal(isEligibleStandardPad(makePad({ mapping: '' })), false);
    assert.equal(isEligibleStandardPad(makePad({ buttonCount: 10 })), false);
    assert.equal(isEligibleStandardPad(makePad({ connected: false })), false);
  });

  it('enforces neutral re-arming gate on connection and after settle()', () => {
    const adapter = createGamepadAdapter();
    // Connect with R2 held down -> must NOT fire until released to neutral
    const heldConnect = adapter.poll([makePad({ buttons: { 7: 0.9 } })]);
    assert.equal(heldConnect.connectedNew, true);
    assert.equal(heldConnect.armed, false);
    assert.equal(heldConnect.held.steam, false);
    assert.deepEqual(heldConnect.pressed, []);

    // Release to neutral -> arms cleanly without firing
    const neutral = adapter.poll([makePad()]);
    assert.equal(neutral.armed, true);
    assert.equal(neutral.held.steam, false);

    // Fresh R2 pull now triggers steam
    const fire = adapter.poll([makePad({ buttons: { 7: 0.7 } })]);
    assert.equal(fire.held.steam, true);
    assert.ok(fire.pressed.includes('steam'));

    // After settle(), held R2 must be released before re-arming
    adapter.settle();
    const afterSettle = adapter.poll([makePad({ buttons: { 7: 0.7 } })]);
    assert.equal(afterSettle.armed, false);
    assert.equal(afterSettle.held.steam, false);
  });

  it('applies analog trigger hysteresis on R2 (Steam) and L2 (Milk)', () => {
    const adapter = createGamepadAdapter();
    adapter.poll([makePad()]); // arm

    // Light resting brush below press thresholds must not fire (prevents Steepini heckling & accidental milk)
    const brush = adapter.poll([makePad({ buttons: { 6: 0.30, 7: 0.15 } })]);
    assert.equal(brush.held.steam, false);
    assert.equal(brush.held.milk, false);

    // Pull past press thresholds
    const pull = adapter.poll([makePad({ buttons: { 6: DEFAULT_CONFIG.milkPressThreshold, 7: DEFAULT_CONFIG.steamPressThreshold } })]);
    assert.equal(pull.held.steam, true);
    assert.equal(pull.held.milk, true);
    assert.ok(pull.pressed.includes('steam'));
    assert.ok(pull.pressed.includes('milk'));

    // Slight dip inside hysteresis band stays held (no double edge bounce)
    const band = adapter.poll([makePad({ buttons: { 6: 0.25, 7: 0.16 } })]);
    assert.equal(band.held.steam, true);
    assert.equal(band.held.milk, true);
    assert.deepEqual(band.pressed, []);

    // Drop below release thresholds emits clean release edges
    const rel = adapter.poll([makePad({ buttons: { 6: 0.10, 7: 0.08 } })]);
    assert.equal(rel.held.steam, false);
    assert.equal(rel.held.milk, false);
    assert.ok(rel.released.includes('steam'));
    assert.ok(rel.released.includes('milk'));
  });

  it('applies stick dead zone with hysteresis and combines with D-pad cleanly', () => {
    const adapter = createGamepadAdapter();
    adapter.poll([makePad()]);

    // Drift inside dead zone ignored
    assert.equal(adapter.poll([makePad({ axes: [0.20, 0, 0, 0] })]).held.moveRight, false);
    // Past press threshold engages right
    assert.equal(adapter.poll([makePad({ axes: [0.30, 0, 0, 0] })]).held.moveRight, true);
    // Inside hysteresis band stays right
    assert.equal(adapter.poll([makePad({ axes: [0.22, 0, 0, 0] })]).held.moveRight, true);
    // Below release threshold returns to center
    assert.equal(adapter.poll([makePad({ axes: [0.10, 0, 0, 0] })]).held.moveRight, false);

    // D-pad left works identically; opposite stick+d-pad cancel safely
    assert.equal(adapter.poll([makePad({ buttons: { 14: 1 } })]).held.moveLeft, true);
    const oppose = adapter.poll([makePad({ axes: [0.8, 0, 0, 0], buttons: { 14: 1 } })]);
    assert.equal(oppose.held.moveLeft, false);
    assert.equal(oppose.held.moveRight, false);
  });

  it('supports simultaneous movement + Steam + Milk + Multishot (R1 and X comparison)', () => {
    const adapter = createGamepadAdapter({ multishotBinding: 'both' });
    adapter.poll([makePad()]);

    const combo1 = adapter.poll([makePad({ axes: [-0.85, 0, 0, 0], buttons: { 5: 1, 6: 0.9, 7: 0.95 } })]);
    assert.equal(combo1.held.moveLeft, true);
    assert.equal(combo1.held.steam, true);
    assert.equal(combo1.held.milk, true);
    assert.equal(combo1.held.multishot, true);
    assert.ok(combo1.simultaneous.includes('Move Left + Steam (R2)'));
    assert.ok(combo1.simultaneous.includes('Move + Steam (R2) + Milk (L2)'));
    assert.ok(combo1.simultaneous.includes('Move + Steam (R2) + Multishot (R1)'));
    assert.ok(combo1.simultaneous.includes('Both Triggers (L2 + R2)'));

    adapter.setMultishotBinding('x');
    adapter.poll([makePad()]);
    assert.equal(adapter.poll([makePad({ buttons: { 5: 1 } })]).held.multishot, false);
    const xShot = adapter.poll([makePad({ axes: [0.9, 0, 0, 0], buttons: { 2: 1, 7: 0.8 } })]);
    assert.equal(xShot.held.multishot, true);
    assert.ok(xShot.simultaneous.includes('Move + Steam (R2) + Multishot (X)'));
  });

  it('locks onto slot 0 pad, ignores unused pad disconnect, and flags active pad disconnect', () => {
    const adapter = createGamepadAdapter();
    const p0 = makePad({ index: 0, id: 'Deck Pad 0' });
    const p1 = makePad({ index: 1, id: 'External Pad 1' });
    adapter.poll([p0, p1]);
    assert.equal(adapter.activeInfo.index, 0);

    // Unused pad 1 disconnects -> active pad 0 unaffected
    const dropUnused = adapter.poll([p0]);
    assert.equal(dropUnused.disconnectedActive, false);
    assert.equal(dropUnused.activePad.index, 0);

    // Active pad 0 disconnects -> flagged so host can pause safely
    const dropActive = adapter.poll([p1]);
    assert.equal(dropActive.disconnectedActive, true);
    // Re-acquires pad 1 un-armed (requires neutral before gameplay input)
    assert.equal(dropActive.activePad.index, 1);
    assert.equal(dropActive.armed, false);
  });

  it('drives unmodified Steeped in Trouble v0.28.0 createGame() for steering, Steam Precision Streak, Milk, Sugar, and Pause', () => {
    const game = createGame({ seed: 42, mode: 'arcade' });
    const adapter = createGamepadAdapter();
    adapter.poll([makePad()]); // arm

    // Start match via A (confirm)
    const startSnap = adapter.poll([makePad({ buttons: { 0: 1 } })]);
    assert.ok(startSnap.pressed.includes('confirm'));
    assert.equal(game.confirm(), true);
    assert.equal(game.state.phase, 'playing');

    adapter.poll([makePad()]); // release A

    // Advance until first leaf spawns
    for (let i = 0; i < 80 && game.state.enemies.length === 0; i += 1) {
      game.update(1 / 60, { left: false, right: false, fire: false });
    }
    assert.ok(game.state.enemies.length >= 1, 'expected a spawned tea leaf');

    // Align spoon to leaf's lane and tap R2 once for a Precision Streak hit
    const targetLane = laneOf(game.state.enemies[0].angle);
    game.state.angle = laneAngle(targetLane);

    const r2Tap = adapter.poll([makePad({ buttons: { 7: 0.75 } })]);
    assert.ok(r2Tap.pressed.includes('steam'));
    assert.equal(game.fireSteam(), true);
    // Release R2 immediately so no stray second volley fires
    adapter.poll([makePad({ buttons: { 7: 0.0 } })]);

    for (let i = 0; i < 60; i += 1) {
      game.update(1 / 60, { left: false, right: false, fire: false });
    }
    assert.equal(game.state.kills, 1);
    assert.equal(tabletop(game.state).streak, 1);

    // Simultaneous Left Stick Right + L2 Milk + R1 Sugar
    const beforeAngle = game.state.angle;
    const beforeMilk = game.state.milkLeft;
    const beforeSugar = game.state.sugarLeft;
    const combo = adapter.poll([makePad({ axes: [0.8, 0, 0, 0], buttons: { 5: 1, 6: 0.9 } })]);
    if (combo.pressed.includes('milk')) assert.equal(game.pourMilk(), true);
    if (combo.pressed.includes('multishot')) assert.equal(game.sugarBurst(), true);
    game.update(1 / 60, { left: combo.held.moveLeft, right: combo.held.moveRight, fire: combo.held.steam });
    assert.notEqual(game.state.angle, beforeAngle);
    assert.equal(game.state.milkLeft, beforeMilk - 1);
    assert.equal(game.state.sugarLeft, beforeSugar - 1);

    // Pause and resume via Menu (button 9)
    adapter.poll([makePad()]);
    const pauseSnap = adapter.poll([makePad({ buttons: { 9: 1 } })]);
    assert.ok(pauseSnap.pressed.includes('pause'));
    assert.equal(game.togglePause(), true);
    assert.equal(game.state.phase, 'paused');

    adapter.poll([makePad()]);
    const resumeSnap = adapter.poll([makePad({ buttons: { 9: 1 } })]);
    assert.ok(resumeSnap.pressed.includes('pause'));
    assert.equal(game.togglePause(), true);
    assert.equal(game.state.phase, 'playing');
  });
});
