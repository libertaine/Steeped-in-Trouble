#!/usr/bin/env python3
"""Upgrade data preservation and save export/import, end to end with the real runtime.

Run under a display (xvfb-run) as an unprivileged user, in disposable folders only:

  save-transfer-e2e.py --archive NEW.tar.gz --legacy-archive DECK-R2.tar.gz
                       --profile-a A.json --profile-b B.json --tiny DIR
                       --work DIR --report FILE

Profiles are written by the packaged runtimes themselves (DECK-R2 for the
upgrade, this release otherwise) through profile-probe.cjs. Results are checked
semantically, by exporting with the exact package and by letting the game load
and resume the restored pot, never by exit codes alone.
"""

import argparse
import gzip
import hashlib
import json
import os
import shutil
import signal
import subprocess
import sys
import tarfile
import time
import traceback
from pathlib import Path

HERE = Path(__file__).resolve().parent
POT = "steeped-in-trouble:pot-save"
EXIT = {"OK": 0, "FAILED": 1, "REFUSED": 2, "BUSY": 3, "INVALID": 4, "RECOVERY": 5, "EMPTY": 6}
JOURNAL = "steeped-save-import-journal.json"


def digest_bytes(data):
    return hashlib.sha256(data).hexdigest()


def canonical_digest(entries):
    # Same canonical form as desktop/saves.cjs: JSON.stringify of the sorted entries.
    text = json.dumps(dict(sorted(entries.items())), separators=(",", ":"), ensure_ascii=False)
    return digest_bytes(text.encode("utf-8"))


def extract(archive, destination):
    destination.mkdir(parents=True)
    with tarfile.open(archive, "r:gz") as tar:
        top = {member.name.split("/")[0] for member in tar.getmembers()}.pop()
        tar.extractall(destination, filter="data")
    return destination / top


def fill(folder):
    """Use up every free block of the file system holding `folder`."""
    for size, name in (("1M", "filler"), ("4K", "filler-4k"), ("512", "filler-512")):
        subprocess.run(["dd", "if=/dev/zero", f"of={folder / name}", f"bs={size}"],
                       stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, check=False)
    free = os.statvfs(folder)
    return free.f_bavail * free.f_frsize


def unfill(folder):
    for name in ("filler", "filler-4k", "filler-512"):
        (folder / name).unlink(missing_ok=True)


def listing(folder):
    return sorted(p.relative_to(folder).as_posix() for p in folder.rglob("*")) if folder.exists() else []


class Failure(AssertionError):
    pass


def check(condition, message):
    if not condition:
        raise Failure(message)


