#!/usr/bin/env python3
"""Verify archive parity and exercise the Linux installer in disposable paths."""

import hashlib
import json
import os
import shutil
import stat
import subprocess
import sys
import tarfile
import tempfile
from pathlib import Path


archive, dist, work = (Path(value).resolve() for value in sys.argv[1:])
work.mkdir()
manifest = json.loads(archive.with_suffix("").with_suffix(".manifest.json").read_text())
with archive.open("rb") as handle:
    digest = hashlib.file_digest(handle, "sha256").hexdigest()
assert digest == manifest["archive"]["sha256"]
assert archive.stat().st_size == manifest["archive"]["bytes"]
assert (archive.parent / "SHA256SUMS").read_text() == f"{digest}  {archive.name}\n"

top = archive.name.removesuffix(".tar.gz")
root = work / top
with tarfile.open(archive, "r:gz") as tar:
    names = set()
    for entry in tar:
        assert entry.name not in names
        assert entry.name == top or entry.name.startswith(top + "/")
        assert ".." not in Path(entry.name).parts
        assert entry.isfile() or entry.isdir()
        assert entry.mode in (0o644, 0o755)
        names.add(entry.name)
    tar.extractall(work, filter="data")

def require_parity():
    game = root / "resources/app/game"
    actual = {file.relative_to(game).as_posix() for file in game.rglob("*") if file.is_file()}
    canonical = {file.relative_to(dist).as_posix() for file in dist.rglob("*") if file.is_file()}
    assert actual == canonical == {file["path"] for file in manifest["files"]}
    for file in manifest["files"]:
        name = file["path"]
        data = (game / name).read_bytes()
        assert data == (dist / name).read_bytes()
        assert hashlib.sha256(data).hexdigest() == file["sha256"]
    print(f"{len(actual)}/{len(canonical)} Vite files identical in the archive", flush=True)


require_parity()
assert stat.S_IMODE((root / "chrome-sandbox").stat().st_mode) == 0o755
with (root / "steeped-in-trouble-bin").open("rb") as executable:
    assert executable.read(5) == b"\x7fELF\x02"
subprocess.run(["sha256sum", "--check", "--quiet", "resources/app/install-inventory.sha256"], cwd=root, check=True)
assert not (root / "resources/app/probe.cjs").exists()

# Production identity: the archive, its manifest and its provenance agree.
assert manifest["packageName"] == top and manifest["edition"] == "standalone-linux-x64"
assert manifest["buildKind"] == ("research" if "researchLabel" in manifest else "production")
assert len(manifest["sourceCommit"]) == 40 and int(manifest["sourceCommit"], 16) >= 0
assert top == f"steeped-in-trouble-v{manifest['gameVersion']}-" + (
    f"{manifest['researchLabel']}-linux-x64" if "researchLabel" in manifest else "linux-x64")
provenance = json.loads(archive.with_suffix("").with_suffix(".provenance.json").read_text())
for key in ("packageName", "buildKind", "gameVersion", "sourceCommit", "runtime", "archive"):
    assert provenance[key] == manifest[key], key
packaged = json.loads((root / "resources/app/manifest.json").read_text())
assert {k: v for k, v in manifest.items() if k != "archive"} == packaged

# Every payload file is in the inventory, and nothing else is.
inventory = root / "resources/app/install-inventory.sha256"
listed = {line.split("  ", 1)[1] for line in inventory.read_text().splitlines()}
present = {p.relative_to(root).as_posix() for p in root.rglob("*") if p.is_file()} - {inventory.relative_to(root).as_posix()}
assert listed == present, (sorted(listed - present), sorted(present - listed))
assert provenance["payloadFiles"] == len(present) + 1
assert provenance["payloadBytes"] == sum(p.stat().st_size for p in root.rglob("*") if p.is_file())

# Player documentation, save modules and Steam artwork ship with the package.
REQUIRED = ["INSTALL.md", "STEAM_DECK.md", "LICENSE", "LICENSE.steeped-in-trouble", "LICENSE.mini-drifters",
            "LICENSES.chromium.html", "THIRD-PARTY-LICENSES.md", "electron-runtime.json", "install.sh", "uninstall.sh",
            "install-desktop-entry.sh", "steeped-in-trouble", "resources/app/saves.cjs",
            "resources/app/save-transfer.cjs", "resources/app/save-validators.cjs", "resources/app/transfer-hooks.cjs"]
missing = [name for name in REQUIRED if not (root / name).is_file()]
assert not missing, missing
validators = root / "resources/app/save-validators.cjs"
assert hashlib.sha256(validators.read_bytes()).hexdigest() == manifest["saveValidators"]["sha256"]
hooks = (root / "resources/app/transfer-hooks.cjs").read_text()
assert "module.exports = { at() {} };" in hooks and "kill" not in hooks, "transfer hooks must be inert"


