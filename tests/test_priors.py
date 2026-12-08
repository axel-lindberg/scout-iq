"""Player priors from earlier seasons: linking by code, weighting, leakage and blending."""

from __future__ import annotations

import numpy as np
import pandas as pd
import pytest

from scout_iq import priors
from scout_iq.features import BLEND_FEATURES, PRIOR_FEATURES, build_features, feature_columns
from scout_iq.priors import combine, season_totals

from test_features import _toy


def _played(season: str, code_by_element: dict, pts: list[int], minutes: list[int], team_code=None):
    """A played season for the toy players, with codes (as data.load_season returns it)."""
    raw = _toy().assign(season=season)
    raw["total_points"] = pts
    raw["minutes"] = minutes
    raw["player_code"] = raw["element"].map(code_by_element)
    raw["team_code"] = team_code if team_code is not None else raw["team_id"] * 10
    return raw


@pytest.fixture
def disk(tmp_path, monkeypatch):
    """Earlier seasons 'on disk': priors.season_priors loads them through data.load_season."""
    seasons: dict[str, pd.DataFrame] = {}

    def save(df: pd.DataFrame):
        season = df.season.iloc[0]
        seasons[season] = df
        d = tmp_path / "raw" / season
        d.mkdir(parents=True, exist_ok=True)
        (d / "merged_gw.csv").touch()

    monkeypatch.setattr(priors.data, "RAW_DIR", tmp_path / "raw")
    monkeypatch.setattr(priors.data, "load_season", lambda s: seasons[s])
    return save


def _current(codes={1: 500, 2: 600}):
    raw = _toy()  # 2025-26
    raw["player_code"] = raw["element"].map(codes)
    raw["team_code"] = raw["team_id"] * 10
    return raw


def test_totals_drop_defcon_points_and_keep_last_club():
    rows = _played("2025-26", {1: 500, 2: 600}, [2, 1, 4, 3, 6, 5], [90] * 6)
    rows["position"] = "DEF"
    rows["defensive_contribution"] = [10, 0, 0, 0, 3, 0]  # player 1 hits the threshold once
    rows.loc[rows.fixture == 102, "team_code"] = 99        # player 1 moved club for the last match
    t = season_totals(rows)
    assert t.loc[500, "pts_nodc"] == 2 - 2 + 4 + 6
    assert t.loc[500, "dc"] == 13 and t.loc[600, "dc"] == 0
    assert t.loc[500, "last_team_code"] == 99


def test_combine_weights_last_season_more():
    last = season_totals(_played("2024-25", {1: 500, 2: 600}, [6, 0] * 3, [90] * 6))
    before = season_totals(_played("2023-24", {1: 500, 2: 700}, [0, 3] * 3, [90] * 6))
    p = combine([last, before], decay=0.5)
    # Player 500: 18 pts in 3 matches last season, 0 in 3 before: (18 + 0.5 * 0) / (3 + 0.5 * 3).
    assert p.loc[500, "prior_pts_pm"] == pytest.approx(18 / 4.5)
    assert p.loc[500, "prior_pts90"] == pytest.approx(90 * 18 / (270 + 135))
    assert p.loc[600, "prior_pts_pm"] == pytest.approx(0.0)      # only last season
    assert p.loc[700, "prior_pts_pm"] == pytest.approx(3.0)      # only the season before
    assert pd.isna(p.loc[700, "last_team_code"])                 # not in the league last season
    assert p["prior_dc90"].isna().all()                          # no DEFCON data in those seasons


def test_per90_missing_with_too_few_minutes():
    p = combine([season_totals(_played("2024-25", {1: 500, 2: 600}, [2] * 6, [30, 90] * 3))])
    assert p.loc[500, "prior_pts90"] == pytest.approx(6.0)  # 3 x 30 = 90 minutes: just enough
    p = combine([season_totals(_played("2024-25", {1: 500, 2: 600}, [2] * 6, [20, 90] * 3))])
    assert pd.isna(p.loc[500, "prior_pts90"]) and p.loc[500, "prior_minutes"] == 60


def test_priors_merged_by_code_and_missing_for_new_players(disk):
    disk(_played("2024-25", {1: 500, 2: 600}, [6, 2] * 3, [90] * 6))
    df = build_features(_current({1: 500, 2: 999})).set_index(["element", "fixture"])  # 999 is new
    assert df.loc[(1, 100), "prior_pts_pm"] == pytest.approx(6.0)
    assert df.loc[(1, 100), "prior_changed_team"] == 0.0
    assert df[df.index.get_level_values(0) == 2][PRIOR_FEATURES].isna().all().all()


