"""Compare two walk-forward runs with a paired bootstrap over gameweeks.

    python scripts/compare_runs.py results/experiments/A results/experiments/B [--season 2025-26]

Each argument is a run folder holding predictions_<season>.parquet (written by train_evaluate.py,
or data/processed for the default run). Prints MAE/RMSE of A minus B with a 95% interval:
negative = A is better. Players in contention only.
"""

from __future__ import annotations

import argparse
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))

import pandas as pd  # noqa: E402

from scout_iq.evaluate import gw_bootstrap  # noqa: E402
from scout_iq.features import TARGET  # noqa: E402

KEYS = ["season", "GW", "fixture", "element"]


def load(run: Path, season: str) -> pd.DataFrame:
    df = pd.read_parquet(run / f"predictions_{season}.parquet")
    missing = {*KEYS, "in_contention"} - set(df.columns)
    if missing:
        sys.exit(f"{run}: no {sorted(missing)} columns (re-run train_evaluate.py)")
    return df


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("a", type=Path)
    ap.add_argument("b", type=Path)
    ap.add_argument("--season", default="2025-26")
    args = ap.parse_args()
    a, b = load(args.a, args.season), load(args.b, args.season)
    df = a.merge(b[[*KEYS, "pred_lgbm"]], on=KEYS, suffixes=("_a", "_b"), validate="one_to_one")
    # gw_bootstrap selects players in contention via mins_last3 > 0.
    df["mins_last3"] = df["in_contention"].astype(float)
    ci = gw_bootstrap(df, df["pred_lgbm_a"], df["pred_lgbm_b"])
    print(f"{args.a.name} minus {args.b.name}, {args.season}, {len(df):,} rows "
          f"({int(df.in_contention.sum()):,} in contention), mean actual {df[TARGET].mean():.3f}")
    print(ci.round(4).to_string(index=False))


if __name__ == "__main__":
    main()
