# DECK-R1 qualification evidence

- **Candidate** `fc9aa797c7a4e6cac496455df9e886a9ed9faa39`
- **Host** Windows x64, Node `24.22.1`, Playwright Chromium `156.0.8078.4` and Firefox `157.0`. Playwright served the normal production build on the loopback address. The standalone HTML probe loaded its exact file inside an offline browser context.

| Check | Result | Retained evidence |
| --- | --- | --- |
| ESLint | Pass | [Lint log](../../tmp/deck-r1-evidence/fc9aa79-release-01/lint.log) |
| Release unit gate | 1,276 / 1,276 passed, with zero failures, skips or todos | [Unit log](../../tmp/deck-r1-evidence/fc9aa79-release-01/unit.log) · [Unit JSON](../../tmp/deck-r1-evidence/fc9aa79-release-01/unit.json) |
| Production Vite build | Pass | [Build log](../../tmp/deck-r1-evidence/fc9aa79-release-01/build.log) · [Build SHA-256 inventory](../../tmp/deck-r1-evidence/fc9aa79-release-01/dist-sha256.csv) |
| Release browser matrix | 786 / 786 first-attempt passes in 51.1 minutes. Chromium 297 / 297, Firefox 297 / 297 and mobile Chromium 192 / 192. Zero retries, failures or skips. Exit 0. | [Browser log](../../tmp/deck-r1-evidence/fc9aa79-release-01/browser.log) · [HTML report and captures](../../tmp/deck-r1-evidence/fc9aa79-release-01/html/index.html) · [Preview network samples](../../tmp/deck-r1-evidence/fc9aa79-release-01/preview-network.jsonl) |
| Portable artifact | 574,010 bytes. SHA-256 `c0d788a9d99e170528ad55a5b6fae5ae7f9438499e0d8a593fc190b0c2452664`. | [Build identity](../../tmp/deck-r1-evidence/fc9aa79-portable-build.log) · [Artifact checksum](../../tmp/deck-r1-evidence/portable/Steeped-in-Trouble-DECK-R1-fc9aa797c7a4.html.sha256) |
| Offline file, Web Audio and full screen | Pass in default Chromium, permissive Chromium and default Firefox. | [Raw portable probe results](../../tmp/deck-r1-evidence/fc9aa79-portable-probe/summary.json) |
| Boss warning presentation | Kettleby's whistle count-in and HUD fit at all four requested resolutions in Chromium and Firefox. | [Eight measurements](../../tmp/deck-r1-evidence/fc9aa79-boss-warning/summary.json) · [1280 × 800 capture](../../tmp/deck-r1-evidence/fc9aa79-boss-warning/chromium-1280x800.png) · [Probe script](../../tmp/deck-r1-evidence/fc9aa79-boss-warning/check.mjs) |
| Physical Steam Deck, native Linux and hosted exact-SHA CI | Pending. This DECK-R1 run exercised Windows browsers and simulated gamepads. | [Owner form](HUMAN_ACCEPTANCE.md) |

## Coverage and interpretation

