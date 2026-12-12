# Steeped in Trouble — offline Linux edition

Quick start for Steam Deck (Desktop Mode, Konsole). `STEAM_DECK.md`, beside this file, is the full guide. It covers upgrading, save backups, Steam artwork and uninstalling.

1. Check the archive before extracting it: `sha256sum -c steeped-in-trouble-v<version>-linux-x64.tar.gz.sha256` must print `OK`.
2. Extract it into a new folder in your home directory and run `./install.sh` from the extracted folder. The game is installed to `~/Applications/SteepedInTrouble` and appears in the application menu.
3. In Steam, choose **Games → Add a Non-Steam Game to My Library** and select **Steeped in Trouble**. Leave Proton off and use the **Gamepad with Joystick Trackpad** controller layout. Return to Gaming Mode to play. The game launches fullscreen; F11 toggles it, and `--windowed` opens a desktop window.

To upgrade, close the game and run the new version's `./install.sh`. Your Steam shortcut and saves carry over.

Your settings, records and current pot are stored in `${XDG_CONFIG_HOME:-$HOME/.config}/steeped-in-trouble`. Closing during a cup resumes from the most recent checkpoint. Back up your saves with `~/Applications/SteepedInTrouble/steeped-in-trouble --export-saves="$HOME/steeped-saves.json"`, and restore them with `--import-saves=FILE`.

To uninstall, run `~/Applications/SteepedInTrouble/uninstall.sh`. Your saves are kept. Remove the Steam shortcut from inside Steam.

The game runs offline without root or Proton. Use View to enable or mute sound, and **Exit Game** on the title screen or in Tea Break to quit. Some other Linux distributions restrict the user namespaces that Chromium's sandbox needs, and the game then refuses to start. Keep the system's sandbox settings and report the error with the distribution version.
