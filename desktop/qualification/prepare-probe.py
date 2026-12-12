#!/usr/bin/env python3
"""Turn an already isolated copy of the archive into a qualification copy.

  prepare-probe.py COPY                      drive the game with renderer.cjs (default)
  prepare-probe.py COPY --entry profile      seed or verify saves with profile-probe.cjs
  prepare-probe.py COPY --entry none         keep the packaged entry point
  prepare-probe.py COPY --kill-at POINT      SIGKILL the process at a save-transfer hook point

The packaged files are otherwise unchanged; a qualification copy is never installed.
"""

import argparse
import json
import shutil
from pathlib import Path

ENTRIES = {"renderer": "renderer.cjs", "profile": "profile-probe.cjs"}
POINTS = ("before-journal", "journal-written", *(f"applied-{n}" for n in range(1, 8)), "verified", "committed",
          "recovery-start", "recovery-applied")

parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
parser.add_argument("copy", type=Path)
parser.add_argument("--entry", choices=[*ENTRIES, "none"], default="renderer")
parser.add_argument("--kill-at", choices=POINTS)
args = parser.parse_args()

target = args.copy.resolve() / "resources/app"
if args.entry != "none":
    shutil.copyfile(Path(__file__).with_name(ENTRIES[args.entry]), target / "probe.cjs")
    package = target / "package.json"
    metadata = json.loads(package.read_text())
    metadata["main"] = "probe.cjs"
    package.write_text(json.dumps(metadata, indent=2) + "\n")
if args.kill_at:
    (target / "transfer-hooks.cjs").write_text(
        "// Qualification copy: end the process abruptly at one save-transfer step.\n"
        "module.exports = { at(point) { if (point === %s) process.kill(process.pid, 'SIGKILL'); } };\n"
        % json.dumps(args.kill_at)
    )
