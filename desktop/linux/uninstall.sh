#!/usr/bin/env sh
# Steeped in Trouble — Symlink-safe, ownership-verified user-local uninstaller for Linux / Steam Deck.
#
# Safety guarantees:
#   - Validates application and desktop paths before changing them.
#   - Refuses symbolic links anywhere in the target path, parent chain, and desktop paths.
#   - Verifies installation ownership via resources/app/install-inventory.sha256 and
#     manifest/package identity before any destructive operation.
#   - Never runs recursive rm -rf on the application directory: removes ONLY verified
#     inventory-owned regular files whose SHA-256 still matches the inventory (using
#     kernel O_NOFOLLOW/dir_fd via python3 when available, or per-component non-symlink
#     checks in POSIX sh) and rmdir on empty managed directories. User-added files and
#     files whose contents no longer match the inventory are preserved and listed.
#   - Only removes desktop entry and icons if validation succeeds AND the desktop entry
#     is associated with the uninstalled installation.
#   - Always preserves saved gameplay data. There is no option to delete it; see
#     STEAM_DECK.md for removing it by hand.
#   - Never edits Steam; a non-Steam shortcut is removed from inside Steam.
#
# Exit status:
#   0  removed (or already absent)
#   1  failed part-way; remaining files are listed
#   2  refused: invalid option, unsafe or unrecognized path; nothing was changed
#   3  busy: the game, or an installation, is running
#   5  an interrupted installation needs install.sh to finish first; nothing was changed
# Adapted from Mini Drifters DECK-R3D (d127e2d). See LICENSE.mini-drifters.
set -eu

EXIT_FAILED=1
EXIT_REFUSED=2
EXIT_BUSY=3
EXIT_RECOVERY=5
MARKER_NAME=".steeped-in-trouble-staging"
INVOKING_UID="$(id -u)"
STALE_LOCK_SECONDS=60

usage() {
  cat <<EOF
Steeped in Trouble — Uninstaller

Usage:
  ./uninstall.sh [--dir <install-directory>] [--desktop-only] [--help]

Options:
  --dir <path>    Uninstall a specific Steeped in Trouble directory
                  (default: the directory containing this script)
  --desktop-only  Remove only the desktop entry and icons; keep application files
  --help, -h      Show this help message
EOF
}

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

is_empty_dir() {
  _d="$1"
  [ -d "$_d" ] && [ ! -L "$_d" ] && [ -z "$(ls -A "$_d" 2>/dev/null)" ]
}

is_owned_by_me() {
  _owner_uid="$(stat -c %u -- "$1" 2>/dev/null)" || return 1
  [ "$_owner_uid" = "$INVOKING_UID" ]
}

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
      printf 'Error: refusing world-writable non-sticky destination parent directory: %s\n' "$_pdir" >&2
      return 1 ;;
    *)
      printf 'Error: refusing shared group-writable destination parent directory not owned by you: %s\n' "$_pdir" >&2
      return 1 ;;
  esac
}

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

