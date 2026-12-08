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
