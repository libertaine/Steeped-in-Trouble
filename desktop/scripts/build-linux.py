#!/usr/bin/env python3
"""Package the exact Vite output with the pinned Linux Electron runtime.

Production builds are named steeped-in-trouble-v<version>-linux-x64. A research
build must carry a label (--research LABEL) and is named and marked as such, so
the two can never be confused.

The source is identified in one of two ways. In a Git checkout every tracked
file must be clean and HEAD is recorded. Where Git is not available (for
example a Linux build host reading an exported tree), pass --source-archive
with the `git archive` tar of the commit: every file in it must be identical to
the file being packaged, and the commit recorded is the one Git embedded in it.
"""

import argparse
import gzip
import hashlib
import json
import os
import platform
import re
import shutil
import struct
import subprocess
import sys
import tarfile
import tempfile
import zipfile
import zlib
from pathlib import Path


ROOT = Path(__file__).resolve().parents[2]
DESKTOP = ROOT / "desktop"
EDITION = "standalone-linux-x64"
INVENTORY = "resources/app/install-inventory.sha256"
LINUX_TOOLS = ("steeped-in-trouble", "install.sh", "install-desktop-entry.sh", "uninstall.sh")
EXECUTABLES = {*LINUX_TOOLS, "steeped-in-trouble-bin", "chrome-sandbox", "chrome_crashpad_handler"}
APP_MODULES = ("package.json", "main.cjs", "policy.cjs", "saves.cjs", "save-transfer.cjs", "transfer-hooks.cjs")
VALIDATORS = "save-validators.cjs"
DOCS = {"INSTALL.md": DESKTOP / "INSTALL.md", "STEAM_DECK.md": ROOT / "docs" / "STEAM_DECK.md"}
ARTWORK = {
    "cover-landscape-920x430.png": (920, 430),
    "cover-portrait-600x900.png": (600, 900),
    "hero-3840x1240.png": (3840, 1240),
    "logo-1280x720.png": (1280, 720),
}
ICONS = {"icon-256.png": (256, 256), "icon-512.png": (512, 512)}
PNG_SIGNATURE = b"\x89PNG\r\n\x1a\n"


def digest(filename):
    with filename.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


def write_json(filename, content):
    filename.write_text(json.dumps(content, indent=2) + "\n", encoding="utf-8")


def read_version():
    version = json.loads((ROOT / "package.json").read_text(encoding="utf-8"))["version"]
    desktop = json.loads((DESKTOP / "package.json").read_text(encoding="utf-8"))["version"]
    if not re.fullmatch(r"\d+\.\d+\.\d+", version) or desktop != version:
        raise SystemExit(f"package.json versions disagree or are invalid: {version} / {desktop}")
    return version


def png_size(filename):
    with filename.open("rb") as stream:
        header = stream.read(24)
    if header[:8] != PNG_SIGNATURE or header[12:16] != b"IHDR":
        raise ValueError(f"Not a PNG image: {filename.name}")
    return struct.unpack(">II", header[16:24])


def check_images(folder, expected):
    names = sorted(file.name for file in folder.iterdir() if file.suffix == ".png")
    if names != sorted(expected):
        raise SystemExit(f"Unexpected images in {folder}: {names}")
    for name, size in expected.items():
        if png_size(folder / name) != size:
            raise SystemExit(f"{name} is not {size[0]}x{size[1]}")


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


def source_from_git():
    git = ["git", "-C", str(ROOT)]
    if subprocess.check_output(git + ["status", "--porcelain", "--untracked-files=no"]).strip():
        raise SystemExit("Packaging requires clean tracked source files")
    return subprocess.check_output(git + ["rev-parse", "HEAD"], text=True).strip()


def source_from_archive(archive):
    """Return the commit of a `git archive` tar after checking every member against ROOT."""
    checked = 0
    with tarfile.open(archive, "r:*") as tar:
        commit = tar.pax_headers.get("comment", "")
        if not re.fullmatch(r"[0-9a-f]{40}", commit):
            raise SystemExit("The source archive does not carry a Git commit (use `git archive <commit>`)")
        for member in tar:
            parts = Path(member.name).parts
            if member.name.startswith("/") or ".." in parts:
                raise SystemExit(f"Unsafe source archive member: {member.name}")
            if member.isdir():
                continue
            local = ROOT.joinpath(*parts)
            if member.issym():
                if not local.is_symlink() or os.readlink(local) != member.linkname:
                    raise SystemExit(f"Source differs from {commit[:12]}: {member.name}")
            elif not member.isfile() or local.is_symlink() or not local.is_file():
                raise SystemExit(f"Source differs from {commit[:12]}: {member.name}")
            elif tar.extractfile(member).read() != local.read_bytes():
                raise SystemExit(f"Source differs from {commit[:12]}: {member.name}")
            checked += 1
    if not checked:
        raise SystemExit("The source archive is empty")
    return commit, checked