validate_install_dir() {
  _vdir="$1"
  _vinv="$_vdir/resources/app/install-inventory.sha256"
  if [ ! -d "$_vdir" ] || [ -L "$_vdir" ]; then
    printf 'Error: refusing to remove %s — target is not a real directory.\n' "$_vdir" >&2
    return 1
  fi
  for _req in "steeped-in-trouble" "steeped-in-trouble-bin" "resources/app/manifest.json" "resources/app/package.json" "resources/app/install-inventory.sha256"; do
    if [ ! -f "$_vdir/$_req" ] || [ -L "$_vdir/$_req" ]; then
      printf 'Error: refusing to remove %s — it does not contain a valid Steeped in Trouble installation ownership inventory (missing %s).\n' "$_vdir" "$_req" >&2
      printf 'Nothing was changed. If an earlier uninstall was interrupted or kept custom files, inspect %s, move it aside (for example: mv -- "%s" "%s.aside"), and then run ./install.sh to reinstall at the same Steam shortcut path.\n' "$_vdir" "$_vdir" "$_vdir" >&2
      return 1
    fi
  done
  if [ -L "$_vdir/resources" ] || [ -L "$_vdir/resources/app" ]; then
    printf 'Error: refusing to remove %s — internal resources path is a symbolic link.\n' "$_vdir" >&2
    return 1
  fi
  if ! grep -q '"name"[[:space:]]*:[[:space:]]*"steeped-in-trouble"' "$_vdir/resources/app/package.json" 2>/dev/null \
    || ! grep -q '"main"[[:space:]]*:[[:space:]]*"main.cjs"' "$_vdir/resources/app/package.json" 2>/dev/null \
    || ! grep -q '"edition"[[:space:]]*:[[:space:]]*"standalone-linux-x64"' "$_vdir/resources/app/manifest.json" 2>/dev/null; then
    printf 'Error: refusing to remove %s — installation metadata does not match Steeped in Trouble.\n' "$_vdir" >&2
    return 1
  fi
  if ! awk '
    BEGIN { bad = 0; count = 0; has_manifest = 0; has_bin = 0; has_launcher = 0; }
    {
      if ($0 !~ /^[0-9a-f]{64}  [^\/].*$/) { bad = 1; exit 1; }
      rel = substr($0, 67);
      if (index(rel, "\\") > 0 || rel == "resources/app/install-inventory.sha256") { bad = 1; exit 1; }
      if (rel ~ /(^|\/)\.\.?(\/|$)/ || rel ~ /\/\//) { bad = 1; exit 1; }
      if (seen[rel]++) { bad = 1; exit 1; }
      if (rel == "resources/app/manifest.json") has_manifest = 1;
      if (rel == "steeped-in-trouble-bin") has_bin = 1;
      if (rel == "steeped-in-trouble") has_launcher = 1;
      count++;
    }
    END {
      if (bad || count < 20 || !has_manifest || !has_bin || !has_launcher) exit 1;
    }
  ' "$_vinv"; then
    printf 'Error: refusing to remove %s — ownership inventory is malformed or unsafe.\n' "$_vdir" >&2
    return 1
  fi
  _expected_manifest_hash="$(awk 'substr($0, 67) == "resources/app/manifest.json" { print substr($0, 1, 64); exit }' "$_vinv")"
  _actual_manifest_hash="$(sha256sum "$_vdir/resources/app/manifest.json" | awk '{print $1}')"
  if [ -z "$_expected_manifest_hash" ] || [ "$_expected_manifest_hash" != "$_actual_manifest_hash" ]; then
    printf 'Error: refusing to remove %s — installed manifest.json does not match ownership inventory.\n' "$_vdir" >&2
    return 1
  fi
  # Pre-verify no existing inventory-owned file or managed parent directory was replaced by a symlink.
  if command -v python3 >/dev/null 2>&1; then
    if ! python3 -I - "$_vdir" <<'PY'
import errno, os, stat, sys

target = sys.argv[1]

def open_dir_chain_nofollow(abs_path):
    parts = [p for p in abs_path.split('/') if p]
    fd = os.open('/', os.O_RDONLY | os.O_DIRECTORY)
    try:
        for seg in parts:
            nxt = os.open(seg, os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW, dir_fd=fd)
            os.close(fd)
            fd = nxt
        return fd
    except Exception:
        os.close(fd)
        raise

def open_rel_parent_nofollow(root_fd, segments):
    fd = os.dup(root_fd)
    try:
        for seg in segments:
            nxt = os.open(seg, os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW, dir_fd=fd)
            os.close(fd)
            fd = nxt
        return fd
    except Exception:
        os.close(fd)
        raise

root_fd = open_dir_chain_nofollow(target)
try:
    inv_parent_fd = open_rel_parent_nofollow(root_fd, ['resources', 'app'])
    try:
        inv_fd = os.open('install-inventory.sha256', os.O_RDONLY | os.O_NOFOLLOW, dir_fd=inv_parent_fd)
        with os.fdopen(inv_fd, 'r', encoding='utf-8') as f:
            inv_lines = [line.rstrip('\n') for line in f if line.strip()]
    finally:
        os.close(inv_parent_fd)

    for line in inv_lines:
        rel = line[66:]
        parts = rel.split('/')
        parent_parts, leaf = parts[:-1], parts[-1]
        try:
            pfd = open_rel_parent_nofollow(root_fd, parent_parts)
        except OSError as exc:
            if exc.errno == errno.ENOENT:
                continue
            print(f'Error: refusing unsafe directory component for {rel}: {exc}', file=sys.stderr)
            sys.exit(1)
        try:
            try:
                lst = os.lstat(leaf, dir_fd=pfd)
            except FileNotFoundError:
                continue
            if stat.S_ISLNK(lst.st_mode) or not stat.S_ISREG(lst.st_mode):
                print(f'Error: refusing to delete non-regular or symlinked owned path: {rel}', file=sys.stderr)
                sys.exit(1)
        finally:
            os.close(pfd)
finally:
    os.close(root_fd)
PY
    then
      return 1
    fi
  else
    _vlist="$(mktemp)"
    sed 's/^[0-9a-f]\{64\}  //' "$_vinv" > "$_vlist"
    _vok=1
    while IFS= read -r _rel; do
      [ -n "$_rel" ] || continue
      _full="$_vdir/$_rel"
      if ! check_no_symlinks_in_path "$_full"; then
        _vok=0
        break
      fi
      if [ -e "$_full" ] && [ ! -f "$_full" ]; then
        printf 'Error: refusing to delete non-regular owned path: %s\n' "$_rel" >&2
        _vok=0
        break
      fi
    done < "$_vlist"
    rm -f "$_vlist"
    [ "$_vok" -eq 1 ] || return 1
  fi
  return 0
}

remove_verified_install_dir() {
  _rdir="$1"
  _rinv="$_rdir/resources/app/install-inventory.sha256"
  if command -v python3 >/dev/null 2>&1; then
    python3 -I - "$_rdir" <<'PY'
import errno, hashlib, os, stat, sys

target = sys.argv[1]

def open_dir_chain_nofollow(abs_path):
    parts = [p for p in abs_path.split('/') if p]
    fd = os.open('/', os.O_RDONLY | os.O_DIRECTORY)
    try:
        for seg in parts:
            nxt = os.open(seg, os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW, dir_fd=fd)
            os.close(fd)
            fd = nxt
        return fd
    except Exception:
        os.close(fd)
        raise

def open_rel_parent_nofollow(root_fd, segments):
    fd = os.dup(root_fd)
    try:
        for seg in segments:
            nxt = os.open(seg, os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW, dir_fd=fd)
            os.close(fd)
            fd = nxt
        return fd
    except Exception:
        os.close(fd)
        raise

root_fd = open_dir_chain_nofollow(target)
try:
    inv_parent_fd = open_rel_parent_nofollow(root_fd, ['resources', 'app'])
    try:
        inv_fd = os.open('install-inventory.sha256', os.O_RDONLY | os.O_NOFOLLOW, dir_fd=inv_parent_fd)
        try:
            st = os.fstat(inv_fd)
            if not stat.S_ISREG(st.st_mode):
                raise RuntimeError('inventory is not a regular file')
            with os.fdopen(inv_fd, 'r', encoding='utf-8') as f:
                inv_lines = [line.rstrip('\n') for line in f if line.strip()]
        except Exception:
            try:
                os.close(inv_fd)
            except OSError:
                pass
            raise
    finally:
        os.close(inv_parent_fd)

    owned_files = []
    deferred_identity = []
    identity_set = {
        'resources/app/manifest.json',
        'resources/app/package.json',
        'steeped-in-trouble-bin',
        'steeped-in-trouble',
    }
    managed_dirs = set()
    for line in inv_lines:
        digest, rel = line[:64], line[66:]
        parts = rel.split('/')
        if not parts or any(p in ('', '.', '..') or '\\' in p for p in parts):
            raise RuntimeError(f'unsafe inventory path: {rel}')
        if rel in identity_set:
            deferred_identity.append((parts, digest))
        else:
            owned_files.append((parts, digest))
        for depth in range(1, len(parts)):
            managed_dirs.add(tuple(parts[:depth]))
    # Unlink identity files and the inventory last so an interrupted uninstall stays re-runnable.
    owned_files.extend(deferred_identity)
    owned_files.append((['resources', 'app', 'install-inventory.sha256'], None))
    managed_dirs.add(('resources',))
    managed_dirs.add(('resources', 'app'))

    def matches(pfd, leaf, digest):
        # Only a file whose bytes are still the packaged bytes belongs to the installation.
        fd = os.open(leaf, os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK, dir_fd=pfd)
        try:
            if not stat.S_ISREG(os.fstat(fd).st_mode):
                return False
            hasher = hashlib.sha256()
            while chunk := os.read(fd, 1 << 20):
                hasher.update(chunk)
            return hasher.hexdigest() == digest
        finally:
            os.close(fd)

    preserved = []
    for parts, digest in owned_files:
        parent_parts, leaf = parts[:-1], parts[-1]
        try:
            pfd = open_rel_parent_nofollow(root_fd, parent_parts)
        except OSError as exc:
            if exc.errno == errno.ENOENT:
                continue
            raise RuntimeError(f'refusing unsafe directory component for {"/".join(parts)}: {exc}')
        try:
            try:
                lst = os.lstat(leaf, dir_fd=pfd)
            except FileNotFoundError:
                continue
            if stat.S_ISLNK(lst.st_mode) or not stat.S_ISREG(lst.st_mode):
                raise RuntimeError(f'refusing to delete non-regular or symlinked path: {"/".join(parts)}')
            if digest is not None and not matches(pfd, leaf, digest):
                preserved.append('/'.join(parts))
                continue
            os.unlink(leaf, dir_fd=pfd)
        finally:
            os.close(pfd)
    if preserved:
        print(f'Kept {len(preserved)} file(s) whose contents differ from the installed package: {", ".join(preserved[:8])}')

    for dparts in sorted(managed_dirs, key=len, reverse=True):
        parent_parts, leaf = dparts[:-1], dparts[-1]
        try:
            pfd = open_rel_parent_nofollow(root_fd, parent_parts)
        except OSError:
            continue
        try:
            try:
                os.rmdir(leaf, dir_fd=pfd)
            except OSError as exc:
                if exc.errno not in (errno.ENOENT, errno.ENOTEMPTY, errno.EEXIST):
                    raise
        finally:
            os.close(pfd)
finally:
    os.close(root_fd)

parent_path = os.path.dirname(target)
base_name = os.path.basename(target)
parent_fd = open_dir_chain_nofollow(parent_path)
try:
    try:
        os.rmdir(base_name, dir_fd=parent_fd)
        print(f'Removed application directory: {target}')
    except OSError as exc:
        if exc.errno in (errno.ENOTEMPTY, errno.EEXIST):
            leftovers = sorted(os.listdir(target))
            print(f'Removed Steeped in Trouble application files from {target}, but preserved unowned user file(s): {", ".join(leftovers[:8])}')
            print(f'To reinstall at this same Steam shortcut path later, move "{target}" aside first so your kept files stay safe.')
        else:
            raise
finally:
    os.close(parent_fd)
PY
  else
    _inv_list="$(mktemp)"
    _hash_list="$(mktemp)"
    awk '
      {
        rel = substr($0, 67);
        if (rel == "resources/app/manifest.json" || rel == "resources/app/package.json" || rel == "steeped-in-trouble-bin" || rel == "steeped-in-trouble") {
          tail[++n] = $0;
        } else {
          print $0;
        }
      }
      END { for (i = 1; i <= n; i++) print tail[i]; }
    ' "$_rinv" > "$_hash_list"
    {
      sed 's/^[0-9a-f]\{64\}  //' "$_rinv"
      printf '%s\n' "resources/app/install-inventory.sha256"
    } > "$_inv_list"
    while IFS= read -r _line; do
      [ -n "$_line" ] || continue
      _digest="$(printf '%s' "$_line" | cut -c1-64)"
      _rel="$(printf '%s' "$_line" | cut -c67-)"
      _full="$_rdir/$_rel"
      check_no_symlinks_in_path "$_full" || return 1
      if [ -f "$_full" ] && [ ! -L "$_full" ]; then
        if [ "$(sha256sum -- "$_full" | cut -c1-64)" = "$_digest" ]; then
          rm -f -- "$_full"
        else
          printf 'Kept %s because its contents differ from the installed package.\n' "$_rel"
        fi
      fi
    done < "$_hash_list"
    if [ -f "$_rinv" ] && [ ! -L "$_rinv" ]; then
      rm -f -- "$_rinv"
    fi
    rm -f "$_hash_list"
    _dir_list="$(mktemp)"
    awk -F/ '{ p=""; for (i=1; i<NF; i++) { p = (p=="" ? $i : p "/" $i); print i "\t" p } }' "$_inv_list" \
      | sort -rn -k1,1 | awk -F'\t' '!seen[$2]++ { print $2 }' > "$_dir_list"
    while IFS= read -r _drel; do
      [ -n "$_drel" ] || continue
      _dfull="$_rdir/$_drel"
      if [ -d "$_dfull" ] && [ ! -L "$_dfull" ]; then
        rmdir -- "$_dfull" 2>/dev/null || true
      fi
    done < "$_dir_list"
    rm -f "$_inv_list" "$_dir_list"
    if rmdir -- "$_rdir" 2>/dev/null; then
      printf 'Removed application directory: %s\n' "$_rdir"
    else
      printf 'Removed Steeped in Trouble application files from %s, but preserved unowned user files inside it.\n' "$_rdir"
      printf 'To reinstall at this same Steam shortcut path later, move "%s" aside first so your kept files stay safe.\n' "$_rdir"
    fi
  fi
}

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

remove_verified_staging_dir() {
  _sdir="$1"
  is_direct_managed_sibling "$_sdir" staging-legacy || return 1
  [ -d "$_sdir" ] && [ ! -L "$_sdir" ] || return 1
  is_owned_by_me "$_sdir" || return 1
  is_enumerated_sibling "$_sdir" staging-legacy || return 1
  _sdir_phys="$(resolve_physical_for_overlap "$_sdir")"
  if paths_overlap "$_sdir" "$SAVE_DIR" || paths_overlap "$_sdir_phys" "$PHYS_SAVE"; then
    return 1
  fi
  if is_empty_dir "$_sdir"; then
    rmdir -- "$_sdir"
  else
    # Ownership was established by is_safe_managed_staging under the lock.
    rm -rf --one-file-system -- "$_sdir"
  fi
}

remove_committed_backup() {
  _bdir="$1"
  is_direct_managed_sibling "$_bdir" previous || return 1
  [ -d "$_bdir" ] && [ ! -L "$_bdir" ] || return 1
  is_owned_by_me "$_bdir" || return 1
  is_enumerated_sibling "$_bdir" previous || return 1
  _bdir_phys="$(resolve_physical_for_overlap "$_bdir")"
  if paths_overlap "$_bdir" "$SAVE_DIR" || paths_overlap "$_bdir_phys" "$PHYS_SAVE"; then
    return 1
  fi
  if is_empty_dir "$_bdir"; then
    rmdir -- "$_bdir"
  elif is_valid_existing_install "$_bdir"; then
    rm -rf --one-file-system -- "$_bdir"
  else
    return 1
  fi
}

SCRIPT_PATH="$0"
SCRIPT_ABS="$(make_abs_lexical_path "$SCRIPT_PATH")" || {
  printf 'Error: refusing ambiguous uninstaller path: %s\n' "$SCRIPT_PATH" >&2
  exit "$EXIT_REFUSED"
}
check_no_symlinks_in_path "$SCRIPT_ABS" || exit "$EXIT_REFUSED"
DEFAULT_TARGET_DIR="$(dirname -- "$SCRIPT_ABS")"
TARGET_RAW="$DEFAULT_TARGET_DIR"

DESKTOP_ONLY=0

while [ "$#" -gt 0 ]; do
  case "$1" in
    --dir)
      if [ "$#" -lt 2 ] || [ -z "$2" ]; then
        printf 'Error: --dir requires a non-empty directory path.\n' >&2
        exit "$EXIT_REFUSED"
      fi
      TARGET_RAW="$2"
      shift 2
      ;;
    --dir=*)
      TARGET_RAW="${1#--dir=}"
      if [ -z "$TARGET_RAW" ]; then
        printf 'Error: --dir requires a non-empty directory path.\n' >&2
        exit "$EXIT_REFUSED"
      fi
      shift
      ;;
    --desktop-only)
      DESKTOP_ONLY=1
      shift
      ;;
    --help|-h)
      usage
      exit 0
      ;;
    *)
      printf 'Unknown option: %s\n' "$1" >&2
      usage >&2
      exit "$EXIT_REFUSED"
      ;;
  esac
