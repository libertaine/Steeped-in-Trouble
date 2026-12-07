# DECK-R1 controller mapping

The browser polls the W3C `standard` mapping. The first exposed standard controller owns the slot until it disconnects. Steam Input should expose a gamepad layout such as **Gamepad with Joystick Trackpad**. [W3C Standard Gamepad layout](https://www.w3.org/TR/gamepad/#remapping)

| Control | Standard slot | Action | Activation |
| --- | --- | --- | --- |
| Left stick X | Axis 0 | Turn the spoon | Binary left or right. Press at absolute `0.28`, release below `0.18`. |
| D-pad Left / Right | Buttons 14 / 15 | Turn the spoon, move menu focus | Digital. Opposing directions cancel. |
| D-pad Up / Down | Buttons 12 / 13 | Move menu focus | Digital. In training, enters the training action panel. |
| Left stick X / Y | Axes 0 / 1 | Move menu focus | Press at absolute `0.55`, release below `0.30`. |
| Right stick Y | Axis 3 | Scroll Field Guide, Tea Break and focused reading text | Menu surfaces only. Same thresholds as menu navigation. |
| R2 | Button 7 | Hold or tap Manual Steam. Holds flame in Hot Chocolate Havoc. | Analog value `>= 0.22`, release `< 0.12`. |
| L2 | Button 6 | Milk | Analog value `>= 0.40`, release `< 0.18`. One action per pull. |
| X | Button 2 | Multishot | Provisional default. One action per press. |
| R1 | Button 5 | Multishot evaluation | Visit with `?multishot=r1`. X is inactive for that visit. |
| A | Button 0 | Confirm or activate the focused control | One action per press. On a select, cycles to the next option. |
| B | Button 1 | Back or cancel | One action per press. In an active normal cup or boss fight, B is idle. |
| Menu | Button 9 | Tea Break / resume | One action per press. Resumes a backgrounded or disconnected pot after neutral input. |
| View | Button 8 | Mute / unmute | One action per press. Sound still follows browser autoplay policy. |

Digital inputs accept the standard `pressed` flag or a value of at least `0.5`. Thresholds are in [gamepad.js](../../src/input/gamepad.js). The game retains its existing movement speed, fire cooldown, resource inventory and combat rules. R1 evaluation uses a visit-only URL parameter with matching prompts and excludes the visit from analytics.

Menu directions traverse controls in document order and wrap. A held direction moves immediately, waits `350 ms`, then repeats every `115 ms`. Left or Right cycles the focused select. Focus scrolls into view as it moves. The first device exposure, dialog transitions, disconnect, visibility/focus changes and wake require a neutral sample. Release the stick, D-pad, triggers and mapped menu buttons before the next deliberate action.

Key presses, primary clicks and touch contacts can take input ownership from the controller. Pointer movement and sub-threshold stick drift leave prompts alone. Gameplay holds come from one input source at a time. A matching power-up edge emitted by a second source while the controller control remains held, or within `120 ms`, is discarded. Standard movement and Steam use the existing binary holds and Steam cooldown.
