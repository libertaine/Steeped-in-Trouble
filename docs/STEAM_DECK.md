# Steeped in Trouble on Steam Deck and Linux

This is the offline Linux x86-64 edition of Steeped in Trouble. It runs natively on SteamOS without Proton and without root access, and it never connects to the internet. It needs no account, sends no analytics and does not check for updates.

The commands below are for **Konsole** in Desktop Mode. Copy each one as written.

| What | Where |
|---|---|
| Game files | `~/Applications/SteepedInTrouble` |
| Your saves and settings | `~/.config/steeped-in-trouble` (or `$XDG_CONFIG_HOME/steeped-in-trouble`) |
| Launcher entry | `~/.local/share/applications/steeped-in-trouble.desktop` |

Installing, upgrading and uninstalling never touch your saves.

## Install

1. In Desktop Mode, download `steeped-in-trouble-v0.29.0-linux-x64.tar.gz` and its `.sha256` file into `~/Downloads`.
2. Check the download, then extract it into a new folder and run the installer:

   ```sh
   cd ~/Downloads
   sha256sum -c steeped-in-trouble-v0.29.0-linux-x64.tar.gz.sha256
   mkdir -p steeped-0.29.0 && tar -xzf steeped-in-trouble-v0.29.0-linux-x64.tar.gz -C steeped-0.29.0
   ./steeped-0.29.0/steeped-in-trouble-v0.29.0-linux-x64/install.sh
   ```

   `sha256sum` must print `OK`. If it does not, delete the download and fetch it again. Extract the archive in your home folder, not on a FAT32 or exFAT card, so the program files keep their permissions.
3. The installer checks every file in the package before it changes anything. It then copies the game to `~/Applications/SteepedInTrouble` and adds **Steeped in Trouble** to the application menu.

To install somewhere else, pass `--dir`, for example `./install.sh --dir "$HOME/Games/Steeped in Trouble"`. The installer refuses folders that already hold other files, your home folder, system folders, and anything inside your saves folder.

## Add it to Steam

1. In Desktop Mode, open Steam and choose **Games → Add a Non-Steam Game to My Library**.
2. Tick **Steeped in Trouble** and choose **Add Selected Programs**. If it is not listed, choose **Browse** and select `~/Applications/SteepedInTrouble/steeped-in-trouble`.
3. Open the shortcut's **Properties**. Leave **Compatibility** (Proton) switched off.
4. Return to Gaming Mode. On the game's page open **Controller settings** and choose the **Gamepad with Joystick Trackpad** layout.

The game starts fullscreen. Add `--windowed` to the shortcut's launch options for a desktop window; F11 toggles fullscreen. Add `--multishot=r1` to move Multishot from X to R1.

### Library artwork

The package includes Steam library artwork in `~/Applications/SteepedInTrouble/artwork`:

| File | Size | Use in Steam |
|---|---|---|
| `cover-portrait-600x900.png` | 600 × 900 | Library grid (portrait cover) |
| `cover-landscape-920x430.png` | 920 × 430 | Recent games (landscape cover) |
| `hero-3840x1240.png` | 3840 × 1240 | Game page background (hero) |
| `logo-1280x720.png` | 1280 × 720 | Game page logo |

In Desktop Mode, right-click the game in your Steam library and choose **Manage → Set custom artwork**, or use the **Properties** icon picker for the icon. The icon is `~/Applications/SteepedInTrouble/resources/app/assets/icon-512.png`.

## Upgrade

Close the game first. Then follow the install steps with the new archive. The installer recognizes the existing installation, keeps it until the new one is fully in place, and then removes it. Because the folder stays the same, your Steam shortcut, controller layout and artwork keep working. Your saves are not touched.

It is a good idea to export a backup of your saves before upgrading (see below).

The installer refuses to replace a newer version with an older one unless you pass `--allow-downgrade`. An older version may not understand saves written by a newer one, so export your saves first if you do this.

If an upgrade is interrupted (for example the Deck runs out of battery), run the same `install.sh` again. It finishes or undoes the interrupted step first, then installs normally.

To see which version is installed:

```sh
~/Applications/SteepedInTrouble/steeped-in-trouble --app-version
```

## Back up and restore your saves

Your progress, records, current pot and settings can be exported to a single file and restored later, on the same Deck or another one. **Close the game before exporting or importing.** If the game is open, the command stops without changing anything.

### Export

```sh
~/Applications/SteepedInTrouble/steeped-in-trouble --export-saves="$HOME/steeped-saves-$(date +%Y%m%d-%H%M).json"
```

The command prints how many entries were exported and a SHA-256 of their contents. It never replaces an existing file. Choose a new name each time. Copy the file somewhere safe, such as a microSD card or another computer.

### Import

```sh
~/Applications/SteepedInTrouble/steeped-in-trouble --import-saves="$HOME/steeped-saves-20261212-1830.json"
```

The whole file is checked before anything changes. A damaged, truncated or unrecognized file, or one made by a newer version of the game, is refused, and your saves stay as they are.

