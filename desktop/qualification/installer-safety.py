#!/usr/bin/env python3
"""Install, upgrade, recovery and uninstall qualification for the Linux package.

Runs only in disposable directories under --work, never against a real home.
Every case gets its own HOME (with a space in its path) holding a save profile
and unrelated sibling data, hashed before and after the case. Interruptions are
injected with PATH shims that kill the installer's whole process group at an
exact step, the way a power loss or a killed terminal would.

  installer-safety.py --archive NEW.tar.gz [--legacy-archive DECK-R2.tar.gz]
                      --work DIR --tight DIR --tiny DIR --report FILE
                      [--profile-template DIR] [--only ID[,ID...]]

--tight must be a small filesystem that holds one installation but not two;
--tiny one that cannot hold an installation at all.
"""

import argparse
import hashlib
import json
import os
import shlex
import shutil
import stat
import subprocess
import sys
import tarfile
import time
import traceback
from pathlib import Path

BASE = "SteepedInTrouble"
REAL = {name: shutil.which(name) for name in ("cp", "mv", "rm", "df", "sleep")}


def digest(path):
    with open(path, "rb") as handle:
        return hashlib.file_digest(handle, "sha256").hexdigest()


def snapshot(root):
    """Map every entry under root to its type, mode and content, without following links."""
    result = {}
    root = Path(root)
    if not root.exists():
        return result
    for current, dirs, files in os.walk(root):
        for name in sorted(dirs + files):
            path = Path(current) / name
            rel = path.relative_to(root).as_posix()
            info = path.lstat()
            if stat.S_ISLNK(info.st_mode):
                result[rel] = ("l", os.readlink(path))
            elif stat.S_ISDIR(info.st_mode):
                result[rel] = ("d", stat.S_IMODE(info.st_mode))
            else:
                result[rel] = ("f", stat.S_IMODE(info.st_mode), digest(path))
    return result


def force_rmtree(path):
    def unlock(function, target, _info):
        os.chmod(os.path.dirname(target), 0o700)
        if os.path.isdir(target) and not os.path.islink(target):
            os.chmod(target, 0o700)
        function(target)
    if os.path.lexists(path):
        if os.path.islink(path) or not os.path.isdir(path):
            os.unlink(path)
        else:
            shutil.rmtree(path, onexc=unlock)


def extract(archive, destination):
    destination.mkdir(parents=True)
    with tarfile.open(archive, "r:gz") as tar:
        tops = {member.name.split("/")[0] for member in tar.getmembers()}
        assert len(tops) == 1, tops
        tar.extractall(destination, filter="data")
    return destination / tops.pop()


def manifest_of(tree):
    return json.loads((tree / "resources/app/manifest.json").read_text())


def rewrite_inventory(tree):
    """Recompute the inventory of a deliberately modified package copy."""
    inventory = tree / "resources/app/install-inventory.sha256"
    lines = []
    for path in sorted(p for p in tree.rglob("*") if p.is_file() and p != inventory):
        lines.append(f"{digest(path)}  {path.relative_to(tree).as_posix()}\n")
    inventory.write_text("".join(lines))


class CaseFailure(AssertionError):
    pass


class Case:
    def __init__(self, suite, cid):
        self.suite = suite
        self.id = cid
        self.dir = suite.work / "cases" / cid
        self.home = self.dir / "Deck User"
        self.config = self.home / ".config"
        self.data = self.home / ".local/share"
        self.target = self.home / "Applications" / BASE
        self.log = []
        self.config.mkdir(parents=True)
        self.data.mkdir(parents=True)
        profile = self.config / "steeped-in-trouble"
        if suite.profile_template:
            shutil.copytree(suite.profile_template, profile, symlinks=True)
        else:
            (profile / "Local Storage/leveldb").mkdir(parents=True)
            (profile / "Local Storage/leveldb/000003.log").write_bytes(os.urandom(4096))
            (profile / "Preferences").write_text('{"fixture": true}')
        (profile / "save-backups").mkdir(exist_ok=True)
        (profile / "save-backups/pre-import-fixture.json").write_text('{"fixture": "keep"}\n')
        for sibling in ("chromium", "mini-drifters"):
            (self.config / sibling).mkdir()
            (self.config / sibling / "fixture").write_text(sibling)
        (self.data / "applications").mkdir()
        (self.data / "applications/unrelated.desktop").write_text("[Desktop Entry]\nName=Unrelated\n")
        self.before = self.state_of_user_data()

    def state_of_user_data(self):
        return {"config": snapshot(self.config), "unrelated-desktop": digest(self.data / "applications/unrelated.desktop")}

    def env(self, shims=False, extra=None):
        env = {key: value for key, value in os.environ.items() if not key.startswith("XDG_")}
        env.update(HOME=str(self.home), XDG_CONFIG_HOME=str(self.config), XDG_DATA_HOME=str(self.data), LC_ALL="C.UTF-8")
        if shims:
            env["PATH"] = f"{self.dir / 'shims'}:{env['PATH']}"
        env.update(extra or {})
        return env

    def run(self, script, *args, shims=False, expect=None, extra=None, timeout=900):
        command = [str(script), *map(str, args)]
        started = time.monotonic()
        process = subprocess.run(command, env=self.env(shims, extra), cwd=self.dir, text=True, timeout=timeout,
                                 stdout=subprocess.PIPE, stderr=subprocess.STDOUT, start_new_session=True)
        code = process.returncode
        self.log.append({"command": " ".join(shlex.quote(part) for part in command), "exit": code,
                         "seconds": round(time.monotonic() - started, 2), "output": process.stdout[-4000:]})
        if expect is not None:
            self.check(code == expect, f"{Path(script).name} {' '.join(map(str, args))}: exit {code}, expected {expect}")
        return code, process.stdout

    def check(self, condition, message):
        if not condition:
            raise CaseFailure(message)

    def user_data_intact(self):
        self.check(self.state_of_user_data() == self.before, "player data or unrelated files changed")

    def installed(self, version, target=None):
        target = target or self.target
        self.check(target.is_dir() and not target.is_symlink(), f"{target} is not installed")
        inventory = target / "resources/app/install-inventory.sha256"
        listed = {line[66:] for line in inventory.read_text().splitlines()}
        actual = {p.relative_to(target).as_posix() for p in target.rglob("*") if p.is_file() or p.is_symlink()}
        self.check(actual == listed | {"resources/app/install-inventory.sha256"}, f"{target} file set differs from its inventory")
        check = subprocess.run(["sha256sum", "--check", "--quiet", "resources/app/install-inventory.sha256"],
                               cwd=target, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)
        self.check(check.returncode == 0, f"{target} fails its inventory: {check.stdout[:400]}")
        self.check(manifest_of(target)["gameVersion"] == version, f"{target} is not version {version}")
        for name in ("steeped-in-trouble", "steeped-in-trouble-bin", "install.sh", "uninstall.sh"):
            self.check(os.access(target / name, os.X_OK), f"{name} lost its executable bit")

    def desktop_entry(self, target=None):
        entry = self.data / "applications/steeped-in-trouble.desktop"
        self.check(entry.is_file(), "desktop entry missing")
        text = entry.read_text()
        launcher = str((target or self.target) / "steeped-in-trouble")
        self.check("X-SteepedInTrouble=true" in text and f'Exec="{launcher}"' in text, "desktop entry does not point at the installation")
        for size in ("256x256", "512x512"):
            self.check((self.data / f"icons/hicolor/{size}/apps/steeped-in-trouble.png").is_file(), f"{size} icon missing")
        stale = [p.name for folder in ("applications", "icons/hicolor/256x256/apps", "icons/hicolor/512x512/apps")
                 for p in (self.data / folder).iterdir() if p.name.startswith(".steeped-in-trouble.")]
        self.check(not stale, f"stale desktop temporaries: {stale}")

    def no_desktop_entry(self):
        self.check(not (self.data / "applications/steeped-in-trouble.desktop").exists(), "desktop entry left behind")
        for size in ("256x256", "512x512"):
            self.check(not (self.data / f"icons/hicolor/{size}/apps/steeped-in-trouble.png").exists(), "icon left behind")

    def siblings(self, target=None):
        target = target or self.target
        parent = target.parent
        if not parent.exists():
            return []
        return sorted(p.name for p in parent.iterdir() if p.name.startswith(f".{target.name}."))

    def no_leftovers(self, target=None):
        left = self.siblings(target)
        self.check(not left, f"transaction artifacts left behind: {left}")

    def shim(self, name, body):
        folder = self.dir / "shims"
        folder.mkdir(exist_ok=True)
        script = folder / name
        script.write_text(f"""#!/bin/sh
real={shlex.quote(REAL[name])}
state={shlex.quote(str(folder))}
# Signal 0 targets the caller's process group: the installer and everything it started.
die() {{ kill -KILL 0; {REAL['sleep']} 30; exit 99; }}
fired() {{ [ -e "$state/fired.{name}" ]; }}
fire() {{ : > "$state/fired.{name}"; }}
{body}
exec "$real" "$@"
""")
        script.chmod(0o755)

    def fired(self, name):
        return (self.dir / "shims" / f"fired.{name}").exists()

    def clear_shims(self):
        force_rmtree(self.dir / "shims")


