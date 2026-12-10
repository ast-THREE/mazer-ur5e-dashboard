#!/usr/bin/env python3
"""Re-import the assessment fixture from a pinned UR5e checkout, never HEAD."""
import hashlib
import json
from pathlib import Path
import subprocess
import sys

REVISION = "c368d59dc379f4cb49813c257afad15641a225b0"
REPOSITORY = "https://github.com/ast-THREE/ur5e-retail-pick-and-place"
DESTINATION = Path(__file__).resolve().parents[1] / "src" / "static"

if len(sys.argv) != 2:
    raise SystemExit("Usage: python3 scripts/import-recordings.py /path/to/UR5e-checkout")

def read(path):
    return subprocess.check_output(["git", "-C", sys.argv[1], "show", f"{REVISION}:{path}"])

scenarios = []
checksums = {}
for scenario in ("nominal", "shifted", "split"):
    path = f"artifacts/orders/{scenario}.json"
    raw = read(path)
    checksums[path] = hashlib.sha256(raw).hexdigest()
    scenarios.append(json.loads(raw))

fixture = {
    "schemaVersion": 1,
    "source": {
        "kind": "recorded-simulation",
        "repository": REPOSITORY,
        "revision": REVISION,
        "path": "artifacts/orders/",
        "checksumsSha256": checksums,
        "assumption": "No separate layout or dataset was supplied. The UR5e retail cell is the assessment theme.",
        "limitation": "Three known Gazebo scenarios, not live telemetry or a hardware reliability estimate.",
    },
    "catalog": {
        "cereal_box": {"name": "Cereal box", "short": "Cereal", "color": "#3578df"},
        "tea_box": {"name": "Tea box", "short": "Tea", "color": "#16877b"},
        "juice_carton": {"name": "Juice carton", "short": "Juice", "color": "#b47725"},
    },
    "limits": {"positionErrorMm": 20, "driftMm": 2},
    "scenarios": scenarios,
}
DESTINATION.mkdir(parents=True, exist_ok=True)
(DESTINATION / "data.json").write_text(json.dumps(fixture, indent=2) + "\n")
(DESTINATION / "cell.png").write_bytes(read("artifacts/cell/gazebo.png"))
print("Imported 3 unchanged scenario objects and the cell screenshot from", REVISION)