def test_priors_never_see_the_current_season(disk):
    disk(_played("2024-25", {1: 500, 2: 600}, [6, 2] * 3, [90] * 6))
    a = build_features(_current())
    raw = _current()
    raw["total_points"] = 99
    raw["minutes"] = 1
    b = build_features(raw)
    cols = PRIOR_FEATURES
    assert np.allclose(a[cols].to_numpy(float), b[cols].to_numpy(float), equal_nan=True)
    # The blended averages may only change through earlier matches of this season, never this one.
    feats = feature_columns(a, priors="blend")
    raw = _current()
    raw.loc[raw.fixture == 102, "total_points"] = 99
    c = build_features(raw)
    assert np.allclose(a[a.fixture == 102][feats].to_numpy(float), c[c.fixture == 102][feats].to_numpy(float),
                       equal_nan=True)


def test_blend_starts_at_the_prior_and_moves_to_the_season(disk, monkeypatch):
    disk(_played("2024-25", {1: 500, 2: 600}, [6, 2] * 3, [90] * 6))
    df = build_features(_current()).set_index(["element", "fixture"])
    k = priors.PRIOR_MATCHES
    assert df.loc[(1, 100), "pts_blend"] == pytest.approx(6.0)            # no match yet: the prior
    # Player 1 scored 2 and 10 this season (_toy): (k x 6 + 12) / (k + 2).
    assert df.loc[(1, 102), "pts_blend"] == pytest.approx((k * 6 + 12) / (k + 2))


def test_no_earlier_season_means_no_priors_and_plain_season_average():
    df = build_features(_current())
    assert df[PRIOR_FEATURES].isna().all().all()
    assert np.allclose(df["pts_blend"], df["pts_season"], equal_nan=True)


def test_priors_off_by_default_and_modes():
    df = build_features(_current())
    assert not set(PRIOR_FEATURES + BLEND_FEATURES) & set(feature_columns(df))
    assert set(PRIOR_FEATURES) <= set(feature_columns(df, priors="raw"))
    assert not set(BLEND_FEATURES) & set(feature_columns(df, priors="raw"))
    assert set(BLEND_FEATURES) <= set(feature_columns(df, priors="blend"))
    assert "prior_dc90" in feature_columns(df, priors="raw", defcon=True)
    assert "prior_dc90" not in feature_columns(df, defcon=True)


def test_unrecorded_gameweeks_become_missing():
    from scout_iq.data import mark_unrecorded
    df = pd.DataFrame({"GW": [1, 1, 2, 2], "expected_goals": [0.0, 0.0, 0.0, 0.4],
                       "starts": [0, 0, 1, 0], "total_points": [0, 0, 0, 0]})
    out = mark_unrecorded(df.copy())
    assert out.loc[out.GW == 1, ["expected_goals", "starts"]].isna().all().all()  # 0 for everyone
    assert out.loc[out.GW == 2, "expected_goals"].tolist() == [0.0, 0.4]          # a real 0 stays
    assert out["total_points"].notna().all()


def test_matches_without_xg_are_not_history():
    from scout_iq.difficulty import team_matches
    raw = _toy()
    raw.loc[raw.fixture == 100, "expected_goals"] = np.nan
    m = team_matches(raw)
    assert 100 not in set(m.fixture) and len(m) == 4
    t = build_features(raw).set_index(["element", "fixture"])
    assert t.loc[(1, 101), "team_xg_last5"] != t.loc[(1, 101), "team_xg_last5"]  # only fixture 100: NaN
    assert t.loc[(1, 102), "team_xg_last5"] == pytest.approx(raw.query("fixture == 101 and element == 1")
                                                             .expected_goals.iloc[0])


def test_xgi_and_starts_priors_use_recorded_matches_only():
    rows = _played("2022-23", {1: 500, 2: 600}, [3] * 6, [90] * 6)
    rows["expected_goal_involvements"] = [np.nan, np.nan, 0.6, 0.2, 0.4, 0.2]  # fixture 100 unrecorded
    rows["starts"] = [np.nan, np.nan, 1, 1, 0, 1]
    p = combine([season_totals(rows)])
    assert p.loc[500, "prior_xgi_pm"] == pytest.approx(0.5)          # (0.6 + 0.4) / 2, not / 3
    assert p.loc[500, "prior_xgi90"] == pytest.approx(0.5)           # 1.0 per 180 minutes
    assert p.loc[500, "prior_start_rate"] == pytest.approx(0.5)
    assert p.loc[500, "prior_pts_pm"] == pytest.approx(3.0)          # points were always recorded
