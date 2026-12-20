"""Decide what the scheduled update should do (see scout_iq/update_plan.py). Standard library only.

    python scripts/update_decide.py --meta live_meta.json [--force full|quick]

Prints the mode and the reason; in GitHub Actions also writes `mode=...` to $GITHUB_OUTPUT.
A missing or unreadable --meta file means there is no live snapshot yet.
"""

from __future__ import annotations

import argparse
import json
import os
import sys
import urllib.request
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))

from scout_iq.update_plan import decide  # noqa: E402

BOOTSTRAP = "https://fantasy.premierleague.com/api/bootstrap-static/"
USER_AGENT = os.getenv("FPL_USER_AGENT", "Mozilla/5.0 (compatible; fpl-data-client/1.0)")


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--meta", type=Path, help="the live snapshot's meta.json")
    ap.add_argument("--force", choices=["", "auto", "full", "quick"], default="")
    args = ap.parse_args()
    try:
        live = json.loads(args.meta.read_text()) if args.meta else None
    except (OSError, ValueError):
        live = None
    req = urllib.request.Request(BOOTSTRAP, headers={"User-Agent": USER_AGENT, "Accept": "application/json"})
    with urllib.request.urlopen(req, timeout=30) as resp:
        bootstrap = json.loads(resp.read().decode("utf-8"))
    mode, reason = decide(bootstrap, live, force=args.force or None)
    print(f"{mode}: {reason}")
    if os.getenv("GITHUB_OUTPUT"):
        with open(os.environ["GITHUB_OUTPUT"], "a") as out:
            out.write(f"mode={mode}\nreason={reason}\n")


if __name__ == "__main__":
    main()