class Suite:
    def __init__(self, args):
        self.work = args.work
        self.tight = args.tight
        self.tiny = args.tiny
        self.profile_template = args.profile_template
        self.results = []
        self.work.mkdir(parents=True, exist_ok=True)
        (self.work / "cases").mkdir(exist_ok=True)
        self.new = extract(args.archive, self.work / "packages/new")
        self.version = manifest_of(self.new)["gameVersion"]
        self.legacy = extract(args.legacy_archive, self.work / "packages/legacy") if args.legacy_archive else None
        self.legacy_version = manifest_of(self.legacy)["gameVersion"] if self.legacy else None
        self._variants = {}

    def variant(self, name, change):
        """A modified copy of the new package, made once and reused."""
        if name not in self._variants:
            tree = self.work / "packages" / name / self.new.name
            shutil.copytree(self.new, tree, symlinks=True)
            change(tree)
            self._variants[name] = tree
        return self._variants[name]

    def newer(self):
        def bump(tree):
            manifest = manifest_of(tree)
            manifest["gameVersion"] = "9.0.0"
            manifest["packageName"] = "steeped-in-trouble-v9.0.0-linux-x64"
            (tree / "resources/app/manifest.json").write_text(json.dumps(manifest, indent=2) + "\n")
            rewrite_inventory(tree)
        return self.variant("newer", bump)


CASES = []


def case(cid, title, tags=()):
    def register(function):
        CASES.append((cid, title, tuple(tags), function))
        return function
    return register


# ---------------------------------------------------------------- installs

@case("I01", "Fresh install into the default location", ["install"])
def _(s, c):
    code, out = c.run(s.new / "install.sh", expect=0)
    c.installed(s.version)
    c.desktop_entry()
    c.no_leftovers()
    c.check(f"Steeped in Trouble {s.version} installed" in out, "missing install confirmation")


@case("I02", "Same-version reinstall over an installation", ["install", "reinstall"])
def _(s, c):
    c.run(s.new / "install.sh", expect=0)
    code, out = c.run(s.new / "install.sh", expect=0)
    c.check("reinstalled" in out, "reinstall not reported")
    c.installed(s.version)
    c.desktop_entry()
    c.no_leftovers()


@case("I03", "Upgrade from the accepted DECK-R2 installation", ["upgrade", "md-upgrade-erased-saves"])
def _(s, c):
    if not s.legacy:
        raise CaseFailure("DECK-R2 archive not supplied")
    c.run(s.legacy / "install.sh", expect=0)
    c.installed(s.legacy_version)
    code, out = c.run(s.new / "install.sh", expect=0)
    c.check(f"upgraded from {s.legacy_version} to {s.version}" in out, "upgrade not reported")
    c.installed(s.version)
    c.desktop_entry()
    c.no_leftovers()


@case("I04", "Repeated installs do not accumulate artifacts", ["install", "repeat"])
def _(s, c):
    for _ in range(3):
        c.run(s.new / "install.sh", expect=0)
        c.no_leftovers()
    c.installed(s.version)


@case("I05", "Install, upgrade and uninstall in a folder whose path has spaces", ["install", "spaces"])
def _(s, c):
    target = c.home / "My Games" / "Steeped in Trouble"
    c.run(s.new / "install.sh", "--dir", target, expect=0)
    c.installed(s.version, target)
    c.desktop_entry(target)
    c.run(s.new / "install.sh", f"--dir={target}", expect=0)
    c.installed(s.version, target)
    c.run(target / "uninstall.sh", expect=0)
    c.check(not target.exists(), "installation folder left behind")
    c.no_desktop_entry()
    c.no_leftovers(target)


@case("I06", "Downgrade is refused unless explicitly allowed", ["install", "downgrade"])
def _(s, c):
    c.run(s.newer() / "install.sh", expect=0)
    c.installed("9.0.0")
    code, out = c.run(s.new / "install.sh", expect=2)
    c.check("newer than this package" in out, "downgrade refusal not explained")
    c.installed("9.0.0")
    c.run(s.new / "install.sh", "--allow-downgrade", expect=0)
    c.installed(s.version)
    c.no_leftovers()


