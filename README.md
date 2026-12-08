![The 0.20.0 title screen: a caped silver spoon leads ants past a teacup beneath vintage cream, green and burgundy tea-label lettering.](docs/images/title-screen-0.20.0.png)

# Steeped in Trouble

**One small spoon. An unreasonable amount of responsibility.**

Defend a temperamental teacup with steam, milk and sugar, upgrade your silver
spoon, and read tea-leaf fortunes that change the next cup. Boss bouts, ant mischief,
and Hot Chocolate Havoc give the tabletop its own rhythm.

**[▶ Play it in your browser](https://libertaine.github.io/Steeped-in-Trouble/)**

![A silver spoon circles the teacup, firing steam at rising leaves, pouring milk and launching a three-lane sugar burst.](docs/images/gameplay.gif)

*A first cup's basic mechanics: steam, milk and sugar. This earlier recording
does not show all current features.*
Prefer a still image? [See a screenshot](docs/images/screenshot.png).


## v0.28.0 — Trouble Brewing

Maestro Kettleby and The Great Steepini join The Daily Grind and The
Mycelium Manager. All four bosses have four difficulty tiers, with new
attacks and counters in advanced rematches. The M4 Restless Cup scheduler
rotates the roster and makes bouts more likely as the gap between them
grows. Rematch wins earn 10, 12 or 15 Tea Cash as the tier rises.

Precision Streaks and Saucer Carom remain part of ordinary Arcade and
Chill cups.

**Save compatibility.** Existing supported pot saves migrate forward.
After v0.28.0 writes a Schema 8 checkpoint, v0.27.1 cannot resume it.

See the [release notes](docs/releases/v0.28.0.md), [roadmap](docs/ROADMAP.md),
[retirement and recovery inventory](docs/RETIRED_JOBS.md),
and [past releases](https://github.com/libertaine/Steeped-in-Trouble/releases).

## What's in the pot

- **Teacup arcade defense:** living tea, distinct brews, spoon upgrades,
  fortunes influenced by your play, and four distinct bosses: **The Daily Grind**,
  **The Mycelium Manager**, **Maestro Kettleby**, and **The Great Steepini**.
  Chapter milestones carry forward, and Kettleby and Steepini join the
  rotating roster in Chapter 3.
- **Days and Chapters:** every ten normal cups, Chill lets you choose Fresh
  Brew or carry Heat forward. Arcade carries Heat automatically. Days control
  difficulty; Chapters open content.
- **Continue Your Pot:** completed normal cups save automatically. Return to
  the last reading and pending choices; mid-round positions are not saved.
  Progress and mode records stay in this browser on this device. Clearing
  browser data may erase them; there is no account or cloud synchronization.
- **Room for tea:** one responsive layout, Easy and Classic Touch, optional
  Auto Steam in Chill, an illustrated resource HUD, and an adaptive synthesized score.

Desktop browsers with keyboard controls are the primary experience. Phone
and tablet support is best effort; mobile checks primarily use browser
emulation. Extended human playtesting and physical-device testing remain open.

## How to play

- Tea leaves drift out from the centre of the cup. Each one that reaches the
  rim spills, costing one of your three cups. The cup's condition, from CUP
  STABLE to STRUCTURAL FAILURE IMMINENT, shows how many it can still afford.
  Lose them all and the cup breaks.
- Precision Streaks build a harmony as consecutive manual Steam volleys land.
  Aim down the marked rim lane for a Saucer Carom that clears two linked leaves.
- The spoon circles the rim and fires down the lane that glows. Steam is
  unlimited. Your carried milk pours push
  leaves back and slow them (strongly in front of the spoon, and briefly
  across the whole cup); carried sugar bursts fire down seven lanes at once.
  Restock between cups with Tea Cash instead of receiving full round refills.
- At a Tea Shortage, buy a tin for 20 Tea Cash to queue one Sugar for the
  next normal cup, or skip for free.
- Clear enough leaves to finish the round. The leaves you defeated are then
  read, and their fortune changes the next round. Every other round you also
  choose an upgrade for your spoon, which lasts for the whole pot.
- Each round brews a tea, and each tea changes how the leaves behave. The
  cup announces it, and the side panel says what it does. New teas join the
  shelf as you progress.
- The game doesn't simply speed up every round. It moves on in chapters,
  when you've earned it.
- Now and then a boss bout or Hot Chocolate Havoc arrives between cups. The
  side panel explains what to do, and none of it costs a cup:
  - **The Daily Grind:** steam the open safety valve; in rematches, return gold-diamond beans, mind back-pressure, break through Crema Shield with returns, and spot the real venting valve.
  - **The Mycelium Manager:** pop memos to hurt it and cut roots before all-hands meetings; in rematches, clear line managers to collapse root chains, return Reply All envelopes, route around two-wave Agendas and Circulars, and close rim branch offices.
  - **Maestro Kettleby:** steam glowing notes on the waltz beat to build a damage multiplier, follow notes out of whistle count-ins (or cork the open spout in rematches), and dodge boiling sweeps and pincers.
  - **The Great Steepini:** track Gerald under the shuffling teacups and steam his cup when Steepini says “Choose!”, bow-punish on a right guess, avoid heckling mid-shuffle, return gold-backed marked cards for a peek, and sidestep the saw.
- Experiment. The cup rewards curiosity, and some things are best found for
  yourself. The full rules are in [docs/GAME_DESIGN.md](docs/GAME_DESIGN.md),
  spoilers and all.

## Controls

| Action | Keyboard | Controller | Touch |
| --- | --- | --- | --- |
| Move the silver spoon | <kbd>←</kbd> <kbd>→</kbd> or <kbd>A</kbd> <kbd>D</kbd> | left stick or D-pad | hold **◀ TURN** / **TURN ▶** |
| Fire steam (hold for continuous fire) | <kbd>Space</kbd> | <kbd>R2</kbd> (hold or tap) | hold **STEAM ↑** |
| Milk: wash back and slow a wedge of the cup, and the whole cup briefly | <kbd>Q</kbd> or <kbd>↑</kbd> | <kbd>L2</kbd> | **MILK** |
| Sugar / Multishot: seven-lane burst | <kbd>E</kbd>, <kbd>↓</kbd>, or <kbd>S</kbd> | <kbd>X</kbd> | **SUGAR** |
| Buy +1 Milk / +1 Sugar (Multishot) at a reading (once the supply bar shows) | <kbd>B</kbd> (10 Cash) / <kbd>N</kbd> (25 Cash) | select a supply button, <kbd>A</kbd> | tap a supply button |
| Chill Day: Fresh Brew / Keep the Kettle On | <kbd>1</kbd> / <kbd>2</kbd> | select a choice, <kbd>A</kbd> | tap a choice |
| Pause / resume | <kbd>P</kbd> | <kbd>Menu</kbd> | main button |
| Mute / Unmute Audio | <kbd>M</kbd> | <kbd>View</kbd> | speaker button |
| Start, next cup, new pot | <kbd>Enter</kbd> | <kbd>A</kbd> | main button |
| Pick a spoon upgrade | <kbd>1</kbd> / <kbd>2</kbd> | select a card, <kbd>A</kbd> | tap a card |
| Restart after game over | <kbd>R</kbd> | <kbd>A</kbd> on the main button | main button |
| Tea Shortage: Buy / Skip | <kbd>1</kbd> / <kbd>3</kbd> | select a choice, <kbd>A</kbd> | tap a choice |

A controller uses the standard gamepad layout; on a Steam Deck, choose a
standard gamepad layout (such as **Gamepad with Joystick Trackpad**) in Steam
Input. In menus, the D-pad or left stick moves the selection, <kbd>A</kbd>
confirms, <kbd>B</kbd> goes back and the right stick scrolls long panels.
On-screen prompts follow the input you last used: while a controller is active,
guidance names controller buttons (<kbd>R2</kbd> Steam, <kbd>L2</kbd> Milk,
<kbd>X</kbd> Multishot, <kbd>Menu</kbd> Pause / Tea Break, <kbd>View</kbd>
Mute) and switches back to keyboard or touch prompts when you use those inputs.

Phones start with **Easy Touch**: hold the two
steering pads, double-tap the cup for milk, and hold the cup for sugar.
In Chill, Easy Touch uses Auto Steam, firing only at targets lined up with
your spoon. Arcade adds a manual STEAM button. Select **Classic Touch** for
the buttons in the table; it also works with Auto Steam in Chill.

For the complete rules and rewards, see [Game design](docs/GAME_DESIGN.md).

## Options

- **Responsive tabletop presentation** automatically adapts to the available
  screen space. On widescreen displays without on-screen touch buttons (such as
  1280 × 800, 1280 × 720, 1440 × 900, 1920 × 1080 and 2560 × 1440), active cups,
  boss encounters and the leaf-settling ceremony use an **Immersive Tabletop**
  layout that moves the HUD into four corner cards so the teacup fills the full
  screen height. Between cups and on narrower displays or touch-button screens,
  the HUD returns to a compact tray above the cup with reachable thumb controls
  and a **Pause / Menu** button. **The Tea Break** holds pot details, tea and
  fortune explanations, settings, and controls. Required upgrade and Buy / Skip
  choices stay beside the game. The leaf reading reveals before details become
  available. Short landscape windows use a control rail beside the cup. The
  former Compact layout is now permanent; saved view preferences and
  `?view=compact|full` are ignored. The game cannot override Chrome's Desktop
  Site setting.
- **Mode** selects Chill or Arcade before starting a pot; it locks during play.
  Continue Your Pot uses the saved mode. `?mode=chill|arcade` overrides the preference.
- **Touch** chooses Easy or Classic Touch; in Chill, **Auto Steam** can be enabled
  with Classic Touch or a keyboard, and is enabled with Easy Touch. Arcade disables it.
  Both choices are remembered. URL overrides for one visit are
  `?touch=easy|classic` and `?autosteam=on|off` (Chill Easy Touch keeps Auto Steam on).
- **On-screen controls** (Tea Break → Controls & Settings) is Auto by
  default: touch buttons appear on phones and tablets and stay out of the way
  with a keyboard and mouse. **Show** or **Hide** overrides it and is
  remembered; hiding them gives the cup the extra width. Keyboard shortcuts
  and Easy Touch cup gestures always work.
- **Sound** is off by default. Turn it on for synthesized sound effects and
  the adaptive soundtrack with the speaker button (on the title screen, at the
  top of the game, and in the Tea Break), with <kbd>M</kbd> from anywhere, or
  with Sound in Controls & Settings. All three are one switch for music and
  effects together, and the choice is remembered in this browser.
- **Graphics** switches between high quality (full-resolution tea with
  glowing currents) and low quality for older machines. You can also add
  `?graphics=low` or `?graphics=high` to the URL.
- Add `?seed=<number>` to the URL to replay the same sequence of tea leaves.
- Add `?tea=<variety>` to brew only one tea, for practice: `green`,
  `earlGrey`, `chai`, `black`, `herbal`, or `house`. A practice tea is
  available from the first cup.

## Running locally

Prerequisites: [Node.js](https://nodejs.org/) 24 LTS (22.12 or newer also
works) and npm, which ships with Node.js. The project works on Windows,
macOS, and Linux.

```bash
git clone https://github.com/libertaine/Steeped-in-Trouble.git
cd Steeped-in-Trouble
npm ci
npm run dev
```

Then open the URL Vite prints (normally
<http://localhost:5173/Steeped-in-Trouble/>).

## Development commands

| Command | Purpose |
| --- | --- |
| `npm run dev` | Development server with hot reload |
| `npm run build` | Production build into `dist/` |
| `npm run preview` | Serve the production build locally |
| `npm run lint` | ESLint |
| `npm test` | Unit tests (Vitest) |
| `npm run test:watch` | Unit tests in watch mode |
| `npm run test:browser` | Complete Playwright regression against a fresh production build |
| `npm run test:browser:smoke` | Fast Chromium and mobile smoke checks |
| `npm run check` | Lint, unit tests, and build in one go |

Before running browser tests for the first time, install the browsers:

```bash
npx playwright install chromium firefox
```

On Linux you may also need `npx playwright install-deps` (requires sudo).

To run browser tests against the published site instead of a local build:

```bash
BASE_URL=https://libertaine.github.io/Steeped-in-Trouble/ npm run test:browser
```

On Windows PowerShell, run `$env:BASE_URL="https://libertaine.github.io/Steeped-in-Trouble/"; npm run test:browser`.

## Project documentation

- [Architecture](docs/ARCHITECTURE.md): how the code fits together, and how to
  add enemies, weapons, and fortunes
- [Game design](docs/GAME_DESIGN.md): creative direction, the full rules
  (secrets included, so beware of spoilers), and future ideas
- [Day testing](docs/DAYS_TESTING.md): practice shortcuts,
  deterministic tuning and human testing instructions
- [The Cup Remembers testing](docs/CUP_REMEMBERS_TESTING.md): fortune
  explanations, porcelain damage, Golden Leaves, save migration and
  playtesting instructions
- [Analytics](docs/ANALYTICS.md): the exact event contract, privacy behavior and
  limitations
- [Development](DEVELOPMENT.md): principles and full Windows/Ubuntu qualification
- [Contributing](CONTRIBUTING.md): branching, checks, and releases
- [Reference prototype](docs/reference/README.md): the preserved original and
  its differences from 0.1.0
- [Changelog](CHANGELOG.md)

## Privacy

This game uses cookie-free Umami analytics to estimate visits, game starts,
progress milestones, and active playtime. We do not send gameplay inputs,
scores, or saved games. The provider processes limited browser and network
information for aggregate reporting. Add `?analytics=off` to the game URL to
disable analytics: <https://libertaine.github.io/Steeped-in-Trouble/?analytics=off>.

The tracker loads only on the published page. It stays off if your browser
sends Do Not Track, and in local builds and automated tests. The game creates
no analytics identifiers, and its saves and records stay in your browser. Umami's
returning-visitor figures describe returning website visitors, not identifiable
players. See [docs/ANALYTICS.md](docs/ANALYTICS.md) for the details.

## Feedback

Bug reports and ideas are welcome in
[GitHub Issues](https://github.com/libertaine/Steeped-in-Trouble/issues).

## License

[MIT](LICENSE). The original SVG title illustration accompanies procedural
Canvas artwork; sound is synthesized at runtime. The game uses no third-party
art, fonts, audio, or runtime libraries, and it is not affiliated with or adapted from
any commercial arcade game.

## Support the Project

Enjoying Steeped in Trouble? If you'd like to help keep the kettle boiling, you
can [support development via PayPal](https://www.paypal.com/donate/?hosted_button_id=DRJD388WT8DAL).

Contributions are entirely optional. Playing the game, sharing it with others,
and reporting bugs or suggestions are just as appreciated.
