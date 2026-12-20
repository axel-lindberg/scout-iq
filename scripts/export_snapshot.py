"""Predict the next gameweeks with the saved model and write the snapshot the API serves.

    python scripts/export_snapshot.py                 # -> snapshot/
    python scripts/export_snapshot.py --out DIR

Needs data/raw (scripts/download_data.py) and models/ (scripts/train_evaluate.py). Then:
    SCOUT_SNAPSHOT=snapshot python scripts/serve.py
"""

from __future__ import annotations

import argparse
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))

from scout_iq.difficulty import to_records  # noqa: E402
from scout_iq.snapshot import DEFAULT_DIR, model_card, model_settings, write_snapshot  # noqa: E402
from scout_iq.upcoming import predict_upcoming  # noqa: E402


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--out", type=Path, default=DEFAULT_DIR, help="snapshot folder (default: snapshot/)")
    args = ap.parse_args()
    t0 = time.time()
    up = predict_upcoming()
    meta = write_snapshot(up, to_records(up.difficulty), args.out, card=model_card(), model=model_settings())
    print(f"Snapshot {meta['season']} GW {meta['gameweeks'][0]}-{meta['gameweeks'][-1]} "
          f"(data through GW {meta['data_through_gw']}, {meta['players']} players) -> {args.out} "
          f"in {time.time() - t0:.0f} s")


if __name__ == "__main__":
    main()
