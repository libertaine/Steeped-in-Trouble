# Install, upgrade and save-import transactions

This records how the DECK-R3A standalone Linux edition keeps the last working
installation and the player's saves through failures and interruptions. The
player-facing guide is [docs/STEAM_DECK.md](../../docs/STEAM_DECK.md).

## Installation and upgrade (`desktop/linux/install.sh`)

The installer needs no root access and never changes SteamOS security settings
or Steam's files. It writes only the install folder `~/Applications/SteepedInTrouble`
(or `--dir`), sibling artefacts beside it and the desktop entry. It never
writes inside `~/.config/steeped-in-trouble`.

Before anything changes it:

1. Takes the sibling lock `.SteepedInTrouble.lock`. A second run exits 3.
2. Recovers any interrupted earlier run (below). Exits 5 if the state is ambiguous.
3. Refuses unsafe destinations: empty or relative paths, `/`, home, system
   folders, the saves folder or anything overlapping it, symlinked targets,
   symlinked parents or XDG folders, occupied or unexpected folders, and
   installations with added or changed files. Exit 2.
4. Verifies the extracted package strictly: no links or special files; the exact
   file set and SHA-256 of every file match the inventory; executables are
   executable; the manifest, source commit, build kind and save-validator hash
   agree; documentation and artwork are present. Exit 4.
5. Refuses a downgrade unless `--allow-downgrade` is given (exit 2), and a running
   game (exit 3).
6. Checks free space for a full copy plus 16 MiB (exit 6).

The transaction journal `.SteepedInTrouble.txn` (version 2) is written atomically
(temporary file, `sync`, rename). It names the staging folder, the backup path, a
random 128-bit nonce, the previous state (`none`, `empty` or `install`) and the
phase.

| Phase | Work done in the phase | Recovery on the next run |
| --- | --- | --- |
| `staging` | Copy into `.SteepedInTrouble.staging.<random>/tree`, verify it again, `sync` | Remove the owned staging folder; the old installation was never touched |
| `swapping` | Move the old installation to `.SteepedInTrouble.previous.<token>`, promote the staged tree, check executables, register the desktop entry | Before promotion: move the backup back. After promotion: move the new tree aside and restore the backup. A first install is undone |
| `committed` | Remove the backup, staging folder and journal | Roll forward: verify the new installation, finish removing the backup |

Recovery acts only on artefacts the journal names, or on staging folders that
carry the Steeped staging marker. Anything else (a second backup, foreign
files, planted links, an unknown phase or a journal for another path) stops the
installer with exit 5 and deletes nothing. DECK-R2 left no journal; its
interrupted states are recovered by the DECK-R2 rules, which are kept.

A failure or signal (`HUP`, `INT`, `TERM`) before the commit restores the
previous installation and exits 1 (or 129/130/143 for signals). A cleanup
failure after the commit leaves a working new installation and exits 7; running
the installer again finishes the cleanup.

## Uninstallation (`desktop/linux/uninstall.sh`)

The uninstaller removes only inventory files whose contents still match, and
the desktop entry and icon that carry this installation's ownership marker. It
never follows links, refuses masquerading, symlinked or unexpected targets
and parents, and keeps added or changed files (it lists them). It never removes
saves and has no option to do so. Steam shortcuts are removed by the player
inside Steam. An interrupted install must be finished with `install.sh` first
(exit 5); owned staging folders and committed backups are cleaned up.

## Save export and import (`desktop/save-transfer.cjs`, `desktop/saves.cjs`)

Transfers run in a hidden window on the game's own origin, under the
single-instance lock, so they read and write the same Local Storage as the
game. A running game makes them exit 3 without changes.

Export writes a JSON bundle with format, version, game version, edition, save
schemas, the entries and their SHA-256. It writes through a synced temporary
file, never replaces an existing file, reads the result back, and leaves the
saves unchanged.

Import:

1. Reads at most 1 MiB, refuses links, folders, non-UTF-8 and malformed JSON,
   validates every field and every entry with the game's own validators (Schema 8
   checkpoint and mode records included), and refuses future formats and schemas.
   Exit 4, nothing written.
2. Plans the complete replacement. Existing saves that would change need
   `--overwrite` (exit 2 otherwise). Identical saves are left alone.
3. Writes a backup of the current saves to `save-backups/` (exit 1, nothing
   changed, if that fails).
4. Writes the journal `steeped-save-import-journal.json` holding the before and
   after images (`prepared`), applies the entries, flushes, verifies every value,
   and marks the journal `committed`.
5. On a failure it restores and verifies the before image (exit 1), or keeps the
   journal for the next launch (exit 5).

The next launch, export or import finishes a committed journal (after image)
or rolls back any other (before image) before doing anything else, then removes
the journal.

## Exit codes

| Code | `install.sh` | `uninstall.sh` | Save export and import |
| --- | --- | --- | --- |
| 0 | Installed, upgraded or reinstalled | Removed | Done |
| 1 | Failed; previous installation unchanged or restored | Failed part-way | Failed; saves unchanged, or restored and verified |
| 2 | Refused (unsafe or occupied folder, option, downgrade) | Refused | Refused (file exists, `--overwrite` needed) |
| 3 | Busy (game or another install running) | Busy | Game running |
| 4 | Package incomplete or damaged | — | Backup file invalid |
| 5 | Interrupted earlier operation needs attention | Finish the install first | Interrupted import needs attention |
| 6 | Not enough free space | — | No saves to export |
| 7 | Installed; temporary files remain | — | — |
