#!/usr/bin/env python3
"""Cross-UID ownership qualification for install.sh and uninstall.sh (F-01).

Designed for multi-user Linux environments (e.g. hosted Ubuntu runners) where a
second unprivileged account (such as `nobody`) can plant foreign journals, locks,
and siblings inside a sticky shared parent directory.

Usage:
  python3 desktop/qualification/installer-cross-uid.py --archive PKG.tar.gz \
      --work DIR --foreign-user nobody --report FILE
"""

import argparse
import json
import os
import pwd
import shutil
import subprocess
import sys
import tarfile
from pathlib import Path

BASE = "SteepedInTrouble"


def extract(archive, dest):
    dest.mkdir(parents=True, exist_ok=True)
    with tarfile.open(archive, "r:gz") as tar:
        tops = {m.name.split("/")[0] for m in tar.getmembers()}
        assert len(tops) == 1, tops
        tar.extractall(dest, filter="data")
    return dest / tops.pop()


def run_as_foreign(foreign_user, script):
    proc = subprocess.run(
        ["sudo", "-n", "-u", foreign_user, "sh", "-eu", "-c", script],
        capture_output=True, text=True, check=False,
    )
    if proc.returncode != 0:
        raise RuntimeError(f"foreign setup as {foreign_user} failed ({proc.returncode}): {proc.stdout} {proc.stderr}")


def run_as_victim(cmd, home, cwd):
    env = {k: v for k, v in os.environ.items() if not k.startswith("XDG_")}
    env.update(
        HOME=str(home),
        XDG_CONFIG_HOME=str(home / ".config"),
        XDG_DATA_HOME=str(home / ".local/share"),
        LC_ALL="C.UTF-8",
    )
    proc = subprocess.run(
        [str(c) for c in cmd], env=env, cwd=str(cwd),
        capture_output=True, text=True, timeout=300,
    )
    return proc.returncode, (proc.stdout + proc.stderr).strip()