class Lab:
    def __init__(self, args):
        self.work = args.work
        self.work.mkdir(parents=True, exist_ok=True)
        self.tiny = args.tiny
        self.a = json.loads(args.profile_a.read_text())["entries"]
        self.b = json.loads(args.profile_b.read_text())["entries"]
        self.profile_files = {"A": args.profile_a, "B": args.profile_b}
        packages = self.work / "packages"
        self.exact = extract(args.archive, packages / "exact")
        self.probe = extract(args.archive, packages / "probe")
        self.hooked = extract(args.archive, packages / "hooked")
        self.legacy = extract(args.legacy_archive, packages / "legacy")
        self.legacy_probe = extract(args.legacy_archive, packages / "legacy-probe")
        for tree in (self.probe, self.legacy_probe):
            subprocess.run([sys.executable, str(HERE / "prepare-probe.py"), str(tree), "--entry", "profile"], check=True)
        subprocess.run([sys.executable, str(HERE / "prepare-probe.py"), str(self.hooked), "--entry", "none"], check=True)
        self.version = json.loads((self.exact / "resources/app/manifest.json").read_text())["gameVersion"]
        self.log = []
        self.counter = 0

    def env(self, config, extra=None):
        home = config.parent / "home"
        home.mkdir(exist_ok=True)
        env = {k: v for k, v in os.environ.items() if not k.startswith(("XDG_", "STEEPED_"))}
        env.update(HOME=str(home), XDG_CONFIG_HOME=str(config), XDG_CACHE_HOME=str(config.parent / "cache"),
                   XDG_DATA_HOME=str(home / ".local/share"))
        env.update(extra or {})
        return env

    def run(self, tree, config, *args, extra=None, timeout=120, label=None):
        command = [str(tree / "steeped-in-trouble"), *map(str, args)]
        started = time.monotonic()
        try:
            result = subprocess.run(command, env=self.env(config, extra), cwd=config.parent, text=True, timeout=timeout,
                                    stdout=subprocess.PIPE, stderr=subprocess.STDOUT)
            code, output = result.returncode, result.stdout
        except subprocess.TimeoutExpired as error:
            code, output = "timeout", (error.stdout or b"").decode() if isinstance(error.stdout, bytes) else (error.stdout or "")
        self.log.append({"label": label, "command": " ".join(command[1:]), "tree": tree.parent.name, "exit": code,
                         "seconds": round(time.monotonic() - started, 1), "output": output[-3000:]})
        return code, output

    def probe_profile(self, tree, config, mode, profile=None, label="run"):
        out = config.parent / "probe-out"
        out.mkdir(exist_ok=True)
        extra = {"STEEPED_PROBE_MODE": mode, "STEEPED_PROBE_LABEL": label, "STEEPED_PROBE_OUTPUT": str(out)}
        if profile:
            extra["STEEPED_PROBE_PROFILE"] = str(self.profile_files[profile])
        code, output = self.run(tree, config, "--windowed", extra=extra, label=f"probe {mode} {profile or ''}")
        check(code == 0, f"profile probe {mode} {profile} failed ({code}): {output[-800:]}")
        return json.loads((out / f"profile-{mode}-{label}.json").read_text())

    def new_config(self, name, parent=None):
        config = (parent or self.work / "cases") / name / "config"
        config.mkdir(parents=True)
        return config

    def seeded(self, name, profile, parent=None):
        """A profile holding `profile`, written by this release's runtime."""
        template = self.work / "templates" / profile / "config"
        if not template.exists():
            template.mkdir(parents=True)
            self.probe_profile(self.probe, template, "seed", profile, label=f"template-{profile}")
        config = self.new_config(name, parent)
        shutil.copytree(template / "steeped-in-trouble", config / "steeped-in-trouble", symlinks=True)
        return config

    def exported(self, config, tree=None):
        """Export with the exact package and return the bundle and the command output."""
        self.counter += 1
        target = config.parent / f"export-{self.counter}.json"
        code, output = self.run(tree or self.exact, config, f"--export-saves={target}", label="export")
        check(code == 0, f"export failed ({code}): {output[-600:]}")
        bundle = json.loads(target.read_text())
        check(bundle["format"] == "steeped-in-trouble-saves" and bundle["keyCount"] == len(bundle["keys"]), "malformed export")
        check(bundle["sha256"] == canonical_digest(bundle["keys"]), "export checksum does not match its contents")
        return bundle, output

    def entries(self, config):
        return self.exported(config)[0]["keys"]

    def journal(self, config):
        return config / "steeped-in-trouble" / JOURNAL


CASES = []


def case(cid, title, tags=()):
    def register(function):
        CASES.append((cid, title, tuple(tags), function))
        return function
    return register


# ---------------------------------------------------------------- upgrade from DECK-R2

