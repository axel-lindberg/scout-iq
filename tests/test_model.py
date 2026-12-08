"""SplitModel: points without DEFCON + 2 x P(threshold), trained and saved like the live model."""

from __future__ import annotations

import json
import sys
from pathlib import Path

import lightgbm as lgb
import numpy as np
import pandas as pd
import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))

from scout_iq import upcoming  # noqa: E402
from scout_iq.model import DEFCON_MIN_ROWS, fit_split  # noqa: E402

PARAMS = {"objective": "regression", "learning_rate": 0.1, "num_leaves": 7, "min_child_samples": 20,
          "verbose": -1, "n_jobs": 1}


def _rows(n: int = 6000, seed: int = 0, defcon: bool = True) -> pd.DataFrame:
    """Old season (no DEFCON data) + new season where a high `dc90` means the threshold is often hit."""
    rng = np.random.default_rng(seed)
    df = pd.DataFrame({"form": rng.uniform(0, 6, n), "pos_GK": (rng.uniform(size=n) < 0.1).astype(int)})
    df["new"] = np.arange(n) >= n // 2
    df["dc90"] = np.where(df.new & defcon, rng.uniform(0, 12, n), np.nan)
    hit = rng.uniform(size=n) < np.clip((df.dc90 - 4) / 8, 0, 1)
    df["dc_hit"] = np.where(df.dc90.notna(), (hit & (df.pos_GK == 0)).astype(float), np.nan)
    df["total_points"] = df.form + 2 * df.dc_hit.fillna(0) + rng.normal(0, 0.3, n)
    return df


def test_main_model_learns_points_without_defcon_and_classifier_adds_it():
    df = _rows()
    m = fit_split(df, ["form", "pos_GK"], ["form", "pos_GK", "dc90"], PARAMS, 100)
    assert m.defcon is not None
    probe = pd.DataFrame({"form": [3.0, 3.0, 3.0], "pos_GK": [0, 0, 1], "dc90": [11.0, 0.0, 11.0]})
    main = m.main.predict(probe[m.features])
    assert main == pytest.approx([3.0] * 3, abs=0.3)  # same for everyone: DEFCON is not in the main target
    total = m.predict(probe)
    assert total[0] - main[0] > 1.2      # active defender: P(hit) near 0.85
    assert total[1] - main[1] < 0.2      # no defensive actions
    assert total[2] == pytest.approx(main[2])  # goalkeepers never get the DEFCON term


def test_no_classifier_without_enough_defcon_rows():
    df = _rows(n=DEFCON_MIN_ROWS, defcon=False)
    m = fit_split(df, ["form", "pos_GK"], ["form", "pos_GK", "dc90"], PARAMS, 50)
    assert m.defcon is None
    assert np.allclose(m.predict(df), m.main.predict(df[m.features]))


def test_without_classifier_main_model_keeps_defcon_points():
    # Few DEFCON rows (e.g. GW2 of the first DEFCON season): nothing adds DEFCON back, so the regressor
    # must learn total points, not points minus DEFCON.
    df = _rows(n=3000)
    df.loc[df.index[200:], "dc90"] = np.nan  # only 200 new-season rows have DEFCON data
    df["dc_hit"] = np.where(df.dc90.notna(), df.dc_hit, np.nan)
    df["total_points"] = df.form + 2.0 * (df.pos_GK == 0) + np.random.default_rng(1).normal(0, 0.3, len(df))
    df.loc[df.dc90.notna() & (df.pos_GK == 0), "dc_hit"] = 1.0  # their 2 points are DEFCON
    m = fit_split(df, ["form", "pos_GK"], ["form", "pos_GK", "dc90"], PARAMS, 100)
    assert m.defcon is None
    outfield = df[df.pos_GK == 0]
    assert m.predict(outfield).mean() == pytest.approx(outfield.total_points.mean(), abs=0.1)


def test_saved_split_model_predicts_the_same(tmp_path, monkeypatch):
    df = _rows()
    m = fit_split(df, ["form", "pos_GK"], ["form", "pos_GK", "dc90"], PARAMS, 50)
    m.main.booster_.save_model(str(tmp_path / "lgbm.txt"))
    m.defcon.booster_.save_model(str(tmp_path / "lgbm_defcon.txt"))
    (tmp_path / "meta.json").write_text(json.dumps({"features": m.features, "defcon_features": m.defcon_features}))
    monkeypatch.setattr(upcoming, "MODEL_PATH", tmp_path / "lgbm.txt")
    monkeypatch.setattr(upcoming, "DEFCON_PATH", tmp_path / "lgbm_defcon.txt")
    monkeypatch.setattr(upcoming, "META_PATH", tmp_path / "meta.json")
    upcoming._model.cache_clear()
    try:
        predict, features = upcoming._model()
        assert features == ["form", "pos_GK", "dc90"]
        assert np.allclose(predict(df[features]), m.predict(df))
        # Meta lists DEFCON features but the file is gone: a clear error, not a LightGBM one.
        (tmp_path / "lgbm_defcon.txt").unlink()
        upcoming._model.cache_clear()
        with pytest.raises(FileNotFoundError, match="lgbm_defcon.txt is missing"):
            upcoming._model()
        # An old-style meta (no defcon_features) still loads a single Booster.
        (tmp_path / "meta.json").write_text(json.dumps({"features": m.features}))
        upcoming._model.cache_clear()
        booster, features = upcoming._model()
        assert isinstance(booster, lgb.Booster) and features == m.features
    finally:
        upcoming._model.cache_clear()
