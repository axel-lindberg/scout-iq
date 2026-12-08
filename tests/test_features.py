"""Leakage and sanity tests for the feature pipeline."""

from __future__ import annotations

import sys
from pathlib import Path

import numpy as np
import pandas as pd
import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))

from scout_iq.features import DEFCON_FEATURES, build_features, feature_columns  # noqa: E402


def _toy() -> pd.DataFrame:
    """Two teams, one player each, three fixtures."""
    rows = []
    kick = pd.to_datetime(["2025-08-16", "2025-08-23", "2025-08-30"], utc=True)
    pts_a, pts_b = [2, 10, 6], [1, 1, 8]
    for i, k in enumerate(kick):
        home = i % 2 == 0
        for el, team, opp, pts, is_home in ((1, 1, 2, pts_a[i], home), (2, 2, 1, pts_b[i], not home)):
            rows.append(dict(
                season="2025-26", element=el, fixture=100 + i, GW=i + 1, kickoff_time=k,
                team_id=team, opponent_team=opp, was_home=int(is_home), position="MID",
                total_points=pts, minutes=90, starts=1, expected_goals=0.1 * pts,
                expected_assists=0.0, expected_goal_involvements=0.1 * pts, goals_scored=0,
                assists=0, clean_sheets=0, bonus=0, bps=pts, ict_index=1.0, threat=1.0,
                creativity=1.0, influence=1.0, saves=0, selected=1000, value=7.0,
                expected_goals_conceded=0.5, team_goals_for=pts // 3, team_goals_against=1,
            ))
    return pd.DataFrame(rows)


def test_first_fixture_has_no_history():
    df = build_features(_toy())
    first = df[df.fixture == 100]
    assert (first["n_prev"] == 0).all()
    assert first["pts_last5"].isna().all()


def test_rolling_uses_only_past_fixtures():
    df = build_features(_toy()).set_index(["element", "fixture"])
    # Player 1 scored 2, 10, 6. Before fixture 102 the last-5 mean is (2+10)/2 = 6.
    assert df.loc[(1, 102), "pts_last5"] == pytest.approx(6.0)
    assert df.loc[(1, 101), "pts_last3"] == pytest.approx(2.0)


def test_current_outcome_never_in_features():
    df = build_features(_toy())
    feats = feature_columns(df)
    assert "total_points" not in feats and "minutes" not in feats
    # Changing this fixture's points must not change this fixture's features.
    raw = _toy()
    raw.loc[raw.fixture == 102, "total_points"] = 99
    df2 = build_features(raw)
    a = df[df.fixture == 102][feats].to_numpy(dtype=float)
    b = df2[df2.fixture == 102][feats].to_numpy(dtype=float)
    assert np.allclose(a, b, equal_nan=True)


def test_opponent_features_come_from_opponent():
    df = build_features(_toy()).set_index(["element", "fixture"])
    # Before fixture 102, team 2 conceded 1 goal per game -> opponent of player 1.
    assert df.loc[(1, 102), "opp_ga_last5"] == pytest.approx(1.0)
    
    
def test_prev_ownership_ignores_this_gameweek():
    raw = _toy()
    raw.loc[raw.fixture == 102, "selected"] = 999_999
    df = build_features(raw).set_index(["element", "fixture"])
    assert df.loc[(1, 102), "log_selected_prev"] == pytest.approx(np.log1p(1000))
    assert pd.isna(df.loc[(1, 100), "log_selected_prev"])
    
    
def test_prev_ownership_double_gameweek():
    raw = _toy()
    raw.loc[raw.fixture.isin([101, 102]), "GW"] = 2

    raw.loc[raw.GW == 1, "selected"] = 1000
    raw.loc[raw.GW == 2, "selected"] = 2000

    df = build_features(raw).set_index(["element", "fixture"])

    expected = np.log1p(1000)

    assert df.loc[(1, 101), "log_selected_prev"] == pytest.approx(expected)
    assert df.loc[(1, 102), "log_selected_prev"] == pytest.approx(expected)
    



