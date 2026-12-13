# DECK-R3A physical upgrade acceptance (owner)

This check upgrades the accepted DECK-R2 installation on your Steam Deck in
place, keeping your progression. **Do not uninstall DECK-R2 and do not delete or
reset any saves** before or during this check. Nothing here simulates failures;
destructive cases were tested on disposable copies.

| Candidate | Value |
| --- | --- |
| Archive | `steeped-in-trouble-v0.29.0-linux-x64.tar.gz` |
| Size | 126,449,525 bytes |
| SHA-256 | `1b0a1f143aa8360a1732968878e4c1820d5a37d019e53ffba86c3f76ba04882b` |
| Source commit | `43ab9f6478aeaad18d675969338b19254a2dd6d8` |
| Upgrades | DECK-R2 (`e7ceffd5…930d`) in `~/Applications/SteepedInTrouble` |

Report the SteamOS version, Deck model (LCD or OLED), display setup, and for any
failed step what the game or command showed.

## Hosting the download on the Windows PC (owner-started, temporary)

No download server is running. When you are ready, start one in PowerShell on
the Windows PC. It refuses to start unless the archive matches the approved
SHA-256, serves only the four approved files, and stops by itself after 60
minutes (Ctrl+C stops it sooner). Port 4417 was free when this guide was
written; the commands check again and stop if it is not.

```powershell
$dir  = 'D:\Projects\_scratch\steeped-in-trouble\deck-r3a-20261212\delivery'
$pkg  = 'steeped-in-trouble-v0.29.0-linux-x64'
$sha  = '1b0a1f143aa8360a1732968878e4c1820d5a37d019e53ffba86c3f76ba04882b'
$port = 4417
if ((Get-FileHash "$dir\$pkg.tar.gz" -Algorithm SHA256).Hash.ToLower() -ne $sha) { throw 'Archive does not match the approved SHA-256' }
if (Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue) { throw "Port $port is in use; choose another free port" }
& 'D:\Projects\_tools\node-v24.22.1-win-x64\node.exe' `
  'D:\Projects\_worktrees\steeped-in-trouble\v0.29.0-deck-r3a\research\v0.29.0-deck-r3a\lan-server.mjs' `
  $dir 192.168.4.40 $port $pkg $sha 60
```

If you used a different port, use it in step 4 too.

## Steps

| # | Step | Owner result |
| --- | --- | --- |
| 1 | **Record version and launcher.** In Desktop Mode, close the game and run `~/Applications/SteepedInTrouble/steeped-in-trouble --app-version` in Konsole. DECK-R2 prints `Steeped in Trouble 0.29.0-deck-r2, Electron 45.6.1, Chromium 156.0.8078.129`; note what it prints. In Steam, note the shortcut's Target and Launch Options. | |
| 2 | **Non-default state.** In Gaming Mode, note your current pot (cup and round on **Continue**), mode, sound setting, a best score or round, and one other setting you changed. Exit the game with **Exit Game**. | |
| 3 | **Back up your saves (game closed).** In Konsole: `cp -a ~/.config/steeped-in-trouble ~/steeped-r2-saves-backup` then `diff -r --no-dereference ~/.config/steeped-in-trouble ~/steeped-r2-saves-backup && echo BACKUP-OK`. It must print `BACKUP-OK` (`--no-dereference` avoids false failures on dangling Chromium `Singleton*` symlinks). If `~/steeped-r2-saves-backup` already exists, use a new name in both commands. Leave this copy in place. | |
| 4 | **Download the exact candidate** (Konsole, the PC server running): see the commands below. | |
| 5 | **Checksum.** The `sha256sum -c` line below must print `OK`. If not, stop and report. | |
| 6 | **Upgrade.** Run the installer as below. It should report `upgraded from 0.28.0 to 0.29.0` and `echo $?` should print `0`. | |
| 7 | **Steam shortcut.** Without changing it, launch the same Steam shortcut in Gaming Mode. Then, in Desktop Mode, `--app-version` (step 1) should print `Steeped in Trouble 0.29.0 (standalone-linux-x64, source 43ab9f6478ae)`. | |
| 8 | **Progression and settings preserved.** Everything noted in step 2 is unchanged, and **Continue** resumes the same pot. | |
| 9 | **Fullscreen and HUD.** Fullscreen with no borders or clipping; the larger cup and Treatment C HUD as accepted in DECK-R2. | |
| 10 | **All controls.** Left stick or D-pad steer; R2 fires Steam; L2 Milk; X Multishot; A confirms; B backs out; Menu pauses and resumes; View toggles sound. | |
| 11 | **Controller-only navigation.** Title, Field Guide, Settings, Tea Break, restart and return to title without touch or keyboard. | |
| 12 | **Airplane Mode.** Enable it, launch, finish a cup, exit, relaunch and continue. | |
| 13 | **Sleep and wake.** Sleep during a cup (once while holding R2) and wake. The cup stays paused; after releasing and pressing Menu, play continues without accidental shots or power-ups; audio returns. | |
| 14 | **Reboot.** Reboot (Airplane Mode still on) and confirm the game, saves and settings. | |
| 15 | **Clean exit.** **Exit Game** from the title and from Tea Break returns to Steam. | |
| 16 | **Dock or TV.** If available: fullscreen, controls, performance and audio on the external display. | |
| 17 | **Export and import.** With the game closed, run the export and import commands below. The export prints the entry count and a SHA-256; importing the same file prints `Your saves already match … Nothing was changed.` | |
| 18 | **Performance.** Play normally for a few minutes; compare with DECK-R2. | |

Steps 4–6 in Konsole (Desktop Mode). The folder must be new; if it exists,
choose another name.

```sh
(
  set -e
  mkdir "$HOME/Downloads/steeped-deck-r3a"
  cd "$HOME/Downloads/steeped-deck-r3a"
  package=steeped-in-trouble-v0.29.0-linux-x64.tar.gz
  curl -fL -o "$package" "http://192.168.4.40:4417/$package"
  printf '%s  %s\n' 1b0a1f143aa8360a1732968878e4c1820d5a37d019e53ffba86c3f76ba04882b "$package" | sha256sum -c -
  mkdir extracted
  tar -xzf "$package" -C extracted
  ./extracted/steeped-in-trouble-v0.29.0-linux-x64/install.sh
); echo "exit code $?"
```

Step 17 (game closed):

```sh
backup="$HOME/steeped-saves-r3a-check-$(date +%Y%m%d-%H%M%S).json"
~/Applications/SteepedInTrouble/steeped-in-trouble --export-saves="$backup"; echo "export exit $?"
~/Applications/SteepedInTrouble/steeped-in-trouble --import-saves="$backup"; echo "import exit $?"
```

Both exit codes should be `0`. Do not add `--overwrite`.

If any step fails, stop, keep everything as it is (including
`~/steeped-r2-saves-backup`) and report. Do not uninstall, reinstall or delete
anything.

Overall verdict:

Notes:
