#!/usr/bin/env bash
# Run under Xvfb as an unprivileged user, on a fresh profile for each lane.
set -euo pipefail
exact="$1"
probe="$2"
logs="$3"
lane="$4"
mkdir -p "$logs"
export XDG_CONFIG_HOME="$logs/profile"
export XDG_CACHE_HOME="$logs/cache"
export XDG_DATA_HOME="$logs/data"
export STEEPED_PROBE_OUTPUT="$logs"
ulimit -c 0

env ELECTRON_RUN_AS_NODE=1 NODE_OPTIONS=--invalid-test-option "$exact/steeped-in-trouble" --app-version
if "$exact/steeped-in-trouble" --no-sandbox || "$exact/steeped-in-trouble" --remote-debugging-port=9222; then
  echo "Launcher accepted an unsafe flag"; exit 1
fi

"$exact/steeped-in-trouble" "--log-net-log=$logs/exact.netlog.json" > "$logs/exact.log" 2>&1 &
runtime_pid=$!
trap 'kill "$runtime_pid" 2>/dev/null || true' EXIT
if ! python3 - "$runtime_pid" <<'PY' > "$logs/sandbox.json"
import glob, json, os, sys, time

parent = int(sys.argv[1])
for attempt in range(80):
    descendants = {parent}
    rows = []
    for info in glob.glob("/proc/[0-9]*/status"):
        try:
            with open(info, encoding="utf-8") as handle:
                status = dict(line.split(":", 1) for line in handle if ":" in line)
            pid = int(status["Pid"])
            ppid = int(status["PPid"])
            rows.append((pid, ppid, status))
        except (OSError, KeyError):
            pass
    for _ in range(6):
        descendants.update(pid for pid, ppid, _ in rows if ppid in descendants)
    results = []
    for pid, _, status in rows:
        if pid == parent or pid not in descendants:
            continue
        try:
            with open(f"/proc/{pid}/cmdline", "rb") as handle:
                argv = handle.read().replace(b"\0", b" ").split()
        except OSError:
            continue
        if b"--type=renderer" in argv:
            assert b"--no-sandbox" not in argv
            fields = {key: status[key].strip() for key in ("NoNewPrivs", "Seccomp", "CapEff", "NSpid")}
            assert fields["NoNewPrivs"] == "1" and fields["Seccomp"] == "2" and int(fields["CapEff"], 16) == 0
            results.append({"pid": pid, **fields})
    if results:
        print(json.dumps(results, indent=2))
        break
    if not os.path.exists(f"/proc/{parent}"):
        sys.exit("Electron exited before a sandboxed renderer appeared")
    time.sleep(0.25)
else:
    sys.exit("No sandboxed renderer after 20 seconds")
PY
then
  ps -e -o pid,ppid,args > "$logs/processes.txt"
  cat "$logs/exact.log"
  exit 1
fi
# Wait for the first navigation to settle before SIGTERM.
sleep 3
kill -TERM "$runtime_pid"
wait "$runtime_pid"
trap - EXIT

if [[ "$lane" == "offline" ]]; then
  cat /proc/net/route > "$logs/routes.txt"
  awk 'NR > 1 { bad=1 } END { exit bad }' "$logs/routes.txt"
fi

# The instrumented renderer lane uses its own fresh profile. Package bytes are
# read from the same archive; only its entry point changes in the test copy.
export XDG_CONFIG_HOME="$logs/probe-profile"
for mode in first relaunch; do
  STEEPED_PROBE_MODE="$mode" timeout 100 "$probe/steeped-in-trouble" --windowed \
    "--log-net-log=$logs/${mode}.netlog.json" > "$logs/${mode}.log" 2>&1 || {
      cat "$logs/${mode}.log"
      exit 1
    }
  cat "$logs/${mode}.log"
  test -s "$logs/renderer-${mode}.json"
done
python3 "$(dirname "$0")/netlog.py" "$logs"/*.netlog.json > "$logs/netlog-summary.json"
