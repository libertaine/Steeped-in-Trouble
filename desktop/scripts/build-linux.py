#!/usr/bin/env python3
"""Package the exact Vite output with the pinned Linux Electron runtime."""

import argparse
import gzip
import hashlib
import json
import os
import re
import shutil
import subprocess
import tarfile
import tempfile
import zipfile
from pathlib import Path


ROOT = Path(__file__).resolve().parents[2]
DESKTOP = ROOT / "desktop"
PILOT = "0.29.0-deck-r2"
EDITION = "standalone-linux-x64"
NAME = f"steeped-in-trouble-v{PILOT}-linux-x64"
INVENTORY = "resources/app/install-inventory.sha256"
LINUX_TOOLS = ("steeped-in-trouble", "install.sh", "install-desktop-entry.sh", "uninstall.sh")
EXECUTABLES = {*LINUX_TOOLS, "steeped-in-trouble-bin", "chrome-sandbox", "chrome_crashpad_handler"}


def digest(filename):
    with filename.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


def write_json(filename, content):
    filename.write_text(json.dumps(content, indent=2) + "\n", encoding="utf-8")


def inventory(folder):
    entries = []
    for file in sorted(folder.rglob("*")):
        name = file.relative_to(folder).as_posix()
        if file.is_symlink() or not (file.is_dir() or file.is_file()):
            raise ValueError(f"Unsupported filesystem entry: {name}")
        if file.is_file():
            if not re.fullmatch(r"[a-zA-Z0-9_./-]+", name):
                raise ValueError(f"Unsupported filename: {name}")
            entries.append({"path": name, "bytes": file.stat().st_size, "sha256": digest(file)})
    return entries


def contents(archive, root, dist, runtime, sha):
    with zipfile.ZipFile(archive) as bundle:
        bundle.extractall(root)  # The caller checked the pinned upstream SHA-256.
    (root / "electron").rename(root / "steeped-in-trouble-bin")
    # The official generic demonstration app is unused by this package.
    (root / "resources" / "default_app.asar").unlink()

    app = root / "resources" / "app"
    app.mkdir()
    game_files = inventory(dist)
    if not game_files or not (dist / "index.html").is_file():
        raise ValueError("Run the production Vite build before packaging")
    shutil.copytree(dist, app / "game")
    for name in ["package.json", "main.cjs", "policy.cjs"]:
        shutil.copyfile(DESKTOP / name, app / name)
    (app / "assets").mkdir()
    for name in ["icon-256.png", "icon-512.png"]:
        shutil.copyfile(DESKTOP / "assets" / name, app / "assets" / name)
    shutil.copytree(DESKTOP / "assets" / "steam", root / "artwork")
    for name in LINUX_TOOLS:
        shutil.copyfile(DESKTOP / "linux" / name, root / name)
    shutil.copyfile(ROOT / "LICENSE", root / "LICENSE.steeped-in-trouble")
    shutil.copyfile(DESKTOP / "LICENSE.mini-drifters", root / "LICENSE.mini-drifters")
    shutil.copyfile(DESKTOP / "THIRD-PARTY-LICENSES.md", root / "THIRD-PARTY-LICENSES.md")
    shutil.copyfile(DESKTOP / "INSTALL.md", root / "INSTALL.md")
    shutil.copyfile(DESKTOP / "electron-runtime.json", root / "electron-runtime.json")

    manifest = {
        "manifestSchemaVersion": 1,
        "edition": EDITION,
        "pilotVersion": PILOT,
        "gameVersion": json.loads((ROOT / "package.json").read_text(encoding="utf-8"))["version"],
        "sourceCommit": sha,
        "runtime": runtime,
        "fileCount": len(game_files),
        "totalBytes": sum(file["bytes"] for file in game_files),
        "files": game_files,
    }
    write_json(app / "manifest.json", manifest)
    payload = inventory(root)
    (root / INVENTORY).write_text(
        "".join(f'{file["sha256"]}  {file["path"]}\n' for file in payload), encoding="utf-8"
    )
    return manifest


def make_tar(root, target):
    def normalize(entry):
        entry.uid = entry.gid = 0
        entry.uname = entry.gname = "root"
        entry.mtime = 0
        entry.mode = 0o755 if entry.isdir() or Path(entry.name).name in EXECUTABLES else 0o644
        return entry

    temp_archive = target.with_suffix(".partial")
    with temp_archive.open("wb") as raw, gzip.GzipFile(filename="", mode="wb", fileobj=raw, mtime=0) as compressed:
        with tarfile.open(fileobj=compressed, mode="w|", format=tarfile.USTAR_FORMAT) as tar:
            tar.add(root, arcname=NAME, filter=normalize)
    os.replace(temp_archive, target)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--runtime-zip", required=True, type=Path)
    parser.add_argument("--dist", type=Path, default=ROOT / "dist")
    parser.add_argument("--output", required=True, type=Path)
    args = parser.parse_args()
    runtime = json.loads((DESKTOP / "electron-runtime.json").read_text(encoding="utf-8"))
    if digest(args.runtime_zip) != runtime["sha256"]:
        raise SystemExit("Linux Electron archive failed the pinned SHA-256 check")
    git = ["git", "-C", str(ROOT)]
    if subprocess.check_output(git + ["status", "--porcelain", "--untracked-files=no"]).strip():
        raise SystemExit("Packaging requires clean tracked source files")
    sha = subprocess.check_output(git + ["rev-parse", "HEAD"], text=True).strip()
    args.output.mkdir(parents=True, exist_ok=True)
    target = args.output / f"{NAME}.tar.gz"
    with tempfile.TemporaryDirectory(prefix="steeped-build-") as workspace:
        folder = Path(workspace) / NAME
        folder.mkdir()
        manifest = contents(args.runtime_zip, folder, args.dist, runtime, sha)
        make_tar(folder, target)
    manifest["archive"] = {"bytes": target.stat().st_size, "sha256": digest(target)}
    write_json(args.output / f"{NAME}.manifest.json", manifest)
    (args.output / "SHA256SUMS").write_text(
        f'{manifest["archive"]["sha256"]}  {target.name}\n', encoding="utf-8"
    )
    print(f'{manifest["archive"]["sha256"]}  {target}')


if __name__ == "__main__":
    main()