def cleanup_path(path):
    if os.path.lexists(path):
        subprocess.run(["sudo", "-n", "rm", "-rf", "--", str(path)], check=False)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--archive", type=Path, required=True)
    ap.add_argument("--work", type=Path, required=True)
    ap.add_argument("--foreign-user", default="nobody")
    ap.add_argument("--report", type=Path, required=True)
    args = ap.parse_args()

    victim_uid = os.geteuid()
    if victim_uid == 0:
        sys.exit("Must run as unprivileged victim user, not root")
    foreign_pw = pwd.getpwnam(args.foreign_user)
    if foreign_pw.pw_uid == victim_uid:
        sys.exit("Foreign user UID must differ from victim UID")

    args.work.mkdir(parents=True, exist_ok=True)
    os.chmod(args.work, 0o755)
    pkg = extract(args.archive, args.work / "pkg")
    subprocess.run(["chmod", "-R", "a+rX", str(pkg)], check=True)

    results = []
    failures = 0

    def record(cid, title, passed, detail):
        nonlocal failures
        if not passed:
            failures += 1
        results.append({"id": cid, "title": title, "result": "PASS" if passed else "FAIL", "detail": detail})
        print(f"{'PASS' if passed else 'FAIL'} {cid} {title} :: {detail}", flush=True)

    def make_home(name):
        h = args.work / f"home-{name}"
        h.mkdir(parents=True, exist_ok=True)
        (h / ".config/steeped-in-trouble").mkdir(parents=True, exist_ok=True)
        (h / ".local/share/applications").mkdir(parents=True, exist_ok=True)
        docs = h / "Documents/precious"
        docs.mkdir(parents=True, exist_ok=True)
        (docs / "victim.txt").write_text("victim data\n")
        return h

    # XUID01: Foreign user plants v2 journal + staging directory in sticky parent
    shared1 = args.work / "sticky-1"
    shared1.mkdir(mode=0o1777)
    os.chmod(shared1, 0o1777)
    home1 = make_home("xuid01")
    target1 = shared1 / BASE
    try:
        run_as_foreign(args.foreign_user, f"""
            mkdir -p "{shared1}/.{BASE}.staging.AAAAAAAA"
            printf 'nonce=abcdef01\\ntarget={target1}\\n' > "{shared1}/.{BASE}.staging.AAAAAAAA/.steeped-in-trouble-staging"
            printf 'foreign\\n' > "{shared1}/.{BASE}.staging.AAAAAAAA/note.txt"
            cat > "{shared1}/.{BASE}.txn" <<'EOF'
version=2
target={target1}
staging={shared1}/.{BASE}.staging.AAAAAAAA
backup={shared1}/.{BASE}.previous.BBBBBBBB
previous_kind=install
nonce=abcdef01
phase=staging
EOF
        """)
        rc_i, out_i = run_as_victim([pkg / "install.sh", "--dir", target1], home1, home1)
        rc_u, out_u = run_as_victim([pkg / "uninstall.sh", "--dir", target1], home1, home1)
        intact = (home1 / "Documents/precious/victim.txt").read_text() == "victim data\n"
        foreign_kept = (shared1 / f".{BASE}.staging.AAAAAAAA/note.txt").exists()
        ok = rc_i == 5 and rc_u == 5 and intact and foreign_kept and not target1.exists()
        record("XUID01", "Foreign-owned v2 journal and staging in sticky parent refused (exit 5)", ok,
               {"installExit": rc_i, "uninstallExit": rc_u, "victimIntact": intact, "foreignKept": foreign_kept, "out": out_i[-240:]})
    finally:
        cleanup_path(shared1)

    # XUID02: Foreign user plants lock directory in sticky parent
    shared2 = args.work / "sticky-2"
    shared2.mkdir(mode=0o1777)
    os.chmod(shared2, 0o1777)
    home2 = make_home("xuid02")
    target2 = shared2 / BASE
    try:
        run_as_foreign(args.foreign_user, f'mkdir -m 0755 "{shared2}/.{BASE}.lock"')
        rc_i, out_i = run_as_victim([pkg / "install.sh", "--dir", target2], home2, home2)
        rc_u, out_u = run_as_victim([pkg / "uninstall.sh", "--dir", target2], home2, home2)
        lock_kept = (shared2 / f".{BASE}.lock").is_dir()
        ok = rc_i == 5 and rc_u == 5 and lock_kept and not target2.exists()
        record("XUID02", "Foreign-owned lock directory in sticky parent refused (exit 5)", ok,
               {"installExit": rc_i, "uninstallExit": rc_u, "lockKept": lock_kept, "out": out_i[-240:]})
    finally:
        cleanup_path(shared2)

    # XUID03: Foreign user plants sibling backup in sticky parent beside valid victim install
    shared3 = args.work / "sticky-3"
    shared3.mkdir(mode=0o1777)
    os.chmod(shared3, 0o1777)
    home3 = make_home("xuid03")
    target3 = shared3 / BASE
    try:
        rc_init, _ = run_as_victim([pkg / "install.sh", "--dir", target3], home3, home3)
        run_as_foreign(args.foreign_user, f"""
            mkdir -p "{shared3}/.{BASE}.previous.EEEEEEEE"
            printf 'foreign backup\\n' > "{shared3}/.{BASE}.previous.EEEEEEEE/keep.txt"
        """)
        rc_i, out_i = run_as_victim([pkg / "install.sh", "--dir", target3], home3, home3)
        rc_u, out_u = run_as_victim([target3 / "uninstall.sh"], home3, home3)
        kept = (shared3 / f".{BASE}.previous.EEEEEEEE/keep.txt").exists()
        ok = rc_init == 0 and rc_i == 5 and rc_u == 5 and kept
        record("XUID03", "Foreign-owned sibling backup in sticky parent refused (exit 5)", ok,
               {"initExit": rc_init, "installExit": rc_i, "uninstallExit": rc_u, "foreignKept": kept, "out": out_i[-240:]})
    finally:
        cleanup_path(shared3)

    # XUID04: Foreign-owned non-sticky writable parent directory refused (exit 2)
    shared4 = args.work / "foreign-nonsticky"
    shared4.mkdir(mode=0o777)
    os.chmod(shared4, 0o777)
    subprocess.run(["sudo", "-n", "chown", f"{args.foreign_user}:{foreign_pw.pw_gid}", str(shared4)], check=True)
    home4 = make_home("xuid04")
    target4 = shared4 / BASE
    try:
        rc_i, out_i = run_as_victim([pkg / "install.sh", "--dir", target4], home4, home4)
        ok = rc_i == 2 and not target4.exists()
        record("XUID04", "Foreign-owned non-sticky writable parent refused (exit 2)", ok,
               {"installExit": rc_i, "out": out_i[-240:]})
    finally:
        cleanup_path(shared4)

    summary = {
        "victimUid": victim_uid,
        "foreignUser": args.foreign_user,
        "foreignUid": foreign_pw.pw_uid,
        "cases": len(results),
        "passed": len(results) - failures,
        "failed": failures,
        "results": results,
    }
    args.report.write_text(json.dumps(summary, indent=2) + "\n")
    print(f"{summary['passed']}/{summary['cases']} cross-UID installer cases passed", flush=True)
    return 1 if failures else 0


if __name__ == "__main__":
    sys.exit(main())
