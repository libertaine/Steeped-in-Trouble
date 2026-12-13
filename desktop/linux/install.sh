#!/usr/bin/env sh
# Steeped in Trouble — User-local transactional installer and upgrader for Linux / Steam Deck.
#
# Installs or upgrades Steeped in Trouble into a stable user-accessible directory
# (default: ~/Applications/SteepedInTrouble) and creates/updates the user desktop entry
# and application icons. Player data in ${XDG_CONFIG_HOME:-~/.config}/steeped-in-trouble
# is never read, written, moved or removed.
#
# Safety and recovery guarantees:
#   - Rejects symbolic links in source, target, destination parents, and XDG paths.
#   - Refuses any overlap between the application target and saved game data
#     ($XDG_CONFIG_HOME/steeped-in-trouble) across lexical, physical, and absent paths.
#   - Validates the complete source AND staged package inventory by SHA-256,
#     exact file list (no unexpected or missing files), executable modes, and
#     manifest.json schema before modifying any existing installation.
#   - Checks free space before staging and refuses to replace a newer version
#     unless --allow-downgrade is given.
#   - Serializes concurrent runs via an exclusive sibling lock directory and refuses
#     to replace an installation whose game is running.
#   - Stages into a private sibling directory carrying an ownership marker, and
#     records each phase of the transaction (staging, swapping, committed) in a
#     journal beside the installation, replaced atomically and flushed to disk.
#   - Keeps the previous installation until promotion, verification AND desktop
#     registration all succeed; rolls back if any step before the commit fails.
#   - Recovers deterministically on the next run from an interruption at any point:
#     before the commit it restores the previous installation, after it finishes
#     the new one. Unrecognized files are never deleted.
#   - Requires no root privileges, no internet access, and never edits Steam config files.
#
# Exit status:
#   0  installed, upgraded or reinstalled
#   1  failed; the previous installation (if any) is unchanged or was restored
#   2  refused: invalid option, unsafe destination, unrelated files or a downgrade
#   3  busy: another install/uninstall is running, or the game is running
#   4  the extracted package is incomplete, modified or damaged
#   5  an interrupted earlier operation needs attention; nothing was deleted
#   6  not enough free disk space; nothing was changed
#   7  installed, but leftover temporary files remain; run install.sh again
# Adapted from Mini Drifters DECK-R3D (d127e2d). See LICENSE.mini-drifters.
set -eu

EXIT_FAILED=1
EXIT_REFUSED=2
EXIT_BUSY=3
EXIT_INVALID=4
EXIT_RECOVERY=5
EXIT_NO_SPACE=6
EXIT_CLEANUP=7

usage() {
  cat <<EOF
Steeped in Trouble — User-Local Installer / Upgrader

Usage:
  ./install.sh [--dir <install-directory>] [--allow-downgrade] [--help]

Options:
  --dir <path>        Install or upgrade into a custom user-writable directory
                      (default: \$HOME/Applications/SteepedInTrouble)
  --allow-downgrade   Allow replacing a newer installed version with this one
  --help, -h          Show this help message

Your saves are kept in \${XDG_CONFIG_HOME:-\$HOME/.config}/steeped-in-trouble and are
never changed by installing, upgrading or uninstalling.

Exit status: 0 done, 1 failed (previous installation kept), 2 refused, 3 busy,
4 damaged package, 5 interrupted earlier operation needs attention,
6 not enough disk space, 7 installed but temporary files remain.
EOF
}

# fail <exit status> <printf format> [arguments...]
fail() {
  _status="$1"
  shift
  _format="$1"
  shift
  # shellcheck disable=SC2059
  printf "Error: $_format\n" "$@" >&2
  exit "$_status"
}

# Require core POSIX/GNU utilities before touching anything.
for _cmd in dirname basename mkdir rmdir rm cp mv chmod mktemp find sort sed awk grep cmp sha256sum du df od tr id stat date; do
  if ! command -v "$_cmd" >/dev/null 2>&1; then
    fail "$EXIT_FAILED" 'required system utility not found in PATH: %s' "$_cmd"
  fi
done
INVOKING_UID="$(id -u)"
STALE_LOCK_SECONDS=60
HAVE_SYNC=0
if command -v sync >/dev/null 2>&1; then
  HAVE_SYNC=1
fi

make_abs_lexical_path() {
  _raw="$1"
  case "$_raw" in
    "") return 1 ;;
    *"
"*) return 1 ;;
  esac
  case "$_raw" in
    /*) _abs="$_raw" ;;
    *) _abs="$(pwd -P)/$_raw" ;;
  esac
  while [ "$_abs" != "/" ]; do
    case "$_abs" in
      */) _abs="${_abs%/}" ;;
      *) break ;;
    esac
  done
  _rem="${_abs#/}"
  _out=""
  while [ -n "$_rem" ]; do
    case "$_rem" in
      */*)
        _seg="${_rem%%/*}"
        _rem="${_rem#*/}"
        ;;
      *)
        _seg="$_rem"
        _rem=""
        ;;
    esac
    [ -z "$_seg" ] && continue
    [ "$_seg" = "." ] && continue
    if [ "$_seg" = ".." ]; then
      return 1
    fi
    _out="$_out/$_seg"
  done
  [ -n "$_out" ] || _out="/"
  printf '%s\n' "$_out"
}

# Resolve deepest existing ancestor physically (following symlinks for alias detection)
# and append any non-existent trailing path components. Used strictly for overlap detection.
resolve_physical_for_overlap() {
  _lex="$1"
  _probe="$_lex"
  _tail=""
  while [ "$_probe" != "/" ] && [ ! -e "$_probe" ] && [ ! -L "$_probe" ]; do
    _b="$(basename -- "$_probe")"
    if [ -n "$_tail" ]; then
      _tail="$_b/$_tail"
    else
      _tail="$_b"
    fi
    _probe="$(dirname -- "$_probe")"
  done
  if [ -d "$_probe" ]; then
    _phys="$(CDPATH= cd -P -- "$_probe" 2>/dev/null && pwd -P || printf '%s' "$_probe")"
  elif [ -L "$_probe" ] && command -v readlink >/dev/null 2>&1; then
    _phys="$(readlink -f "$_probe" 2>/dev/null || printf '%s' "$_probe")"
  else
    _par="$(dirname -- "$_probe")"
    _leaf="$(basename -- "$_probe")"
    _par_phys="$(CDPATH= cd -P -- "$_par" 2>/dev/null && pwd -P || printf '%s' "$_par")"
    if [ "$_par_phys" = "/" ]; then
      _phys="/$_leaf"
    else
      _phys="$_par_phys/$_leaf"
    fi
  fi
  if [ -n "$_tail" ]; then
    if [ "$_phys" = "/" ]; then
      printf '/%s\n' "$_tail"
    else
      printf '%s/%s\n' "$_phys" "$_tail"
    fi
  else
    printf '%s\n' "$_phys"
  fi
}

paths_overlap() {
  _a="$1"
  _b="$2"
  if [ "$_a" = "$_b" ]; then
    return 0
  fi
  case "$_a" in
    "$_b"/*) return 0 ;;
  esac
  case "$_b" in
    "$_a"/*) return 0 ;;
  esac
  return 1
}

check_no_symlinks_in_path() {
  _target="$1"
  _rem="${_target#/}"
  _cur=""
  while [ -n "$_rem" ]; do
    case "$_rem" in
      */*)
        _seg="${_rem%%/*}"
        _rem="${_rem#*/}"
        _is_leaf=0
        ;;
      *)
        _seg="$_rem"
        _rem=""
        _is_leaf=1
        ;;
    esac
    [ -z "$_seg" ] && continue
    _cur="$_cur/$_seg"
    if [ -L "$_cur" ]; then
      printf 'Error: refusing path containing symbolic link component: %s (in %s)\n' "$_cur" "$_target" >&2
      return 1
    fi
    if [ "$_is_leaf" -eq 0 ] && [ -e "$_cur" ] && [ ! -d "$_cur" ]; then
      printf 'Error: path component is not a directory: %s (in %s)\n' "$_cur" "$_target" >&2
      return 1
    fi
  done
  return 0
}

is_protected_path() {
  _cand="$1"
  _home_p="$2"
  case "$_cand" in
    /|/bin|/boot|/dev|/etc|/home|/lib|/lib64|/media|/mnt|/opt|/proc|/root|/run|/sbin|/srv|/sys|/tmp|/usr|/var| \
    "$_home_p"|"$_home_p/Applications"|"$_home_p/Downloads"|"$_home_p/Desktop"|"$_home_p/Documents"|"$_home_p/.config"|"$_home_p/.local"|"$_home_p/.local/share"|"$_home_p/.steam")
      return 0
      ;;
  esac
  return 1
}

# Validate identity of an existing installation eligible for upgrade or recovery.
# Deliberately unchanged from DECK-R2 so that pilot installations remain upgradeable.
is_valid_existing_install() {
  _dir="$1"
  [ -d "$_dir" ] && [ ! -L "$_dir" ] || return 1
  for _f in "steeped-in-trouble" "steeped-in-trouble-bin" "resources/app/manifest.json" "resources/app/package.json"; do
    [ -f "$_dir/$_f" ] && [ ! -L "$_dir/$_f" ] || return 1
  done
  [ ! -L "$_dir/resources" ] && [ -d "$_dir/resources" ] || return 1
  [ ! -L "$_dir/resources/app" ] && [ -d "$_dir/resources/app" ] || return 1
  grep -q '"name"[[:space:]]*:[[:space:]]*"steeped-in-trouble"' "$_dir/resources/app/package.json" 2>/dev/null || return 1
  grep -q '"main"[[:space:]]*:[[:space:]]*"main.cjs"' "$_dir/resources/app/package.json" 2>/dev/null || return 1
  grep -q '"edition"[[:space:]]*:[[:space:]]*"standalone-linux-x64"' "$_dir/resources/app/manifest.json" 2>/dev/null || return 1
  return 0
}

