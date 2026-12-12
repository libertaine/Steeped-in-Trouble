# Mini Drifters reuse matrix (DECK-R3A)

Reference: Mini Drifters `d127e2d2ad37ff734573387e8514ad2abc1658cd`, the
independently qualified v0.12.0 Steam Deck source (DECK-R3D, released as
v0.12.0). Files were read from that exact revision of the public repository. No
Git command ran in, and no file changed in, any Mini Drifters checkout or worktree.
Mini Drifters is MIT licensed; Steeped in Trouble keeps its notice in
`desktop/LICENSE.mini-drifters` and ships it as `LICENSE.mini-drifters`.

Nothing was copied verbatim. Mini Drifters identifiers, paths, storage keys,
schemas, artwork and configuration were not reused. Each Steeped implementation
is its own, written against Steeped's layout, Schema 8 checkpoint and existing
DECK-R2 code, and verified by Steeped's own tests.

| # | Component | Mini Drifters source at `d127e2d` | Compatibility | Steeped adaptation | Licence | Decision | Steeped verification |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | Runtime pinning | `desktop/electron-runtime.json` | Same Electron 45.6.1 Linux x64 ZIP and SHA-256 | Kept from DECK-R2; builder verifies the pin and records Chromium and Node versions | MIT notice kept | Reuse (unchanged since DECK-R2) | Pin matches upstream `SHASUMS256.txt`; provenance and `--app-version` record it |
| 2 | Package construction | `desktop/scripts/build-linux-x64.mjs`, `verify-linux-package.sh` | Different language and layout | Python builder: production vs research names, git-archive source verification, normalized tar, manifest, inventory, provenance, artwork and icon dimension checks | MIT notice kept | Adapt the design | Two builds of one commit are byte-identical; `package.py` |
| 3 | Installation | `desktop/linux/install.sh` | Same POSIX approach and XDG layout | Steeped install root, save-overlap and symlink refusals, strict source and staged inventory checks | MIT notice kept | Adapt (DECK-R2 base) | `installer-safety.py` I/S/D cases |
| 4 | Transactional upgrade | `install.sh` lock, staging, backup, rollback, recovery | Mini Drifters recovers from sibling names | Adds a versioned journal (phase, nonce, staging, backup) written atomically, so recovery restores before commit and rolls forward after it; downgrade refusal; space preflight; distinct exit codes | MIT notice kept | Adapt and extend | K01–K09 SIGKILL at each step; F/N/A cases |
| 5 | Rollback and recovery | `install.sh` interrupted-upgrade recovery; `test-linux-filesystem-safety.py` fault cases | Same failure classes | Recovery of DECK-R2 (no journal) and DECK-R3A (journal v2) states; ambiguous states are left untouched with exit 5 | MIT notice kept | Adapt | K08 (DECK-R2 installer killed), A01–A05 |
| 6 | Save export and import | `desktop/main.cjs` `--export-saves`, `--import-saves`, `--overwrite`, preimage journal | Same CLI style; different keys, schemas and origin | Steeped's 7 keys and Schema 8 validators bundled from game code; whole-bundle validation; pre-import backup; journal `prepared`→`committed`; recovery at next launch or transfer; distinct exit codes | MIT notice kept | Adapt the design | 74 unit tests; `save-transfer-e2e.py` 23 cases with the packaged runtime |
| 7 | Uninstallation | `desktop/linux/uninstall.sh` | Same ownership model | Never follows links; inventory hash check keeps changed files; interrupted-state cleanup only for owned staging or committed backups; no save purge option | MIT notice kept | Adapt (DECK-R2 base) | U01–U18 |
| 8 | Desktop entry | `install-desktop-entry.sh` | Same XDG desktop and icon paths | Steeped ID and ownership marker; stale temporary cleanup | MIT notice kept | Adapt (DECK-R2 base) | I/D/U cases; `desktop-file-validate` |
| 9 | Steam integration | `docs/STEAM_DECK.md`, `desktop/assets/steam-artwork/README.txt` | Same manual non-Steam workflow | Steeped artwork (existing four images), Steeped guide; Steam configuration is never edited | MIT notice kept | Adapt the workflow; no files | Artwork dimensions in builder and `package.py` |
| 10 | Network isolation | `desktop/main.cjs` service suppression, deny policy, spellcheck off | Same Electron | Kept from DECK-R2; transfers run in a hidden window under the same policy | MIT notice kept | Reuse (DECK-R2) | Connected and network-less NetLogs; W01 |
| 11 | Linux qualification | `.github/workflows/standalone-linux.yml`, `.github/scripts/verify-hosted-linux-*.{py,sh}` | Same Ubuntu 24.04 AppArmor limit | Least-privilege workflow, pinned actions, scoped AppArmor profiles by path, no package upload | MIT notice kept | Adapt | Local contained WSL lab; hosted run outstanding (no push authorized) |
| 12 | Release staging | `.github/workflows/stage-standalone-release.yml` | Manual, environment-protected, exact-artifact promotion | Not implemented: publication is not authorized in DECK-R3A | — | Defer to an authorized release phase | Qualification workflow uploads no package bytes |
| 13 | Automated tests | `desktop/scripts/test-linux-filesystem-safety.py`, `test-electron-remediation.mjs` | Same fault-injection idea | `installer-safety.py` (77 cases), `save-transfer-e2e.py` (23), unit tests (74), `package.py`, `runtime.sh` | MIT notice kept | Adapt | See DECK-R3A qualification records |

## Mini Drifters findings carried as regression requirements

| Historical Mini Drifters failure | Steeped regression coverage |
| --- | --- |
| Upgrade erased saves | I03, K08 and P01: DECK-R2 install and real DECK-R2-written saves upgraded, saves byte-identical and resumable |
| Uninstall followed a symlink | U04–U07, U10, A04 |
| Failed import overwrote saves | M02, M04, M06, M07, R01–R09 |
| Controller failed after resume | `runtime.sh` renderer probe: three simulated suspend/resume cycles with held input, neutral release and deliberate resume; physical check in the upgrade guide |
| Spellcheck network traffic | Spellcheck disabled in the session and asserted by the renderer probe; NetLogs show no requests |
| Release staging gaps | No staging in DECK-R3A; workflow cannot publish or upload package bytes |
| Hosted Linux sandbox failures | Sandbox fields asserted (`NoNewPrivs`, seccomp, no capabilities); AppArmor scoped by path, never `--no-sandbox` |