done

RAW_HOME="${HOME:-}"
if [ -z "$RAW_HOME" ]; then
  printf 'Error: HOME environment variable is not set.\n' >&2
  exit "$EXIT_REFUSED"
fi
LEX_HOME="$(make_abs_lexical_path "$RAW_HOME")" || {
  printf 'Error: invalid HOME path: %s\n' "$RAW_HOME" >&2
  exit "$EXIT_REFUSED"
}

RAW_XDG_DATA_HOME="${XDG_DATA_HOME:-$LEX_HOME/.local/share}"
RAW_XDG_CONFIG_HOME="${XDG_CONFIG_HOME:-$LEX_HOME/.config}"
LEX_DATA="$(make_abs_lexical_path "$RAW_XDG_DATA_HOME")" || {
  printf 'Error: invalid XDG_DATA_HOME path: %s\n' "$RAW_XDG_DATA_HOME" >&2
  exit "$EXIT_REFUSED"
}
LEX_CONFIG="$(make_abs_lexical_path "$RAW_XDG_CONFIG_HOME")" || {
  printf 'Error: invalid XDG_CONFIG_HOME path: %s\n' "$RAW_XDG_CONFIG_HOME" >&2
  exit "$EXIT_REFUSED"
}

DESKTOP_FILE="$LEX_DATA/applications/steeped-in-trouble.desktop"
ICON_256_FILE="$LEX_DATA/icons/hicolor/256x256/apps/steeped-in-trouble.png"
ICON_512_FILE="$LEX_DATA/icons/hicolor/512x512/apps/steeped-in-trouble.png"
SAVE_DIR="$LEX_CONFIG/steeped-in-trouble"

LEX_TARGET="$(make_abs_lexical_path "$TARGET_RAW")" || {
  printf 'Error: refusing unsafe or ambiguous target directory: %s\n' "$TARGET_RAW" >&2
  exit "$EXIT_REFUSED"
}

# --- PHASE 1: COMPLETE PATH VALIDATION, SIBLING LOCKING & TARGET INSPECTION BEFORE ANY MUTATION ---

PHYS_HOME="$(resolve_physical_for_overlap "$LEX_HOME")"
PHYS_TARGET="$(resolve_physical_for_overlap "$LEX_TARGET")"
PHYS_CONFIG="$(resolve_physical_for_overlap "$LEX_CONFIG")"
PHYS_SAVE="$(resolve_physical_for_overlap "$SAVE_DIR")"

TARGET_PARENT="$(dirname -- "$LEX_TARGET")"
TARGET_BASE="$(basename -- "$LEX_TARGET")"
LOCK_DIR="$TARGET_PARENT/.${TARGET_BASE}.lock"
TXN_FILE="$TARGET_PARENT/.${TARGET_BASE}.txn"
LOCK_HELD=0
TARGET_ABSENT=0
FOUND_BACKUP=""
BACKUP_KIND="none"
HAS_STAGING=0
TXN_NONCE=""
TXN_PHASE=""
TXN_BACKUP=""
TXN_STAGING=""
TXN_PREV_KIND=""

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

# Staging left by install.sh: owned by invoking user, holding only its ownership marker
# and the staged tree, with a marker naming this installation and the journal's nonce.
# Without a v2 journal nonce, an empty direct staging sibling or a marker-only sibling is accepted.
is_safe_managed_staging() {
  _dir="$1"
  is_direct_managed_sibling "$_dir" staging || return 1
  [ -d "$_dir" ] && [ ! -L "$_dir" ] || return 1
  is_owned_by_me "$_dir" || return 1
  if [ -z "$TXN_NONCE" ] && is_empty_dir "$_dir"; then
    return 0
  fi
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
  [ "$(read_txn_field "$_marker" target 2>/dev/null || true)" = "$LEX_TARGET" ] || return 1
  if [ -n "$TXN_NONCE" ]; then
    [ "$(read_txn_field "$_marker" nonce 2>/dev/null || true)" = "$TXN_NONCE" ]
  else
    [ ! -e "$_dir/tree" ] && [ ! -L "$_dir/tree" ]
  fi
}

cleanup_lock() {
  if [ "$LOCK_HELD" -eq 1 ]; then
    rm -f -- "$LOCK_DIR/pid" "$LOCK_DIR"/pid.* 2>/dev/null || true
    rmdir -- "$LOCK_DIR" 2>/dev/null || true
    LOCK_HELD=0
  fi
}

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
    printf 'Error: refusing symlinked lock path: %s\n' "$LOCK_DIR" >&2
    exit "$EXIT_RECOVERY"
  fi
  if [ -e "$LOCK_DIR" ] && [ ! -d "$LOCK_DIR" ]; then
    printf 'Error: refusing non-directory lock path: %s\n' "$LOCK_DIR" >&2
    exit "$EXIT_RECOVERY"
  fi
  if [ -e "$LOCK_DIR" ] && ! is_owned_by_me "$LOCK_DIR"; then
    printf 'Error: refusing lock directory not owned by invoking user: %s\n' "$LOCK_DIR" >&2
    exit "$EXIT_RECOVERY"
  fi
  if mkdir -m 0700 "$LOCK_DIR" 2>/dev/null; then
    LOCK_HELD=1
    write_lock_pid || exit "$EXIT_FAILED"
    return 0
  fi
  if [ -e "$LOCK_DIR" ] && ! is_owned_by_me "$LOCK_DIR"; then
    printf 'Error: refusing lock directory not owned by invoking user: %s\n' "$LOCK_DIR" >&2
    exit "$EXIT_RECOVERY"
  fi
  # Recover stale lock only when recorded PID is confirmed dead, or pid-less lock aged out.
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
        write_lock_pid || exit "$EXIT_FAILED"
        return 0
      fi
    fi
  elif is_stale_pidless_lock "$LOCK_DIR"; then
    rm -f -- "$LOCK_DIR"/pid.* 2>/dev/null || true
    rmdir -- "$LOCK_DIR" 2>/dev/null || true
    if mkdir -m 0700 "$LOCK_DIR" 2>/dev/null; then
      LOCK_HELD=1
      write_lock_pid || exit "$EXIT_FAILED"
      return 0
    fi
  fi
  printf 'Error: another Steeped in Trouble installation or removal is currently in progress (%s). If no installer or uninstaller is running, wait one minute or inspect and remove that empty lock directory before retrying.\n' "$LOCK_DIR" >&2
  exit "$EXIT_BUSY"
}

# Validate target path safety before acquiring sibling locks or inspecting contents.
if [ "$DESKTOP_ONLY" -eq 0 ]; then
  check_no_symlinks_in_path "$LEX_TARGET" || exit "$EXIT_REFUSED"

  if is_protected_path "$LEX_TARGET" "$LEX_HOME" || is_protected_path "$PHYS_TARGET" "$PHYS_HOME"; then
    printf 'Error: refusing to remove protected directory: %s\n' "$LEX_TARGET" >&2
    exit "$EXIT_REFUSED"
  fi

  if paths_overlap "$LEX_TARGET" "$SAVE_DIR" || paths_overlap "$PHYS_TARGET" "$PHYS_SAVE" \
    || paths_overlap "$LEX_TARGET" "$LEX_CONFIG" || paths_overlap "$PHYS_TARGET" "$PHYS_CONFIG"; then
    printf 'Error: refusing to remove %s because save/config data (%s) overlaps with it.\n' "$LEX_TARGET" "$SAVE_DIR" >&2
    exit "$EXIT_REFUSED"
  fi
fi

# Validate desktop entry & icon paths have no symlinks before removing them.
check_no_symlinks_in_path "$DESKTOP_FILE" || exit "$EXIT_REFUSED"
check_no_symlinks_in_path "$ICON_256_FILE" || exit "$EXIT_REFUSED"
check_no_symlinks_in_path "$ICON_512_FILE" || exit "$EXIT_REFUSED"

# Acquire sibling lock BEFORE deleting desktop entries, icons, or application files
# so lock contention or lock failures leave the existing installation intact and usable.
trap cleanup_lock EXIT
trap 'exit 129' HUP
trap 'exit 130' INT
trap 'exit 143' TERM
if [ "$DESKTOP_ONLY" -eq 0 ]; then
  if [ -d "$TARGET_PARENT" ] && [ ! -L "$TARGET_PARENT" ]; then
    if [ ! -w "$TARGET_PARENT" ]; then
      _needs_parent_write=0
      if [ -e "$LEX_TARGET" ] || [ -L "$LEX_TARGET" ] || [ -e "$LOCK_DIR" ] || [ -L "$LOCK_DIR" ] || [ -e "$TXN_FILE" ] || [ -L "$TXN_FILE" ]; then
        _needs_parent_write=1
      else
        for _probe_sib in "$TARGET_PARENT/.${TARGET_BASE}.previous."* "$TARGET_PARENT/.${TARGET_BASE}.staging."*; do
          if [ -e "$_probe_sib" ] || [ -L "$_probe_sib" ]; then
            _needs_parent_write=1
            break
          fi
        done
      fi
      if [ "$_needs_parent_write" -eq 1 ]; then
        printf 'Error: destination parent directory is not writable for locking/removal: %s\n' "$TARGET_PARENT" >&2
        exit "$EXIT_REFUSED"
      fi
    else
      check_safe_parent_dir "$TARGET_PARENT" || exit "$EXIT_REFUSED"
      acquire_lock
    fi
  fi
else
  # On --desktop-only, still serialize against an active installer lock when parent is writable.
  if [ -d "$TARGET_PARENT" ] && [ ! -L "$TARGET_PARENT" ] && [ -w "$TARGET_PARENT" ]; then
    check_safe_parent_dir "$TARGET_PARENT" || exit "$EXIT_REFUSED"
    acquire_lock
  fi
fi

