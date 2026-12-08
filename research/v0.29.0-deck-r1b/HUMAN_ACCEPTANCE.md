# DECK-R1B Physical Steam Deck Acceptance

This is a **short confirmation pass (~5–10 minutes)** to verify that the integrated production build preserves the look, readability, responsiveness, and smoothness of accepted Treatment C (*Immersive Tabletop*) — **no repeat A/B/C evaluation is needed**.

---

## Candidate & Temporary LAN Host Details

- **Candidate branch:** `feature/v0.29.0-deck-r1b`
- **Candidate commit:** `670be16` (`670be16206788de3c76a1849b01a17d275441e43`) — frozen build at `tmp/deck-r1b-evidence/candidate/dist` (byte-identical to `HEAD`; fixes scaled `1024 × 640` @ `1.25×` DPR Steam Deck fullscreen Treatment C selection)
- **Primary Steam Deck URL (short HTTP redirect):** **`http://192.168.4.40:4081`**
- **Direct HTTPS URL:** **`https://192.168.4.40:4444/Steeped-in-Trouble/`**
- **Optional `R1` Multishot test URL (if you want to compare `R1` vs `X`):** `https://192.168.4.40:4444/Steeped-in-Trouble/?multishot=r1`
- **Temporary TLS certificate:** `CN=Steeped DECK-R1B LAN acceptance` · expires `Jan 7 01:43:21 2027 GMT`  
  SHA-256 fingerprint: `44:10:2F:9C:B2:5D:40:9E:06:F3:47:4E:DB:77:90:2F:BE:C1:79:FC:0E:55:BE:CA:62:B6:BD:AF:44:8D:2D:06`
- **Controller configuration:** Standard Steam Input layout **`Gamepad with Joystick Trackpad`** (same browser shortcut used in DECK-R1 / DECK-R1A).
- **Transfer method:** Browser over home LAN only — no USB drives, manual file transfers, or SSH tunnels.

---

## Simple Launch Instructions (Steam Deck)

1. Confirm the Steam Deck is on the same home network as the PC (`192.168.4.40`). *(If NordVPN is running on the PC, ensure **Allow LAN** is enabled or pause it briefly.)*
2. Launch your browser **from Steam** (Gaming Mode: **Library → Non-Steam**, or Desktop Mode: launch from the Steam library so Steam Input applies **Gamepad with Joystick Trackpad**).
3. Tap the address bar, press **Steam + X** for the on-screen keyboard, and open **`http://192.168.4.40:4081`** (forwards automatically to `https://192.168.4.40:4444/Steeped-in-Trouble/`).
4. *(First visit only)* Accept the temporary self-signed certificate once by touch (**Advanced → Accept the Risk and Continue** in Firefox, or **Advanced → Proceed to 192.168.4.40 (unsafe)** in Chrome). *(If you already accepted port `4444` earlier, no new warning will appear.)*
5. Switch the browser to full screen, then **press and release A on the controller** (a fresh Chrome tab wakes the Gamepad API on the first press, and pressing a controller button after entering fullscreen switches input ownership back from pointer/touch so **Multishot**, **L2**, **X**, and **R2 Steam** appear immediately). Play entirely on the controller.

---

## Owner Acceptance Checklist

| # | Check | What to confirm | Pass / Notes |
| --- | --- | --- | --- |
| **1** | **Production cleanliness** | Title screen and Tea Break → *Controls & Settings* have **no** `Layout` / `Presentation` A/B/C comparison controls; Immersive Tabletop activates automatically in play. | [ ] |
| **2** | **Treatment C cup prominence & readability** | In fullscreen (`1024 × 640` CSS at `1.25×` DPR = `1280 × 800` physical), the cup fills the full height (~25% larger diameter) with all four corner cards legible at arm's length, zero overlap on Precision Streak or boss warnings, and ambient ants wandering the gutters clear of the cards. | [ ] |
| **3** | **Controller-first guidance** | Title, Field Guide, Training (optional quick check), HUD (`L2` Milk, `X` Multishot, `R2` Steam), Tea Break, and pause/game-over prompts prioritize controller buttons cleanly without keyboard leakage. | [ ] |
| **4** | **Cup-completion transition** | Clearing a cup's final leaf holds the cup and corner cards steady while the leaves settle into their fortune constellation, then transitions **once** when the reading card opens (no double jump). | [ ] |
| **5** | **Gameplay feel & smoothness** | Spoon steering, manual `R2` Steam, `L2` Milk, `X` Multishot, Precision Streaks, audio (`View`), and frame smoothness match or exceed accepted DECK-R1A Treatment C. | [ ] |
| **6** | **Tea Break & menus** | `Menu` opens Tea Break over the steady cup; D-pad navigates cleanly, right stick scrolls, `B` returns to play, and no touch-only Easy Touch note appears while on controller. | [ ] |
| **7** | **Provisional terminology decision** | Confirm your final call for v0.29.0 controller copy (see [CONTROLLER_UX_FINAL_AUDIT.md](CONTROLLER_UX_FINAL_AUDIT.md) §3): **Keep `Multishot`** / **Revert to `Sugar`** / **Use `Sugar Burst`**. | Decision: __________ |
| **8** | **Provisional button decision** | Confirm your final call for the Multishot default button: **Keep `X`** / **Switch to `R1`** *(can test via `?multishot=r1`)*. | Decision: __________ |

### Final Owner Sign-Off

- **Integrated DECK-R1B candidate accepted:** `[ ] YES — Proceed to DECK-R2` · `[ ] HOLD — Needs adjustment (notes below)`
- **Notes:**

---

## Server Shutdown & Cleanup (On the PC)

The temporary LAN host is currently running as PID **`85380`** (recorded in `tmp\deck-r1b-evidence\lan-server.pid`).

**To stop the server when finished:**

```powershell
Stop-Process -Id (Get-Content D:\Projects\Steeped-in-Trouble\tmp\v0.29.0-deck-r1b\tmp\deck-r1b-evidence\lan-server.pid)
```

*(Direct equivalent: `Stop-Process -Id 85380`)*

**Optional cleanup after acceptance (removes the temporary self-signed certificate):**

```powershell
Remove-Item -Recurse -Force D:\Projects\Steeped-in-Trouble\tmp\v0.29.0-deck-r1b\tmp\deck-r1b-evidence\lan-cert
```

**To restart the server later if needed:**

```powershell
$env:PATH = "D:\Projects\_tools\node-v24.22.1-win-x64;$env:PATH"
Set-Location D:\Projects\Steeped-in-Trouble\tmp\v0.29.0-deck-r1b
node research/v0.29.0-deck-r1b/lan-server.mjs `
  --root tmp/deck-r1b-evidence/candidate/dist `
  --cert tmp/deck-r1b-evidence/lan-cert/cert.pem `
  --key tmp/deck-r1b-evidence/lan-cert/key.pem `
  --https 4444 --http 4081 `
  --log tmp/deck-r1b-evidence/lan-requests.jsonl
```
