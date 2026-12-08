"""Feature engineering.

Every feature for a row is computed ONLY from fixtures that kicked off before it
(rolling windows are shifted by one), so a model trained on these features never
sees the outcome it is asked to predict. `tests/test_features.py` checks this.
"""

from __future__ import annotations

import numpy as np
import pandas as pd

from .difficulty import pre_match_strength

TARGET = "total_points"

# Per-player stats to summarise over recent fixtures.
PLAYER_STATS = {
    "pts": "total_points",
    "mins": "minutes",
    "starts": "starts",
    "xg": "expected_goals",
    "xa": "expected_assists",
    "xgi": "expected_goal_involvements",
    "goals": "goals_scored",
    "assists": "assists",
    "cs": "clean_sheets",
    "bonus": "bonus",
    "bps": "bps",
    "ict": "ict_index",
    "threat": "threat",
    "creativity": "creativity",
    "influence": "influence",
    "saves": "saves",
}
WINDOWS = (3, 5)

POSITIONS = ["GK", "DEF", "MID", "FWD"]
VENUE_PRIOR = 3.0  # venue-split form is shrunk toward the team's all-venue form by this many matches

def _rolling_past(g: pd.core.groupby.SeriesGroupBy, window: int) -> pd.Series:
    """Mean over the previous `window` rows of each group, excluding the current row."""
    return g.transform(lambda s: s.shift(1).rolling(window, min_periods=1).mean())


def add_player_features(df: pd.DataFrame) -> pd.DataFrame:
    df = df.sort_values(["season", "element", "kickoff_time", "fixture"]).copy()
    keys = ["season", "element"]
    grouped = df.groupby(keys, sort=False)

    df["n_prev"] = grouped.cumcount()  # fixtures already played this season
    for short, col in PLAYER_STATS.items():
        g = grouped[col]
        for w in WINDOWS:
            df[f"{short}_last{w}"] = _rolling_past(g, w)
    # Season-to-date averages (expanding, excluding current row).
    for short in ("pts", "mins", "xgi", "bps"):
        col = PLAYER_STATS[short]
        df[f"{short}_season"] = grouped[col].transform(lambda s: s.shift(1).expanding().mean())

    played60 = (df["minutes"] >= 60).astype(float)
    df["played60_rate5"] = played60.groupby([df["season"], df["element"]]).transform(
        lambda s: s.shift(1).rolling(5, min_periods=1).mean()
    )
    df["log_selected"] = np.log1p(df["selected"].clip(lower=0))
    
    per_gw = (
        df.groupby(["season", "element", "GW"], sort=False)["selected"]
          .first()
          .reset_index()
          .sort_values(["season", "element", "GW"])
    )
    per_gw["selected_prev"] = (
        per_gw.groupby(["season", "element"])["selected"]
        .shift(1)
    )
    df = df.merge(per_gw[["season", "element", "GW", "selected_prev"]], on=["season", "element", "GW"], how="left")
    df["log_selected_prev"] = np.log1p(df["selected_prev"].clip(lower=0))
    
    return df


def _team_table(df: pd.DataFrame) -> pd.DataFrame:
    """One row per team per fixture with rolling attack/defence form from past fixtures."""
    t = (
        df.groupby(["season", "fixture", "team_id"])
        .agg(kickoff_time=("kickoff_time", "first"), was_home=("was_home", "first"),
             gf=("team_goals_for", "first"), ga=("team_goals_against", "first"),
             xg=("expected_goals", "sum"), xgc=("expected_goals_conceded", "max"))
        .reset_index()
        .sort_values(["season", "team_id", "kickoff_time"])
    )
    g = t.groupby(["season", "team_id"], sort=False)
    for col in ("gf", "ga", "xg", "xgc"):
        t[f"{col}_last5"] = _rolling_past(g[col], 5)
    # Season form at this match's venue (home form for a home match), shrunk toward all-venue form.
    gv = t.groupby(["season", "team_id", "was_home"], sort=False)
    for col in ("xg", "xgc"):
        overall = g[col].transform(lambda s: s.shift(1).expanding().mean())
        v_sum = gv[col].transform(lambda s: s.shift(1).expanding().sum()).fillna(0.0)
        v_n = gv[col].transform(lambda s: s.shift(1).expanding().count()).fillna(0.0)
        t[f"{col}_venue"] = (v_sum + VENUE_PRIOR * overall) / (v_n + VENUE_PRIOR)
    keep = [c for c in t.columns if c.endswith(("_last5", "_venue"))]
    return t[["season", "fixture", "team_id", *keep]]


def add_team_features(df: pd.DataFrame) -> pd.DataFrame:
    t = _team_table(df)
    stats = [c for c in t.columns if c.endswith(("_last5", "_venue"))]
    own = t.rename(columns={c: f"team_{c}" for c in stats})
    opp = t.rename(columns={"team_id": "opponent_team", **{c: f"opp_{c}" for c in stats}})
    df = df.merge(own, on=["season", "fixture", "team_id"], how="left")
    df = df.merge(opp, on=["season", "fixture", "opponent_team"], how="left")
    # Venue-adjusted expected goals for this match (difficulty.py's strengths, earlier matches only).
    df = df.merge(pre_match_strength(df), on=["season", "fixture", "team_id"], how="left")
    return df


def add_position(df: pd.DataFrame) -> pd.DataFrame:
    df = df.copy()
    df["position"] = df["position"].replace({"GKP": "GK"})
    for p in POSITIONS:
        df[f"pos_{p}"] = (df["position"] == p).astype(int)
    return df


def build_features(raw: pd.DataFrame) -> pd.DataFrame:
    df = add_position(raw)
    df = add_player_features(df)
    df = add_team_features(df)
    return df.sort_values(["kickoff_time", "fixture", "element"]).reset_index(drop=True)

DEFAULT_OWNERSHIP = "none"
OWNERSHIP_FEATURES = {
    "current": ["log_selected"],
    "prev": ["log_selected_prev"],
    "none": [],
}

DEFAULT_VENUE = "strength"
FIXTURE_STRENGTH = ["fx_xg_for", "fx_xg_against", "fx_cs_prob"]
VENUE_SPLIT = ["team_xg_venue", "team_xgc_venue", "opp_xg_venue", "opp_xgc_venue"]
VENUE_FEATURES = {
    "none": [],
    "strength": FIXTURE_STRENGTH,
    "split": VENUE_SPLIT,
    "both": FIXTURE_STRENGTH + VENUE_SPLIT,
}


def feature_columns(df: pd.DataFrame, ownership: str = DEFAULT_OWNERSHIP,
                    venue: str = DEFAULT_VENUE) -> list[str]:
    """Columns a model is allowed to use (all known before kickoff)."""
    cols = ["n_prev", "value", "was_home", *OWNERSHIP_FEATURES[ownership], "played60_rate5"]
    cols += [c for c in df.columns if any(c.startswith(f"{s}_last") for s in PLAYER_STATS)]
    cols += [c for c in df.columns if c.endswith("_season")]
    cols += [c for c in df.columns if c.startswith(("team_gf_", "team_ga_", "team_xg_", "team_xgc_",
                                                    "opp_gf_", "opp_ga_", "opp_xg_", "opp_xgc_"))
             and c.endswith("_last5")]
    cols += VENUE_FEATURES[venue]
    cols += [f"pos_{p}" for p in POSITIONS]
    return list(dict.fromkeys(cols))
