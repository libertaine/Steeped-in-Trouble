# CORE-R1 candidate review

CORE-R1 retires Tea Run, The Daily Pour, Biscuit Breakout and Crossing the Street. Arcade and Chill retain the Heirloom Parlor tabletop, Training Cup, Hot Chocolate Havoc, readings, shortages, bosses, powers and ambient visitors. The [retirement inventory](RETIRED_JOBS.md) contains the original source and recovery instructions. The [roadmap](ROADMAP.md) records the research priorities and accepted Precision Streaks work.

## Local play

| Build | Link | Shortage price |
| --- | --- | --- |
| CORE-R1 candidate | [Play seed 42](http://127.0.0.1:44634/Steeped-in-Trouble/?seed=42&analytics=off) | 20 Tea Cash |
| Price comparison | [Play seed 42](http://127.0.0.1:44635/Steeped-in-Trouble/?seed=42&analytics=off) | 15 Tea Cash |
| v0.25.0 | [Play seed 42](http://127.0.0.1:44633/Steeped-in-Trouble/?seed=42&analytics=off) | 20 Tea Cash or run to earn one Sugar and 5 Cash |

The comparison build uses the candidate rules with a 5-Cash discount at Tea Shortages. Each port has its own browser-local pot and settings. Select the same mode for a matched comparison. On another machine, run `npm ci`, `npm run build` and `npm run preview -- --host 127.0.0.1 --port 44634` from the feature worktree to serve the candidate.

## Sugar decision

**Recommend the existing 20-Cash shortage price for this candidate.** It preserves the current Buy and Skip decision and the reading shop still charges 25 for one Sugar and 10 for one Milk. The 15-Cash comparison eases the cost of buying without changing availability or capacity. Review it if spending 20 Cash makes Sugar purchases crowd out other useful preparations in ordinary play.

| Treatment | Assessment |
| --- | --- |
| Tabletop economy at existing prices | A former skipper loses zero direct rewards. A former Tea Run winner pays a 25-Cash difference to get the same queued Sugar by buying. Skipping keeps Cash and forgoes the charge. |
| 15-Cash shortage price | Narrows that difference to 20 Cash and saves 5 on each purchase. It makes shortage Sugar cheaper than the reading shop by 10. |
| Simple earned Sugar in the normal cup | The tabletop already offers clean-play secret rewards, boss victories, Tea Tray treats and sufficiently good Hot Chocolate results. A new general reward risks increasing availability for players who skipped the jobs and duplicating incentives. |
| Saucer Service | The study proposed a marked moving target hit with ordinary Steam for one capped next-cup Sugar. It could restore a skill-based choice. Timing, target salience, reward frequency, accessibility and the cost of leaving a threatened lane need their own play evidence. The candidate adds no moving target or new reward path. |

Across 12 matched 60-cup runs (six seeds in each mode), the v0.25.0 all-skip path matched CORE-R1 all-skip across 720 reading and handoff comparisons. Scripted wins, resource spending, first-card upgrades and alternating Chill Day choices are controlled inputs. The simulated Sugar spending policy funded every shortage Buy in both price variants without buying other reading supplies. Account for Milk and optional reading purchases when evaluating this result in play. The harness compares applied upgrades and ignores the pre/post transition location of the same cosmetic upgrade cue.

Under successful Tea Runs and declined other jobs, seed 42 through cup 60 had eight shortage opportunities. The final wallet was 500 Cash under v0.25.0 Run, 300 under CORE-R1 Buy and 340 under the 15-Cash Buy. Sugar carried into each new cup was equal under that policy. The v0.25.0 runner fixture awards zero route pickup points. A perfect visit to each of the three other jobs used to add up to 655 points and 15 Cash. Those score and Cash paths retire with the jobs.

## Owner acceptance

The owner reported these results for CORE-R1 commit
`d93a6185405d3bdc030806bbdc64ae0e0d9eee93`.

| Criterion | Result |
| --- | --- |
| Gameplay remains enjoyable without standalone mini-games | PASS |
| Progression and difficulty feel natural | PASS |
| Sugar availability and pricing are acceptable | PASS |
| Menus and instructions are clean | PASS |
| Boss encounters and power-ups work normally | PASS |
| Visuals, controls and audio remain satisfactory | PASS |
| No noticeable performance degradation | PASS |

The owner accepted the 20 Tea Cash shortage purchase. CORE-R2 commit
`bbcbc251f175ed10ef863936edda5001d133fc7e` changes browser tests and helpers.
Its six production assets match the accepted CORE-R1 build byte for byte,
so the owner's acceptance also applies to CORE-R2.

## Original playtest checklist

- Play several consecutive cups in Arcade and Chill. Check whether the reading, upgrade, boss and bonus rhythm keeps your attention.
- Reach a shortage in the candidate and the price comparison. Try Buy when a charge has room and Skip when your supplies are comfortable. Choose a preferred price after considering the next boss and the reading shop.
- Reach a Day boundary and a boss. Check that the next cup, fortune, Heat choice or carry, and supplies follow naturally.
- Continue a copied legacy pot. Confirm its settled score, supplies, upgrades, mode and reading. Check Tea Break and the ready screen for the expected Training and save controls.
- Try keyboard and, where available, a physical phone in both orientations. Check decision cards, focus, touch controls and the reading pause.
