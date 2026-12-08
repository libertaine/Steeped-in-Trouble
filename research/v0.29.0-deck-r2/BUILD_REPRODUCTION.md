# Build and reproduce DECK-R2

Use a clean checkout of the cited candidate and the repository's Node 24 toolchain. Use Python 3.12 on Linux for deterministic archive construction. On hosted Ubuntu 24.04, the feature-branch workflow executes these steps and retains the package and its evidence.

```sh
npm ci
npm run lint
npm run test:unit:release
npm run build
mkdir -p tmp/runtime tmp/pilot
curl -fL "$(node -p "require('./desktop/electron-runtime.json').url")" \
  -o tmp/runtime/electron-v45.6.1-linux-x64.zip
python3 desktop/scripts/build-linux.py \
  --runtime-zip tmp/runtime/electron-v45.6.1-linux-x64.zip --output tmp/pilot
(cd tmp/pilot && sha256sum -c SHA256SUMS)
python3 desktop/qualification/package.py tmp/pilot/*.tar.gz dist "$(mktemp -d)/package"
```

The packager requires a clean tracked checkout, checks the official ZIP digest, and copies `dist` unchanged to the game bundle. It normalizes archive ownership, mode and timestamps. `SHA256SUMS` identifies the archive and the JSON companion identifies the source, pinned runtime and every game file. Bit reproducibility across different build and compression tool versions requires a separate comparison.

For the established browser matrix run `npx playwright install --with-deps chromium firefox`, followed by `npm run test:browser:release`. The DECK-R1B responsive, determinism and hit-test probes are reusable against a local production preview. Use fresh output directories and keep the archived documentation screenshots separate from tracked originals.

The hosted steps in `.github/workflows/deck-r2-linux.yml` document the exact-archive runtime test, a disposable controller and lifecycle probe, the local-only NetLog audit, and the disconnected Linux test lane. Qualification instrumentation lives in `desktop/qualification/`. The package contains no qualification entry point or hosted AppArmor configuration.

To regenerate the Steam artwork from the two existing SVGs, install the locked dev dependencies and Chromium, then run `node desktop/scripts/generate-artwork.mjs`. The PNGs in the candidate checkout are the package inputs. The package includes the game, Electron, Chromium and reused Mini Drifters notices.