def test_venue_features_ignore_this_fixture():
    raw = _toy()
    raw.loc[raw.fixture == 102, ["expected_goals", "expected_goals_conceded", "total_points"]] = [9.0, 9.0, 99]
    a = build_features(_toy())
    b = build_features(raw)
    cols = ["fx_xg_for", "fx_xg_against", "fx_cs_prob", "team_xg_venue", "team_xgc_venue",
            "opp_xg_venue", "opp_xgc_venue"]
    assert set(cols) <= set(feature_columns(a, venue="both"))
    assert np.allclose(a[a.fixture == 102][cols].to_numpy(float), b[b.fixture == 102][cols].to_numpy(float),
                       equal_nan=True)
    # ...but a later fixture does see it.
    raw2 = pd.concat([raw, _toy().assign(fixture=lambda d: d.fixture + 3, GW=lambda d: d.GW + 3,
                                         kickoff_time=lambda d: d.kickoff_time + pd.Timedelta(days=21))])
    c = build_features(raw2)
    assert c[c.fixture == 103].fx_xg_for.iloc[0] != pytest.approx(a[a.fixture == 102].fx_xg_for.iloc[0])


def test_first_fixture_strength_is_league_average_with_home_advantage():
    df = build_features(_toy())
    first = df[df.fixture == 100].set_index("element")
    home, away = first.loc[1], first.loc[2]  # player 1 is at home in fixture 100
    assert home.was_home == 1 and away.was_home == 0
    assert home.fx_xg_for > away.fx_xg_for
    assert home.fx_xg_against < away.fx_xg_against
    assert home.fx_xg_for == pytest.approx(away.fx_xg_against)  # same match, two views


def test_venue_form_uses_same_venue_matches():
    df = build_features(_toy()).set_index(["element", "fixture"])
    # Team 1: home in 100 and 102 (xG 0.2), away in 101 (xG 1.0). Before 102 its home form is pulled
    # from the one home match (0.2) toward its all-venue mean (0.6): (0.2 + 3 * 0.6) / (1 + 3) = 0.5.
    assert df.loc[(1, 102), "team_xg_venue"] == pytest.approx(0.5)
    # Opponent (team 2) is away in 102; its one away match (100) had xG 0.1, all-venue mean 0.1.
    assert df.loc[(1, 102), "opp_xg_venue"] == pytest.approx(0.1)


def test_default_feature_set_uses_fixture_strength_only():
    df = build_features(_toy())
    feats = feature_columns(df)
    assert {"fx_xg_for", "fx_xg_against", "fx_cs_prob"} <= set(feats)
    assert not any(c.endswith("_venue") for c in feats)
    assert not any(c.startswith("fx_") or c.endswith("_venue") for c in feature_columns(df, venue="none"))


def test_season_start_prior_shifts_early_fixtures():
    from scout_iq.difficulty import SeasonStart, pre_match_strength
    raw = _toy()
    plain = pre_match_strength(raw).set_index(["fixture", "team_id"])
    assert plain.loc[(100, 1), "fx_xg_for"] == pytest.approx(plain.loc[(100, 2), "fx_xg_against"])
    # Team 1 ended last season strong in attack (2.0 xG), team 2 average (1.4).
    centre = pd.DataFrame({"attack": [2.0 / 1.4, 1.0], "defence": [1.0, 1.0]}, index=[1, 2])  # ratios
    start = lambda season: SeasonStart(centre=centre, league_xg=1.4, home_factor=1.0)  # noqa: E731
    seeded = pre_match_strength(raw, start=start).set_index(["fixture", "team_id"])
    # First match, neutral venue: team 1's xG = 2.0 x 1.4 / 1.4.
    assert seeded.loc[(100, 1), "fx_xg_for"] == pytest.approx(2.0)
    assert seeded.loc[(100, 2), "fx_xg_against"] == pytest.approx(2.0)
    assert seeded.loc[(100, 2), "fx_xg_for"] == pytest.approx(1.4)