def contents(archive, root, dist, validators, runtime, build):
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
    if not validators.is_file():
        raise ValueError("Run `npm run build:desktop` before packaging")
    shutil.copytree(dist, app / "game")
    for name in APP_MODULES:
        shutil.copyfile(DESKTOP / name, app / name)
    shutil.copyfile(validators, app / VALIDATORS)
    (app / "assets").mkdir()
    for name in ICONS:
        shutil.copyfile(DESKTOP / "assets" / name, app / "assets" / name)
    shutil.copytree(DESKTOP / "assets" / "steam", root / "artwork")
    for name in LINUX_TOOLS:
        shutil.copyfile(DESKTOP / "linux" / name, root / name)
    shutil.copyfile(ROOT / "LICENSE", root / "LICENSE.steeped-in-trouble")
    shutil.copyfile(DESKTOP / "LICENSE.mini-drifters", root / "LICENSE.mini-drifters")
    shutil.copyfile(DESKTOP / "THIRD-PARTY-LICENSES.md", root / "THIRD-PARTY-LICENSES.md")
    for name, source in DOCS.items():
        shutil.copyfile(source, root / name)
    shutil.copyfile(DESKTOP / "electron-runtime.json", root / "electron-runtime.json")

    manifest = {
        "manifestSchemaVersion": 1,
        "edition": EDITION,
        "packageName": build["name"],
        "buildKind": build["kind"],
        **({"researchLabel": build["label"]} if build["label"] else {}),
        "gameVersion": build["version"],
        "sourceCommit": build["commit"],
        "runtime": runtime,
        "saveValidators": {"bytes": (app / VALIDATORS).stat().st_size, "sha256": digest(app / VALIDATORS)},
        "fileCount": len(game_files),
        "totalBytes": sum(file["bytes"] for file in game_files),
        "files": game_files,
    }
    write_json(app / "manifest.json", manifest)
    payload = inventory(root)
    (root / INVENTORY).write_text(
        "".join(f'{file["sha256"]}  {file["path"]}\n' for file in payload), encoding="utf-8"
    )
    return manifest, payload


def make_tar(root, name, target):
    def normalize(entry):
        entry.uid = entry.gid = 0
        entry.uname = entry.gname = "root"
        entry.mtime = 0
        entry.mode = 0o755 if entry.isdir() or Path(entry.name).name in EXECUTABLES else 0o644
        return entry

    temp_archive = target.with_suffix(".partial")
    with temp_archive.open("wb") as raw, gzip.GzipFile(filename="", mode="wb", fileobj=raw, mtime=0) as compressed:
        with tarfile.open(fileobj=compressed, mode="w|", format=tarfile.USTAR_FORMAT) as tar:
            tar.add(root, arcname=name, filter=normalize)  # tarfile.add sorts directory entries.
    os.replace(temp_archive, target)


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--runtime-zip", required=True, type=Path)
    parser.add_argument("--dist", type=Path, default=ROOT / "dist")
    parser.add_argument("--validators", type=Path, default=ROOT / "dist-desktop" / VALIDATORS)
    parser.add_argument("--output", required=True, type=Path)
    parser.add_argument("--source-archive", type=Path, help="`git archive` tar of the commit being packaged")
    parser.add_argument("--research", metavar="LABEL", help="build a labelled research package")
    args = parser.parse_args()

    version = read_version()
    label = args.research
    if label is not None and not re.fullmatch(r"[a-z0-9][a-z0-9.-]{0,39}", label):
        raise SystemExit("A research label uses lowercase letters, digits, dots and hyphens")
    name = f"steeped-in-trouble-v{version}{'-' + label if label else ''}-linux-x64"
    runtime = json.loads((DESKTOP / "electron-runtime.json").read_text(encoding="utf-8"))
    if digest(args.runtime_zip) != runtime["sha256"]:
        raise SystemExit("Linux Electron archive failed the pinned SHA-256 check")
    check_images(DESKTOP / "assets" / "steam", ARTWORK)
    check_images(DESKTOP / "assets", ICONS)
    if args.source_archive:
        commit, checked = source_from_archive(args.source_archive)
        verification = {"method": "git-archive", "archiveSha256": digest(args.source_archive), "filesCompared": checked}
    else:
        commit = source_from_git()
        verification = {"method": "git-clean-checkout"}

    args.output.mkdir(parents=True, exist_ok=True)
    target = args.output / f"{name}.tar.gz"
    if target.exists():
        raise SystemExit(f"Refusing to overwrite {target}")
    build = {"name": name, "kind": "research" if label else "production", "label": label,
             "version": version, "commit": commit}
    with tempfile.TemporaryDirectory(prefix="steeped-build-") as workspace:
        folder = Path(workspace) / name
        folder.mkdir()
        manifest, payload = contents(args.runtime_zip, folder, args.dist, args.validators, runtime, build)
        make_tar(folder, name, target)
    archive = {"bytes": target.stat().st_size, "sha256": digest(target)}
    manifest["archive"] = archive
    write_json(args.output / f"{name}.manifest.json", manifest)
    inventory_text = "".join(f'{file["sha256"]}  {file["path"]}\n' for file in payload)
    (args.output / f"{name}.inventory.sha256").write_text(inventory_text, encoding="utf-8")
    line = f'{archive["sha256"]}  {target.name}\n'
    (args.output / f"{target.name}.sha256").write_text(line, encoding="utf-8")
    (args.output / "SHA256SUMS").write_text(line, encoding="utf-8")
    write_json(args.output / f"{name}.provenance.json", {
        "packageName": name,
        "buildKind": build["kind"],
        "gameVersion": version,
        "sourceCommit": commit,
        "sourceVerification": verification,
        "runtime": runtime,
        "archive": archive,
        # The extracted package: every inventoried file plus the inventory itself.
        "payloadFiles": len(payload) + 1,
        "payloadBytes": sum(file["bytes"] for file in payload) + len(inventory_text.encode("utf-8")),
        "builder": {
            "python": platform.python_version(),
            "zlib": zlib.ZLIB_RUNTIME_VERSION,
            "system": f"{platform.system()} {platform.machine()}",
        },
    })
    print(f'{archive["sha256"]}  {target}')
    return 0


if __name__ == "__main__":
    sys.exit(main())
