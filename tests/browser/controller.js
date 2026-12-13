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
    let pendingRelease = null;
    Object.defineProperty(navigator, 'getGamepads', {
      value: () => {
        calls++;
        const snapshot = pads.map((pad, i) => (connected[i]
          ? { ...pad, axes: [...pad.axes], buttons: pad.buttons.map((b) => ({ ...b })) }
          : null));
        if (pendingRelease) {
          const { pad, button } = pendingRelease;
          pendingRelease = null;
          pad.buttons[button] = { value: 0, pressed: false };
        }
        return snapshot;
      },
    });
    const waitPolls = async (count) => {
      const until = calls + count;
      // Suspended windows can deliberately stop polling; the frame bound keeps the harness responsive.
      for (let frame = 0; frame < 8 && calls < until; frame++) await new Promise(requestAnimationFrame);
    };
    window.__deckTest = {
      snapshot() { return calls; },
      async set({ buttons = {}, axes = {}, connection }, index = 0) {
        const pad = pads[index];
        if (connection !== undefined) connected[index] = connection;
        for (const [key, value] of Object.entries(buttons)) pad.buttons[key] = { value, pressed: value >= 0.5 };
        for (const [key, value] of Object.entries(axes)) pad.axes[key] = value;
        await waitPolls(2);
      },
      async press(button, index = 0) {
        const pad = pads[index];
        // Observe neutral, then deliver pressed on exactly one poll before releasing so slow CI frames
        // never trigger menu auto-repeat on a single tap.
        await waitPolls(2);
        pad.buttons[button] = { value: 1, pressed: true };
        pendingRelease = { pad, button };
        await waitPolls(4);
      },
    };
  }, { present, hybrid, saves });
  const set = (sample, index) => page.evaluate(([sample, index]) => window.__deckTest.set(sample, index), [sample, index]);
  const press = (button, index) => page.evaluate(([button, index]) => window.__deckTest.press(button, index), [button, index]);
  return { set, press };
}
