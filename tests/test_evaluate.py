"""The gameweek bootstrap: right point estimate, sign and interval."""

from __future__ import annotations

import sys
from pathlib import Path

import numpy as np
import pandas as pd
import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))

from scout_iq.evaluate import gw_bootstrap, mae  # noqa: E402


def _data(n_gw: int = 30, per_gw: int = 50, seed: int = 0) -> pd.DataFrame:
    rng = np.random.default_rng(seed)
    gw = np.repeat(np.arange(1, n_gw + 1), per_gw)
    y = rng.poisson(2.0, size=gw.size).astype(float)
    return pd.DataFrame({"GW": gw, "total_points": y, "mins_last3": 90.0,
                         "good": y + rng.normal(0, 0.5, gw.size), "bad": y + rng.normal(0, 2.0, gw.size)})


def test_point_estimate_matches_plain_mae_difference():
    df = _data()
    ci = gw_bootstrap(df, df.good, df.bad).set_index("metric")
    assert ci.loc["MAE", "diff"] == pytest.approx(mae(df.total_points, df.good) - mae(df.total_points, df.bad))
    assert ci.loc["MAE", "ci_low"] < ci.loc["MAE", "diff"] < ci.loc["MAE", "ci_high"] < 0
    assert ci.loc["MAE", "p_a_better"] == 1.0 and ci.loc["RMSE", "p_a_better"] == 1.0
    assert ci.loc["MAE", "n_gw"] == 30


def test_identical_predictions_give_zero_interval_and_swap_flips_sign():
    df = _data()
    same = gw_bootstrap(df, df.good, df.good).set_index("metric")
    assert (same[["diff", "ci_low", "ci_high"]].abs() < 1e-12).all().all()
    ab = gw_bootstrap(df, df.good, df.bad, seed=1).set_index("metric")
    ba = gw_bootstrap(df, df.bad, df.good, seed=1).set_index("metric")
    assert ab.loc["MAE", "ci_low"] == pytest.approx(-ba.loc["MAE", "ci_high"])


def test_only_players_in_contention_count():
    df = _data()
    df.loc[df.index[:100], "mins_last3"] = 0
    df.loc[df.index[:100], "good"] = 1000.0  # huge errors, but these rows are not in contention
    assert gw_bootstrap(df, df.good, df.bad).set_index("metric").loc["MAE", "diff"] < 0
