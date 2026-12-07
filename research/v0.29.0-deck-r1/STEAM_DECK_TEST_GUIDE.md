# Launch the DECK-R1 Steam Deck playtest

- **Candidate** `fc9aa797c7a4e6cac496455df9e886a9ed9faa39`
- **Single-file playtest** [Steeped-in-Trouble-DECK-R1-fc9aa797c7a4.html](../../tmp/deck-r1-evidence/portable/Steeped-in-Trouble-DECK-R1-fc9aa797c7a4.html)
- **SHA-256** `c0d788a9d99e170528ad55a5b6fae5ae7f9438499e0d8a593fc190b0c2452664`

1. Copy the HTML file to **Downloads** on the Deck using USB or your usual file transfer. Open it in Firefox or Chrome. The file contains the whole game and opens directly in the browser with no server or developer tools.
2. For Gaming Mode, use a browser Steam shortcut configured with **Gamepad with Joystick Trackpad**. If you want it to open the playtest directly, add `file:///home/deck/Downloads/Steeped-in-Trouble-DECK-R1-fc9aa797c7a4.html` to that shortcut's browser launch options. Use the same gamepad layout when launching from Steam in Desktop Mode.
3. With the game visible and focused, tap **A**, release it and let the controls rest. Press **A** again if the title remains visible. D-pad moves focus, **A** confirms, **B** goes back, **Menu** opens or closes Tea Break, and **View** toggles sound. In the cup, use the left stick or D-pad Left/Right, **R2** for Steam, **L2** for Milk and **X** for Multishot. [Controller mapping](CONTROLLER_MAPPING.md)
4. Play in full screen using your browser's normal fullscreen control or Gaming Mode. In Tea Break, move down to **Controls & Settings**, press **A**, and keep moving down to reach the settings. Test end-to-end on the Deck and fill the [owner acceptance form](HUMAN_ACCEPTANCE.md).

Close the browser tab or use Steam's **Exit Game** when finished. Keep the HTML at the same path during repeated sessions. The file's checkpoint storage is browser-specific and separate from the published site's origin. Use an isolated browser profile if you want to discard all playtest saves afterward.

## Sound and the R1 comparison

Sound starts off in a fresh profile. Turn it on with **View** and check whether it plays before touching the screen. If audio stays silent, tap a non-button area once or press a regular keyboard key, then continue with the controller. The default browser autoplay policy can leave Web Audio suspended even while the native controller works. A dedicated Chrome playtest shortcut can use `--autoplay-policy=no-user-gesture-required` if you want to evaluate controller-only audio under a permissive policy. [Chrome autoplay policy](https://developer.chrome.com/blog/autoplay/#web_audio) · [Browser user activation](https://developer.mozilla.org/en-US/docs/Web/Security/Defenses/User_activation)

Test X first with the original URL. For the R1 trial, append `?multishot=r1` to the same file URL and reload. Check that the prompt changes to R1. Try steering while holding R2 and pressing the alternative button. Remove the query to return to X.

## If the controller stays idle

Open the [retained single-file controller diagnostic](../v0.29.0-deck-r0/diagnostic/deck-input.html) on the Deck if the title keeps showing keyboard prompts. Focus it, tap a pad button, release and look for `mapping=standard`, visible axes and button values. A keyboard-only trace indicates a Steam Input layout that emits keyboard controls. Firefox Flatpak includes the `/run/udev` access fix from Firefox 158. Chrome Flatpak may need the narrow read-only `/run/udev` override described in the retained guide. [Mozilla bug 1784381](https://bugzilla.mozilla.org/show_bug.cgi?id=1784381) · [DECK-R0 browser configuration](../v0.29.0-deck-r0/STEAM_DECK_CONFIGURATION.md)

R2 should show analog change on button 7 and L2 on button 6. Export the diagnostic JSON and record browser, Steam Input layout, symptoms and the candidate filename in the form if an input still fails.

## Rebuild from the candidate source

From the isolated worktree, put Node 22.12 or newer on `PATH`. The local qualification used Node `24.22.1`.

```powershell
git rev-parse HEAD
npm.cmd ci
npm.cmd run build
node research/v0.29.0-deck-r1/build-portable.mjs
```

Build at `fc9aa797c7a4e6cac496455df9e886a9ed9faa39` to reproduce the named artifact. The script records the current source SHA and writes the self-contained HTML and checksum under `tmp/deck-r1-evidence/portable/`. `npm.cmd run build` produces the ordinary Pages-layout `dist/` for local qualification. The portable file is a browser playtest for this checkpoint. The app still displays the v0.28.0 production version.
