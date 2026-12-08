# Steam Deck pilot

**Package** `steeped-in-trouble-v0.29.0-deck-r2-linux-x64.tar.gz`

**SHA-256** `e7ceffd59342478513fb65bb265495e3ffc4df61b48d46af1e09497b9523930d`

**Source** `3424052188b10549ed5e319e0656a0877552db59`

Switch to Steam Deck Desktop Mode while connected to the same LAN as the Windows PC. [Download the pilot](http://192.168.4.40:4399/steeped-in-trouble-v0.29.0-deck-r2-linux-x64.tar.gz). You can also download and install entirely from Konsole using the following commands. The checksum must pass before extraction and installation.

```sh
(
  set -e
  folder="$(mktemp -d "$HOME/Downloads/steeped-deck-r2.XXXXXXXX")"
  cd "$folder"
  package=steeped-in-trouble-v0.29.0-deck-r2-linux-x64.tar.gz
  curl -fL -o "$package" "http://192.168.4.40:4399/$package"
  printf '%s  %s\n' e7ceffd59342478513fb65bb265495e3ffc4df61b48d46af1e09497b9523930d "$package" | sha256sum -c -
  tar -xzf "$package"
  cd "${package%.tar.gz}"
  ./install.sh
)
```

The default install is `~/Applications/SteepedInTrouble`. The desktop applications menu should show **Steeped in Trouble**. The Actions copy is available as a fallback if you are signed in to GitHub. [Qualified Actions artifact](https://github.com/libertaine/Steeped-in-Trouble/actions/runs/48071297147/artifacts/16172835892)

Open Steam Desktop Mode and select **Games → Add a Non-Steam Game**. Choose **Steeped in Trouble** or browse to `~/Applications/SteepedInTrouble/steeped-in-trouble`. Leave **Force the use of a specific Steam Play compatibility tool** unchecked. Select **Gamepad with Joystick Trackpad**, return to Gaming Mode, and launch from the Non-Steam library. View toggles audio and Exit Game is available from title and Tea Break. Steam covers, hero and logo are in the installation's `artwork/` folder.

The installed application runs offline with its bundled Linux runtime. After installation, the Deck can enter Airplane Mode and the temporary Windows download server can be stopped.

To uninstall, close the game and run `~/Applications/SteepedInTrouble/uninstall.sh`. Remove the non-Steam shortcut separately in Steam. Saved progress and settings stay under `${XDG_CONFIG_HOME:-$HOME/.config}/steeped-in-trouble`.

On the Windows PC, use PowerShell to stop the temporary server only if the recorded process still owns the pilot listener.

```powershell
$listener = Get-NetTCPConnection -LocalAddress '192.168.4.40' -LocalPort 4399 -State Listen -ErrorAction SilentlyContinue
$entry = Get-CimInstance Win32_Process -Filter "ProcessId=35916"
if ($listener.OwningProcess -eq 35916 -and $entry.CommandLine -like '*v0.29.0-deck-r2\lan-server.mjs*') {
  Stop-Process -Id 35916
}
```
