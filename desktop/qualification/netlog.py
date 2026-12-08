#!/usr/bin/env python3
"""Require zero connection attempts, DNS lookups and external requests."""

import json
import re
import sys
from pathlib import Path

report = {}
for filename in map(Path, sys.argv[1:]):
    data = json.loads(filename.read_text())
    types = {value: name for name, value in data["constants"]["logEventTypes"].items()}
    events = data["events"]
    suspicious = []
    initialization = {}
    for event in events:
        event_type = types[event["type"]]
        params = event.get("params", {})
        details = json.dumps(params)
        external = re.search(r"(?:https?|wss?|ftp)://", details, re.I)
        zero_quic_sessions = event_type == "QUIC_SESSION_POOL_CLOSE_ALL_SESSIONS" and all(
            params.get(key) == 0 for key in (
                "before_active_sessions_size", "before_all_sessions_size",
                "after_active_sessions_size", "after_all_sessions_size",
            )
        )
        if not external and (event_type == "DNS_CONFIG_CHANGED" or zero_quic_sessions):
            initialization[event_type] = initialization.get(event_type, 0) + 1
            continue
        if external or event_type.startswith((
            "HOST_RESOLVER", "DNS_", "TCP_CONNECT", "UDP_CONNECT", "QUIC_SESSION", "SOCKET_ALIVE",
            "HTTP_STREAM", "SSL_CONNECT", "PROXY_RESOLUTION_SERVICE",
        )):
            suspicious.append({"type": event_type, "details": details})
    report[filename.name] = {"events": len(events), "configuration_and_empty_teardown": initialization,
                             "unexpected": suspicious}
print(json.dumps(report, indent=2))
assert report and all(stats["events"] and not stats["unexpected"] for stats in report.values())
