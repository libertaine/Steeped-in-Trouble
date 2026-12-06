# Development

Steeped in Trouble is a small, experimental arcade game. Work on it should
feel like making a game, not running a program.

1. **Gameplay takes priority.** Spend effort on responsiveness, visual
   effects, interesting mechanics, and fun.
2. **Keep changes small.** Implement features in focused commits. A short
   commit message or PR description is enough; no planning documents.
3. **Use the tests we have.** Keep the existing tests and CI green. Add a
   test when you introduce a new mechanic or fix a bug that could plausibly
   come back. Routine changes don't need test matrices, simulation
   comparisons, or collected evidence.
4. **Avoid unnecessary process.** No research phases, multi-agent reviews,
   qualification gates, evidence archives, acceptance reports, or separate
   implementation and verification teams. Don't document every minor tweak.
5. **Prefer simple solutions.** Stay with vanilla JavaScript and Canvas. Add
   a framework or dependency only when it clearly earns its place. Don't
   optimize or abstract working code before there's a reason.
6. **Experiment freely.** Try ideas quickly and throw them away if they
   aren't fun. Experiments don't need architectural review or permanent
   documentation.
7. **Keep releases simple.** Bump the version, add a line to the changelog,
   tag, and create a normal GitHub release.

For commands and code structure, see the [README](README.md) and
[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## CI: fast feedback and full qualification

Ordinary PRs and merges to `main` run ESLint, all unit tests and a production
build on Ubuntu and Windows. Browser smoke runs on Ubuntu against the production
build at the Pages base path: `npm run test:browser:smoke`. It selects existing
`@smoke` tests on Chromium and mobile Chromium, currently **35 executions**
(23 desktop, 12 mobile), rather than the complete 444-execution matrix.

The selection covers startup/assets, title/instructions, keyboard gameplay,
Classic and Easy Touch, Milk/Sugar/Strainer depletion, cracks/repairs and loss,
pause/focus, reading/upgrades, continued saves and denied storage, special-mode
entry/return, and phone visibility. Tags select cases explicitly; shared resource
tests contribute three executions per selected project. Test bodies, assertions,
timeouts, retries and the full browser project definitions are unchanged.

Documentation-only PRs and pushes skip test execution and dependency/browser
installation. The existing named check jobs still run a successful explanatory
step, so required checks do not remain pending. The allowlist is deliberately
small: root README/CHANGELOG/CONTRIBUTING/DEVELOPMENT Markdown, Markdown under
`docs/` except `docs/reference/`, and PNG/JPEG/GIF/WebP under `docs/images/`.
Any other path, mixed docs/code change, unavailable comparison base, or manual
CI dispatch runs fast validation. Renames inspect both old and new paths.
Runtime assets, dependencies, tests and workflow/configuration changes always
run checks. No workflow-level path filters are used.

### Full regression and releases

Install Chromium and Firefox with `npx playwright install chromium firefox`.
For local release qualification, run `npm run lint`,
`npm run test:unit:release`, `npm run build` and `npm run test:browser:release`.
The release browser configuration builds and serves this checkout, uses two
workers and disables retries. It forbids focused tests and requires every case
to pass on its first attempt across all three projects. If browser case counts
change intentionally, update the expected counts in
`tests/qualification/browser-reporter.js` and review the inventory diff.
The ordinary browser and smoke commands retain their developer retry settings.

The release inventory includes 279 desktop Chromium, 279 desktop Firefox
and 191 Chromium touch-emulation cases. Each runs the five
[tabletop browser cases](tests/browser/tabletop.spec.js) on the production build.
The desktop projects also run eight [boss cases](tests/browser/bosses.spec.js).
Chromium touch emulation runs two [mobile boss cases](tests/browser/mobile-bosses.spec.js).
See the [GAME-R2 integration report](docs/qualification/GAME_R2_REPORT.md)
and [owner acceptance](docs/ACCEPTANCE-GAME-R1.md) for the accepted mechanics.

Local preview qualification uses `127.0.0.1` for the Vite listener,
Playwright readiness URL and browser base URL. A busy port fails the preview
startup. `BASE_URL` still selects an external site for the ordinary browser
command. Release qualification builds and tests the checkout it was given.

While the preview is up, the release runner samples listeners, process
identity, socket states and available host resources to
`coverage/preview-network.jsonl`. On Windows the samples include localhost
resolution, dynamic port ranges and TCP/IP event 4231. Use the failure
timestamps and retained Playwright trace to correlate a refused request.
Sampling errors are recorded independently of the browser result.

After building, run `node tests/qualification/preview-stress.js` to compare
localhost with explicit IPv4 in two repeated arms per treatment. Its
artifacts include a successful supplied-`BASE_URL` run and an expected
failure for an intentionally missing image in a private build copy. Set
`preview_network_experiment=true` when dispatching Full regression to run
the comparison on Windows and Ubuntu alongside the full matrix.

On GitHub, choose **Actions → Full regression → Run workflow**. Select the
workflow branch and supply a branch, tag or full commit SHA in `ref` (blank uses
the selected workflow ref). CLI equivalent after this workflow is on `main`:

```sh
gh workflow run full-regression.yml --ref main -f ref=FULL_CANDIDATE_SHA
```

The workflow resolves the candidate once, verifies the checkout in each job and
records its full SHA. Ubuntu and Windows each run lint, all unit tests, a build
and the strict browser suite. The reusable workflow reports a qualified SHA
only after both runners succeed.
Before the new workflow reaches `main`, or for convenient PR qualification,
add the `full-regression` label to the PR. Subsequent commits rerun it while the
label remains. This tests the PR head; ordinary fast CI tests GitHub's merge ref.
A passing head run does not qualify a different merge commit.

After owner authorization, qualify the final versioned `main` commit before
pushing its annotated `vX.Y.Z` tag. The tag name must match `package.json`.
The first run of the tag-creation event calls full regression and matches its
successful output to the event SHA before building the Pages artifact. The build
and deploy jobs require the annotated tag to resolve to that SHA, the SHA to
remain current on `main`, and the version to be the highest stable tag in that
history. The deploy job refreshes these checks before publishing the artifact.
Confirm the tagged workflow and live assets before publishing the GitHub Release.

Main pushes run fast CI. Tag creation is the only deployment trigger in this
workflow. A failed, cancelled or incomplete tag gate keeps the current Pages
site in place. Keep existing tags and diagnose failures before requesting
authorization for a newly versioned candidate. Actions can replay historical
workflow definitions from before this policy. Leave historical Pages runs
untouched, including the v0.26.0 publication hold.

Check names `Browser smoke tests` and `Lint, unit tests, build (ubuntu-latest)` /
`(windows-latest)` are retained for existing protection settings. The browser
name now accurately describes its scope. Do not require the optional full jobs
on every PR. The effective repository ruleset on `main` already requires exactly
these three fast check names, so no settings changes are needed. (The separate
classic-protection endpoint reports none.) This change does not modify rules.

When a run fails, open the failing step first. An assertion failure has a test
name and expected/actual output; failed browsers upload a seven-day HTML report
with retained failure traces. Checkout, npm install, browser installation or
runner startup failures are workflow/environment failures, not passing tests.
Keep the initial failure evidence and diagnose its cause. A cancelled,
incomplete or retry-only result leaves release qualification open.

### Measured CI baseline

Successful PR run [41481004353](https://github.com/libertaine/Steeped-in-Trouble/actions/runs/41481004353)
on `42dc3c9` (PR #35) took **30m 39s** from creation to completion: 370 browser
executions (29m 42s test step; 30m 36s browser job), plus 860 unit tests on each
OS. Ubuntu lint/unit/build took 50s; Windows took 83s. Successful main deployment
[41462846657](https://github.com/libertaine/Steeped-in-Trouble/actions/runs/41462846657)
took 22m 49s including Pages. Compare optimized Actions runs with these actual
times; local timings are not equivalent to hosted-runner savings.

Optimized PR run [41491426680](https://github.com/libertaine/Steeped-in-Trouble/actions/runs/41491426680)
on implementation commit `4c3fd525a5f32202604cdf3184d3e8c7391b12ae` passed in
**3m 17s** including classification and runner startup: **89.3% less elapsed time**
than the baseline PR. Its 33 browser executions passed in 1m 31s (2m 5s browser
job). Ubuntu and Windows each passed 860 unit tests; their lint/unit/build jobs
took 49s and 73s. These are individual measured runs, not a long-term average.

## Local progress

The saved pot and mode records live on the browser origin. See
[Continue Pot and local records](docs/ARCHITECTURE.md#continue-pot-and-local-records)
for the current save schema and [historical recovery](docs/RETIRED_JOBS.md)
for legacy job records and release sources.