is_empty_dir() {
  _d="$1"
  [ -d "$_d" ] && [ ! -L "$_d" ] && [ -z "$(ls -A "$_d" 2>/dev/null)" ]
}

read_txn_field() {
  _file="$1"
  _key="$2"
  [ -f "$_file" ] && [ ! -L "$_file" ] || return 1
  awk -v k="$_key" '
    index($0, k "=") == 1 {
      print substr($0, length(k) + 2)
      found = 1
      exit 0
    }
    END { if (!found) exit 1 }
  ' "$_file"
}

manifest_version() {
  sed -n 's/^  "gameVersion": "\([0-9][0-9]*\.[0-9][0-9]*\.[0-9][0-9]*\)",$/\1/p' "$1/resources/app/manifest.json" 2>/dev/null | sed -n '1p'
}

# Succeeds when dotted version $1 is lower than $2.
version_lt() {
  awk -v a="$1" -v b="$2" 'BEGIN {
    split(a, x, "."); split(b, y, ".");
    for (i = 1; i <= 3; i++) {
      if ((x[i] + 0) < (y[i] + 0)) exit 0;
      if ((x[i] + 0) > (y[i] + 0)) exit 1;
    }
    exit 1;
  }'
}

sync_paths() {
  if [ "$HAVE_SYNC" -eq 1 ]; then
    sync -- "$@" 2>/dev/null || sync 2>/dev/null || true
  fi
}

sync_tree() {
  if [ "$HAVE_SYNC" -eq 1 ]; then
    sync -f -- "$1" 2>/dev/null || sync 2>/dev/null || true
  fi
}

is_binary_running() {
  for _needle in "$@"; do
    [ -n "$_needle" ] || continue
    if command -v ps >/dev/null 2>&1; then
      if ps -eo pid=,ppid=,args= 2>/dev/null | STEEPED_PROC_NEEDLE="$_needle" awk -v self="$$" '
        BEGIN { needle = ENVIRON["STEEPED_PROC_NEEDLE"]; found = 0; }
        {
          pid = $1; ppid = $2;
          if (pid == self || ppid == self) next;
          if (index($0, needle) > 0) { found = 1; exit 0; }
        }
        END { exit(found ? 0 : 1); }
      '; then
        return 0
      fi
    elif command -v pgrep >/dev/null 2>&1; then
      _escaped="$(printf '%s' "$_needle" | sed 's/\\/\\\\/g; s/[].^$*+?(){}|[]/\\&/g')"
      if [ -n "$_escaped" ] && pgrep -f "$_escaped" >/dev/null 2>&1; then
        return 0
      fi
    fi
    # A process that renamed itself still names its executable in /proc.
    if command -v readlink >/dev/null 2>&1; then
      for _exe in /proc/[0-9]*/exe; do
        _link="$(readlink "$_exe" 2>/dev/null)" || continue
        case "$_link" in
          "$_needle"|"$_needle (deleted)") return 0 ;;
        esac
      done
    fi
  done
  return 1
}