@case("I07", "Install into an existing empty folder", ["install"])
def _(s, c):
    c.target.mkdir(parents=True)
    c.run(s.new / "install.sh", expect=0)
    c.installed(s.version)
    c.no_leftovers()


@case("I08", "Two installers started together leave one valid installation", ["install", "concurrency"])
def _(s, c):
    procs = [subprocess.Popen([str(s.new / "install.sh")], env=c.env(), cwd=c.dir, stdout=subprocess.PIPE,
                              stderr=subprocess.STDOUT, text=True, start_new_session=True) for _ in range(2)]
    codes = sorted(p.wait(timeout=900) for p in procs)
    for p in procs:
        c.log.append({"command": "install.sh (concurrent)", "exit": p.returncode, "output": p.stdout.read()[-2000:]})
    c.check(codes in ([0, 0], [0, 3]), f"concurrent exits {codes}")
    c.installed(s.version)
    c.no_leftovers()


# ---------------------------------------------------------------- invalid sources

def invalid_source(cid, title, name, change, tags=()):
    @case(cid, title, ["source-validation", *tags])
    def _(s, c):
        tree = s.variant(name, change)
        c.run(s.new / "install.sh", expect=0)
        before = snapshot(c.target)
        code, out = c.run(tree / "install.sh", expect=4)
        c.check(snapshot(c.target) == before, "existing installation changed")
        c.no_leftovers()


def _missing(tree):
    (tree / "resources/app/game/index.html").unlink()


