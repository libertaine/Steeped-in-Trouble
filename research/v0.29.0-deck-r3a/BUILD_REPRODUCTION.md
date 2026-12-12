# Build and reproduce the DECK-R3A package

The production package is `steeped-in-trouble-v<version>-linux-x64.tar.gz`. A
research build carries a label (`--research LABEL`) in its file name and
`buildKind: research` in its manifest, so it can never be mistaken for a
production build. DECK-R2's `…-deck-r2-linux-x64.tar.gz` keeps its own name and
is never overwritten; the builder refuses to replace any existing file.

Build on Linux x86-64 with Node 24 (`.nvmrc`) and Python 3.12, from a `git archive`
of the commit, so the build reads exactly the committed bytes:

```sh
git archive --format=tar -o "$WORK/source.tar" "$COMMIT"
mkdir "$WORK/src" && tar -xf "$WORK/source.tar" -C "$WORK/src" && cd "$WORK/src"
npm ci
npm run build
npm run build:desktop
curl -fL "$(node -p "require('./desktop/electron-runtime.json').url")" -o "$WORK/electron.zip"
python3 desktop/scripts/build-linux.py --source-archive "$WORK/source.tar" \
  --runtime-zip "$WORK/electron.zip" --output "$WORK/package"
(cd "$WORK/package" && sha256sum -c SHA256SUMS)
python3 desktop/qualification/package.py "$WORK"/package/*.tar.gz dist "$WORK/package-check"
```

`--source-archive` compares every member of the archive with the working tree and
takes the commit from the archive's pax header. Without it the builder requires
a clean Git checkout. The builder verifies the pinned Electron ZIP digest, the
Vite output, the bundled save validators, the artwork and icon dimensions, and
writes, beside the archive:

| File | Contents |
| --- | --- |
| `*.tar.gz` | The package; ownership, modes and timestamps normalized |
| `*.tar.gz.sha256`, `SHA256SUMS` | Archive checksum |
| `*.manifest.json` | Edition, name, build kind, version, source commit, runtime pin, save-validator hash, game files, archive size and digest |
| `*.inventory.sha256` | SHA-256 of every payload file (also inside the package) |
| `*.provenance.json` | Source verification, runtime, archive, payload totals, Python and zlib versions |

The package contains the game, the pinned Electron runtime, the launcher,
installer, uninstaller and desktop-entry helper, the save modules, `INSTALL.md`,
`STEAM_DECK.md`, the four Steam artwork images and their README, icons, and the
Steeped, Mini Drifters, Electron and Chromium licence notices. It excludes tests,
fixtures, qualification tools, source maps, credentials and local configuration;
`package.py` checks this.

## Reproducibility

Archive bytes depend on the source commit, the npm lockfile, the Electron ZIP, and
the Python and zlib versions used for compression. Two independent builds of the
same commit in fresh contained environments with Python 3.12.3 and zlib 1.3
produced byte-identical archives (see the DECK-R3A qualification records).
Builds with other Python or zlib versions are expected to produce the same
payload inventory but may compress differently; compare `*.inventory.sha256`
rather than the archive digest in that case.

### Recorded for the DECK-R3A candidate

| Build | Environment | Archive SHA-256 |
| --- | --- | --- |
| `43ab9f6`, run 1 (qualified) | Contained WSL2 Ubuntu 24.04.3, Node 24.22.1, Python 3.12.3, zlib 1.3, unprivileged | `1b0a1f143aa8360a1732968878e4c1820d5a37d019e53ffba86c3f76ba04882b` (126,449,525 bytes) |
| `43ab9f6`, build 2 (fresh namespace) | Same | Identical archive, Vite output, save validators and provenance |
| `0cbddf6`, builds 2 and 3 | Same | Identical to each other (`b01a3f88…`) |

The Windows production build of `43ab9f6` (Node 24.22.1) produced the same six
Vite files, byte for byte, as the Linux builds.

## Qualification

`.github/workflows/standalone-linux.yml` runs the build, `package.py`, the
sandboxed runtime on connected and network-less lanes (`runtime.sh`), the
installer suite (`installer-safety.py`) against a DECK-R2 package rebuilt from
`3424052`, and the save suite (`save-transfer-e2e.py`). It has read-only
permissions, pinned actions, and never publishes or uploads the package.