# Strict full-tree verification of a Steeped in Trouble package:
#   - Zero symlinks or special files anywhere in tree
#   - Valid resources/app/install-inventory.sha256 format, no traversal/duplicates, core files present
#   - Exact set of regular files matches inventory + install-inventory.sha256 (zero missing, zero extra)
#   - Every regular file's SHA-256 matches install-inventory.sha256
#   - Required executables have +x permissions
#   - resources/app/manifest.json parses as valid schema matching game hashes and the entry document
# Mode "package" (the package being installed) also requires this release's save-management
# modules, documentation, artwork and build identity. Mode "installed" applies to an existing
# installation or backup, and accepts every earlier offline edition, including the DECK-R2 pilot.
verify_package_tree() {
  _tree="$1"
  _label="$2"
  _mode="${3:-installed}"
  if [ -L "$_tree" ] || [ ! -d "$_tree" ]; then
    printf 'Error: %s directory is missing or is a symbolic link: %s\n' "$_label" "$_tree" >&2
    return 1
  fi

  _bad_entries="$(find "$_tree" \( -type l -o \( ! -type f ! -type d \) \) -print 2>/dev/null | sed -n '1,5p' || true)"
  if [ -n "$_bad_entries" ]; then
    printf 'Error: %s contains unsupported symbolic links or special files in %s\n' "$_label" "$_tree" >&2
    return 1
  fi

  for _req_exec in \
    "steeped-in-trouble" \
    "steeped-in-trouble-bin" \
    "install.sh" \
    "install-desktop-entry.sh" \
    "uninstall.sh" \
    "chrome-sandbox" \
    "chrome_crashpad_handler"; do
    if [ ! -f "$_tree/$_req_exec" ] || [ -L "$_tree/$_req_exec" ]; then
      printf 'Error: %s package appears incomplete (missing %s in %s).\n' "$_label" "$_req_exec" "$_tree" >&2
      printf 'Please re-download and extract the archive cleanly before running install.sh.\n' >&2
      return 1
    fi
    if [ ! -x "$_tree/$_req_exec" ]; then
      printf 'Error: %s package file is missing executable permissions (%s in %s).\n' "$_label" "$_req_exec" "$_tree" >&2
      printf 'Make sure the archive was extracted onto a Linux filesystem (such as your home folder), not a FAT32/exFAT drive.\n' >&2
      return 1
    fi
  done

  _inv="$_tree/resources/app/install-inventory.sha256"
  if [ ! -f "$_inv" ] || [ -L "$_inv" ] || [ ! -s "$_inv" ]; then
    printf 'Error: %s is missing a valid package inventory (%s).\n' "$_label" "$_inv" >&2
    return 1
  fi

  # Validate inventory line syntax, path safety, uniqueness, and presence of required core files.
  if ! awk -v mode="$_mode" '
    BEGIN {
      bad = 0;
      count = 0;
      req["steeped-in-trouble"] = 1;
      req["steeped-in-trouble-bin"] = 1;
      req["install.sh"] = 1;
      req["install-desktop-entry.sh"] = 1;
      req["uninstall.sh"] = 1;
      req["chrome-sandbox"] = 1;
      req["chrome_crashpad_handler"] = 1;
      req["LICENSE"] = 1;
      req["LICENSES.chromium.html"] = 1;
      req["resources/app/package.json"] = 1;
      req["resources/app/main.cjs"] = 1;
      req["resources/app/policy.cjs"] = 1;
      req["resources/app/manifest.json"] = 1;
      req["resources/app/game/index.html"] = 1;
      if (mode == "package") {
        req["resources/app/saves.cjs"] = 1;
        req["resources/app/save-transfer.cjs"] = 1;
        req["resources/app/transfer-hooks.cjs"] = 1;
        req["resources/app/save-validators.cjs"] = 1;
        req["INSTALL.md"] = 1;
        req["STEAM_DECK.md"] = 1;
        req["artwork/cover-landscape-920x430.png"] = 1;
        req["artwork/cover-portrait-600x900.png"] = 1;
        req["artwork/hero-3840x1240.png"] = 1;
        req["artwork/logo-1280x720.png"] = 1;
      }
    }
    {
      if ($0 !~ /^[0-9a-f]{64}  [^\/].*$/) { bad = 1; exit 1; }
      rel = substr($0, 67);
      if (index(rel, "\\") > 0 || rel == "resources/app/install-inventory.sha256") { bad = 1; exit 1; }
      if (rel ~ /(^|\/)\.\.?(\/|$)/ || rel ~ /\/\//) { bad = 1; exit 1; }
      if (seen[rel]++) { bad = 1; exit 1; }
      count++;
    }
    END {
      if (bad || count < 20) exit 1;
      for (k in req) {
        if (!(k in seen)) exit 1;
      }
    }
  ' "$_inv"; then
    printf 'Error: %s package inventory format or core member list is invalid: %s\n' "$_label" "$_inv" >&2
    return 1
  fi

  # Compare exact set of regular files in tree against install-inventory.sha256 + itself.
  _tmp_disk="$(mktemp)"
  _tmp_expect="$(mktemp)"
  _cmp_ok=1
  (
    cd "$_tree" && find . -type f | sed 's|^\./||' | LC_ALL=C sort > "$_tmp_disk"
  ) || _cmp_ok=0
  if [ "$_cmp_ok" -eq 1 ]; then
    {
      sed 's/^[0-9a-f]\{64\}  //' "$_inv"
      printf '%s\n' "resources/app/install-inventory.sha256"
    } | LC_ALL=C sort > "$_tmp_expect" || _cmp_ok=0
  fi
  if [ "$_cmp_ok" -eq 1 ] && ! cmp -s "$_tmp_disk" "$_tmp_expect"; then
    _cmp_ok=0
  fi
  rm -f "$_tmp_disk" "$_tmp_expect"
  if [ "$_cmp_ok" -ne 1 ]; then
    printf 'Error: %s contains missing or unexpected files compared to install-inventory.sha256 (%s).\n' "$_label" "$_tree" >&2
    return 1
  fi

  # Verify cryptographic SHA-256 digest of every file in the package (including manifest.json & all game files).
  if ! (cd "$_tree" && sha256sum -c resources/app/install-inventory.sha256 >/dev/null 2>&1); then
    printf 'Error: %s SHA-256 integrity verification failed in %s.\n' "$_label" "$_tree" >&2
    return 1
  fi

  # Validate manifest.json JSON syntax, schema, and cross-consistency with install-inventory.sha256.
  if command -v python3 >/dev/null 2>&1; then
    if ! python3 -I - "$_tree" "$_mode" <<'PY'
import json, os, re, sys

tree, mode = sys.argv[1], sys.argv[2]
inv_path = os.path.join(tree, 'resources', 'app', 'install-inventory.sha256')
manifest_path = os.path.join(tree, 'resources', 'app', 'manifest.json')
index_path = os.path.join(tree, 'resources', 'app', 'game', 'index.html')

inv = {}
with open(inv_path, 'r', encoding='utf-8') as f:
    for line in f:
        line = line.rstrip('\n')
        digest, rel = line[:64], line[66:]
        inv[rel] = digest

def no_dupes(pairs):
    out = {}
    for k, v in pairs:
        if k in out:
            raise ValueError(f'duplicate JSON key: {k}')
        out[k] = v
    return out

with open(manifest_path, 'r', encoding='utf-8') as f:
    manifest = json.load(f, object_pairs_hook=no_dupes)

if not isinstance(manifest, dict):
    sys.exit(1)
if manifest.get('manifestSchemaVersion') != 1:
    sys.exit(1)
if manifest.get('edition') != 'standalone-linux-x64':
    sys.exit(1)
ver = manifest.get('gameVersion')
if not isinstance(ver, str) or not re.fullmatch(r'\d+\.\d+\.\d+', ver):
    sys.exit(1)
files = manifest.get('files')
if not isinstance(files, list) or len(files) == 0 or manifest.get('fileCount') != len(files):
    sys.exit(1)
total = 0
seen = set()
for entry in files:
    if not isinstance(entry, dict):
        sys.exit(1)
    rel = entry.get('path')
    b = entry.get('bytes')
    h = entry.get('sha256')
    if not isinstance(rel, str) or rel in seen or not isinstance(b, int) or b < 0:
        sys.exit(1)
    if not isinstance(h, str) or not re.fullmatch(r'[0-9a-f]{64}', h):
        sys.exit(1)
    if inv.get(f'resources/app/game/{rel}') != h:
        sys.exit(1)
    seen.add(rel)
    total += b
if manifest.get('totalBytes') != total:
    sys.exit(1)
if 'index.html' not in seen or not os.path.isfile(index_path):
    sys.exit(1)

if mode == 'package':
    commit = manifest.get('sourceCommit')
    if not isinstance(commit, str) or not re.fullmatch(r'[0-9a-f]{40}', commit):
        sys.exit(1)
    kind, label = manifest.get('buildKind'), manifest.get('researchLabel')
    if kind == 'production' and label is None:
        expected = f'steeped-in-trouble-v{ver}-linux-x64'
    elif kind == 'research' and isinstance(label, str) and re.fullmatch(r'[a-z0-9][a-z0-9.-]{0,39}', label):
        expected = f'steeped-in-trouble-v{ver}-{label}-linux-x64'
    else:
        sys.exit(1)
    if manifest.get('packageName') != expected:
        sys.exit(1)
    validators = manifest.get('saveValidators')
    path = os.path.join(tree, 'resources', 'app', 'save-validators.cjs')
    if not isinstance(validators, dict) or set(validators) != {'bytes', 'sha256'}:
        sys.exit(1)
    if inv.get('resources/app/save-validators.cjs') != validators['sha256'] or os.path.getsize(path) != validators['bytes']:
        sys.exit(1)
PY
    then
      printf 'Error: %s manifest.json schema or version verification failed in %s.\n' "$_label" "$_tree" >&2
      return 1
    fi
  else
    if ! grep -q '"manifestSchemaVersion"[[:space:]]*:[[:space:]]*1' "$_tree/resources/app/manifest.json" 2>/dev/null \
      || ! grep -q '"edition"[[:space:]]*:[[:space:]]*"standalone-linux-x64"' "$_tree/resources/app/manifest.json" 2>/dev/null; then
      printf 'Error: %s manifest.json metadata check failed in %s.\n' "$_label" "$_tree" >&2
      return 1
    fi
  fi

  return 0
}

SCRIPT_PATH="$0"
SCRIPT_ABS="$(make_abs_lexical_path "$SCRIPT_PATH")" || fail "$EXIT_REFUSED" 'refusing ambiguous installer path: %s' "$SCRIPT_PATH"
check_no_symlinks_in_path "$SCRIPT_ABS" || exit "$EXIT_REFUSED"
SRC_DIR="$(dirname -- "$SCRIPT_ABS")"

RAW_HOME="${HOME:-}"
[ -n "$RAW_HOME" ] || fail "$EXIT_REFUSED" 'HOME environment variable is not set.'
LEX_HOME="$(make_abs_lexical_path "$RAW_HOME")" || fail "$EXIT_REFUSED" 'invalid HOME path: %s' "$RAW_HOME"
TARGET_RAW="$LEX_HOME/Applications/SteepedInTrouble"
ALLOW_DOWNGRADE=0

while [ "$#" -gt 0 ]; do
  case "$1" in
    --dir)
      if [ "$#" -lt 2 ] || [ -z "$2" ]; then
        fail "$EXIT_REFUSED" '--dir requires a non-empty directory path.'
      fi
      TARGET_RAW="$2"
      shift 2
      ;;
    --dir=*)
      TARGET_RAW="${1#--dir=}"
      [ -n "$TARGET_RAW" ] || fail "$EXIT_REFUSED" '--dir requires a non-empty directory path.'
      shift
      ;;
    --allow-downgrade)
      ALLOW_DOWNGRADE=1
      shift
      ;;
    --help|-h)
      usage
      exit 0
      ;;
    *)
      printf 'Error: unknown option: %s\n' "$1" >&2
      usage >&2
      exit "$EXIT_REFUSED"
      ;;
  esac
done

# Validate source package integrity BEFORE touching any destination directory.
verify_package_tree "$SRC_DIR" "extracted source" package || exit "$EXIT_INVALID"
NEW_VERSION="$(manifest_version "$SRC_DIR")"
[ -n "$NEW_VERSION" ] || fail "$EXIT_INVALID" 'cannot read the version of the extracted package.'

# Normalize target, save, and desktop paths without following symlinks.
LEX_TARGET="$(make_abs_lexical_path "$TARGET_RAW")" || fail "$EXIT_REFUSED" 'refusing unsafe or ambiguous destination path: %s' "$TARGET_RAW"
check_no_symlinks_in_path "$LEX_TARGET" || exit "$EXIT_REFUSED"

RAW_XDG_CONFIG_HOME="${XDG_CONFIG_HOME:-$LEX_HOME/.config}"
LEX_CONFIG="$(make_abs_lexical_path "$RAW_XDG_CONFIG_HOME")" || fail "$EXIT_REFUSED" 'invalid XDG_CONFIG_HOME path: %s' "$RAW_XDG_CONFIG_HOME"
LEX_SAVE="$LEX_CONFIG/steeped-in-trouble"

RAW_XDG_DATA_HOME="${XDG_DATA_HOME:-$LEX_HOME/.local/share}"
LEX_DATA="$(make_abs_lexical_path "$RAW_XDG_DATA_HOME")" || fail "$EXIT_REFUSED" 'invalid XDG_DATA_HOME path: %s' "$RAW_XDG_DATA_HOME"

# Preflight desktop registration paths so broken/symlinked XDG_DATA_HOME fails BEFORE replacement.
check_no_symlinks_in_path "$LEX_DATA/applications/steeped-in-trouble.desktop" || exit "$EXIT_REFUSED"
check_no_symlinks_in_path "$LEX_DATA/icons/hicolor/256x256/apps/steeped-in-trouble.png" || exit "$EXIT_REFUSED"
check_no_symlinks_in_path "$LEX_DATA/icons/hicolor/512x512/apps/steeped-in-trouble.png" || exit "$EXIT_REFUSED"

# Resolve physical paths (including aliases and absent trailing components) for overlap checks.
PHYS_HOME="$(resolve_physical_for_overlap "$LEX_HOME")"
PHYS_TARGET="$(resolve_physical_for_overlap "$LEX_TARGET")"
PHYS_SRC="$(resolve_physical_for_overlap "$SRC_DIR")"
PHYS_CONFIG="$(resolve_physical_for_overlap "$LEX_CONFIG")"
PHYS_SAVE="$(resolve_physical_for_overlap "$LEX_SAVE")"
PHYS_DATA="$(resolve_physical_for_overlap "$LEX_DATA")"

# Refuse protected system or shared user directories.
if is_protected_path "$LEX_TARGET" "$LEX_HOME" || is_protected_path "$PHYS_TARGET" "$PHYS_HOME"; then
  fail "$EXIT_REFUSED" 'refusing to install directly into %s. Choose a dedicated subfolder such as %s/Applications/SteepedInTrouble.' "$LEX_TARGET" "$LEX_HOME"
fi

