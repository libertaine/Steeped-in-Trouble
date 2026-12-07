import { describe, expect, it } from 'vitest';
import { createGamepadReader, readGamepads } from '../../src/input/gamepad.js';

function device(index = 0, mapping = 'standard') {
  const pad = { index, mapping, connected: true, id: `Pad ${index}`, axes: [0, 0, 0, 0],
    buttons: Array.from({ length: 17 }, () => ({ value: 0, pressed: false })) };
  const button = (index, value = 1, pressed = value === 1) => { pad.buttons[index] = { value, pressed }; };
  return { pad, button };
}

describe('standard gamepad input', () => {
  it('ignores unsupported mappings and handles unavailable Gamepad API access', () => {
    const reader = createGamepadReader();
    const raw = device(0, '');
    raw.button(0);
    expect(reader.poll([null, raw.pad])).toMatchObject({ neutral: true, edges: {} });
    expect(readGamepads({ navigator: {} })).toEqual([]);
    expect(readGamepads({ navigator: { getGamepads() { throw new Error('Denied'); } } })).toEqual([]);
  });

  it('makes binary movement hysteretic and cancels opposite stick and D-pad inputs', () => {
    const reader = createGamepadReader();
    const { pad, button } = device();
    const sample = (x) => { pad.axes[0] = x; return reader.poll([pad]); };
    expect(sample(0)).toMatchObject({ neutral: true });
    expect(sample(0.279)).toMatchObject({ left: false, right: false });
    expect(sample(0.28)).toMatchObject({ right: true });
    expect(sample(0.18)).toMatchObject({ right: true });
    expect(sample(0.179)).toMatchObject({ right: false });
    expect(sample(-0.28)).toMatchObject({ left: true });
    expect(sample(0.70)).toMatchObject({ left: false, right: true, across: 1 });
    button(14);
    expect(sample(0.70)).toMatchObject({ left: false, right: false, across: 0 });
    button(15);
    expect(sample(0)).toMatchObject({ left: false, right: false });
    button(15, 0);
    button(13);
    expect(sample(0)).toMatchObject({ left: true, vertical: 1, edges: { milk: false, sugar: false } });
    pad.axes[1] = -0.8;
    expect(sample(0)).toMatchObject({ vertical: 0 });
  });

  it('uses trigger values, supports simultaneous holds, and produces one resource edge per pull', () => {
    const reader = createGamepadReader();
    const { pad, button } = device();
    const poll = () => reader.poll([pad]);
    poll();
    button(7, 0.219, true);
    button(6, 0.399, true);
    expect(poll()).toMatchObject({ fire: false, edges: { milk: false } });
    button(7, 0.22);
    button(6, 0.40);
    button(2, 0.5, false);
    button(14);
    expect(poll()).toMatchObject({ fire: true, left: true, edges: { fire: true, milk: true, sugar: true } });
    button(7, 0.12);
    button(6, 0.18);
    expect(poll()).toMatchObject({ fire: true, edges: { fire: false, milk: false, sugar: false } });
    button(7, 0.119);
    button(6, 0.179);
    expect(poll()).toMatchObject({ fire: false });
    button(7, 0.22);
    button(6, 0.40);
    expect(poll()).toMatchObject({ fire: true, edges: { fire: true, milk: true, sugar: false } });
  });

  it('requires neutral at detection, after settling and after changing active devices', () => {
    const reader = createGamepadReader('r1');
    const first = device(), second = device(1);
    first.button(7, 0.22);
    expect(reader.poll([first.pad, second.pad])).toMatchObject({ neutral: false, fire: false });
    first.button(7, 0.12);
    expect(reader.poll([first.pad])).toMatchObject({ neutral: false, fire: false });
    first.button(7, 0.11);
    reader.poll([first.pad]);
    second.button(2);
    second.button(9);
    expect(reader.poll([second.pad, first.pad])).toMatchObject({ edges: { pause: false, sugar: false } });
    first.button(5);
    expect(reader.poll([first.pad, second.pad]).edges.sugar).toBe(true);
    reader.settle();
    expect(reader.poll([first.pad, second.pad]).edges.sugar).toBeUndefined();
    expect(reader.poll([second.pad])).toMatchObject({ lost: true, edges: {} });
    expect(reader.poll([second.pad])).toMatchObject({ neutral: false, edges: {} });
    second.button(2, 0);
    second.button(9, 0);
    reader.poll([second.pad]);
    for (const index of [0, 1, 2, 8, 9]) second.button(index);
    expect(reader.poll([second.pad]).edges).toMatchObject({ confirm: true, back: true, mute: true, pause: true, sugar: false });
  });
});
