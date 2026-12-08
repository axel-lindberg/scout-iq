"""Feature engineering.

Every feature for a row is computed ONLY from fixtures that kicked off before it
(rolling windows are shifted by one), so a model trained on these features never
sees the outcome it is asked to predict. `tests/test_features.py` checks this.
"""

from __future__ import annotations

import numpy as np
import pandas as pd

from .difficulty import pre_match_strength
from .priors import BLEND_FEATURES, PRIOR_DEFCON_FEATURES, PRIOR_FEATURES, add_blend_features, add_prior_features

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
# Defensive contributions (DEFCON), scored from 2025-26: 2 points for reaching the threshold in a match
# (DEF: clearances+blocks+interceptions+tackles >= 10; MID/FWD: the same plus recoveries >= 12).
# Older seasons have no such columns, so these features are missing (NaN) there.
DEFCON_COL = "defensive_contribution"
DEFCON_THRESHOLD = {"DEF": 10, "MID": 12, "FWD": 12}
DEFCON_FEATURES = ["dc_last3", "dc_last5", "dc_season", "dchit_last5", "dchit_season", "dc90_season"]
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

    df = _add_defcon_features(df)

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


def _add_defcon_features(df: pd.DataFrame) -> pd.DataFrame:
    """Rolling DEFCON count, threshold hit rate and count per 90 minutes, from earlier matches only."""
    if DEFCON_COL not in df.columns:
        df[DEFCON_COL] = np.nan
    dc = df[DEFCON_COL]
    threshold = df["position"].map(DEFCON_THRESHOLD)  # NaN for goalkeepers: they never score DEFCON
    df["dc_hit"] = (dc >= threshold).astype(float).where(dc.notna())
    grouped = df.groupby(["season", "element"], sort=False)
    for w in WINDOWS:
        df[f"dc_last{w}"] = _rolling_past(grouped[DEFCON_COL], w)
    df["dchit_last5"] = _rolling_past(grouped["dc_hit"], 5)
    df["dc_season"] = grouped[DEFCON_COL].transform(lambda s: s.shift(1).expanding().mean())
    df["dchit_season"] = grouped["dc_hit"].transform(lambda s: s.shift(1).expanding().mean())
    # Per 90 minutes: how active he is when on the pitch, separate from how much he plays.
    dc_sum = grouped[DEFCON_COL].transform(lambda s: s.shift(1).expanding().sum())
    mins = df["minutes"].where(dc.notna())
    min_sum = mins.groupby([df["season"], df["element"]]).transform(lambda s: s.shift(1).expanding().sum())
    df["dc90_season"] = (90 * dc_sum / min_sum.where(min_sum > 0)).astype(float)
    return df


def _team_table(df: pd.DataFrame) -> pd.DataFrame:
    """One row per team per fixture with rolling attack/defence form from past fixtures."""
    t = (
        df.groupby(["season", "fixture", "team_id"])
        .agg(kickoff_time=("kickoff_time", "first"), was_home=("was_home", "first"),
             gf=("team_goals_for", "first"), ga=("team_goals_against", "first"),
             xg=("expected_goals", "sum"), xgc=("expected_goals_conceded", "max"),
             n_xg=("expected_goals", "count"))
        .reset_index()
        .sort_values(["season", "team_id", "kickoff_time"])
    )
    t.loc[t.pop("n_xg") == 0, "xg"] = np.nan  # not recorded, not zero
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
    df = add_blend_features(add_prior_features(df))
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


DEFAULT_DEFCON = False
# How the model handles DEFCON points: ignore them, DEFCON features in the one model, or SplitModel
# (model.py): points without DEFCON + 2 x P(threshold) from a classifier on DEFCON seasons only.
DEFCON_MODES = ("off", "features", "split")
DEFAULT_DEFCON_MODE = "split"


# Player priors from earlier seasons (priors.py): none, the prior columns, or those plus season
# averages shrunk toward the prior (`*_blend`).
PRIOR_MODES = {
    "off": [],
    "raw": PRIOR_FEATURES,
    "blend": PRIOR_FEATURES + BLEND_FEATURES,
}
DEFAULT_PRIORS = "off"


def feature_columns(df: pd.DataFrame, ownership: str = DEFAULT_OWNERSHIP,
                    venue: str = DEFAULT_VENUE, defcon: bool = DEFAULT_DEFCON,
                    priors: str = DEFAULT_PRIORS) -> list[str]:
    """Columns a model is allowed to use (all known before kickoff)."""
    cols = ["n_prev", "value", "was_home", *OWNERSHIP_FEATURES[ownership], "played60_rate5"]
    cols += [c for c in df.columns if any(c.startswith(f"{s}_last") for s in PLAYER_STATS)]
    cols += [c for c in df.columns if c.endswith("_season") and c not in DEFCON_FEATURES]
    cols += [c for c in df.columns if c.startswith(("team_gf_", "team_ga_", "team_xg_", "team_xgc_",
                                                    "opp_gf_", "opp_ga_", "opp_xg_", "opp_xgc_"))
             and c.endswith("_last5")]
    cols += VENUE_FEATURES[venue]
    cols += PRIOR_MODES[priors]
    if defcon:
        cols += DEFCON_FEATURES
        if priors != "off":
            cols += PRIOR_DEFCON_FEATURES
    cols += [f"pos_{p}" for p in POSITIONS]
    return list(dict.fromkeys(cols))