@case("P01", "DECK-R2 saves survive the upgrade and load in this release", ["upgrade", "md-upgrade-erased-saves"])
def _(lab, out):
    root = lab.work / "cases/P01"
    config = lab.new_config("P01")
    home = config.parent / "home"
    home.mkdir()
    seed = lab.probe_profile(lab.legacy_probe, config, "seed", "A", label="deck-r2")
    out["deckR2Runtime"] = seed["runtime"]
    profile_dir = config / "steeped-in-trouble"
    before = {p.relative_to(profile_dir).as_posix(): digest_bytes(p.read_bytes())
              for p in profile_dir.rglob("*") if p.is_file()}
    env = lab.env(config)
    for installer in (lab.legacy / "install.sh", lab.exact / "install.sh"):
        result = subprocess.run([str(installer)], env=env, cwd=root, text=True, stdout=subprocess.PIPE, stderr=subprocess.STDOUT)
        lab.log.append({"label": "install", "command": str(installer), "exit": result.returncode, "output": result.stdout[-1500:]})
        check(result.returncode == 0, f"{installer} failed: {result.stdout[-800:]}")
    after = {p.relative_to(profile_dir).as_posix(): digest_bytes(p.read_bytes())
             for p in profile_dir.rglob("*") if p.is_file()}
    check(after == before, "installing or upgrading changed files in the save folder")
    installed = home / "Applications/SteepedInTrouble"
    code, output = lab.run(installed, config, "--app-version", label="app-version")
    check(code == 0 and f"Steeped in Trouble {lab.version}" in output, f"installed version not {lab.version}: {output}")
    bundle, _ = lab.exported(config, installed)
    check(bundle["keys"] == lab.a, "DECK-R2 saves differ after the upgrade (exported with the installed package)")
    verify = lab.probe_profile(lab.probe, config, "verify", "A", label="after-upgrade")
    out["resumed"] = verify["resumed"]
    out["profileFiles"] = len(before)


# ---------------------------------------------------------------- export

@case("X01", "Export is complete, self-describing and leaves the saves unchanged", ["export"])
def _(lab, out):
    config = lab.seeded("X01", "A")
    bundle, output = lab.exported(config)
    check(bundle["keys"] == lab.a, "export is not the complete profile")
    check(bundle["formatVersion"] == 1 and bundle["gameVersion"] == lab.version and bundle["edition"] == "standalone-linux-x64",
          "export metadata missing")
    check(bundle["schemas"] == {"checkpoint": 8, "modeRecords": 1}, f"schema metadata {bundle.get('schemas')}")
    check(f"Contents SHA-256: {bundle['sha256']}" in output, "checksum not reported")
    lab.probe_profile(lab.probe, config, "verify", "A", label="after-export")
    out["bundleKeys"] = sorted(bundle["keys"])


@case("X02", "Export never replaces an existing file", ["export"])
def _(lab, out):
    config = lab.seeded("X02", "A")
    target = config.parent / "existing.json"
    target.write_text("keep me\n")
    code, output = lab.run(lab.exact, config, f"--export-saves={target}")
    check(code == EXIT["REFUSED"] and "already exists" in output, f"exit {code}")
    check(target.read_text() == "keep me\n", "existing file changed")


@case("X03", "Export to a missing folder, a read-only folder and a full disk fails cleanly", ["export", "permission", "space"])
def _(lab, out):
    config = lab.seeded("X03", "A")
    code, _ = lab.run(lab.exact, config, f"--export-saves={config.parent / 'missing/backup.json'}")
    check(code == EXIT["REFUSED"], f"missing folder: exit {code}")
    locked = config.parent / "locked"
    locked.mkdir(mode=0o555)
    code, output = lab.run(lab.exact, config, f"--export-saves={locked / 'backup.json'}")
    check(code == EXIT["FAILED"] and "not changed" in output, f"read-only folder: exit {code}")
    check(not any(locked.iterdir()), "files left in the read-only folder")
    full = lab.tiny / "X03"
    full.mkdir()
    try:
        out["freeBytesAfterFill"] = fill(full)
        before = listing(full)
        code, output = lab.run(lab.exact, config, f"--export-saves={full / 'backup.json'}")
        out["fullDisk"] = {"exit": code, "message": output.strip().splitlines()[-1][:300] if output.strip() else ""}
        check(code == EXIT["FAILED"] and "not changed" in output, f"full disk: exit {code}: {output[-400:]}")
        check(listing(full) == before, f"partial files left: {listing(full)}")
    finally:
        shutil.rmtree(full)
    check(lab.entries(config) == lab.a, "saves changed")