- The reader unit tests cover unsupported mappings, detection with a held control, opposites, exact press/release boundaries, separate movement and navigation thresholds, simultaneous actions, one-shot resource edges, stable active-pad selection and reconnection.
- Browser controller tests cover held Steam stopping on release, Milk and Multishot inventory, source arbitration, an actually trusted touch interaction in a hybrid context, saved explicit preferences and checkpoint Auto Steam, delayed pads, disconnects, focus-loss detection, a simulated host wake with focus retained, and a frame gap. Menu tests drive title and save flows, training, upgrade cards, disabled shortage choices, Day choices, Tea Break, settings, focus restoration and restart through the Gamepad API poll path.
- Controller R2 drives the real precision, carom and four boss counterattack tests. The tests use deterministic encounter setups and normal input/actions, with no modifications to the gameplay sources. They measure Daily Grind Return to Sender, Mycelium Manager Reply All, Maestro Kettleby Cork and Steepini's marked-card counter. Existing gameplay, checkpoint, audio and browser coverage remain in the release inventory.
- The presentation suite checks 1280 × 800, 1280 × 720, 1440 × 900 and 1920 × 1080, with Field Guide/gameplay and Tea Break screenshots. It checks canvas bounds before and after Tea Break, prompt visibility, focus ring, access to below-fold graphics and the restored Guide focus. Separate boss checks capture introductions. The file probe entered actual browser fullscreen after a trusted click and checked the canvas remained within bounds.
- In default Chromium and Firefox, controller input started and played the game from `file://` while the audio context stayed suspended and browser user activation remained false. With one trusted click, both entered fullscreen and the audio context ran. Permissive Chromium initialized audio from the controller alone. It created 18 music oscillators before firing and 27 after the combat segment. The same probe measured two Steam volleys, one Milk and one Multishot, and controller pause and resume. All file cases reported a secure context, an available native Gamepad API before injection, zero page errors and zero page-attributed external requests. Browser-process background traffic remains a standalone qualification concern. [Browser autoplay reference](https://developer.mozilla.org/en-US/docs/Web/Media/Guides/Autoplay)
- The retained DECK-R0 Windows Electron probe verified controller-compatible Web Audio policy and local checkpoint reload in a feasibility runtime. The final DECK-R1 file probe exercised browsers. Physical audio, button feel, device discovery and sleep/wake await Deck testing. [R0 test results](../v0.29.0-deck-r0/DECK_R0_TEST_RESULTS.md)
- The release suite regenerated 30 tracked reference images. Their generated bytes are archived under `generated-reference-images` in the release evidence, and the repository images were verified against the candidate after restoration. Original R0 evidence remained in its worktree. [Generated image checksums](../../tmp/deck-r1-evidence/fc9aa79-release-01/generated-reference-sha256.csv) · [R0 evidence checksums](../../tmp/deck-r1-evidence/r0-retained-sha256.csv)

## Failed attempts and corrections

| Evidence | Observation and disposition |
| --- | --- |
| [Initial check](../../tmp/deck-r1-evidence/initial-check.log) | One unit failure classified the new `multishot` URL parameter. It now belongs to the analytics-excluded evaluation parameters. The focused and full unit reruns passed. |
| [Focused invocation 01](../../tmp/deck-r1-evidence/focused-01/run.log) | Put the test filter before the variable-length project options so the CLI treats the path as a filter. |
| [Focused invocation 02](../../tmp/deck-r1-evidence/focused-02/run.log) | Firefox crashed at page creation under the workspace sandbox. Chromium exposed an app defect where the window capture listener mistook control focus changes for window blur. The listener now receives window blur without capturing element blur. Subsequent dual-engine runs used normal browser process permissions. Release preview diagnostics use a process-scoped `RemoteSigned` setting for the repository's local PowerShell script. |
| [Focused run 03](../../tmp/deck-r1-evidence/focused-03/run.log) | Both engines reproduced a mixed-source Multishot duplicate after the initial 120 ms guard elapsed while the button remained held, plus missing initial Game Over focus. Both were corrected and passed in the next focused run. |
| [Focused run 04](../../tmp/deck-r1-evidence/focused-04/run.log) | 32 passed. Two Firefox presentation cases reached the second A before the intended startup sequence because the harness could press before sampling neutral. The harness now gives each fresh press two polling frames at its current state and asserts that the Field Guide has focus before the second A. |
| [Superseded candidate run](../../tmp/deck-r1-evidence/04de6ca-release-01/browser.log) | Prior SHA `04de6ca3bfc6e1b5a8c63231d772b4b261c88b20` passed lint, unit and build. The browser run was canceled when review found a focus-loss edge case where the controller API could report loss of focus before a blur event. The final SHA detects the polling transition itself and adds a regression check. |
| [Superseded Field Guide regression](../../tmp/deck-r1-evidence/f778f79-release-01/browser.log) | Prior SHA `f778f7923fed45a426d20a76807c9fa8fb1efc68` passed lint, unit, build and portable checks. The browser run exposed a second Field Guide footer in the exact baseline copy check. The corrected candidate updates the existing title and guide captions in place and retains the original assertions. The prior browser run was stopped, with its failure trace retained. |
| [First portable probe](../../tmp/deck-r1-evidence/portable-probe-01.log) | The probe assumed Chromium's legacy `user-gesture-required` flag would block Web Audio. In this revision it did not. The default browser policy did block Web Audio. The corrected probe uses the measured default for the gesture gate, the explicit permissive policy for controller-only audio, and Firefox defaults. Both engines passed on the final artifact. |

## Reproduction

Run from the DECK-R1 worktree with the candidate checked out. The release browser command uses its pinned project inventory and zero retries. A fresh output path preserves the retained run.

```powershell
$env:PATH = "D:\Projects\_tools\node-v24.22.1-win-x64;$env:PATH"
npm.cmd ci
npm.cmd run lint
npm.cmd run test:unit:release
npm.cmd run build
$env:PLAYWRIGHT_PORT = '4198'
$env:PSExecutionPolicyPreference = 'RemoteSigned'
$env:PREVIEW_NETWORK_LOG = 'tmp/deck-r1-reproduction/preview.jsonl'
$env:PLAYWRIGHT_HTML_OUTPUT_DIR = 'tmp/deck-r1-reproduction/html'
npm.cmd run test:browser:release -- --output tmp/deck-r1-reproduction/results
node research/v0.29.0-deck-r1/build-portable.mjs
node research/v0.29.0-deck-r1/check-portable.mjs tmp/deck-r1-evidence/portable/Steeped-in-Trouble-DECK-R1-fc9aa797c7a4.html tmp/deck-r1-reproduction/portable
```