def _corrupt(tree):
    victim = next((tree / "resources/app/game/assets").glob("*.js"))
    data = bytearray(victim.read_bytes())
    data[len(data) // 2] ^= 0x01
    victim.write_bytes(bytes(data))


def _extra(tree):
    (tree / "resources/app/game/unexpected.js").write_text("// not part of the package\n")


def _malformed(tree):
    inventory = tree / "resources/app/install-inventory.sha256"
    inventory.write_text(inventory.read_text().replace("  ", " ", 1))


def _traversal(tree):
    inventory = tree / "resources/app/install-inventory.sha256"
    inventory.write_text(inventory.read_text() + "0" * 64 + "  ../outside\n")


def _duplicate(tree):
    inventory = tree / "resources/app/install-inventory.sha256"
    lines = inventory.read_text().splitlines(keepends=True)
    inventory.write_text("".join(lines + lines[:1]))


def _no_exec(tree):
    (tree / "steeped-in-trouble-bin").chmod(0o644)


def _symlink(tree):
    (tree / "resources/app/game/link.js").symlink_to("/etc/hostname")


def _unreadable(tree):
    (tree / "resources/app/policy.cjs").chmod(0o000)


def _manifest_mismatch(tree):
    manifest = manifest_of(tree)
    manifest["saveValidators"]["sha256"] = "0" * 64
    (tree / "resources/app/manifest.json").write_text(json.dumps(manifest, indent=2) + "\n")
    rewrite_inventory(tree)


invalid_source("S01", "Missing package file is refused before any change", "missing", _missing)
invalid_source("S02", "Corrupted package file is refused before any change", "corrupt", _corrupt)
invalid_source("S03", "Unexpected extra file in the package is refused", "extra", _extra)
invalid_source("S04", "Malformed inventory line is refused", "malformed", _malformed)
invalid_source("S05", "Inventory entry with path traversal is refused", "traversal", _traversal, ["traversal"])
invalid_source("S06", "Duplicate inventory entry is refused", "duplicate", _duplicate)
invalid_source("S07", "Package extracted without executable bits is refused", "noexec", _no_exec)
invalid_source("S08", "Symbolic link inside the package is refused", "symlink", _symlink, ["symlink"])
invalid_source("S09", "Unreadable package file (permission failure) is refused", "unreadable", _unreadable, ["permission"])
invalid_source("S10", "Manifest that misstates the save validators is refused", "manifest", _manifest_mismatch)


# ---------------------------------------------------------------- unsafe destinations

def refused_destination(cid, title, prepare, tags=()):
    @case(cid, title, ["destination", *tags])
    def _(s, c):
        args, guard = prepare(s, c)
        before = snapshot(guard) if guard else None
        c.run(s.new / "install.sh", *args, expect=2)
        if guard:
            c.check(snapshot(guard) == before, f"{guard} changed")


def _occupied(s, c):
    c.target.mkdir(parents=True)
    (c.target / "notes.txt").write_text("mine")
    return [], c.target


def _file_target(s, c):
    c.target.parent.mkdir(parents=True)
    c.target.write_text("a file")
    return [], c.target.parent


def _symlink_target(s, c):
    real = c.home / "elsewhere"
    real.mkdir()
    (real / "keep").write_text("keep")
    c.target.parent.mkdir(parents=True)
    c.target.symlink_to(real, target_is_directory=True)
    return [], c.home


def _symlink_parent(s, c):
    real = c.home / "real-apps"
    real.mkdir()
    (c.home / "Applications").symlink_to(real, target_is_directory=True)
    return [], c.home


def _home(s, c):
    return ["--dir", c.home], c.home


def _applications(s, c):
    return ["--dir", c.home / "Applications"], c.home


def _save_dir(s, c):
    return ["--dir", c.config / "steeped-in-trouble"], c.config


def _inside_save(s, c):
    return ["--dir", c.config / "steeped-in-trouble/app"], c.config


def _root(s, c):
    return ["--dir", "/"], None


def _dotdot(s, c):
    return ["--dir", f"{c.home}/Applications/../Applications/{BASE}"], c.home


def _empty_dir_arg(s, c):
    return ["--dir", ""], c.home


def _modified_install(s, c):
    c.run(s.new / "install.sh", expect=0)
    (c.target / "preserve.txt").write_text("unowned")
    return [], c.target


refused_destination("D01", "Folder with unrelated files is refused", _occupied)
refused_destination("D02", "Destination that is a regular file is refused", _file_target)
refused_destination("D03", "Symlinked destination is refused", _symlink_target, ["symlink"])
refused_destination("D04", "Destination under a symlinked parent is refused", _symlink_parent, ["symlink"])
refused_destination("D05", "Home folder is refused", _home)
refused_destination("D06", "~/Applications itself is refused", _applications)
refused_destination("D07", "Save folder is refused", _save_dir, ["md-upgrade-erased-saves"])
refused_destination("D08", "Folder inside the save folder is refused", _inside_save, ["md-upgrade-erased-saves"])
refused_destination("D09", "Filesystem root is refused", _root)
refused_destination("D10", "Destination containing .. is refused", _dotdot, ["traversal"])
refused_destination("D11", "Empty --dir is refused", _empty_dir_arg)
refused_destination("D12", "Installation with an added user file is not replaced", _modified_install)


@case("D13", "Symlinked XDG_DATA_HOME is refused before any change", ["destination", "symlink"])
def _(s, c):
    real = c.home / "real-share"
    real.mkdir()
    (c.home / "linked-share").symlink_to(real, target_is_directory=True)
    c.run(s.new / "install.sh", extra={"XDG_DATA_HOME": str(c.home / "linked-share")}, expect=2)
    c.check(not any(real.iterdir()), "files written through the symlinked data folder")
    c.check(not c.target.exists(), "target created")


@case("D14", "Read-only destination parent is refused (permission failure)", ["destination", "permission"])
def _(s, c):
    c.target.parent.mkdir(parents=True)
    c.target.parent.chmod(0o555)
    try:
        c.run(s.new / "install.sh", expect=2)
        c.check(not c.target.exists(), "target created")
    finally:
        c.target.parent.chmod(0o755)


# ---------------------------------------------------------------- busy

@case("B01", "Upgrade and uninstall are refused while the game runs", ["busy", "app-running"])
def _(s, c):
    c.run(s.new / "install.sh", expect=0)
    before = snapshot(c.target)
    game = subprocess.Popen(["bash", "-c", 'exec -a "$0" sleep 600', str(c.target / "steeped-in-trouble-bin")])
    try:
        time.sleep(0.3)
        code, out = c.run(s.new / "install.sh", expect=3)
        c.check("running" in out, "running game not explained")
        c.run(c.target / "uninstall.sh", expect=3)
    finally:
        game.kill()
        game.wait()
    c.check(snapshot(c.target) == before, "installation changed while busy")
    c.desktop_entry()
    c.no_leftovers()


@case("B02", "A live lock holder makes install and uninstall wait their turn", ["busy", "lock"])
def _(s, c):
    c.run(s.new / "install.sh", expect=0)
    lock = c.target.parent / f".{BASE}.lock"
    holder = subprocess.Popen([REAL["sleep"], "600"])
    try:
        lock.mkdir()
        (lock / "pid").write_text(f"{holder.pid}\n")
        c.run(s.new / "install.sh", expect=3)
        c.run(c.target / "uninstall.sh", expect=3)
        c.installed(s.version)
    finally:
        holder.kill()
        holder.wait()
    c.run(s.new / "install.sh", expect=0)  # The stale lock of a dead process is recovered.
    c.no_leftovers()


# ---------------------------------------------------------------- disk space

@case("N01", "Not enough space for even one installation", ["space"])
def _(s, c):
    target = s.tiny / c.id / BASE
    try:
        code, out = c.run(s.new / "install.sh", "--dir", target, expect=6)
        c.check("not enough free space" in out, "space shortage not explained")
        c.check(not target.exists(), "target created")
        c.no_leftovers(target)
    finally:
        force_rmtree(s.tiny / c.id)


@case("N02", "Upgrade refused when the new copy cannot fit beside the old one", ["space"])
def _(s, c):
    target = s.tight / c.id / BASE
    try:
        c.run(s.new / "install.sh", "--dir", target, expect=0)
        before = snapshot(target)
        c.run(s.new / "install.sh", "--dir", target, expect=6)
        c.check(snapshot(target) == before, "installation changed")
        c.no_leftovers(target)
    finally:
        force_rmtree(s.tight / c.id)


@case("N03", "Disk fills up during staging of an upgrade (ENOSPC)", ["space", "write-failure"])
def _(s, c):
    target = s.tight / c.id / BASE
    try:
        c.run(s.new / "install.sh", "--dir", target, expect=0)
        before = snapshot(target)
        c.shim("df", 'printf "Filesystem 1024-blocks Used Available Capacity Mounted on\\nfake 99999999 0 99999999 0%% /\\n"; exit 0')
        code, out = c.run(s.new / "install.sh", "--dir", target, shims=True, expect=1)
        c.check("No space left" in out or "disk full" in out, "ENOSPC not reported")
        c.check(snapshot(target) == before, "installation changed")
        c.no_leftovers(target)
    finally:
        force_rmtree(s.tight / c.id)


@case("N04", "Disk fills up during a first install (ENOSPC)", ["space", "write-failure"])
def _(s, c):
    target = s.tiny / c.id / BASE
    try:
        c.shim("df", 'printf "Filesystem 1024-blocks Used Available Capacity Mounted on\\nfake 99999999 0 99999999 0%% /\\n"; exit 0')
        c.run(s.new / "install.sh", "--dir", target, shims=True, expect=1)
        c.check(not target.exists(), "partial target created")
        c.no_leftovers(target)
    finally:
        force_rmtree(s.tiny / c.id)


# ---------------------------------------------------------------- failures without interruption

def failing_upgrade(cid, title, shim_name, body, expect, tags=()):
    @case(cid, title, ["failure", *tags])
    def _(s, c):
        c.run(s.new / "install.sh", expect=0)
        before = snapshot(c.target)
        c.shim(shim_name, body)
        c.run(s.new / "install.sh", shims=True, expect=expect)
        c.check(c.fired(shim_name), "fault was not injected")
        c.check(snapshot(c.target) == before, "previous installation not intact")
        c.desktop_entry()
        c.no_leftovers()


failing_upgrade("F01", "Copy into staging fails part-way", "cp",
                'case "$*" in *"/tree/"*) fire; "$real" -a -- "${3%/.}/resources" "$4"; exit 1;; esac', 1, ["write-failure"])
failing_upgrade("F02", "Moving the old installation aside fails", "mv",
                'case "$#:$3" in 3:*.previous.*) fire; exit 1;; esac', 1)
failing_upgrade("F03", "Promoting the staged installation fails; old one restored", "mv",
                'case "$#:$2" in 3:*/tree) fire; exit 1;; esac', 1)


@case("F04", "Desktop registration fails after promotion; old installation restored", ["failure"])
def _(s, c):
    c.run(s.new / "install.sh", expect=0)
    before = snapshot(c.target)
    entry = c.data / "applications/steeped-in-trouble.desktop"
    original = entry.read_bytes()
    entry.write_text("[Desktop Entry]\nName=Someone else's entry\n")
    c.run(s.new / "install.sh", expect=1)
    c.check(snapshot(c.target) == before, "previous installation not restored")
    c.check(entry.read_text().endswith("Someone else's entry\n"), "unrelated desktop entry was replaced")
    entry.write_bytes(original)
    c.no_leftovers()


@case("F05", "Removing the old installation fails after the commit; rerun finishes", ["failure", "cleanup", "permission"])
def _(s, c):
    c.run(s.new / "install.sh", expect=0)
    c.shim("rm", 'case "$4" in *.previous.*) fire; exit 1;; esac')
    code, out = c.run(s.new / "install.sh", shims=True, expect=7)
    c.check(c.fired("rm"), "fault was not injected")
    c.installed(s.version)
    c.desktop_entry()
    c.check(any(name.startswith(f".{BASE}.previous.") for name in c.siblings()), "backup unexpectedly removed")
    c.clear_shims()
    c.run(s.new / "install.sh", expect=0)
    c.installed(s.version)
    c.no_leftovers()


@case("F06", "Read-only folder inside the old installation blocks cleanup; rerun finishes", ["failure", "cleanup", "permission"])
def _(s, c):
    c.run(s.new / "install.sh", expect=0)
    locked = c.target / "resources/app/game/assets"
    locked.chmod(0o555)
    c.run(s.new / "install.sh", expect=7)
    c.installed(s.version)
    backup = next(p for p in c.target.parent.iterdir() if p.name.startswith(f".{BASE}.previous."))
    code, _ = c.run(s.new / "install.sh", expect=5)  # A partly removed backup with a locked folder needs attention.
    (backup / "resources/app/game/assets").chmod(0o755)
    c.run(s.new / "install.sh", expect=0)
    c.installed(s.version)
    c.no_leftovers()


@case("F07", "SIGTERM during staging rolls back cleanly", ["interruption", "signal"])
def _(s, c):
    c.run(s.new / "install.sh", expect=0)
    before = snapshot(c.target)
    c.shim("cp", 'case "$*" in *"/tree/"*) fire; kill -TERM "$PPID";; esac')
    code, _ = c.run(s.new / "install.sh", shims=True)
    c.check(code == 143, f"exit {code}, expected 143")
    c.check(snapshot(c.target) == before, "previous installation not intact")
    c.no_leftovers()


# ---------------------------------------------------------------- interruptions (process killed)

def interrupted(cid, title, shim_name, body, check_state=None, tags=(), legacy=False):
    @case(cid, title, ["interruption", "power-loss", *tags])
    def _(s, c):
        first = s.legacy if legacy else s.new
        if legacy and not s.legacy:
            raise CaseFailure("DECK-R2 archive not supplied")
        c.run(first / "install.sh", expect=0)
        c.shim(shim_name, body)
        upgrader = s.legacy if legacy else s.new
        code, _ = c.run(upgrader / "install.sh", shims=True)
        c.check(c.fired(shim_name), "interruption was not injected")
        c.check(code == -9, f"installer was not killed (exit {code})")
        if check_state:
            check_state(s, c)
        c.clear_shims()
        c.run(s.new / "install.sh", expect=0)
        c.installed(s.version)
        c.desktop_entry()
        c.no_leftovers()
    return _


def _usable(s, c):
    c.check(c.target.is_dir(), "no usable installation during the interruption")


def _target_missing(s, c):
    c.check(not c.target.exists(), "expected the window where the target is moved aside")


interrupted("K01", "Killed while copying into staging", "cp",
            'case "$*" in *"/tree/"*) fire; "$real" -a -- "${3%/.}/resources" "$4"; die;; esac', _usable)
interrupted("K02", "Killed while writing the journal (temporary file left)", "mv",
            'case "$3" in *.txn.tmp.*) if grep -qx "phase=swapping" "$3"; then fire; die; fi;; esac', _usable)
interrupted("K03", "Killed right after moving the old installation aside", "mv",
            'case "$#:$3" in 3:*.previous.*) fire; "$real" "$@"; die;; esac', _target_missing)
interrupted("K04", "Killed right after promoting the new installation", "mv",
            'case "$#:$2" in 3:*/tree) fire; "$real" "$@"; die;; esac', _usable)
interrupted("K05", "Killed during desktop registration", "mv",
            'case "$1:$2" in *.desktop.tmp.*:*steeped-in-trouble.desktop) fire; die;; esac', _usable)
interrupted("K06", "Killed while removing the old installation after the commit", "rm",
            'case "$4" in *.previous.*) fire; "$real" -rf -- "$4/resources/app/game"; die;; esac', _usable)
interrupted("K07", "Killed before removing the journal after the commit", "rm",
            'case "$3" in *.txn) fire; die;; esac', _usable)
interrupted("K08", "DECK-R2 installer killed mid-swap, recovered by the new installer", "mv",
            'case "$#:$2" in 2:*.previous.*) fire; "$real" "$@"; die;; esac', _target_missing, ["upgrade"], legacy=True)


@case("K09", "Killed during the first install, then completed", ["interruption", "power-loss"])
def _(s, c):
    c.shim("mv", 'case "$#:$2" in 3:*/tree) fire; "$real" "$@"; die;; esac')
    code, _ = c.run(s.new / "install.sh", shims=True)
    c.check(code == -9 and c.fired("mv"), "interruption was not injected")
    c.clear_shims()
    c.run(s.new / "install.sh", expect=0)
    c.installed(s.version)
    c.desktop_entry()
    c.no_leftovers()


# ---------------------------------------------------------------- leftover artifacts

@case("A01", "Journal naming another installation is not acted on", ["artifacts"])
def _(s, c):
    c.run(s.new / "install.sh", expect=0)
    txn = c.target.parent / f".{BASE}.txn"
    txn.write_text("version=2\ntarget=/somewhere/else\n")
    before = snapshot(c.target.parent)
    c.run(s.new / "install.sh", expect=5)
    c.check(snapshot(c.target.parent) == before, "artifacts changed")
    txn.unlink()


@case("A02", "Unknown staging folder with foreign files is preserved", ["artifacts"])
def _(s, c):
    c.run(s.new / "install.sh", expect=0)
    foreign = c.target.parent / f".{BASE}.staging.FOREIGN1"
    foreign.mkdir()
    (foreign / "photo.jpg").write_text("not ours")
    c.run(s.new / "install.sh", expect=5)
    c.run(c.target / "uninstall.sh", expect=5)
    c.check((foreign / "photo.jpg").read_text() == "not ours", "foreign file touched")
    c.installed(s.version)


@case("A03", "Two backups are ambiguous and left alone", ["artifacts"])
def _(s, c):
    c.run(s.new / "install.sh", expect=0)
    for token in ("AAAA1111", "BBBB2222"):
        shutil.copytree(c.target, c.target.parent / f".{BASE}.previous.{token}", symlinks=True)
    before = snapshot(c.target.parent)
    c.run(s.new / "install.sh", expect=5)
    c.check(snapshot(c.target.parent) == before, "artifacts changed")


@case("A04", "Symlinks planted at staging, backup, journal or lock paths are refused", ["artifacts", "symlink"])
def _(s, c):
    c.run(s.new / "install.sh", expect=0)
    victim = c.home / "victim"
    victim.mkdir()
    (victim / "keep").write_text("keep")
    for name in (f".{BASE}.staging.EVIL0001", f".{BASE}.previous.EVIL0002", f".{BASE}.txn", f".{BASE}.lock"):
        link = c.target.parent / name
        link.symlink_to(victim, target_is_directory=True)
        code, _ = c.run(s.new / "install.sh")
        c.check(code == 5, f"{name}: exit {code}, expected 5")
        link.unlink()
    c.check((victim / "keep").read_text() == "keep", "symlink target touched")
    c.installed(s.version)
    c.run(s.new / "install.sh", expect=0)


@case("A05", "Journal with an unknown phase is refused", ["artifacts"])
def _(s, c):
    c.run(s.new / "install.sh", expect=0)
    txn = c.target.parent / f".{BASE}.txn"
    txn.write_text(f"version=2\ntarget={c.target}\nstaging={c.target.parent}/.{BASE}.staging.X\n"
                   f"backup={c.target.parent}/.{BASE}.previous.X\nprevious_kind=install\nnonce=abcd\nphase=exploded\n")
    c.run(s.new / "install.sh", expect=5)
    c.installed(s.version)
    txn.unlink()


@case("A06", "Tampered v2 journal with staging path traversal into HOME is refused without deleting files (F-01/A01)", ["artifacts", "traversal", "security"])
def _(s, c):
    c.run(s.new / "install.sh", expect=0)
    precious = c.home / "Documents/precious"
    precious.mkdir(parents=True)
    (precious / "thesis.txt").write_text("irreplaceable\n")
    (c.target.parent / f".{BASE}.staging.AAAAAAAA").mkdir()
    txn = c.target.parent / f".{BASE}.txn"
    txn.write_text(
        f"version=2\ntarget={c.target}\n"
        f"staging={c.target.parent}/.{BASE}.staging.AAAAAAAA/../../Documents/precious\n"
        f"backup={c.target.parent}/.{BASE}.previous.BBBBBBBB\n"
        f"previous_kind=install\nnonce=abcdef01\nphase=staging\n"
    )
    c.run(s.new / "install.sh", expect=5)
    c.run(c.target / "uninstall.sh", expect=5)
    c.check((precious / "thesis.txt").read_text() == "irreplaceable\n", "precious folder inside HOME was modified or deleted")
    c.installed(s.version)


@case("A07", "Tampered v2 journal with staging path traversal outside HOME is refused (F-01/A01b)", ["artifacts", "traversal", "security"])
def _(s, c):
    c.run(s.new / "install.sh", expect=0)
    outside = c.dir / "outside-sentinel"
    outside.mkdir()
    (outside / "sentinel.txt").write_text("outside home\n")
    (c.target.parent / f".{BASE}.staging.AAAAAAAA").mkdir()
    rel = os.path.relpath(outside, c.target.parent / f".{BASE}.staging.AAAAAAAA")
    txn = c.target.parent / f".{BASE}.txn"
    txn.write_text(
        f"version=2\ntarget={c.target}\n"
        f"staging={c.target.parent}/.{BASE}.staging.AAAAAAAA/{rel}\n"
        f"backup={c.target.parent}/.{BASE}.previous.BBBBBBBB\n"
        f"previous_kind=install\nnonce=abcdef01\nphase=staging\n"
    )
    c.run(s.new / "install.sh", expect=5)
    c.check((outside / "sentinel.txt").read_text() == "outside home\n", "sentinel outside HOME was deleted")
    c.installed(s.version)


@case("A08", "Committed v2 journal naming a foreign backup directory is refused and preserves content (F-01/A03)", ["artifacts", "security"])
def _(s, c):
    c.run(s.new / "install.sh", expect=0)
    foreign = c.target.parent / f".{BASE}.previous.EEEEEEEE"
    foreign.mkdir()
    (foreign / "my-notes.txt").write_text("user content in backup-shaped folder\n")
    txn = c.target.parent / f".{BASE}.txn"
    txn.write_text(
        f"version=2\ntarget={c.target}\n"
        f"staging={c.target.parent}/.{BASE}.staging.FFFFFFFF\n"
        f"backup={foreign}\n"
        f"previous_kind=install\nnonce=abcdef01\nphase=committed\n"
    )
    c.run(s.new / "install.sh", expect=5)
    c.run(c.target / "uninstall.sh", expect=5)
    c.check((foreign / "my-notes.txt").read_text() == "user content in backup-shaped folder\n", "foreign backup-shaped folder was deleted")
    c.installed(s.version)


@case("A09", "v2 journal rejects empty staging without marker and staging with wrong nonce (F-01)", ["artifacts", "security"])
def _(s, c):
    c.run(s.new / "install.sh", expect=0)
    stage = c.target.parent / f".{BASE}.staging.11223344"
    stage.mkdir()
    txn = c.target.parent / f".{BASE}.txn"
    txn.write_text(
        f"version=2\ntarget={c.target}\n"
        f"staging={stage}\n"
        f"backup={c.target.parent}/.{BASE}.previous.55667788\n"
        f"previous_kind=install\nnonce=deadbeef\nphase=staging\n"
    )
    c.run(s.new / "install.sh", expect=5)
    c.check(stage.is_dir(), "empty staging without marker was removed under v2 journal")
    (stage / ".steeped-in-trouble-staging").write_text(f"nonce=00000000\ntarget={c.target}\n")
    c.run(s.new / "install.sh", expect=5)
    c.check(stage.is_dir(), "staging with mismatched nonce was removed")
    c.installed(s.version)


@case("A10", "World-writable non-sticky destination parent is refused (F-01)", ["destination", "permission", "security"])
def _(s, c):
    shared = c.dir / "shared-non-sticky"
    shared.mkdir()
    shared.chmod(0o777)
    try:
        c.run(s.new / "install.sh", "--dir", shared / BASE, expect=2)
        c.check(not (shared / BASE).exists(), "installed into world-writable non-sticky parent")
    finally:
        shared.chmod(0o755)


@case("A11", "Fresh pid-less lock returns busy; aged pid-less lock recovers cleanly (F-08)", ["busy", "lock"])
def _(s, c):
    c.run(s.new / "install.sh", expect=0)
    lock = c.target.parent / f".{BASE}.lock"
    lock.mkdir()
    code, out = c.run(s.new / "install.sh", expect=3)
    c.check("empty lock directory" in out or "currently in progress" in out, "missing lock guidance")
    c.run(c.target / "uninstall.sh", expect=3)
    old = time.time() - 120
    os.utime(lock, (old, old))
    c.run(s.new / "install.sh", expect=0)
    c.installed(s.version)
    c.no_leftovers()


@case("A12", "Inline Python ignores planted modules in CWD, HOME, and PYTHONPATH (F-12)", ["security", "isolation"])
def _(s, c):
    marker = c.dir / "pwned.txt"
    payload = f"from pathlib import Path\nPath({str(marker)!r}).write_text('imported')\n"
    (c.dir / "json.py").write_text(payload)
    (c.home / "hashlib.py").write_text(payload)
    extra_py = c.dir / "py-inject"
    extra_py.mkdir()
    (extra_py / "re.py").write_text(payload)
    (extra_py / "sitecustomize.py").write_text(payload)
    c.run(s.new / "install.sh", extra={"PYTHONPATH": str(extra_py)}, expect=0)
    c.run(c.target / "uninstall.sh", extra={"PYTHONPATH": str(extra_py)}, expect=0)
    c.check(not marker.exists(), "inline Python imported caller-controlled module")
    c.no_leftovers()


@case("A13", "Interrupted recovery interrupted a second time still completes cleanly (F-01)", ["interruption", "recovery"])
def _(s, c):
    c.run(s.new / "install.sh", expect=0)
    c.shim("mv", 'case "$#:$2" in 3:*/tree) fire; "$real" "$@"; die;; esac')
    code1, _ = c.run(s.new / "install.sh", shims=True)
    c.check(code1 == -9 and c.fired("mv"), "first kill did not fire")
    c.clear_shims()
    c.shim("mv", f'case "$#:$3" in 3:*/tree) fire; "$real" "$@"; die;; esac')
    code2, _ = c.run(s.new / "install.sh", shims=True)
    c.check(code2 == -9 and c.fired("mv"), "second kill during recovery did not fire")
    c.clear_shims()
    c.run(s.new / "install.sh", expect=0)
    c.installed(s.version)
    c.no_leftovers()


@case("A14", "Partial uninstall or retained modified files provide Steam-shortcut-preserving recovery guidance (F-07)", ["uninstall", "recovery"])
def _(s, c):
    c.run(s.new / "install.sh", expect=0)
    (c.target / "my-mod.txt").write_text("keep me\n")
    code, out = c.run(c.target / "uninstall.sh", expect=0)
    c.check("aside" in out, "uninstall did not mention moving folder aside")
    code2, out2 = c.run(s.new / "install.sh", expect=2)
    c.check("aside" in out2 and "Steam shortcut" in out2, "install refusal missing Steam-shortcut-preserving recovery advice")
    aside = c.target.parent / f"{BASE}.aside"
    c.target.rename(aside)
    c.run(s.new / "install.sh", expect=0)
    c.installed(s.version)
    c.check((aside / "my-mod.txt").read_text() == "keep me\n", "user file in moved-aside folder lost")
    c.no_leftovers()


# ---------------------------------------------------------------- uninstall

@case("U01", "Default uninstall removes the application and keeps saves", ["uninstall"])
def _(s, c):
    c.run(s.new / "install.sh", expect=0)
    code, out = c.run(c.target / "uninstall.sh", expect=0)
    c.check(not c.target.exists(), "application folder left behind")
    c.no_desktop_entry()
    c.no_leftovers()
    c.check("Saved gameplay data preserved" in out and "Non-Steam shortcut" in out, "uninstall summary incomplete")


@case("U02", "Uninstall keeps user-added and modified files", ["uninstall"])
def _(s, c):
    c.run(s.new / "install.sh", expect=0)
    (c.target / "notes.txt").write_text("mine")
    (c.target / "INSTALL.md").write_text("edited by the player\n")
    code, out = c.run(c.target / "uninstall.sh", expect=0)
    remaining = sorted(p.relative_to(c.target).as_posix() for p in c.target.rglob("*") if p.is_file())
    c.check(remaining == ["INSTALL.md", "notes.txt"], f"unexpected remaining files {remaining}")
    c.check("differ from the installed package" in out, "kept modified file not reported")


def refused_uninstall(cid, title, prepare, tags=()):
    @case(cid, title, ["uninstall", "refusal", *tags])
    def _(s, c):
        c.run(s.new / "install.sh", expect=0)
        args, guards = prepare(s, c)
        before = {g: snapshot(g) for g in guards}
        installed = snapshot(c.target)
        code, _ = c.run(s.new / "uninstall.sh", *args)
        c.check(code == 2, f"exit {code}, expected 2")
        for guard, state in before.items():
            c.check(snapshot(guard) == state, f"{guard} changed")
        c.check(snapshot(c.target) == installed, "installation changed")


def _u_unrelated(s, c):
    other = c.home / "Documents/project"
    other.mkdir(parents=True)
    (other / "work.txt").write_text("work")
    return ["--dir", other], [other]


def _u_symlinked(s, c):
    link = c.home / "Games"
    link.symlink_to(c.target, target_is_directory=True)
    return ["--dir", link], [c.target.parent]


def _u_symlinked_parent(s, c):
    link = c.home / "AppsLink"
    link.symlink_to(c.target.parent, target_is_directory=True)
    return ["--dir", link / BASE], [c.target.parent]


def _u_owned_symlink(s, c):
    outside = c.home / "outside.txt"
    outside.write_text("outside")
    victim = c.target / "LICENSE.mini-drifters"
    victim.unlink()
    victim.symlink_to(outside)
    return ["--dir", c.target], [outside.parent]


def _u_dir_symlink(s, c):
    outside = c.home / "outside-game"
    shutil.copytree(c.target / "resources/app/game", outside)
    shutil.rmtree(c.target / "resources/app/game")
    (c.target / "resources/app/game").symlink_to(outside, target_is_directory=True)
    return ["--dir", c.target], [outside]


def _u_traversal_inventory(s, c):
    outside = c.home / "outside.txt"
    outside.write_text("outside")
    inventory = c.target / "resources/app/install-inventory.sha256"
    inventory.write_text(inventory.read_text() + f"{digest(outside)}  ../../outside.txt\n")
    return ["--dir", c.target], [c.home]


def _u_missing_marker(s, c):
    (c.target / "resources/app/install-inventory.sha256").unlink()
    return ["--dir", c.target], [c.home]


refused_uninstall("U03", "Uninstall refuses an unrelated folder", _u_unrelated)
refused_uninstall("U04", "Uninstall refuses a symlinked installation path", _u_symlinked, ["symlink", "md-uninstall-symlink"])
refused_uninstall("U05", "Uninstall refuses a path under a symlinked parent", _u_symlinked_parent, ["symlink", "md-uninstall-symlink"])
refused_uninstall("U06", "Uninstall refuses when an owned file became a symlink", _u_owned_symlink, ["symlink", "md-uninstall-symlink"])
refused_uninstall("U07", "Uninstall refuses when an owned folder became a symlink", _u_dir_symlink, ["symlink", "md-uninstall-symlink"])
refused_uninstall("U08", "Uninstall refuses an inventory that points outside", _u_traversal_inventory, ["traversal"])
refused_uninstall("U09", "Uninstall refuses an installation without its inventory", _u_missing_marker)


@case("U10", "Uninstall refuses home, root, configuration and save folders", ["uninstall", "refusal"])
def _(s, c):
    c.run(s.new / "install.sh", expect=0)
    before = snapshot(c.home)
    for target in ("", "/", c.home, c.home / ".config", c.config / "steeped-in-trouble", c.home / "Applications"):
        code, _ = c.run(s.new / "uninstall.sh", "--dir", target)
        c.check(code == 2, f"--dir {target!s}: exit {code}, expected 2")
    c.check(snapshot(c.home) == before, "home changed")


@case("U11", "Uninstall preserves files in a folder that only masquerades as an installation", ["uninstall", "masquerade"])
def _(s, c):
    c.run(s.new / "install.sh", expect=0)
    fake = c.home / "Fake"
    (fake / "resources/app").mkdir(parents=True)
    for name in ("resources/app/manifest.json", "resources/app/package.json", "resources/app/install-inventory.sha256"):
        shutil.copyfile(c.target / name, fake / name)
    inventory = (fake / "resources/app/install-inventory.sha256").read_text().splitlines()
    for line in inventory[:40]:
        path = fake / line[66:]
        if not path.exists():
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_text(f"player file {line[66:]}\n")
    for name in ("steeped-in-trouble", "steeped-in-trouble-bin"):
        (fake / name).write_text("player file\n")
    player_files = {p: p.read_bytes() for p in fake.rglob("*") if p.is_file() and b"player file" in p.read_bytes()}
    c.run(s.new / "uninstall.sh", "--dir", fake)
    for path, content in player_files.items():
        c.check(path.exists() and path.read_bytes() == content, f"{path} was deleted")
    c.installed(s.version)


@case("U12", "Uninstall keeps a desktop entry that belongs to another installation", ["uninstall"])
def _(s, c):
    other = c.home / "Other" / BASE
    c.run(s.new / "install.sh", "--dir", other, expect=0)
    c.run(s.new / "install.sh", expect=0)
    c.run(other / "uninstall.sh", expect=0)
    c.desktop_entry()
    c.installed(s.version)


@case("U13", "Uninstall twice, and --desktop-only", ["uninstall"])
def _(s, c):
    c.run(s.new / "install.sh", expect=0)
    c.run(c.target / "uninstall.sh", "--desktop-only", expect=0)
    c.no_desktop_entry()
    c.installed(s.version)
    c.run(c.target / "uninstall.sh", expect=0)
    code, out = c.run(s.new / "uninstall.sh", "--dir", c.target, expect=0)
    c.check("already absent" in out, "second uninstall not reported as already absent")


@case("U14", "New uninstaller removes a DECK-R2 installation and keeps saves", ["uninstall", "upgrade"])
def _(s, c):
    if not s.legacy:
        raise CaseFailure("DECK-R2 archive not supplied")
    c.run(s.legacy / "install.sh", expect=0)
    c.run(s.new / "uninstall.sh", "--dir", c.target, expect=0)
    c.check(not c.target.exists(), "DECK-R2 installation left behind")
    c.no_desktop_entry()
    c.no_leftovers()


def uninstall_after(cid, title, shim_name, body):
    @case(cid, title, ["uninstall", "interruption"])
    def _(s, c):
        c.run(s.new / "install.sh", expect=0)
        c.shim(shim_name, body)
        code, _ = c.run(s.new / "install.sh", shims=True)
        c.check(code == -9 and c.fired(shim_name), "interruption was not injected")
        c.clear_shims()
        c.run(s.new / "uninstall.sh", "--dir", c.target, expect=0)
        c.check(not c.target.exists(), "application left behind")
        c.no_desktop_entry()
        c.no_leftovers()


uninstall_after("U15", "Uninstall after an install killed while staging", "cp",
                'case "$*" in *"/tree/"*) fire; "$real" -a -- "${3%/.}/resources" "$4"; die;; esac')
uninstall_after("U16", "Uninstall after an upgrade killed with the old installation moved aside", "mv",
                'case "$#:$3" in 3:*.previous.*) fire; "$real" "$@"; die;; esac')
uninstall_after("U17", "Uninstall after an upgrade killed while removing the old installation", "rm",
                'case "$4" in *.previous.*) fire; "$real" -rf -- "$4/resources/app/game"; die;; esac')


@case("U18", "Uninstall is refused under a read-only parent (permission failure)", ["uninstall", "permission"])
def _(s, c):
    c.run(s.new / "install.sh", expect=0)
    c.target.parent.chmod(0o555)
    try:
        c.run(c.target / "uninstall.sh", expect=2)
    finally:
        c.target.parent.chmod(0o755)
    c.installed(s.version)


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--archive", type=Path, required=True)
    parser.add_argument("--legacy-archive", type=Path)
    parser.add_argument("--work", type=Path, required=True)
    parser.add_argument("--tight", type=Path, required=True)
    parser.add_argument("--tiny", type=Path, required=True)
    parser.add_argument("--profile-template", type=Path)
    parser.add_argument("--report", type=Path, required=True)
    parser.add_argument("--only")
    parser.add_argument("--keep", action="store_true", help="keep case folders for inspection")
    args = parser.parse_args()
    if os.geteuid() == 0:
        sys.exit("Run as an unprivileged user: permission cases are meaningless as root")
    suite = Suite(args)
    selected = set(args.only.split(",")) if args.only else None
    failures = 0
    for cid, title, tags, function in CASES:
        if selected and cid not in selected:
            continue
        c = Case(suite, cid)
        started = time.monotonic()
        try:
            function(suite, c)
            c.user_data_intact()
            outcome, detail = "PASS", ""
        except Exception as error:  # noqa: BLE001 - every failure is reported, none is hidden.
            outcome, detail = "FAIL", f"{error}\n{traceback.format_exc(limit=3)}"
            failures += 1
        suite.results.append({"id": cid, "title": title, "tags": list(tags), "result": outcome,
                              "seconds": round(time.monotonic() - started, 1), "detail": detail, "steps": c.log})
        print(f"{outcome} {cid} {title}{' — ' + detail.splitlines()[0] if detail else ''}", flush=True)
        if not args.keep:
            force_rmtree(c.dir)
    summary = {
        "archive": {"name": args.archive.name, "sha256": digest(args.archive)},
        "legacyArchive": {"name": args.legacy_archive.name, "sha256": digest(args.legacy_archive)} if args.legacy_archive else None,
        "version": suite.version, "uid": os.getuid(), "kernel": os.uname().release,
        "cases": len(suite.results), "passed": len(suite.results) - failures, "failed": failures,
        "results": suite.results,
    }
    args.report.write_text(json.dumps(summary, indent=2) + "\n")
    print(f"{summary['passed']}/{summary['cases']} installer cases passed", flush=True)
    return 1 if failures else 0


if __name__ == "__main__":
    sys.exit(main())