If you already have saves that the import would change, it stops and asks you to confirm with `--overwrite`:

```sh
~/Applications/SteepedInTrouble/steeped-in-trouble --import-saves="$HOME/steeped-saves-20261212-1830.json" --overwrite
```

Before an overwrite, the game backs up your current saves to `~/.config/steeped-in-trouble/save-backups/`, and prints the file name. You can import that backup to undo the change. An import replaces the complete set of saves: entries that are not in the backup file are removed.

If an import is interrupted, the next launch of the game (or the next export or import) finishes or rolls it back before doing anything else.

### Exit codes

The save commands return 0 on success. 1 means the command failed and your saves were not changed, or were restored and checked. 2 means it was refused, for example because the file already exists or `--overwrite` is needed. 3 means the game is running. 4 means the backup file is invalid. 5 means an earlier interrupted import needs attention; the message says what to do. 6 means there were no saves to export.

## Uninstall

Close the game, then run:

```sh
~/Applications/SteepedInTrouble/uninstall.sh
```

The uninstaller removes only the files it installed and the launcher entry. It refuses to remove anything that does not look like a Steeped in Trouble installation. It keeps files that you added, or changed, inside the game folder, and lists them.

**Your saves are kept.** The uninstaller has no option to delete them. To remove them completely after uninstalling, first export a backup if you might want them again, then delete the folder yourself:

```sh
rm -r ~/.config/steeped-in-trouble
```

Remove the Steam shortcut from inside Steam: right-click the game, choose **Manage → Remove non-Steam game from your library**. The uninstaller never edits Steam's files.

## Installer exit codes

`install.sh` returns these exit codes:

| Code | Meaning |
|---|---|
| 0 | Installed, upgraded or reinstalled |
| 1 | Failed; the previous installation is unchanged or was restored |
| 2 | Refused: unsafe or occupied folder, unknown option, or a downgrade |
| 3 | Busy: the game, or another install or uninstall, is running |
| 4 | The extracted package is incomplete or damaged; extract it again |
| 5 | An earlier interrupted operation needs attention; nothing was deleted |
| 6 | Not enough free space; nothing was changed |
| 7 | Installed, but temporary files remain; run `install.sh` again |

`uninstall.sh` returns 0 when removed, 1 when it failed part-way, 2 when refused, 3 when busy, and 5 when an interrupted installation must be finished with `install.sh` first.

## Troubleshooting

- **"Steeped in Trouble appears to be running"**: quit the game from its title screen (**Exit Game**) or from Steam, then try again.
- **"The extracted package is incomplete or damaged"**: delete the extracted folder and extract the verified archive again into your home folder.
- **"not enough free space"**: the new version is copied in full before the old one is removed, so about 300 MB must be free.
- **Reinstalling after an interrupted uninstall or kept custom files (exit 2)**: if an uninstall was interrupted or preserved files you added or edited inside `~/Applications/SteepedInTrouble`, both `install.sh` and `uninstall.sh` refuse to overwrite or delete the remaining folder automatically. To keep your existing Steam shortcut path without losing any files you want to keep, move the folder aside and reinstall:

  ```sh
  mv -- "$HOME/Applications/SteepedInTrouble" "$HOME/Applications/SteepedInTrouble.aside"
  ./install.sh
  ```

  Inspect `~/Applications/SteepedInTrouble.aside` afterward and delete it only once you no longer need anything inside it.
- **If `install.sh` returns exit 5**: exit 5 means an earlier interrupted installation or unexpected sibling artifact needs attention and **nothing was deleted**. Your saves in `~/.config/steeped-in-trouble` were not touched. Do not delete your saves or run `rm -rf` blindly. Inspect the installation folder and hidden siblings with `ls -la ~/Applications` (look for `.SteepedInTrouble.txn`, `.SteepedInTrouble.previous.*`, or `.SteepedInTrouble.staging.*`), keep a copy of the exact error message, and resolve or move aside any unrecognized files before re-running `install.sh`.
- **Damaged save import journal (exit 5)**: if a save import journal (`~/.config/steeped-in-trouble/steeped-save-import-journal.json`) is damaged, both save commands and normal launches (including from Gaming Mode) stop without modifying your saves. Open Konsole in Desktop Mode, move the damaged journal aside first (`mv -- ~/.config/steeped-in-trouble/steeped-save-import-journal.json ~/.config/steeped-in-trouble/steeped-save-import-journal.json.damaged`), then launch the game or restore a backup with `--import-saves=FILE --overwrite`.
- **Stale lock directory (exit 3)**: if `install.sh` or `uninstall.sh` reports another operation is in progress after an abrupt crash and no installer or game process is running (`pgrep -af SteepedInTrouble`), wait one minute for an empty lock directory to age out automatically, or inspect and remove the empty `~/Applications/.SteepedInTrouble.lock` directory before retrying.
- **On other Linux distributions**: some distributions restrict unprivileged user namespaces, which Chromium's sandbox needs, and the game then refuses to start. Do not turn the sandbox off. These systems are not supported; SteamOS is.
