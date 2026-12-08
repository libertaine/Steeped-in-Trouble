#!/usr/bin/env python3
"""Require zero pre-connect, DNS, external request, or remote socket events."""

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
    for event in events:
        event_type = types[event["type"]]
        details = json.dumps(event.get("params", {}))
        if re.search(r"(?:https?|wss?|ftp)://", details, re.I) or event_type.startswith((
            "HOST_RESOLVER", "DNS_", "TCP_CONNECT", "UDP_CONNECT", "QUIC_SESSION", "SOCKET_ALIVE",
            "HTTP_STREAM", "SSL_CONNECT", "PROXY_RESOLUTION_SERVICE",
        )):
            suspicious.append({"type": event_type, "details": details})
    report[filename.name] = {"events": len(events), "unexpected": suspicious}
print(json.dumps(report, indent=2))
assert report and all(stats["events"] and not stats["unexpected"] for stats in report.values())