# Refuse ANY overlap between application target and save/config/data directories
# (covers direct nesting, parent nesting, symlink aliases, and absent path components).
if paths_overlap "$LEX_TARGET" "$LEX_SAVE" || paths_overlap "$PHYS_TARGET" "$PHYS_SAVE" \
  || paths_overlap "$LEX_TARGET" "$LEX_CONFIG" || paths_overlap "$PHYS_TARGET" "$PHYS_CONFIG"; then
  printf 'Error: refusing to install into %s because it overlaps with save directory %s.\n' "$LEX_TARGET" "$LEX_SAVE" >&2
  printf 'Application files and persistent saves must remain in separate directories.\n' >&2
  exit "$EXIT_REFUSED"
fi
if paths_overlap "$LEX_TARGET" "$LEX_DATA" || paths_overlap "$PHYS_TARGET" "$PHYS_DATA"; then
  fail "$EXIT_REFUSED" 'refusing to install into %s because it overlaps with XDG_DATA_HOME (%s).' "$LEX_TARGET" "$LEX_DATA"
fi

# Handle in-place installation (already extracted directly into target directory).
if [ "$LEX_TARGET" = "$SRC_DIR" ] || [ "$PHYS_TARGET" = "$PHYS_SRC" ]; then
  printf 'Steeped in Trouble is already located at %s.\n' "$LEX_TARGET"
  "$LEX_TARGET/install-desktop-entry.sh" || exit "$EXIT_FAILED"
  printf 'User save data location: %s\n' "$LEX_SAVE"
  exit 0
fi

# Refuse installing inside or enclosing the source package directory.
if paths_overlap "$LEX_TARGET" "$SRC_DIR" || paths_overlap "$PHYS_TARGET" "$PHYS_SRC"; then
  fail "$EXIT_REFUSED" 'refusing destination %s that overlaps with source directory %s.' "$LEX_TARGET" "$SRC_DIR"
fi

TARGET_PARENT="$(dirname -- "$LEX_TARGET")"
TARGET_BASE="$(basename -- "$LEX_TARGET")"

# Ensure parent exists (already validated free of symlinks and non-directory components).
mkdir -p "$TARGET_PARENT" 2>/dev/null || fail "$EXIT_REFUSED" 'cannot create the destination parent directory: %s' "$TARGET_PARENT"
if [ -L "$TARGET_PARENT" ] || [ ! -d "$TARGET_PARENT" ] || [ ! -w "$TARGET_PARENT" ]; then
  fail "$EXIT_REFUSED" 'destination parent directory is unsafe or not writable: %s' "$TARGET_PARENT"
fi

is_owned_by_me() {
  _owner_uid="$(stat -c %u -- "$1" 2>/dev/null)" || return 1
  [ "$_owner_uid" = "$INVOKING_UID" ]
}

# Refuse a world-writable non-sticky parent, or a group-writable non-sticky parent
# not owned by the invoking user. Sticky shared directories (e.g. /tmp) remain allowed
# because every lock, journal, target and sibling inside them is uid-verified below.
check_safe_parent_dir() {
  _pdir="$1"
  [ -d "$_pdir" ] && [ ! -L "$_pdir" ] || return 1
  _pinfo="$(stat -c '%u %a' -- "$_pdir" 2>/dev/null)" || return 1
  _puid="${_pinfo%% *}"
  _pmode="${_pinfo#* }"
  _pstatus="$(awk -v uid="$_puid" -v me="$INVOKING_UID" -v mode="$_pmode" 'BEGIN {
    n = length(mode);
    o = (n >= 1) ? substr(mode, n, 1) + 0 : 0;
    g = (n >= 2) ? substr(mode, n - 1, 1) + 0 : 0;
    s = (n >= 4) ? substr(mode, n - 3, 1) + 0 : 0;
    sticky = (s == 1 || s == 3 || s == 5 || s == 7);
    world_w = (o == 2 || o == 3 || o == 6 || o == 7);
    group_w = (g == 2 || g == 3 || g == 6 || g == 7);
    if (world_w && !sticky) { print "world"; exit 0; }
    if (group_w && uid != me && !sticky) { print "group"; exit 0; }
    print "ok";
  }')"
  case "$_pstatus" in
    ok) return 0 ;;
    world)
      printf 'Error: refusing world-writable non-sticky destination parent directory (mode %s): %s\n' "$_pmode" "$_pdir" >&2
      return 1 ;;
    *)
      printf 'Error: refusing shared group-writable destination parent directory not owned by you (mode %s): %s\n' "$_pmode" "$_pdir" >&2
      return 1 ;;
  esac
}
check_safe_parent_dir "$TARGET_PARENT" || exit "$EXIT_REFUSED"

# Verify that $1 is strictly a direct child of TARGET_PARENT with basename matching
# .<TARGET_BASE>.<kind>.<8 alphanumeric chars> (no traversal, extra slash, or suffix).
# Kind "staging-legacy" also permits DECK-R2's .<TARGET_BASE>.staging.rollback.<8 chars>.
is_direct_managed_sibling() {
  _sib_path="$1"
  _sib_kind="$2"
  [ -n "$_sib_path" ] || return 1
  case "$_sib_path" in
    *"
"*) return 1 ;;
  esac
  _sib_dir="$(dirname -- "$_sib_path")"
  _sib_base="$(basename -- "$_sib_path")"
  [ "$_sib_dir" = "$TARGET_PARENT" ] || return 1
  if [ "$TARGET_PARENT" = "/" ]; then
    _sib_expect="/$_sib_base"
  else
    _sib_expect="$TARGET_PARENT/$_sib_base"
  fi
  [ "$_sib_path" = "$_sib_expect" ] || return 1
  _sib_tok=""
  if [ "$_sib_kind" = "staging-legacy" ]; then
    _sib_prefix=".${TARGET_BASE}.staging."
    _sib_rprefix=".${TARGET_BASE}.staging.rollback."
    case "$_sib_base" in
      "${_sib_rprefix}"????????) _sib_tok="${_sib_base#"$_sib_rprefix"}" ;;
      "${_sib_prefix}"????????) _sib_tok="${_sib_base#"$_sib_prefix"}" ;;
      *) return 1 ;;
    esac
  else
    _sib_prefix=".${TARGET_BASE}.${_sib_kind}."
    case "$_sib_base" in
      "${_sib_prefix}"????????) _sib_tok="${_sib_base#"$_sib_prefix"}" ;;
      *) return 1 ;;
    esac
  fi
  case "$_sib_tok" in
    ''|*[!A-Za-z0-9]*) return 1 ;;
  esac
  return 0
}

is_enumerated_sibling() {
  _want_sib="$1"
  _want_kind="$2"
  _glob_kind="$_want_kind"
  [ "$_glob_kind" = "staging-legacy" ] && _glob_kind="staging"
  for _enum in "$TARGET_PARENT/.${TARGET_BASE}.${_glob_kind}."*; do
    [ -e "$_enum" ] || [ -L "$_enum" ] || continue
    if [ "$_enum" = "$_want_sib" ]; then
      return 0
    fi
  done
  return 1
}