# Under the lock, validate target installation AND any interrupted-swap sibling artifacts
# BEFORE modifying desktop entries, icons, application files, or saves.
if [ "$DESKTOP_ONLY" -eq 0 ]; then
  if [ -d "$TARGET_PARENT" ] && [ ! -L "$TARGET_PARENT" ]; then
    if [ -L "$TXN_FILE" ] || { [ -e "$TXN_FILE" ] && [ ! -f "$TXN_FILE" ]; }; then
      printf 'Error: refusing unsafe or symlinked transaction file: %s\n' "$TXN_FILE" >&2
      exit "$EXIT_RECOVERY"
    fi
    if [ -f "$TXN_FILE" ] && ! is_owned_by_me "$TXN_FILE"; then
      printf 'Error: refusing transaction file not owned by invoking user: %s\n' "$TXN_FILE" >&2
      exit "$EXIT_RECOVERY"
    fi
    if [ -f "$TXN_FILE" ]; then
      _txn_target_check="$(read_txn_field "$TXN_FILE" "target" 2>/dev/null || true)"
      if [ "$_txn_target_check" != "$LEX_TARGET" ]; then
        printf 'Error: transaction file %s is malformed or targets a different installation; refusing automatic cleanup.\n' "$TXN_FILE" >&2
        exit "$EXIT_RECOVERY"
      fi
      if [ "$(read_txn_field "$TXN_FILE" version 2>/dev/null || true)" = "2" ]; then
        TXN_NONCE="$(read_txn_field "$TXN_FILE" nonce 2>/dev/null || true)"
        TXN_PHASE="$(read_txn_field "$TXN_FILE" phase 2>/dev/null || true)"
        TXN_BACKUP="$(read_txn_field "$TXN_FILE" backup 2>/dev/null || true)"
        TXN_STAGING="$(read_txn_field "$TXN_FILE" staging 2>/dev/null || true)"
        TXN_PREV_KIND="$(read_txn_field "$TXN_FILE" previous_kind 2>/dev/null || true)"
        case "$TXN_NONCE" in
          ''|*[!0-9a-f]*) TXN_NONCE="" ;;
        esac
        case "$TXN_PREV_KIND:$TXN_PHASE" in
          none:staging|none:swapping|none:committed|empty:staging|empty:swapping|empty:committed|install:staging|install:swapping|install:committed) ;;
          *)
            printf 'Error: installation journal %s is malformed; refusing automatic cleanup.\n' "$TXN_FILE" >&2
            exit "$EXIT_RECOVERY"
            ;;
        esac
        if [ -z "$TXN_NONCE" ] || ! is_direct_managed_sibling "$TXN_STAGING" staging || ! is_direct_managed_sibling "$TXN_BACKUP" previous; then
          printf 'Error: installation journal %s is malformed or names an unsafe path; refusing automatic cleanup.\n' "$TXN_FILE" >&2
          exit "$EXIT_RECOVERY"
        fi
        if [ -e "$TXN_STAGING" ] || [ -L "$TXN_STAGING" ]; then
          if ! is_safe_managed_staging "$TXN_STAGING"; then
            printf 'Error: staging directory %s does not match the installation journal; refusing automatic cleanup.\n' "$TXN_STAGING" >&2
            exit "$EXIT_RECOVERY"
          fi
        fi
      fi
    fi
    for _tmp in "$TXN_FILE".tmp.*; do
      [ -e "$_tmp" ] || [ -L "$_tmp" ] || continue
      if [ -L "$_tmp" ] || [ ! -f "$_tmp" ] || ! is_owned_by_me "$_tmp"; then
        printf 'Error: unexpected or foreign entry at %s; refusing automatic cleanup.\n' "$_tmp" >&2
        exit "$EXIT_RECOVERY"
      fi
    done

    _backup_count=0
    for _cand in "$TARGET_PARENT/.${TARGET_BASE}.previous."*; do
      [ -e "$_cand" ] || [ -L "$_cand" ] || continue
      if [ -L "$_cand" ] || [ ! -d "$_cand" ] || ! is_owned_by_me "$_cand" || ! is_direct_managed_sibling "$_cand" previous; then
        printf 'Error: unexpected symlink, foreign or non-directory backup artifact found: %s\n' "$_cand" >&2
        exit "$EXIT_RECOVERY"
      fi
      _backup_count=$((_backup_count + 1))
      FOUND_BACKUP="$_cand"
    done
    if [ "$_backup_count" -gt 1 ]; then
      printf 'Error: multiple interrupted installation backups found in %s; refusing ambiguous cleanup.\n' "$TARGET_PARENT" >&2
      exit "$EXIT_RECOVERY"
    fi
    if [ "$_backup_count" -eq 1 ]; then
      if validate_install_dir "$FOUND_BACKUP" >/dev/null 2>&1; then
        BACKUP_KIND="install"
      elif is_recoverable_empty_backup "$FOUND_BACKUP"; then
        BACKUP_KIND="empty"
      elif [ "$TXN_PHASE" = "committed" ] && [ "$FOUND_BACKUP" = "$TXN_BACKUP" ] \
        && [ -d "$LEX_TARGET" ] && [ ! -L "$LEX_TARGET" ] && validate_install_dir "$LEX_TARGET" >/dev/null 2>&1 \
        && { { [ "$TXN_PREV_KIND" = "install" ] && is_valid_existing_install "$FOUND_BACKUP"; } \
          || { [ "$TXN_PREV_KIND" = "empty" ] && is_empty_dir "$FOUND_BACKUP"; }; }; then
        # The upgrade committed and was removing this verified backup when it was interrupted.
        BACKUP_KIND="committed"
      else
        printf 'Error: interrupted installation backup at %s is neither a valid Steeped in Trouble installation nor a verified empty-directory backup; refusing automatic cleanup.\n' "$FOUND_BACKUP" >&2
        printf 'Run install.sh from the Steeped in Trouble package again to finish the interrupted installation.\n' >&2
        exit "$EXIT_RECOVERY"
      fi
    fi

    for _st in "$TARGET_PARENT/.${TARGET_BASE}.staging."*; do
      [ -e "$_st" ] || [ -L "$_st" ] || continue
      if [ -L "$_st" ] || [ ! -d "$_st" ] || ! is_owned_by_me "$_st"; then
        printf 'Error: unexpected symlink, foreign or non-directory staging artifact found: %s\n' "$_st" >&2
        exit "$EXIT_RECOVERY"
      fi
      if ! is_safe_managed_staging "$_st"; then
        printf 'Error: unexpected or unsafe staging directory found at %s; refusing automatic cleanup.\n' "$_st" >&2
        exit "$EXIT_RECOVERY"
      fi
      HAS_STAGING=1
    done
  fi

  if [ ! -e "$LEX_TARGET" ] && [ ! -L "$LEX_TARGET" ]; then
    TARGET_ABSENT=1
  else
    if ! is_owned_by_me "$LEX_TARGET"; then
      printf 'Error: refusing to remove %s — directory is not owned by the invoking user.\n' "$LEX_TARGET" >&2
      exit "$EXIT_REFUSED"
    fi
    validate_install_dir "$LEX_TARGET" || exit "$EXIT_REFUSED"
  fi

  # Refuse uninstalling while this Steeped in Trouble binary is actively running (literal fixed-string match).
  if [ "$TARGET_ABSENT" -eq 0 ] || [ "$BACKUP_KIND" = "install" ]; then
    if is_binary_running "$LEX_TARGET/steeped-in-trouble-bin" "$PHYS_TARGET/steeped-in-trouble-bin"; then
      printf 'Error: Steeped in Trouble appears to be running from %s. Close it before uninstalling.\n' "$LEX_TARGET" >&2
      exit "$EXIT_BUSY"
    fi
    if [ "$BACKUP_KIND" = "install" ] && is_binary_running "$FOUND_BACKUP/steeped-in-trouble-bin"; then
      printf 'Error: Steeped in Trouble appears to be running from %s. Close it before uninstalling.\n' "$FOUND_BACKUP" >&2
      exit "$EXIT_BUSY"
    fi
  fi