@case("X04", "Export of an empty profile says so", ["export"])
def _(lab, out):
    config = lab.new_config("X04")
    code, output = lab.run(lab.exact, config, f"--export-saves={config.parent / 'backup.json'}")
    check(code == EXIT["EMPTY"] and "no Steeped in Trouble saves" in output, f"exit {code}")


# ---------------------------------------------------------------- import

@case("M01", "Round trip into a new profile restores everything the game uses", ["import", "round-trip"])
def _(lab, out):
    source = lab.seeded("M01-source", "A")
    bundle, _ = lab.exported(source)
    target = lab.new_config("M01-target")
    backup = source.parent / "export-for-import.json"
    backup.write_text(json.dumps(bundle, indent=2) + "\n")
    code, output = lab.run(lab.exact, target, f"--import-saves={backup}")
    check(code == 0 and "Imported 7 save entries" in output, f"exit {code}: {output[-400:]}")
    verify = lab.probe_profile(lab.probe, target, "verify", "A", label="round-trip")
    out["resumed"] = verify["resumed"]
    check(not lab.journal(target).exists(), "journal left after a completed import and launch")
    check(lab.entries(target) == lab.a, "re-export differs")


def bundle_file(lab, entries, name, mutate=None, raw=None):
    folder = lab.work / "bundles"
    folder.mkdir(exist_ok=True)
    path = folder / name
    if raw is not None:
        path.write_bytes(raw)
        return path
    bundle = {
        "format": "steeped-in-trouble-saves", "formatVersion": 1, "gameVersion": lab.version,
        "edition": "standalone-linux-x64", "exportedAt": "2026-12-12T12:00:00.000Z",
        "schemas": {"checkpoint": 8, "modeRecords": 1}, "keyCount": len(entries),
        "keys": dict(sorted(entries.items())), "sha256": canonical_digest(entries),
    }
    if mutate:
        mutate(bundle)
    path.write_text(json.dumps(bundle, indent=2) + "\n")
    return path


@case("M02", "Import that would replace saves needs --overwrite; nothing changes without it", ["import", "conflict"])
def _(lab, out):
    config = lab.seeded("M02", "B")
    code, output = lab.run(lab.exact, config, f"--import-saves={bundle_file(lab, lab.a, 'a.json')}")
    check(code == EXIT["REFUSED"] and "--overwrite" in output, f"exit {code}")
    check(not lab.journal(config).exists(), "journal written for a refused import")
    check(not listing(config / "steeped-in-trouble/save-backups"), "backup written for a refused import")
    lab.probe_profile(lab.probe, config, "verify", "B", label="after-refusal")


@case("M03", "Overwrite backs up the current saves first, and that backup undoes it", ["import", "overwrite"])
def _(lab, out):
    config = lab.seeded("M03", "B")
    code, output = lab.run(lab.exact, config, f"--import-saves={bundle_file(lab, lab.a, 'a.json')}", "--overwrite")
    check(code == 0, f"exit {code}: {output[-400:]}")
    backups = sorted((config / "steeped-in-trouble/save-backups").glob("pre-import-*.json"))
    check(len(backups) == 1, f"backups {backups}")
    check(json.loads(backups[0].read_text())["keys"] == lab.b, "pre-import backup is not the previous saves")
    check(str(backups[0]) in output, "backup location not reported")
    lab.probe_profile(lab.probe, config, "verify", "A", label="overwritten")
    code, output = lab.run(lab.exact, config, f"--import-saves={backups[0]}", "--overwrite")
    check(code == 0, f"undo exit {code}")
    lab.probe_profile(lab.probe, config, "verify", "B", label="undone")


