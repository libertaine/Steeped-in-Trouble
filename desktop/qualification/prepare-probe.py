#!/usr/bin/env python3
"""Add the qualification entry to an already isolated copy of the archive."""

import json
import shutil
import sys
from pathlib import Path

target = Path(sys.argv[1]).resolve() / "resources/app"
shutil.copyfile(Path(__file__).with_name("renderer.cjs"), target / "probe.cjs")
package = target / "package.json"
metadata = json.loads(package.read_text())
metadata["main"] = "probe.cjs"
package.write_text(json.dumps(metadata, indent=2) + "\n")
