# Open the DECK-R1A comparison on the Steam Deck

- **Candidate:** `c9df264` (research branch `research/v0.29.0-deck-r1a`), frozen build in `tmp/deck-r1a-evidence/candidate-c9df264/dist` with checksums in `dist.sha256`.
- **Address:** **`http://192.168.4.40:4080`**. It forwards to the secure page `https://192.168.4.40:4443/Steeped-in-Trouble/?compare`.
- **Screenshot viewer:** `https://192.168.4.40:4443/r1a-gallery/`.
- **Temporary certificate:** CN "Steeped DECK-R1A LAN evaluation", SHA-256 `2F:70:CE:C4:02:AD:D6:91:51:14:02:77:85:FD:76:D0:73:1B:D4:38:48:DD:59:97:D1:B0:53:17:00:C9:64:8A`, expires 6 January 2027.

The Deck needs only its browser and the same home network as the PC. There is no USB copy, file transfer, SSH or developer tool.

## Open it

1. **Network.** Connect the Deck to the same network as the PC. The PC is `192.168.4.40` on the wired LAN.
2. **Start the browser from Steam.** Use the DECK-R1 browser shortcut, whose Steam Input layout is **Gamepad with Joystick Trackpad**:
   - in Gaming Mode: **Library → Non-Steam**;
   - in Desktop Mode: start it from the Steam library, not from the taskbar.

   A browser started outside Steam gets Steam's desktop controls, which send keyboard and mouse events instead of a controller. The game then shows keyboard keys and cannot see the pad. To open the comparison straight away, replace the file URL in the shortcut's launch options with `https://192.168.4.40:4443/`.
3. **Open the address the first time.** Tap the address bar, press **Steam + X** for the on-screen keyboard and type `192.168.4.40:4080`.
4. **Accept the certificate warning once, by touch.**
   - Firefox shows *Warning: Potential Security Risk Ahead*. Tap **Advanced… → Accept the Risk and Continue**.
   - Chrome shows *Your connection is not private*. Tap **Advanced → Proceed to 192.168.4.40 (unsafe)**.

   The page uses a temporary certificate made for this test. The browser only lets a page read the controller over a secure connection, which is why the address is not plain `http`. To check that you are on this PC, compare the fingerprint above with the browser's certificate viewer. The exception stays in that browser profile, so you accept it only once, and it carries over between Desktop and Gaming Mode.
5. **Go full screen.** Tap the browser's full-screen control in its main menu, so the page gets the whole 1280 × 800 screen. The measurements assume no browser toolbar.
6. **Start playing.** The game opens with the comparison switch.

Steps 3 to 5 happen in the browser itself, not in the game, so they use the touchscreen and the on-screen keyboard. No mouse or physical keyboard is needed. From step 6 on, everything works with the controller alone.

## Switch between A, B and C

The D-pad and the left stick both move the menu focus. The press counts below were checked against this candidate at 1280 × 800.

**On the title screen.** Focus starts on **START / CONTINUE**.

1. **D-pad Down × 4.** Focus moves past *How to play*, *Training Cup* and *Graphics* to **Layout: A · Current**.
2. **A.** This steps to the next treatment: A → B → C → A. The label names the current one, the change applies at once and focus stays on the button.
3. **D-pad Up × 4**, then **A**, to start.

**During a cup, in Tea Break.** The *Controls & Settings* section starts closed each time Tea Break opens.

1. **Menu (☰).** Tea Break opens with focus on **Resume game**.
2. **D-pad Up × 2.** Focus wraps past the sound button to **Controls & Settings**. D-pad Down × 6 also gets there.
3. **A.** This opens the section.
4. **D-pad Down × 5.** Focus moves past *On-screen controls*, *Touch*, *Sound* and *Graphics* to **Presentation**.
5. **D-pad Right** for the next treatment (A → B → C → A), **Left** for the previous one. **A** also steps forward. The cup behind the panel changes at once.
6. **Menu** or **B.** You are back in the same cup.

Each switch mid-cup is therefore Menu, Up, Up, A, Down × 5, Right, Menu.