def _future_pot(bundle):
    pot = json.loads(bundle["keys"][POT])
    pot["schemaVersion"] = 99
    bundle["keys"][POT] = json.dumps(pot)
    bundle["sha256"] = canonical_digest(bundle["keys"])


def _future_schemas(bundle):
    bundle["schemas"]["checkpoint"] = 99


def _unknown_key(bundle):
    bundle["keys"]["steeped-in-trouble:evil"] = "1"
    bundle["keyCount"] += 1
    bundle["sha256"] = canonical_digest(bundle["keys"])


def _traversal_key(bundle):
    bundle["keys"]["../../.bashrc"] = "echo owned"
    bundle["keyCount"] += 1
    bundle["sha256"] = canonical_digest(bundle["keys"])


def _proto_key(bundle):
    bundle["keys"]["__proto__"] = "{}"
    bundle["keyCount"] += 1
    bundle["sha256"] = canonical_digest(bundle["keys"])


def _checksum(bundle):
    bundle["keys"]["steeped-in-trouble:sound"] = "off" if bundle["keys"]["steeped-in-trouble:sound"] == "on" else "on"


def _missing_field(bundle):
    del bundle["sha256"]


def _extra_field(bundle):
    bundle["script"] = "rm -rf ~"


def _damaged_pot(bundle):
    bundle["keys"][POT] = bundle["keys"][POT][:-40]
    bundle["sha256"] = canonical_digest(bundle["keys"])


def _future_format(bundle):
    bundle["formatVersion"] = 2


