# Installer risk ledger

| Risk | DECK-R2 control | DECK-R3A follow-through |
| --- | --- | --- |
| Overwriting application data or unrelated folders | Reject config/profile/data overlap and symlinked paths. Upgrade only a full inventory-matching install. Preserve unrelated desktop slots and refuse symlinked launcher. | Test mounts, XDG aliases, cross-device layouts and interrupted ownership transitions. |
| Upgrade interrupted between renames | Same-filesystem staging, full files and hash verification, serialized sibling lock, separate backup, and rollback if registration fails. | Inject process kills/power loss at each package and desktop registration boundary. Verify retention and journal durability. |
| Unsafe cleanup after incomplete staging | Preserve nonempty unverified staging, and refuse ambiguous backup/transaction relationships. | Prove interrupted-stage ownership, test safe recovery or document cleanup that requires human review. |
| Uninstall removes more than expected | Ownership and path checks, inventory-scoped removal, save-always-preserved interface. | Exercise extra files, malformed inventory, parent replacement races, junction-equivalent aliases, non-regular entries, locks and partial uninstall. |
| Corruption or substitution | Check published digest before extraction, verify package member types and paths, require complete source/staged hashes; runtime checks every game asset. | Independent archive and promotion verification, malicious member fixtures, provenance binding, reproducibility across hosted builds. |
| Save import/export fails partway | No pilot transfer interface. Profile and keys retain stable identity. | Adopt validated journal and preimage approach with atomic writes, locking, migrations, export portability and rollback testing. |
| Steam artwork, optional layout and desktop integration | Ship PNG icon and artwork from existing game visual assets. User-local desktop entry and manual Steam shortcut. | Test registration and all library slots on Deck and resolve remaining distribution instructions before a release decision. |

Independent final qualification follows the DECK-R3A implementation pass. Neither the pilot nor the owner checkpoint authorizes subsequent work.