- **A · Current** is the accepted DECK-R1 presentation.
- **B · Expanded cup** folds the header into a compact tray, so the cup is larger.
- **C · Immersive tabletop** moves the score, progress and power-ups into the table's corners while a cup is being played, so the cup fills the height. Between cups, C uses B's tray.

Switching changes only the presentation. The pot, score and controls are untouched, so you can switch in the middle of a cup and look at the same moment in each treatment. The Deck remembers the last choice for this address. The published site is unaffected and always uses A.

## Scenes that take long to reach

The Daily Grind arrives after cup 5 and is worth meeting in at least one treatment. Maestro Kettleby and The Great Steepini come much later.

The screenshot viewer shows every compared scene in A, B and C at the Deck's exact pixel size:

- `https://192.168.4.40:4443/r1a-gallery/`
- **D-pad Left / Right:** treatment
- **D-pad Up / Down:** scene
- **A:** hide or show the caption

Taps work too: on the sides, at the top or bottom, or in the middle.

## Evaluation

Fill in the [owner evaluation form](HUMAN_ACCEPTANCE.md). A suggested order:

1. **Handheld, about 25 minutes.** Play one Arcade pot through The Daily Grind.
   - Start in A for two cups.
   - Switch to B for two cups, then C for the cup before and the fight with The Daily Grind.
   - Go back to whichever you preferred, and switch at least once mid-cup with Tea Break to compare the same moment.
2. **Gallery, about 5 minutes.** Step through the Kettleby whistle warning, the Steepini fight and the dense cup in A, B and C.
3. **TV, about 10 minutes, optional.** Dock to the TV and repeat a cup in B and C.

## If something does not work

| Symptom | Check |
| --- | --- |
| The page cannot be reached | Is the PC awake? Is the Deck on the same network? With NordVPN connected on the PC, turn on its LAN-access setting (**Allow LAN** / turn off **Invisibility on LAN**), or pause it while testing. Windows Firewall already allows the project's portable Node on private networks. |
| The certificate warning has no "continue" option | Type the address again. Firefox and Chrome always offer **Advanced** for an unknown issuer. |
| Prompts stay on keyboard keys and the controller does nothing | Check that the browser was started from Steam with **Gamepad with Joystick Trackpad** (step 2), not from the Desktop Mode taskbar. Check that the address starts with `https://`; the plain `http://` port only forwards there. Then follow the DECK-R1 guide's [idle controller](../v0.29.0-deck-r1/STEAM_DECK_TEST_GUIDE.md#if-the-controller-stays-idle) steps. |
| The Layout button or Presentation setting is missing | The address must end in `?compare`. The `:4080` address adds it; a bookmark of the bare game page does not. |
| No sound | As in DECK-R1: **View** toggles sound, and a first tap on the screen may be needed under the browser's autoplay policy. |

## On the PC

The server serves the frozen build read-only, on ports 4443 (HTTPS) and 4080 (redirect only), on all of the PC's network addresses.

- **Request log:** `tmp/deck-r1a-evidence/lan-requests.jsonl`, which records time, path, status, address and, for page loads, the browser's user agent. It stays on the PC.
- **Analytics:** none. The game sends analytics only from the published site, and the comparison address carries `?compare`, which the game treats as an evaluation visit.

To restart it from the worktree `D:\Projects\Steeped-in-Trouble\tmp\v0.29.0-deck-r1a`:

```powershell
$ev = 'tmp\deck-r1a-evidence'
node research/v0.29.0-deck-r1a/lan-server.mjs --root "$ev\candidate-c9df264\dist" --gallery "$ev\gallery" `
  --cert "$ev\lan-cert\cert.pem" --key "$ev\lan-cert\key.pem" --https 4443 --http 4080 --log "$ev\lan-requests.jsonl"
```

To stop it, run `Stop-Process -Id (Get-Content tmp\deck-r1a-evidence\lan-server.pid)`.

After the evaluation, delete `tmp/deck-r1a-evidence/lan-cert/`. The certificate is only for this test.