# Acquire exclusive sibling lock directory to serialize concurrent install/upgrade/uninstall runs.
LOCK_DIR="$TARGET_PARENT/.${TARGET_BASE}.lock"
LOCK_HELD=0
write_lock_pid() {
  _pid_tmp="$LOCK_DIR/pid.$$"
  printf '%s\n' "$$" > "$_pid_tmp" && mv -f -- "$_pid_tmp" "$LOCK_DIR/pid"
}
is_stale_pidless_lock() {
  _ldir="$1"
  [ -d "$_ldir" ] && [ ! -L "$_ldir" ] || return 1
  is_owned_by_me "$_ldir" || return 1
  [ ! -e "$_ldir/pid" ] && [ ! -L "$_ldir/pid" ] || return 1
  for _lentry in "$_ldir"/* "$_ldir"/.[!.]* "$_ldir"/..?*; do
    [ -e "$_lentry" ] || [ -L "$_lentry" ] || continue
    case "$(basename -- "$_lentry")" in
      pid.[0-9]*)
        [ -f "$_lentry" ] && [ ! -L "$_lentry" ] && is_owned_by_me "$_lentry" || return 1
        _tmp_pid="${_lentry##*.}"
        if [ -d "/proc/$_tmp_pid" ] || kill -0 "$_tmp_pid" 2>/dev/null; then
          return 1
        fi
        ;;
      *) return 1 ;;
    esac
  done
  _lmtime="$(stat -c %Y -- "$_ldir" 2>/dev/null)" || return 1
  _now="$(date +%s 2>/dev/null)" || return 1
  case "$_lmtime:$_now" in
    ''|*[!0-9:]*|:*|*:) return 1 ;;
  esac
  [ $((_now - _lmtime)) -ge "$STALE_LOCK_SECONDS" ]
}
acquire_lock() {
  if [ -L "$LOCK_DIR" ]; then
    fail "$EXIT_RECOVERY" 'refusing symlinked lock path: %s' "$LOCK_DIR"
  fi
  if [ -e "$LOCK_DIR" ] && [ ! -d "$LOCK_DIR" ]; then
    fail "$EXIT_RECOVERY" 'refusing non-directory lock path: %s' "$LOCK_DIR"
  fi
  if [ -e "$LOCK_DIR" ] && ! is_owned_by_me "$LOCK_DIR"; then
    fail "$EXIT_RECOVERY" 'refusing lock directory not owned by invoking user: %s' "$LOCK_DIR"
  fi
  if mkdir -m 0700 "$LOCK_DIR" 2>/dev/null; then
    LOCK_HELD=1
    write_lock_pid || fail "$EXIT_FAILED" 'could not record lock PID in %s' "$LOCK_DIR"
    return 0
  fi
  if [ -e "$LOCK_DIR" ] && ! is_owned_by_me "$LOCK_DIR"; then
    fail "$EXIT_RECOVERY" 'refusing lock directory not owned by invoking user: %s' "$LOCK_DIR"
  fi
  # Check for stale lock from a confirmed-dead process.
  if [ -d "$LOCK_DIR" ] && [ ! -L "$LOCK_DIR" ] && [ -f "$LOCK_DIR/pid" ] && [ ! -L "$LOCK_DIR/pid" ] && is_owned_by_me "$LOCK_DIR/pid"; then
    _lock_pid="$(cat "$LOCK_DIR/pid" 2>/dev/null || true)"
    case "$_lock_pid" in
      ''|0|*[!0-9]*) _lock_pid="" ;;
    esac
    if [ -n "$_lock_pid" ] && [ ! -d "/proc/$_lock_pid" ] && ! kill -0 "$_lock_pid" 2>/dev/null; then
      rm -f -- "$LOCK_DIR/pid" "$LOCK_DIR"/pid.* 2>/dev/null || true
      rmdir -- "$LOCK_DIR" 2>/dev/null || true
      if mkdir -m 0700 "$LOCK_DIR" 2>/dev/null; then
        LOCK_HELD=1
        write_lock_pid || fail "$EXIT_FAILED" 'could not record lock PID in %s' "$LOCK_DIR"
        return 0
      fi
    fi
  elif is_stale_pidless_lock "$LOCK_DIR"; then
    # Recover an abandoned lock directory killed between mkdir and PID write once aged out.
    rm -f -- "$LOCK_DIR"/pid.* 2>/dev/null || true
    rmdir -- "$LOCK_DIR" 2>/dev/null || true
    if mkdir -m 0700 "$LOCK_DIR" 2>/dev/null; then
      LOCK_HELD=1
      write_lock_pid || fail "$EXIT_FAILED" 'could not record lock PID in %s' "$LOCK_DIR"
      return 0
    fi
  fi
  fail "$EXIT_BUSY" 'another Steeped in Trouble installation or removal is currently in progress (%s). If no installer or uninstaller is running, wait one minute or inspect and remove that empty lock directory before retrying.' "$LOCK_DIR"
}

STAGING_DIR=""
STAGED_TREE=""
BACKUP_DIR=""
NONCE=""
PHASE=""
TXN_FILE="$TARGET_PARENT/.${TARGET_BASE}.txn"
SWAPPED=0
PREVIOUS_KIND="none"
MARKER_NAME=".steeped-in-trouble-staging"

safe_remove_managed_sibling() {
  _sib="$1"
  _kind="${2:-}"
  [ -n "$_sib" ] || return 0
  [ -n "$_kind" ] || return 1
  is_direct_managed_sibling "$_sib" "$_kind" || return 1
  [ ! -L "$_sib" ] || return 1
  [ -e "$_sib" ] || return 0
  [ -d "$_sib" ] || return 1
  is_owned_by_me "$_sib" || return 1
  is_enumerated_sibling "$_sib" "$_kind" || return 1
  _sib_phys="$(resolve_physical_for_overlap "$_sib")"
  if paths_overlap "$_sib" "$LEX_SAVE" || paths_overlap "$_sib_phys" "$PHYS_SAVE"; then
    return 1
  fi
  if is_empty_dir "$_sib"; then
    rmdir -- "$_sib"
    return $?
  fi
  if [ "$_kind" = "previous" ]; then
    # Refuse partial deletion if a locked subdirectory would tear identity files before failing.
    if [ -n "$(find "$_sib" -type d ! -perm -u+w -print 2>/dev/null | sed -n '1p')" ]; then
      return 1
    fi
  fi
  rm -rf --one-file-system -- "$_sib"
}

is_recoverable_empty_backup() {
  _dir="$1"
  is_direct_managed_sibling "$_dir" previous || return 1
  is_empty_dir "$_dir" || return 1
  is_owned_by_me "$_dir" || return 1
  [ -f "$TXN_FILE" ] && [ ! -L "$TXN_FILE" ] && is_owned_by_me "$TXN_FILE" || return 1
  _txn_target="$(read_txn_field "$TXN_FILE" "target" 2>/dev/null || true)"
  _txn_backup="$(read_txn_field "$TXN_FILE" "backup" 2>/dev/null || true)"
  _txn_prev_kind="$(read_txn_field "$TXN_FILE" "previous_kind" 2>/dev/null || true)"
  [ "$_txn_target" = "$LEX_TARGET" ] || return 1
  [ "$_txn_backup" = "$_dir" ] || return 1
  [ "$_txn_prev_kind" = "empty" ] || return 1
  return 0
}

# A staging directory created by this installer holds only its ownership marker and the
# staged tree, all owned by the invoking user. With a journal nonce the marker must match
# it; without one, only a marker-only staging directory (no tree) is accepted. Empty
# directories are never accepted as owned v2 staging.
is_owned_staging() {
  _dir="$1"
  _want="$2"
  is_direct_managed_sibling "$_dir" staging || return 1
  [ -d "$_dir" ] && [ ! -L "$_dir" ] || return 1
  is_owned_by_me "$_dir" || return 1
  _marker="$_dir/$MARKER_NAME"
  [ -f "$_marker" ] && [ ! -L "$_marker" ] && is_owned_by_me "$_marker" || return 1
  for _entry in "$_dir"/* "$_dir"/.[!.]* "$_dir"/..?*; do
    [ -e "$_entry" ] || [ -L "$_entry" ] || continue
    case "$_entry" in
      "$_marker") ;;
      "$_dir/tree") [ -d "$_entry" ] && [ ! -L "$_entry" ] && is_owned_by_me "$_entry" || return 1 ;;
      *) return 1 ;;
    esac
  done
  _found="$(read_txn_field "$_marker" "nonce" 2>/dev/null || true)"
  _owner="$(read_txn_field "$_marker" "target" 2>/dev/null || true)"
  [ "$_owner" = "$LEX_TARGET" ] || return 1
  case "$_found" in
    ''|*[!0-9a-f]*) return 1 ;;
  esac
  if [ -n "$_want" ]; then
    [ "$_found" = "$_want" ]
  else
    [ ! -e "$_dir/tree" ] && [ ! -L "$_dir/tree" ]
  fi
}

# Earlier (DECK-R2) installers left a complete verified staging tree (never used to bypass v2 checks).
is_legacy_staging_tree() {
  is_direct_managed_sibling "$1" staging-legacy || return 1
  is_owned_by_me "$1" || return 1
  verify_package_tree "$1" "interrupted staging" installed 2>/dev/null
}

write_txn() {
  PHASE="$1"
  _tmp="$TXN_FILE.tmp.$$"
  if [ -e "$_tmp" ] || [ -L "$_tmp" ]; then
    fail "$EXIT_RECOVERY" 'unexpected file in the way of the installation journal: %s' "$_tmp"
  fi
  printf 'version=2\ntarget=%s\nstaging=%s\nbackup=%s\nprevious_kind=%s\nnonce=%s\nphase=%s\n' \
    "$LEX_TARGET" "$STAGING_DIR" "$BACKUP_DIR" "$PREVIOUS_KIND" "$NONCE" "$PHASE" > "$_tmp"
  sync_paths "$_tmp"
  mv -f -- "$_tmp" "$TXN_FILE"
  sync_paths "$TARGET_PARENT"
}

rollback_to_backup() {
  _reason="$1"
  printf 'Error: %s; rolling back.\n' "$_reason" >&2
  if [ "$SWAPPED" -eq 1 ] && [ -d "$LEX_TARGET" ] && [ ! -L "$LEX_TARGET" ]; then
    if [ -n "$STAGING_DIR" ] && [ -d "$STAGING_DIR" ] && [ ! -e "$STAGED_TREE" ] && mv -- "$LEX_TARGET" "$STAGED_TREE" 2>/dev/null; then
      SWAPPED=0
    fi
  fi
  if [ -d "$BACKUP_DIR" ] && [ ! -L "$BACKUP_DIR" ] && [ ! -e "$LEX_TARGET" ] && [ ! -L "$LEX_TARGET" ]; then
    if mv -- "$BACKUP_DIR" "$LEX_TARGET"; then
      sync_paths "$TARGET_PARENT"
    else
      printf 'CRITICAL: rollback failed; previous installation remains preserved at: %s\n' "$BACKUP_DIR" >&2
    fi
  fi
}

cleanup_on_exit() {
  _rc=$?
  set +e
  trap - EXIT HUP INT TERM
  if [ "$_rc" -ne 0 ] && [ -n "$STAGING_DIR" ] && [ "$PHASE" != "committed" ]; then
    # Interrupted or failed before the commit: put the previous installation back.
    if [ "$SWAPPED" -eq 1 ] || { [ -n "$BACKUP_DIR" ] && [ -d "$BACKUP_DIR" ] && [ ! -e "$LEX_TARGET" ]; }; then
      rollback_to_backup "installation did not complete"
    fi
  fi
  if [ -n "$STAGING_DIR" ] && [ -d "$STAGING_DIR" ] && [ ! -L "$STAGING_DIR" ]; then
    if [ "$SWAPPED" -eq 0 ] || [ "$PHASE" = "committed" ]; then
      safe_remove_managed_sibling "$STAGING_DIR" staging 2>/dev/null
    fi
  fi
  if [ -f "$TXN_FILE" ] && [ ! -L "$TXN_FILE" ] && [ -n "$STAGING_DIR" ]; then
    _left=0
    if [ -e "$STAGING_DIR" ] || [ -L "$STAGING_DIR" ]; then
      _left=1
    fi
    if [ -n "$BACKUP_DIR" ] && { [ -e "$BACKUP_DIR" ] || [ -L "$BACKUP_DIR" ]; }; then
      _left=1
    fi
    if [ "$SWAPPED" -eq 1 ] && [ "$PHASE" != "committed" ]; then
      _left=1
    fi
    if [ "$_left" -eq 0 ]; then
      rm -f -- "$TXN_FILE" 2>/dev/null
    fi
  fi
  if [ "$LOCK_HELD" -eq 1 ]; then
    rm -f -- "$LOCK_DIR/pid" "$LOCK_DIR"/pid.* 2>/dev/null
    rmdir -- "$LOCK_DIR" 2>/dev/null
  fi
  exit "$_rc"
}
trap cleanup_on_exit EXIT
trap 'exit 129' HUP
trap 'exit 130' INT
trap 'exit 143' TERM

acquire_lock

# Journal format 2 (this installer): finish or undo the interrupted transaction it describes.
recover_journal_v2() {
  is_owned_by_me "$TXN_FILE" || fail "$EXIT_RECOVERY" 'installation journal %s is not owned by the invoking user; nothing was changed.' "$TXN_FILE"
  _t_staging="$(read_txn_field "$TXN_FILE" staging 2>/dev/null || true)"
  _t_backup="$(read_txn_field "$TXN_FILE" backup 2>/dev/null || true)"
  _t_kind="$(read_txn_field "$TXN_FILE" previous_kind 2>/dev/null || true)"
  _t_nonce="$(read_txn_field "$TXN_FILE" nonce 2>/dev/null || true)"
  _t_phase="$(read_txn_field "$TXN_FILE" phase 2>/dev/null || true)"
  is_direct_managed_sibling "$_t_staging" staging \
    || fail "$EXIT_RECOVERY" 'installation journal %s names an unexpected staging path; nothing was changed. See STEAM_DECK.md for exit-5 recovery guidance.' "$TXN_FILE"
  is_direct_managed_sibling "$_t_backup" previous \
    || fail "$EXIT_RECOVERY" 'installation journal %s names an unexpected backup path; nothing was changed. See STEAM_DECK.md for exit-5 recovery guidance.' "$TXN_FILE"
  case "$_t_kind:$_t_phase" in
    none:staging|none:swapping|none:committed|empty:staging|empty:swapping|empty:committed|install:staging|install:swapping|install:committed) ;;
    *) fail "$EXIT_RECOVERY" 'installation journal %s is malformed; nothing was changed. See STEAM_DECK.md for exit-5 recovery guidance.' "$TXN_FILE" ;;
  esac
  case "$_t_nonce" in
    ''|*[!0-9a-f]*) fail "$EXIT_RECOVERY" 'installation journal %s is malformed; nothing was changed. See STEAM_DECK.md for exit-5 recovery guidance.' "$TXN_FILE" ;;
  esac

  # Validate the journal-named backup and staging paths directly (regardless of glob enumeration).
  if [ -L "$_t_backup" ] || { [ -e "$_t_backup" ] && [ ! -d "$_t_backup" ]; }; then
    fail "$EXIT_RECOVERY" 'unexpected file at backup path %s; nothing was changed.' "$_t_backup"
  fi
  if [ -e "$_t_backup" ]; then
    is_owned_by_me "$_t_backup" || fail "$EXIT_RECOVERY" 'backup directory %s is not owned by the invoking user; nothing was changed.' "$_t_backup"
    is_enumerated_sibling "$_t_backup" previous || fail "$EXIT_RECOVERY" 'backup path %s is not a direct sibling of the installation; nothing was changed.' "$_t_backup"
  fi
  if [ -L "$_t_staging" ] || { [ -e "$_t_staging" ] && [ ! -d "$_t_staging" ]; }; then
    fail "$EXIT_RECOVERY" 'unexpected file at staging path %s; nothing was changed.' "$_t_staging"
  fi
  if [ -e "$_t_staging" ]; then
    is_owned_by_me "$_t_staging" || fail "$EXIT_RECOVERY" 'staging directory %s is not owned by the invoking user; nothing was changed.' "$_t_staging"
    is_enumerated_sibling "$_t_staging" staging || fail "$EXIT_RECOVERY" 'staging path %s is not a direct sibling of the installation; nothing was changed.' "$_t_staging"
    is_owned_staging "$_t_staging" "$_t_nonce" \
      || fail "$EXIT_RECOVERY" 'staging directory %s does not match the installation journal; nothing was changed.' "$_t_staging"
  fi

  # Every sibling artifact must be the one the journal names, or a verified leftover.
  for _cand in "$TARGET_PARENT/.${TARGET_BASE}.previous."*; do
    [ -e "$_cand" ] || [ -L "$_cand" ] || continue
    if [ "$_cand" != "$_t_backup" ]; then
      fail "$EXIT_RECOVERY" 'unexpected backup %s does not belong to the interrupted installation; nothing was changed.' "$_cand"
    fi
  done
  for _cand in "$TARGET_PARENT/.${TARGET_BASE}.staging."*; do
    [ -e "$_cand" ] || [ -L "$_cand" ] || continue
    if [ -L "$_cand" ] || [ ! -d "$_cand" ] || ! is_owned_by_me "$_cand"; then
      fail "$EXIT_RECOVERY" 'unexpected or foreign staging entry %s; nothing was changed.' "$_cand"
    fi
    if [ "$_cand" = "$_t_staging" ]; then
      is_owned_staging "$_cand" "$_t_nonce" \
        || fail "$EXIT_RECOVERY" 'staging directory %s does not match the installation journal; nothing was changed.' "$_cand"
    elif ! is_owned_staging "$_cand" "" && ! is_legacy_staging_tree "$_cand"; then
      fail "$EXIT_RECOVERY" 'unexpected staging directory %s; nothing was changed.' "$_cand"
    fi
  done

  if [ "$_t_phase" = "committed" ]; then
    # The new installation was complete and registered; verify and finish removing the old one.
    if ! is_valid_existing_install "$LEX_TARGET" || ! verify_package_tree "$LEX_TARGET" "recovered installation" installed; then
      fail "$EXIT_RECOVERY" 'the installation at %s does not verify after an interrupted upgrade; the journal and backup were kept.' "$LEX_TARGET"
    fi
    if [ -e "$_t_backup" ]; then
      if [ "$_t_kind" = "install" ] && is_valid_existing_install "$_t_backup"; then
        printf 'Finishing an interrupted upgrade at %s...\n' "$LEX_TARGET"
        safe_remove_managed_sibling "$_t_backup" previous || fail "$EXIT_RECOVERY" 'could not remove the previous installation %s.' "$_t_backup"
      elif [ "$_t_kind" = "empty" ] && is_empty_dir "$_t_backup"; then
        printf 'Finishing an interrupted upgrade at %s...\n' "$LEX_TARGET"
        rmdir -- "$_t_backup" || fail "$EXIT_RECOVERY" 'could not remove the empty backup directory %s.' "$_t_backup"
      else
        fail "$EXIT_RECOVERY" 'committed backup at %s is not a recognizable Steeped in Trouble installation; nothing was changed.' "$_t_backup"
      fi
    else
      printf 'Finishing an interrupted upgrade at %s...\n' "$LEX_TARGET"
    fi
  elif [ -e "$_t_backup" ]; then
    if [ ! -e "$LEX_TARGET" ] && [ ! -L "$LEX_TARGET" ]; then
      # Interrupted between moving the old installation aside and promoting the new one.
      if { [ "$_t_kind" = "install" ] && is_valid_existing_install "$_t_backup"; } \
        || { [ "$_t_kind" = "empty" ] && is_empty_dir "$_t_backup"; }; then
        printf 'Restoring the previous installation from an interrupted upgrade (%s)...\n' "$_t_backup"
        mv -- "$_t_backup" "$LEX_TARGET"
        sync_paths "$TARGET_PARENT"
      else
        fail "$EXIT_RECOVERY" 'interrupted upgrade backup at %s is not a recognizable installation; nothing was changed.' "$_t_backup"
      fi
    elif is_valid_existing_install "$LEX_TARGET" && verify_package_tree "$LEX_TARGET" "promoted installation" installed; then
      # Interrupted after promotion but before the commit: put the previous installation back.
      if [ -e "$_t_staging/tree" ] || [ -L "$_t_staging/tree" ]; then
        fail "$EXIT_RECOVERY" 'interrupted upgrade left both a staged tree and an installation; nothing was changed.'
      fi
      if { [ "$_t_kind" = "install" ] && is_valid_existing_install "$_t_backup"; } \
        || { [ "$_t_kind" = "empty" ] && is_empty_dir "$_t_backup"; }; then
        printf 'Undoing an interrupted upgrade at %s...\n' "$LEX_TARGET"
        if [ ! -d "$_t_staging" ]; then
          mkdir -m 0700 -- "$_t_staging"
          printf 'nonce=%s\ntarget=%s\n' "$_t_nonce" "$LEX_TARGET" > "$_t_staging/$MARKER_NAME"
          sync_paths "$_t_staging/$MARKER_NAME"
        fi
        mv -- "$LEX_TARGET" "$_t_staging/tree"
        mv -- "$_t_backup" "$LEX_TARGET"
        sync_paths "$TARGET_PARENT"
      else
        fail "$EXIT_RECOVERY" 'interrupted upgrade backup at %s is not a recognizable installation; nothing was changed.' "$_t_backup"
      fi
    else
      fail "$EXIT_RECOVERY" 'both an unverified installation (%s) and a backup (%s) exist; nothing was changed. See STEAM_DECK.md for exit-5 recovery guidance.' "$LEX_TARGET" "$_t_backup"
    fi
  elif [ "$_t_kind" = "none" ] && [ "$_t_phase" = "swapping" ] && [ -e "$LEX_TARGET" ] \
    && [ -d "$_t_staging" ] && [ ! -e "$_t_staging/tree" ]; then
    # A first installation was promoted but not committed: undo it.
    if ! is_valid_existing_install "$LEX_TARGET" || ! verify_package_tree "$LEX_TARGET" "promoted installation" installed; then
      fail "$EXIT_RECOVERY" 'an interrupted first installation at %s does not verify; nothing was changed.' "$LEX_TARGET"
    fi
    printf 'Undoing an interrupted first installation at %s...\n' "$LEX_TARGET"
    mv -- "$LEX_TARGET" "$_t_staging/tree"
  fi

  if [ -e "$_t_staging" ]; then
    safe_remove_managed_sibling "$_t_staging" staging || fail "$EXIT_RECOVERY" 'could not remove interrupted staging %s.' "$_t_staging"
  fi
  for _cand in "$TARGET_PARENT/.${TARGET_BASE}.staging."*; do
    [ -e "$_cand" ] || [ -L "$_cand" ] || continue
    safe_remove_managed_sibling "$_cand" staging-legacy || fail "$EXIT_RECOVERY" 'could not remove interrupted staging %s.' "$_cand"
  done
  rm -f -- "$TXN_FILE"
  sync_paths "$TARGET_PARENT"
}

# Deterministic recovery from any prior interrupted upgrade or install (e.g. SIGKILL mid-swap).
recover_interrupted_upgrade() {
  if [ -L "$TXN_FILE" ] || { [ -e "$TXN_FILE" ] && [ ! -f "$TXN_FILE" ]; }; then
    fail "$EXIT_RECOVERY" 'refusing unsafe or symlinked transaction file: %s' "$TXN_FILE"
  fi
  if [ -f "$TXN_FILE" ] && ! is_owned_by_me "$TXN_FILE"; then
    fail "$EXIT_RECOVERY" 'refusing transaction file not owned by invoking user: %s' "$TXN_FILE"
  fi
  # A journal replacement interrupted before its rename leaves only a temporary file.
  for _tmp in "$TXN_FILE".tmp.*; do
    [ -e "$_tmp" ] || [ -L "$_tmp" ] || continue
    if [ -f "$_tmp" ] && [ ! -L "$_tmp" ] && is_owned_by_me "$_tmp"; then
      rm -f -- "$_tmp"
    else
      fail "$EXIT_RECOVERY" 'unexpected or foreign entry at %s' "$_tmp"
    fi
  done
  if [ -f "$TXN_FILE" ]; then
    _txn_target_check="$(read_txn_field "$TXN_FILE" "target" 2>/dev/null || true)"
    if [ "$_txn_target_check" != "$LEX_TARGET" ]; then
      fail "$EXIT_RECOVERY" 'transaction file %s is malformed or targets a different installation; refusing automatic recovery.' "$TXN_FILE"
    fi
    if [ "$(read_txn_field "$TXN_FILE" version 2>/dev/null || true)" = "2" ]; then
      recover_journal_v2
      return 0
    fi
  fi

  # No journal, or a DECK-R2 (version 1) journal: the pilot's recovery rules (with uid/direct-child checks).
  _backup_count=0
  _only_backup=""
  for _cand in "$TARGET_PARENT/.${TARGET_BASE}.previous."*; do
    [ -e "$_cand" ] || [ -L "$_cand" ] || continue
    if [ -L "$_cand" ] || [ ! -d "$_cand" ] || ! is_owned_by_me "$_cand" || ! is_direct_managed_sibling "$_cand" previous; then
      fail "$EXIT_RECOVERY" 'unexpected or foreign backup artifact found: %s' "$_cand"
    fi
    _backup_count=$((_backup_count + 1))
    _only_backup="$_cand"
  done

  if [ "$_backup_count" -gt 1 ]; then
    fail "$EXIT_RECOVERY" 'multiple prior backup directories found in %s; refusing to guess. Inspect and resolve manually.' "$TARGET_PARENT"
  fi

  # Validate any leftover staging directories before deleting them so unrelated files are never removed.
  for _old_stage in "$TARGET_PARENT/.${TARGET_BASE}.staging."*; do
    [ -e "$_old_stage" ] || [ -L "$_old_stage" ] || continue
    if [ -L "$_old_stage" ] || [ ! -d "$_old_stage" ] || ! is_owned_by_me "$_old_stage" || ! is_direct_managed_sibling "$_old_stage" staging-legacy; then
      fail "$EXIT_RECOVERY" 'unexpected symlink, foreign or unsafe staging path: %s' "$_old_stage"
    fi
    if ! is_empty_dir "$_old_stage" && ! is_owned_staging "$_old_stage" "" && ! is_legacy_staging_tree "$_old_stage"; then
      fail "$EXIT_RECOVERY" 'unexpected or unsafe staging directory found at %s; refusing automatic removal.' "$_old_stage"
    fi
  done

  if [ "$_backup_count" -eq 1 ]; then
    if [ ! -e "$LEX_TARGET" ] && [ ! -L "$LEX_TARGET" ]; then
      # Interrupted between moving target->backup and moving staging->target: restore backup deterministically.
      if is_valid_existing_install "$_only_backup"; then
        printf 'Recovering interrupted prior upgrade from %s...\n' "$_only_backup"
        mv -- "$_only_backup" "$LEX_TARGET"
      elif is_recoverable_empty_backup "$_only_backup"; then
        printf 'Recovering interrupted prior installation over empty target from %s...\n' "$_only_backup"
        mv -- "$_only_backup" "$LEX_TARGET"
      else
        fail "$EXIT_RECOVERY" 'interrupted upgrade backup at %s is neither a valid Steeped in Trouble installation nor a verified empty-directory backup; refusing automatic recovery.' "$_only_backup"
      fi
    elif is_valid_existing_install "$LEX_TARGET" && verify_package_tree "$LEX_TARGET" "recovered installation" installed; then
      # Interrupted after promotion before backup cleanup: verify target is intact before discarding old backup.
      if is_valid_existing_install "$_only_backup" && verify_package_tree "$_only_backup" "previous installation" installed; then
        safe_remove_managed_sibling "$_only_backup" previous || fail "$EXIT_RECOVERY" 'could not remove %s' "$_only_backup"
      elif is_recoverable_empty_backup "$_only_backup"; then
        rmdir -- "$_only_backup"
      else
        fail "$EXIT_RECOVERY" 'orphaned backup %s is neither a valid Steeped in Trouble installation nor a verified empty-directory backup; refusing to delete it.' "$_only_backup"
      fi
    else
      fail "$EXIT_RECOVERY" 'both an incomplete target (%s) and a backup (%s) exist; refusing to overwrite automatically.' "$LEX_TARGET" "$_only_backup"
    fi
  fi

  # Now remove verified leftover staging directories and clear the recovered transaction marker.
  for _old_stage in "$TARGET_PARENT/.${TARGET_BASE}.staging."*; do
    [ -e "$_old_stage" ] || [ -L "$_old_stage" ] || continue
    if is_empty_dir "$_old_stage"; then
      rmdir -- "$_old_stage" || fail "$EXIT_RECOVERY" 'could not remove empty staging directory %s' "$_old_stage"
    else
      safe_remove_managed_sibling "$_old_stage" staging-legacy || fail "$EXIT_RECOVERY" 'could not remove %s' "$_old_stage"
    fi
  done

  if [ -f "$TXN_FILE" ] && [ ! -L "$TXN_FILE" ]; then
    rm -f -- "$TXN_FILE"
  fi
}

recover_interrupted_upgrade

# Re-check target after recovery and guard against overwriting unrelated or partial directories.
IS_UPGRADE=0
OLD_VERSION=""
PREVIOUS_KIND="none"
if [ -L "$LEX_TARGET" ]; then
  fail "$EXIT_REFUSED" 'destination is a symbolic link: %s' "$LEX_TARGET"
fi
if [ -e "$LEX_TARGET" ]; then
  if [ ! -d "$LEX_TARGET" ]; then
    fail "$EXIT_REFUSED" 'destination exists and is not a directory: %s' "$LEX_TARGET"
  fi
  if ! is_owned_by_me "$LEX_TARGET"; then
    fail "$EXIT_REFUSED" 'destination directory is not owned by the invoking user: %s' "$LEX_TARGET"
  fi
  if [ -n "$(ls -A "$LEX_TARGET" 2>/dev/null)" ]; then
    if is_valid_existing_install "$LEX_TARGET" && verify_package_tree "$LEX_TARGET" "existing installation" installed; then
      IS_UPGRADE=1
      PREVIOUS_KIND="install"
      OLD_VERSION="$(manifest_version "$LEX_TARGET")"
    else
      printf 'Error: destination directory is not empty and does not look like an unmodified Steeped in Trouble installation: %s\n' "$LEX_TARGET" >&2
      printf 'Nothing was changed. To keep your existing Steam shortcut path, move %s aside (for example: mv -- "%s" "%s.aside") to preserve any custom files, then run ./install.sh again — or choose an empty folder with --dir.\n' "$LEX_TARGET" "$LEX_TARGET" "$LEX_TARGET" >&2
      exit "$EXIT_REFUSED"
    fi
  else
    PREVIOUS_KIND="empty"
  fi
fi

if [ "$IS_UPGRADE" -eq 1 ] && [ -n "$OLD_VERSION" ] && version_lt "$NEW_VERSION" "$OLD_VERSION" && [ "$ALLOW_DOWNGRADE" -eq 0 ]; then
  printf 'Error: %s holds version %s, which is newer than this package (%s).\n' "$LEX_TARGET" "$OLD_VERSION" "$NEW_VERSION" >&2
  printf 'Nothing was changed. Re-run with --allow-downgrade to replace it anyway; export your saves first.\n' >&2
  exit "$EXIT_REFUSED"
fi

# Refuse upgrading while this Steeped in Trouble binary is actively running (literal fixed-string match).
if [ "$IS_UPGRADE" -eq 1 ]; then
  if is_binary_running "$LEX_TARGET/steeped-in-trouble-bin" "$PHYS_TARGET/steeped-in-trouble-bin"; then
    printf 'Error: Steeped in Trouble appears to be running from %s.\n' "$LEX_TARGET" >&2
    printf 'Close Steeped in Trouble first, then re-run ./install.sh to upgrade cleanly.\n' >&2
    exit "$EXIT_BUSY"
  fi
fi

# The previous installation stays in place until the commit, so the whole new package
# must fit beside it.
NEED_KB="$(du -sk -- "$SRC_DIR" 2>/dev/null | awk 'NR == 1 { print $1 }')"
AVAIL_KB="$(df -Pk -- "$TARGET_PARENT" 2>/dev/null | awk 'NR == 2 { print $4 }')"
case "$NEED_KB:$AVAIL_KB" in
  *[!0-9:]*|:*|*:) printf 'Warning: could not determine free space in %s; continuing.\n' "$TARGET_PARENT" >&2 ;;
  *)
    if [ "$AVAIL_KB" -lt $((NEED_KB + 16384)) ]; then
      printf 'Error: not enough free space in %s: about %s MiB is needed and %s MiB is available.\n' \
        "$TARGET_PARENT" $(((NEED_KB + 16384 + 1023) / 1024)) $((AVAIL_KB / 1024)) >&2
      printf 'Nothing was changed. Free some space and run ./install.sh again.\n' >&2
      exit "$EXIT_NO_SPACE"
    fi
    ;;
esac

# Create unique private (0700) staging directory on the same filesystem as target.
NONCE="$(od -An -N16 -tx1 /dev/urandom 2>/dev/null | tr -d ' \n')"
case "$NONCE" in
  ''|*[!0-9a-f]*) fail "$EXIT_FAILED" 'could not generate a transaction identifier.' ;;
esac
STAGING_DIR="$(mktemp -d "$TARGET_PARENT/.${TARGET_BASE}.staging.XXXXXXXX")" \
  || fail "$EXIT_FAILED" 'could not create a staging directory in %s.' "$TARGET_PARENT"
STAGE_TOKEN="${STAGING_DIR##*.}"
STAGED_TREE="$STAGING_DIR/tree"
BACKUP_DIR="$TARGET_PARENT/.${TARGET_BASE}.previous.${STAGE_TOKEN}"
if [ -e "$BACKUP_DIR" ] || [ -L "$BACKUP_DIR" ]; then
  fail "$EXIT_RECOVERY" 'backup path unexpectedly exists: %s' "$BACKUP_DIR"
fi
printf 'nonce=%s\ntarget=%s\n' "$NONCE" "$LEX_TARGET" > "$STAGING_DIR/$MARKER_NAME"
sync_paths "$STAGING_DIR/$MARKER_NAME"

# Record the transaction before staging so an interruption at any later point
# leaves verifiable recovery metadata on disk.
if [ -L "$TXN_FILE" ] || [ -e "$TXN_FILE" ]; then
  fail "$EXIT_RECOVERY" 'unexpected transaction file: %s' "$TXN_FILE"
fi
write_txn staging

# Copy payload into staging preserving permissions.
mkdir -- "$STAGED_TREE"
if ! cp -a -- "$SRC_DIR/." "$STAGED_TREE/"; then
  printf 'Error: could not copy the package into %s (is the disk full or read-only?).\n' "$TARGET_PARENT" >&2
  printf 'Nothing was changed.\n' >&2
  exit "$EXIT_FAILED"
fi

# Full cryptographic and structural verification of the staged tree BEFORE touching live target.
if ! verify_package_tree "$STAGED_TREE" "staged installation" package; then
  fail "$EXIT_FAILED" 'staged installation verification failed in %s; existing installation untouched.' "$STAGED_TREE"
fi
chmod 0755 "$STAGED_TREE"
sync_tree "$STAGED_TREE"

write_txn swapping

# Step 1: Move existing target (if present) aside to BACKUP_DIR.
if [ -d "$LEX_TARGET" ]; then
  if ! mv -- "$LEX_TARGET" "$BACKUP_DIR"; then
    fail "$EXIT_FAILED" 'could not move the existing installation aside; nothing was changed.'
  fi
fi

# Step 2: Promote validated staging tree into LEX_TARGET.
if ! mv -- "$STAGED_TREE" "$LEX_TARGET"; then
  rollback_to_backup "failed to move staged installation into $LEX_TARGET"
  exit "$EXIT_FAILED"
fi
SWAPPED=1
sync_paths "$TARGET_PARENT"

# Step 3: Post-promotion sanity check + user desktop entry & icon registration.
# Backup stays preserved until BOTH succeed!
if [ ! -x "$LEX_TARGET/steeped-in-trouble" ] || [ ! -x "$LEX_TARGET/steeped-in-trouble-bin" ] || [ ! -x "$LEX_TARGET/install-desktop-entry.sh" ]; then
  rollback_to_backup "promoted installation failed post-move executable check"
  exit "$EXIT_FAILED"
fi

if ! "$LEX_TARGET/install-desktop-entry.sh"; then
  rollback_to_backup "desktop entry registration failed"
  exit "$EXIT_FAILED"
fi

# Step 4: Commit, then discard the previous installation, staging and journal.
write_txn committed
CLEANUP_OK=1
if [ -d "$BACKUP_DIR" ] && [ ! -L "$BACKUP_DIR" ]; then
  if [ "$PREVIOUS_KIND" = "empty" ] && is_empty_dir "$BACKUP_DIR"; then
    rmdir -- "$BACKUP_DIR" || CLEANUP_OK=0
  else
    safe_remove_managed_sibling "$BACKUP_DIR" previous || CLEANUP_OK=0
  fi
fi
safe_remove_managed_sibling "$STAGING_DIR" staging || CLEANUP_OK=0
if [ "$CLEANUP_OK" -eq 1 ]; then
  rm -f -- "$TXN_FILE" || CLEANUP_OK=0
  sync_paths "$TARGET_PARENT"
fi
SWAPPED=0

printf '\n'
if [ "$IS_UPGRADE" -eq 1 ] && [ -n "$OLD_VERSION" ] && [ "$OLD_VERSION" = "$NEW_VERSION" ]; then
  printf 'Steeped in Trouble %s reinstalled successfully at: %s\n' "$NEW_VERSION" "$LEX_TARGET"
  printf 'Your saves (%s), Steam shortcut and controller layout are unchanged.\n' "$LEX_SAVE"
elif [ "$IS_UPGRADE" -eq 1 ]; then
  printf 'Steeped in Trouble upgraded from %s to %s at: %s\n' "${OLD_VERSION:-an earlier version}" "$NEW_VERSION" "$LEX_TARGET"
  printf 'Your saves (%s), Steam shortcut, controller layout, and Steam artwork are preserved.\n' "$LEX_SAVE"
else
  printf 'Steeped in Trouble %s installed successfully at: %s\n' "$NEW_VERSION" "$LEX_TARGET"
  printf 'User save data will be stored separately in: %s\n' "$LEX_SAVE"
  printf 'Ready-to-use Steam library artwork is in: %s/artwork\n' "$LEX_TARGET"
  printf '\nNext steps on Steam Deck:\n'
  printf '  1. Open Steam (Desktop Mode) -> Games -> Add a Non-Steam Game -> select Steeped in Trouble.\n'
  printf '     (Leave Compatibility / Proton unchecked — native Linux build.)\n'
  printf '  2. Optional: assign the artwork in %s/artwork (see artwork/README.txt).\n' "$LEX_TARGET"
  printf '  3. Return to Gaming Mode, set controller layout to "Gamepad with Joystick Trackpad", and play.\n'
fi
if [ "$CLEANUP_OK" -ne 1 ]; then
  printf 'Warning: the installation is complete, but temporary files remain beside it in %s.\n' "$TARGET_PARENT" >&2
  printf 'Run ./install.sh again to finish removing them.\n' >&2
  exit "$EXIT_CLEANUP"
fi
exit 0
