export async function mockController(page, { present = true, hybrid, saves = {} } = {}) {
  await page.addInitScript(({ present, hybrid, saves }) => {
    if (hybrid !== undefined) {
      const query = window.matchMedia.bind(window);
      Object.defineProperty(navigator, 'maxTouchPoints', { get: () => 5 });
      window.matchMedia = (name) => {
        if (name === '(pointer: fine)') return { matches: !hybrid };
        if (name === '(pointer: coarse)') return { matches: hybrid };
        if (name === '(any-pointer: coarse)') return { matches: true };
        return query(name);
      };
    }
    for (const [key, val] of Object.entries(saves)) localStorage.setItem(`steeped-in-trouble:${key}`, val);
    const createPad = (index) => ({ index, id: `Test standard pad ${index}`, connected: true, mapping: 'standard',
      axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) });
    let calls = 0;
    const pads = [createPad(0), createPad(1)];
    const connected = [present, false];
    Object.defineProperty(navigator, 'getGamepads', { value: () => { calls++; return pads.map((pad, i) => connected[i] ? pad : null); } });
    window.__deckTest = {
      snapshot() { return calls; },
      async set({ buttons = {}, axes = {}, connection }, index = 0) {
        const pad = pads[index];
        if (connection !== undefined) connected[index] = connection;
        for (const [key, value] of Object.entries(buttons)) pad.buttons[key] = { value, pressed: value >= 0.5 };
        for (const [key, value] of Object.entries(axes)) pad.axes[key] = value;
        const until = calls + 2;
        // Suspended windows can deliberately stop polling; the frame bound keeps the harness responsive.
        for (let frame = 0; frame < 8 && calls < until; frame++) await new Promise(requestAnimationFrame);
      },
    };
  }, { present, hybrid, saves });
  const set = (sample, index) => page.evaluate(([sample, index]) => window.__deckTest.set(sample, index), [sample, index]);
  const press = async (button) => {
    await set({}); // Let a fresh document or a just-closed modal observe neutral before the edge.
    await set({ buttons: { [button]: 1 } });
    await set({ buttons: { [button]: 0 } });
  };
  return { set, press };
}