@case("M04", "Invalid, unsafe and future backups are refused before any change", ["import", "validation", "md-failed-import"])
def _(lab, out):
    config = lab.seeded("M04", "B")
    backups_before = sorted(p.name for p in (config / "steeped-in-trouble").rglob("*") if "save-backups" in p.parts)
    valid = bundle_file(lab, lab.a, "valid.json")
    text = valid.read_bytes()
    folder = lab.work / "bundles"
    (folder / "as-folder.json").mkdir(exist_ok=True)
    link = folder / "link.json"
    if not link.exists():
        link.symlink_to(valid)
    inputs = {
        "missing file": folder / "does-not-exist.json",
        "empty file": bundle_file(lab, {}, "empty.json", raw=b""),
        "malformed JSON": bundle_file(lab, {}, "malformed.json", raw=b"{\"format\": "),
        "truncated": bundle_file(lab, {}, "truncated.json", raw=text[: len(text) // 2]),
        "not UTF-8": bundle_file(lab, {}, "latin1.json", raw=b"\xff\xfe\x00{}"),
        "compressed archive": bundle_file(lab, {}, "archive.json", raw=gzip.compress(text, mtime=0)),
        "oversized": bundle_file(lab, {}, "huge.json", raw=b" " * (1024 * 1024 + 1) + b"{}"),
        "directory": folder / "as-folder.json",
        "symbolic link": link,
        "future format": bundle_file(lab, lab.a, "future-format.json", _future_format),
        "future checkpoint schema": bundle_file(lab, lab.a, "future-pot.json", _future_pot),
        "future schema metadata": bundle_file(lab, lab.a, "future-schemas.json", _future_schemas),
        "missing field": bundle_file(lab, lab.a, "missing-field.json", _missing_field),
        "unexpected field": bundle_file(lab, lab.a, "extra-field.json", _extra_field),
        "unknown entry": bundle_file(lab, lab.a, "unknown-key.json", _unknown_key),
        "traversal-shaped entry": bundle_file(lab, lab.a, "traversal-key.json", _traversal_key),
        "__proto__ entry": bundle_file(lab, lab.a, "proto-key.json", _proto_key),
        "checksum mismatch": bundle_file(lab, lab.a, "checksum.json", _checksum),
        "damaged checkpoint": bundle_file(lab, lab.a, "damaged-pot.json", _damaged_pot),
    }
    out["inputs"] = {}
    for label, path in inputs.items():
        code, output = lab.run(lab.exact, config, f"--import-saves={path}", "--overwrite", label=label)
        out["inputs"][label] = {"exit": code, "message": output.strip().splitlines()[-1][:200] if output.strip() else ""}
        check(code == EXIT["INVALID"], f"{label}: exit {code}, expected {EXIT['INVALID']}: {output[-300:]}")
        check(not lab.journal(config).exists(), f"{label}: journal written")
    backups_after = sorted(p.name for p in (config / "steeped-in-trouble").rglob("*") if "save-backups" in p.parts)
    check(backups_after == backups_before, "a backup was written for an invalid import")
    lab.probe_profile(lab.probe, config, "verify", "B", label="after-invalid")


@case("M05", "Import is refused while the game is running", ["import", "busy", "app-running"])
def _(lab, out):
    config = lab.seeded("M05", "B")
    game = subprocess.Popen([str(lab.exact / "steeped-in-trouble"), "--windowed"], env=lab.env(config),
                            cwd=config.parent, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    try:
        lock = config / "steeped-in-trouble/SingletonLock"
        for _ in range(120):
            if os.path.lexists(lock):
                break
            time.sleep(0.25)
        check(os.path.lexists(lock), "the game did not start")
        time.sleep(2)
        for args in ([f"--export-saves={config.parent / 'busy.json'}"],
                     [f"--import-saves={bundle_file(lab, lab.a, 'a.json')}", "--overwrite"]):
            code, output = lab.run(lab.exact, config, *args)
            check(code == EXIT["BUSY"] and "Close the game" in output, f"{args[0]}: exit {code}")
        check(not (config.parent / "busy.json").exists(), "export written while busy")
    finally:
        game.send_signal(signal.SIGTERM)
        game.wait(timeout=60)
    out["gameExit"] = game.returncode
    lab.probe_profile(lab.probe, config, "verify", "B", label="after-busy")


@case("M06", "Unwritable backup folder: import stops before changing anything", ["import", "permission"])
def _(lab, out):
    config = lab.seeded("M06", "B")
    backups = config / "steeped-in-trouble/save-backups"
    backups.mkdir(exist_ok=True)
    backups.chmod(0o555)
    try:
        code, output = lab.run(lab.exact, config, f"--import-saves={bundle_file(lab, lab.a, 'a.json')}", "--overwrite")
        out["message"] = output.strip().splitlines()[-1][:300] if output.strip() else ""
        check(code == EXIT["FAILED"] and "Nothing was changed" in output, f"exit {code}: {output[-300:]}")
    finally:
        backups.chmod(0o755)
    check(not listing(backups), f"files left in the backup folder: {listing(backups)}")
    check(not lab.journal(config).exists(), "journal left")
    lab.probe_profile(lab.probe, config, "verify", "B", label="after-permission")


@case("M07", "Full disk during import: nothing changes", ["import", "space"])
def _(lab, out):
    root = lab.tiny / "M07"
    config = lab.seeded("M07", "B", parent=lab.tiny)
    source = bundle_file(lab, lab.a, "a.json")
    backups = config / "steeped-in-trouble/save-backups"
    try:
        out["freeBytesAfterFill"] = fill(root)
        code, output = lab.run(lab.exact, config, f"--import-saves={source}", "--overwrite")
        out["exit"] = code
        out["message"] = output.strip().splitlines()[-1][:300] if output.strip() else ""
        check(code == EXIT["FAILED"] and "Nothing was changed" in output, f"exit {code}: {output[-500:]}")
        check(not lab.journal(config).exists(), "journal left")
        check(not listing(backups), f"partial backup left: {listing(backups)}")
    finally:
        unfill(root)
    check(lab.entries(config) == lab.b, "saves changed")
    lab.probe_profile(lab.probe, config, "verify", "B", label="after-full-disk")
    shutil.rmtree(root)


@case("M08", "Importing the saves already in place changes nothing", ["import", "repeat"])
def _(lab, out):
    config = lab.seeded("M08", "A")
    code, output = lab.run(lab.exact, config, f"--import-saves={bundle_file(lab, lab.a, 'a.json')}", "--overwrite")
    check(code == 0 and "already match" in output, f"exit {code}: {output[-300:]}")
    check(not listing(config / "steeped-in-trouble/save-backups"), "backup written for an unchanged import")
    check(not lab.journal(config).exists(), "journal written for an unchanged import")
    lab.probe_profile(lab.probe, config, "verify", "A", label="unchanged")


# ---------------------------------------------------------------- interrupted imports

def set_hook(lab, point):
    hooks = lab.hooked / "resources/app/transfer-hooks.cjs"
    if point:
        hooks.write_text("module.exports = { at(point) { if (point === %s) process.kill(process.pid, 'SIGKILL'); } };\n"
                         % json.dumps(point))
    else:
        hooks.write_text("module.exports = { at() {} };\n")


def interrupted_import(cid, point, expected, recover_with):
    @case(cid, f"Import killed at '{point}' is {'finished' if expected == 'A' else 'rolled back'} by the next {recover_with}",
          ["import", "interruption", "process-kill", "md-failed-import"])
    def _(lab, out):
        config = lab.seeded(cid, "B")
        set_hook(lab, point)
        try:
            code, output = lab.run(lab.hooked, config, f"--import-saves={bundle_file(lab, lab.a, 'a.json')}", "--overwrite")
        finally:
            set_hook(lab, None)
        check(code == -9, f"import was not killed at {point} (exit {code}): {output[-300:]}")
        out["journalAfterKill"] = lab.journal(config).exists()
        if recover_with == "launch":
            report = lab.probe_profile(lab.probe, config, "verify", expected, label=f"{cid}-recovered")
            out["resumed"] = report.get("resumed")
        else:
            bundle, output = lab.exported(config)
            check(bundle["keys"] == (lab.a if expected == "A" else lab.b), "recovered saves are wrong")
            if out["journalAfterKill"]:
                check("Finished an earlier save import" in output, "recovery not reported")
        check(not lab.journal(config).exists(), "journal left after recovery")
        if recover_with != "launch":
            lab.probe_profile(lab.probe, config, "verify", expected, label=f"{cid}-loads")


interrupted_import("R01", "before-journal", "B", "export")
interrupted_import("R02", "journal-written", "B", "export")
interrupted_import("R03", "applied-1", "B", "export")
interrupted_import("R04", "applied-3", "B", "export")
interrupted_import("R05", "verified", "B", "export")
interrupted_import("R06", "committed", "A", "export")
interrupted_import("R07", "applied-3", "B", "launch")
interrupted_import("R08", "committed", "A", "launch")


@case("R09", "Recovery itself killed part-way is repeated safely", ["import", "interruption", "process-kill"])
def _(lab, out):
    config = lab.seeded("R09", "B")
    set_hook(lab, "applied-3")
    try:
        code, _ = lab.run(lab.hooked, config, f"--import-saves={bundle_file(lab, lab.a, 'a.json')}", "--overwrite")
        check(code == -9, "import was not killed")
        set_hook(lab, "recovery-applied")
        code, _ = lab.run(lab.hooked, config, f"--export-saves={config.parent / 'never.json'}")
        check(code == -9, "recovery was not killed")
    finally:
        set_hook(lab, None)
    check(lab.journal(config).exists(), "journal lost during an interrupted recovery")
    check(lab.entries(config) == lab.b, "previous saves not restored")
    check(not lab.journal(config).exists(), "journal left")


@case("R10", "Damaged save journal refuses safely and primary move-aside remedy restores operation", ["import", "recovery", "damaged-journal"])
def _(lab, out):
    config = lab.seeded("R10", "B")
    journal = lab.journal(config)
    journal.write_text('{"format":"steeped-in-trouble-save-journal","phase":"prep')
    code, output = lab.run(lab.exact, config, f"--export-saves={config.parent / 'r10-export.json'}")
    out["damagedExit"] = code
    out["message"] = output.strip().splitlines()[-1][:300] if output.strip() else ""
    check(code == EXIT["RECOVERY"], f"expected exit 5, got {code}: {output[-300:]}")
    check("Move the damaged journal aside first" in output and "mv --" in output, f"missing primary move-aside remedy: {output[-300:]}")
    # Following the primary remedy (move journal aside) restores export and import cleanly.
    journal.rename(Path(f"{journal}.damaged"))
    check(lab.entries(config) == lab.b, "saves changed after moving damaged journal aside")
    code2, output2 = lab.run(lab.exact, config, f"--import-saves={bundle_file(lab, lab.a, 'r10-a.json')}", "--overwrite")
    check(code2 == 0, f"import after moving journal aside failed ({code2}): {output2[-300:]}")
    lab.probe_profile(lab.probe, config, "verify", "A", label="R10-restored")


# ---------------------------------------------------------------- network

@case("W01", "Export and import make no network requests", ["network"])
def _(lab, out):
    config = lab.seeded("W01", "A")
    logs = config.parent / "netlog"
    logs.mkdir()
    code, _ = lab.run(lab.exact, config, f"--export-saves={config.parent / 'n.json'}", f"--log-net-log={logs / 'export.netlog.json'}")
    check(code == 0, f"export exit {code}")
    target = lab.new_config("W01-target")
    code, _ = lab.run(lab.exact, target, f"--import-saves={config.parent / 'n.json'}", f"--log-net-log={logs / 'import.netlog.json'}")
    check(code == 0, f"import exit {code}")
    result = subprocess.run([sys.executable, str(HERE / "netlog.py"), *map(str, sorted(logs.glob("*.netlog.json")))],
                            text=True, stdout=subprocess.PIPE, stderr=subprocess.PIPE)
    out["netlog"] = json.loads(result.stdout) if result.stdout.strip() else None
    check(result.returncode == 0, f"network activity during transfer: {result.stdout[-800:]} {result.stderr[-400:]}")


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--archive", type=Path, required=True)
    parser.add_argument("--legacy-archive", type=Path, required=True)
    parser.add_argument("--profile-a", type=Path, required=True)
    parser.add_argument("--profile-b", type=Path, required=True)
    parser.add_argument("--tiny", type=Path, required=True)
    parser.add_argument("--work", type=Path, required=True)
    parser.add_argument("--report", type=Path, required=True)
    parser.add_argument("--only")
    args = parser.parse_args()
    if os.geteuid() == 0:
        sys.exit("Run as an unprivileged user")
    lab = Lab(args)
    selected = set(args.only.split(",")) if args.only else None
    results, failures = [], 0
    for cid, title, tags, function in CASES:
        if selected and cid not in selected:
            continue
        lab.log = []
        details = {}
        started = time.monotonic()
        try:
            function(lab, details)
            outcome, error = "PASS", ""
        except Exception as exc:  # noqa: BLE001 - every failure is reported.
            outcome, error = "FAIL", f"{exc}\n{traceback.format_exc(limit=3)}"
            failures += 1
        results.append({"id": cid, "title": title, "tags": list(tags), "result": outcome, "error": error,
                        "seconds": round(time.monotonic() - started, 1), "details": details, "steps": lab.log})
        print(f"{outcome} {cid} {title}{' — ' + error.splitlines()[0] if error else ''}", flush=True)
    summary = {"version": lab.version, "cases": len(results), "passed": len(results) - failures, "failed": failures,
               "profiles": {"A": canonical_digest(lab.a), "B": canonical_digest(lab.b)}, "results": results}
    args.report.write_text(json.dumps(summary, indent=2) + "\n")
    print(f"{summary['passed']}/{summary['cases']} save-transfer cases passed", flush=True)
    return 1 if failures else 0


if __name__ == "__main__":
    sys.exit(main())