def test_season_start_from_previous_season_on_disk(tmp_path, monkeypatch):
    from scout_iq import difficulty
    raw_dir = tmp_path / "raw"
    for season, ids in (("2024-25", (1, 2, 3)), ("2025-26", (1, 2, 4))):
        d = raw_dir / season
        d.mkdir(parents=True)
        # Codes: 10, 20 stay; 30 (id 3 in 2024-25) is relegated, 40 (id 4 in 2025-26) is promoted.
        pd.DataFrame({"id": ids, "code": [i * 10 for i in ids], "name": [f"T{i}" for i in ids],
                      "short_name": [f"T{i}" for i in ids]}).to_csv(d / "teams.csv", index=False)
    prev = _toy().assign(season="2024-25")
    prev.loc[prev.team_id == 2, "team_id"] = 3  # team 3 played team 1 last season
    prev.loc[prev.opponent_team == 2, "opponent_team"] = 3
    (raw_dir / "2024-25" / "merged_gw.csv").touch()
    monkeypatch.setattr(difficulty, "RAW_DIR", raw_dir)
    monkeypatch.setattr(difficulty, "load_season", lambda s: prev)
    s0 = difficulty.season_start("2025-26", carry=0.5)
    assert s0 is not None and list(s0.centre.index) == [1, 2, 4]
    # Team 1 out-created team 3 last season, so it starts above the promoted team 4 (= relegated 3)
    # and above team 2, which has no history (average = 1). Both 1 and 4 are pulled half-way to 1.
    att = s0.centre["attack"]
    assert att[1] > 1 > att[4]
    assert att[2] == pytest.approx(1.0)
    full = difficulty.season_start("2025-26", carry=1.0).centre["attack"]
    assert att[1] - 1 == pytest.approx(0.5 * (full[1] - 1))  # stayed up: half-way to average
    assert att[4] - 1 == pytest.approx(0.5 * (full[4] - 1))  # promoted: pulled the same way
    assert difficulty.previous_season("toy") is None


def _toy_defcon() -> pd.DataFrame:
    raw = _toy()
    raw["position"] = np.where(raw.element == 1, "DEF", "MID")
    # Player 1 (DEF, threshold 10): 12, 4, 20. Player 2 (MID, threshold 12): 11, 12, 0.
    raw["defensive_contribution"] = [12, 11, 4, 12, 20, 0]
    return raw


def test_defcon_features_use_only_past_fixtures():
    df = build_features(_toy_defcon()).set_index(["element", "fixture"])
    p1 = df.loc[(1, 102)]
    assert p1.dc_last3 == pytest.approx(8.0)       # (12 + 4) / 2
    assert p1.dchit_last5 == pytest.approx(0.5)    # 12 >= 10 hit, 4 missed
    assert p1.dc90_season == pytest.approx(8.0)    # 16 over 180 minutes, per 90
    p2 = df.loc[(2, 102)]
    assert p2.dchit_season == pytest.approx(0.5)   # MID: 11 misses the 12 threshold, 12 hits
    assert pd.isna(df.loc[(1, 100), "dc_last3"])   # no earlier match

    raw = _toy_defcon()
    raw.loc[raw.fixture == 102, "defensive_contribution"] = 99
    a, b = build_features(_toy_defcon()), build_features(raw)
    feats = feature_columns(a, defcon=True)
    assert set(DEFCON_FEATURES) <= set(feats)
    assert np.allclose(a[a.fixture == 102][feats].to_numpy(float), b[b.fixture == 102][feats].to_numpy(float),
                       equal_nan=True)


def test_defcon_missing_in_old_seasons_and_off_by_default():
    df = build_features(_toy())  # no defensive_contribution column, like 2023-24 and 2024-25
    assert df[DEFCON_FEATURES].isna().all().all()
    assert not set(DEFCON_FEATURES) & set(feature_columns(df))
