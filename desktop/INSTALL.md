# Steeped in Trouble offline pilot

On Steam Deck, switch to Desktop Mode and download the versioned Linux x86-64 archive. Verify its SHA-256 against the digest provided with the pilot before extracting it into a fresh folder in Downloads. From that extracted folder run `./install.sh` in Konsole. The installer uses `~/Applications/SteepedInTrouble` by default and adds a user-local launch entry. Launch **Steeped in Trouble** from the desktop application menu.

In Steam Desktop Mode, use **Games → Add a Non-Steam Game**. Select **Steeped in Trouble** or browse to `~/Applications/SteepedInTrouble/steeped-in-trouble`. Use **Gamepad with Joystick Trackpad** and leave the compatibility tool unchecked. Return to Gaming Mode and select the game from the non-Steam library. It launches fullscreen. The optional `--windowed` launch argument opens a desktop window, and F11 toggles fullscreen.

Use View to enable or mute sound. Use **Exit Game** from the title screen or Tea Break. The game stores its settings, records and most recent Schema 8 checkpoint for the account under `${XDG_CONFIG_HOME:-$HOME/.config}/steeped-in-trouble`. Closing during a cup resumes from the most recent established checkpoint.

Close the game before upgrading. Extract the verified new archive in a fresh folder and run its `./install.sh`. To uninstall, close the game and run `~/Applications/SteepedInTrouble/uninstall.sh`. Saves remain in the profile, and the Steam shortcut can be removed from the Steam library if it was added manually.

The pilot runs on SteamOS without root or Proton. On Linux distributions that restrict unprivileged user namespaces, Chromium may refuse to start. Preserve the system sandbox settings and report the error with the distribution version.