def png_size(path):
    data = path.read_bytes()[:24]
    assert data[:8] == b"\x89PNG\r\n\x1a\n" and data[12:16] == b"IHDR", path
    return int.from_bytes(data[16:20], "big"), int.from_bytes(data[20:24], "big")


ARTWORK = {"cover-landscape-920x430.png": (920, 430), "cover-portrait-600x900.png": (600, 900),
           "hero-3840x1240.png": (3840, 1240), "logo-1280x720.png": (1280, 720)}
art_dir = root / "artwork"
assert sorted(p.name for p in art_dir.iterdir()) == sorted([*ARTWORK, "README.txt"]), sorted(art_dir.iterdir())
for name, size in ARTWORK.items():
    assert png_size(art_dir / name) == size, (name, png_size(art_dir / name))
for size in (256, 512):
    assert png_size(root / f"resources/app/assets/icon-{size}.png") == (size, size)

# Qualification tools, fixtures, source maps, credentials and local configuration stay out.
FORBIDDEN_NAMES = {"probe.cjs", "renderer.cjs", "profile-probe.cjs", "prepare-probe.py", "installer-safety.py",
                   "installer-cross-uid.py", "save-transfer-e2e.py", "make-profiles.mjs", "package.py", "runtime.sh", "netlog.py",
                   ".env", ".npmrc", ".git", "id_rsa", "id_ed25519", "default_app.asar", ".DS_Store"}
FORBIDDEN_SUFFIXES = (".map", ".pem", ".key", ".p12", ".pfx", ".netlog.json", ".log")
for entry in names:
    parts = Path(entry).parts
    assert not FORBIDDEN_NAMES.intersection(parts), entry
    assert not entry.endswith(FORBIDDEN_SUFFIXES), entry
    assert not {"tests", "fixtures", "qualification", "node_modules", "tmp"}.intersection(parts), entry
print(f"production identity, {len(present)} inventoried files, documentation, artwork and exclusions verified", flush=True)
profile = work / "test home"
profile.mkdir()
config = profile / ".config"
data = profile / ".local/share"
save = config / "steeped-in-trouble"
save.mkdir(parents=True)
sentinel = save / "save-fixture"
sentinel.write_text("keep this data")
env = {**os.environ, "HOME": str(profile), "XDG_CONFIG_HOME": str(config), "XDG_DATA_HOME": str(data)}
install = profile / "Applications/SteepedInTrouble"
desktop = data / "applications/steeped-in-trouble.desktop"

def call(name, *args, success=True):
    result = subprocess.run([str(root / name), *map(str, args)], env=env, text=True,
                            stdout=subprocess.PIPE, stderr=subprocess.STDOUT, check=False)
    print(result.stdout, end="", flush=True)
    assert (result.returncode == 0) == success, (name, args, result.returncode)


call("install.sh")
assert (install / "steeped-in-trouble").is_file()
assert 'X-SteepedInTrouble=true' in desktop.read_text()
if validator := shutil.which("desktop-file-validate"):
    subprocess.run([validator, desktop], check=True)
call("install.sh")
assert sentinel.read_text() == "keep this data"

unrelated = profile / "unrelated"
unrelated.mkdir()
(unrelated / "keep").touch()
call("install.sh", "--dir", unrelated, success=False)
assert (unrelated / "keep").exists()

link = profile / "alias"
link.symlink_to(unrelated, target_is_directory=True)
call("install.sh", "--dir", link, success=False)
call("uninstall.sh", "--dir", link, success=False)
assert (unrelated / "keep").exists() and link.is_symlink()
call("install.sh", "--dir", save, success=False)
assert sentinel.read_text() == "keep this data"

asset = root / "resources/app/game/index.html"
original = asset.read_bytes()
asset.write_bytes(original + b"\n")
call("install.sh", success=False)
assert (install / "resources/app/game/index.html").read_bytes() == original
asset.write_bytes(original)

desktop_original = desktop.read_bytes()
desktop.write_text("[Desktop Entry]\nName=Unrelated\n")
call("install.sh", success=False)
assert desktop.read_text().endswith("Name=Unrelated\n")
assert (install / "resources/app/game/index.html").read_bytes() == original
assert sentinel.read_text() == "keep this data"
desktop.write_bytes(desktop_original)

user_file = install / "preserve.txt"
user_file.write_text("unowned")
call("install.sh", success=False)
call("uninstall.sh", "--dir", install)
assert user_file.read_text() == "unowned"
assert not (install / "steeped-in-trouble").exists() and not desktop.exists()
assert sentinel.read_text() == "keep this data"

with tempfile.TemporaryDirectory(dir=work) as elsewhere:
    call("install.sh", "--dir", Path(elsewhere) / "Portable game")
    call("uninstall.sh", "--dir", Path(elsewhere) / "Portable game")

print(f"PASS archive, install, upgrade, rollback, symlink and save-preserving uninstall: {digest}", flush=True)
