"""Check a snapshot before it goes live (snapshot.validate_snapshot); exit 1 if anything is wrong.

    python scripts/check_snapshot.py snapshot/ [--previous live_meta.json]
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))

from scout_iq.snapshot import read_snapshot, validate_snapshot  # noqa: E402


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("snapshot", type=Path)
    ap.add_argument("--previous", type=Path, help="the live snapshot's meta.json (data must not go backwards)")
    args = ap.parse_args()
    previous = None
    if args.previous and args.previous.is_file():
        previous = json.loads(args.previous.read_text())
    snap = read_snapshot(args.snapshot)
    problems = validate_snapshot(snap, previous)
    m = snap.meta
    print(f"Snapshot {m['season']} GW {m['gameweeks'][0]}-{m['gameweeks'][-1]}, data through GW "
          f"{m['data_through_gw']}, {len(snap.upcoming.predictions)} players, made {m['created_at']}")
    if problems:
        print("NOT PUBLISHING:\n  " + "\n  ".join(problems))
        sys.exit(1)
    print("OK")


if __name__ == "__main__":
    main()