fi

# --- PHASE 2: DESKTOP REGISTRATION CLEANUP (SCOPED TO THIS INSTALLATION) ---

REMOVE_DESKTOP=0
if [ -f "$DESKTOP_FILE" ] && grep -qx "X-SteepedInTrouble=true" "$DESKTOP_FILE"; then
  ESCAPED_EXEC="$(printf '%s' "$LEX_TARGET/steeped-in-trouble" | sed 's/\\/\\\\/g; s/"/\\"/g; s/\$/\\$/g; s/`/\\`/g; s/%/%%/g')"
  if grep -Fqx "Exec=\"$ESCAPED_EXEC\"" "$DESKTOP_FILE" 2>/dev/null; then
    REMOVE_DESKTOP=1
  else
    printf 'Preserved desktop entry %s because it points to a different installation.\n' "$DESKTOP_FILE"
  fi
fi

if [ "$REMOVE_DESKTOP" -eq 1 ]; then
  for _f in "$DESKTOP_FILE" "$ICON_256_FILE" "$ICON_512_FILE"; do
    if [ -f "$_f" ] && [ ! -L "$_f" ]; then
      rm -f -- "$_f"
    fi
  done
  if command -v update-desktop-database >/dev/null 2>&1 && [ -d "$LEX_DATA/applications" ] && [ ! -L "$LEX_DATA/applications" ]; then
    update-desktop-database "$LEX_DATA/applications" >/dev/null 2>&1 || true
  fi
  if command -v gtk-update-icon-cache >/dev/null 2>&1 && [ -d "$LEX_DATA/icons/hicolor" ] && [ ! -L "$LEX_DATA/icons/hicolor" ]; then
    gtk-update-icon-cache -q -t "$LEX_DATA/icons/hicolor" >/dev/null 2>&1 || true
  fi
  printf 'Removed desktop entry and icons (if present).\n'
fi

# --- PHASE 3: INVENTORY-SCOPED, SYMLINK-SAFE APPLICATION & INTERRUPTED-SWAP REMOVAL ---

remove_leftover_siblings() {
  if [ -n "$FOUND_BACKUP" ]; then
    case "$BACKUP_KIND" in
      install) remove_verified_install_dir "$FOUND_BACKUP" || return 1 ;;
      empty) rmdir -- "$FOUND_BACKUP" || return 1 ;;
      committed) remove_committed_backup "$FOUND_BACKUP" || return 1 ;;
    esac
  fi
  if [ "$HAS_STAGING" -eq 1 ]; then
    for _st in "$TARGET_PARENT/.${TARGET_BASE}.staging."*; do
      [ -e "$_st" ] || [ -L "$_st" ] || continue
      remove_verified_staging_dir "$_st" || return 1
    done
  fi
  for _tmp in "$TXN_FILE".tmp.*; do
    if [ -f "$_tmp" ] && [ ! -L "$_tmp" ]; then
      rm -f -- "$_tmp" || return 1
    fi
  done
  if [ -f "$TXN_FILE" ] && [ ! -L "$TXN_FILE" ]; then
    rm -f -- "$TXN_FILE" || return 1
  fi
  return 0
}

if [ "$DESKTOP_ONLY" -eq 0 ]; then
  # Leave the target directory before deleting its contents.
  cd "$LEX_HOME" 2>/dev/null || cd /

  if [ "$TARGET_ABSENT" -eq 1 ]; then
    _had_leftovers=0
    if [ -n "$FOUND_BACKUP" ] || [ "$HAS_STAGING" -eq 1 ] || [ -f "$TXN_FILE" ]; then
      _had_leftovers=1
    fi
    if [ "$BACKUP_KIND" = "install" ]; then
      printf 'Recovering interrupted installation backup %s for ownership-verified removal...\n' "$FOUND_BACKUP"
      mv -- "$FOUND_BACKUP" "$LEX_TARGET" || exit "$EXIT_FAILED"
      FOUND_BACKUP=""
      remove_verified_install_dir "$LEX_TARGET" || exit "$EXIT_FAILED"
    fi
    remove_leftover_siblings || exit "$EXIT_FAILED"
    if [ "$_had_leftovers" -eq 0 ]; then
      printf 'Application directory was already absent: %s\n' "$LEX_TARGET"
    fi
  else
    remove_verified_install_dir "$LEX_TARGET" || exit "$EXIT_FAILED"
    remove_leftover_siblings || exit "$EXIT_FAILED"
  fi
else
  printf 'Kept application directory (--desktop-only): %s\n' "$LEX_TARGET"
fi

cleanup_lock

printf 'Saved gameplay data preserved at: %s\n' "$SAVE_DIR"
printf 'If you added Steeped in Trouble to Steam, remove the Non-Steam shortcut manually inside Steam.\n'
exit 0
