"""Multi-season player priors: what a player did in the previous seasons.

Rolling features restart every season, so in GW1 the model knows nothing about a player except
his price and position. A prior summarises his last `N_SEASONS` seasons (read from data/raw and
linked by the player's FPL `code`, which stays the same across seasons), weighted toward the most
recent. Those seasons ended before this one started, so priors can never leak this season's results.

Points are counted without DEFCON points: DEFCON only exists from 2025-26, so this keeps the same
meaning in every season (and matches the split model's regressor target). DEFCON activity gets its
own prior, `prior_dc90`, from seasons that have the data.
"""

from __future__ import annotations

import logging
from functools import lru_cache

import numpy as np
import pandas as pd

from . import data

log = logging.getLogger(__name__)

N_SEASONS = 2         # previous seasons used
SEASON_DECAY = 0.5    # weight of the season before last, relative to last season
MIN_MINUTES_P90 = 90  # fewer (weighted) minutes than this: per-90 priors are missing
DEFCON_POINTS = 2

PER_MATCH = {"pts": "pts_nodc", "mins": "minutes", "xgi": "expected_goal_involvements", "bps": "bps"}
PRIOR_FEATURES = [*(f"prior_{s}_pm" for s in PER_MATCH), "prior_pts90", "prior_xgi90",
                  "prior_start_rate", "prior_minutes", "prior_changed_team"]
PRIOR_DEFCON_FEATURES = ["prior_dc90"]
# Totals per season. A stat that wasn't recorded in some matches (xGI and starts in 2022-23 before
# GW16, DEFCON before 2025-26) is divided by its own matches/minutes, the ones where it was recorded.
_SUMS = ["rows", "minutes", "pts_nodc", "bps", "starts", "starts_rows", "expected_goal_involvements",
         "xgi_rows", "xgi_minutes", "dc", "dc_minutes"]


def previous_season(season: str) -> str | None:
    """'2025-26' -> '2024-25'; None for anything else."""
    try:
        y = int(season[:4])
    except ValueError:
        return None
    return f"{y - 1}-{str(y)[2:]}"


def season_totals(rows: pd.DataFrame) -> pd.DataFrame:
    """One played season's rows -> totals per player code, and the club he ended the season at."""
    from .features import DEFCON_COL, DEFCON_THRESHOLD  # features imports this module

    rows = rows[rows["total_points"].notna() & rows["player_code"].notna()].sort_values("kickoff_time")
    pos = rows["position"].replace({"GKP": "GK"})
    dc = rows[DEFCON_COL] if DEFCON_COL in rows else pd.Series(np.nan, index=rows.index)
    hit = (dc >= pos.map(DEFCON_THRESHOLD)).astype(float)  # goalkeepers: threshold NaN -> never
    xgi, starts = rows["expected_goal_involvements"], rows["starts"]
    t = pd.DataFrame({
        "code": rows["player_code"].astype(int), "rows": 1.0, "minutes": rows["minutes"],
        "pts_nodc": rows["total_points"] - DEFCON_POINTS * hit, "bps": rows["bps"],
        "starts": starts, "starts_rows": starts.notna().astype(float),
        "expected_goal_involvements": xgi, "xgi_rows": xgi.notna().astype(float),
        "xgi_minutes": rows["minutes"].where(xgi.notna(), 0.0),
        "dc": dc, "dc_minutes": rows["minutes"].where(dc.notna()),
        "team_code": rows["team_code"] if "team_code" in rows else np.nan,
    })
    out = t.groupby("code")[_SUMS].sum(min_count=1)
    no_dc = ["dc", "dc_minutes"]  # NaN = no DEFCON data at all that season
    out[[c for c in _SUMS if c not in no_dc]] = out[[c for c in _SUMS if c not in no_dc]].fillna(0.0)
    out["last_team_code"] = t.groupby("code")["team_code"].last()
    return out


def combine(seasons: list[pd.DataFrame], decay: float = SEASON_DECAY) -> pd.DataFrame:
    """Season totals, most recent first -> prior features per player code."""
    if not seasons:
        return pd.DataFrame(columns=[*PRIOR_FEATURES, *PRIOR_DEFCON_FEATURES, "last_team_code"])
    codes = pd.Index(sorted(set().union(*(s.index for s in seasons))), name="code")
    tot = pd.DataFrame(0.0, index=codes, columns=_SUMS)
    has_dc = pd.Series(False, index=codes)
    for i, s in enumerate(seasons):
        s = s.reindex(codes)
        has_dc |= s["dc"].notna()
        tot += (decay ** i) * s[_SUMS].fillna(0.0)
    p = pd.DataFrame(index=codes)

    def ratio(num: str, den: str, at_least: float = 0.0, scale: float = 1.0) -> pd.Series:
        d = tot[den]
        return scale * tot[num] / d.where((d > 0) & (d >= at_least))

    p["prior_pts_pm"] = ratio("pts_nodc", "rows")
    p["prior_mins_pm"] = ratio("minutes", "rows")
    p["prior_xgi_pm"] = ratio("expected_goal_involvements", "xgi_rows")
    p["prior_bps_pm"] = ratio("bps", "rows")
    p["prior_pts90"] = ratio("pts_nodc", "minutes", MIN_MINUTES_P90, 90)
    p["prior_xgi90"] = ratio("expected_goal_involvements", "xgi_minutes", MIN_MINUTES_P90, 90)
    p["prior_start_rate"] = ratio("starts", "starts_rows")
    p["prior_minutes"] = tot["minutes"]
    dc_mins = tot["dc_minutes"].where(has_dc & (tot["dc_minutes"] >= MIN_MINUTES_P90))
    p["prior_dc90"] = 90 * tot["dc"] / dc_mins
    # Club at the end of last season: a new club means a new role, so the prior is less reliable.
    p["last_team_code"] = seasons[0]["last_team_code"].reindex(codes)
    return p


def season_priors(season: str, n_seasons: int = N_SEASONS, decay: float = SEASON_DECAY) -> pd.DataFrame:
    """Priors for every player who played in the `n_seasons` before `season`, indexed by player code."""
    return _season_priors(season, int(n_seasons), float(decay))


@lru_cache(maxsize=None)
def _season_priors(season: str, n_seasons: int, decay: float) -> pd.DataFrame:
    seasons, s = [], season
    for _ in range(n_seasons):
        s = previous_season(s)
        if s is None or not (data.RAW_DIR / s / "merged_gw.csv").exists():
            break
        rows = data.load_season(s)
        if "player_code" not in rows:  # no players_raw.csv: players can't be linked
            break
        seasons.append(season_totals(rows))
    if not seasons:
        log.info("No earlier season on disk for %s: player priors are missing", season)
    return combine(seasons, decay)


def add_prior_features(df: pd.DataFrame) -> pd.DataFrame:
    """Merge each row's prior (by season and player code). Missing for new players and old seasons."""
    df = df.copy()
    cols = [*PRIOR_FEATURES, *PRIOR_DEFCON_FEATURES]
    out = pd.DataFrame(np.nan, index=df.index, columns=cols)
    if "player_code" in df:
        for season, idx in df.groupby("season").groups.items():
            pri = season_priors(season)
            if pri.empty:
                continue
            code = pd.to_numeric(df.loc[idx, "player_code"], errors="coerce").astype(float)
            got = pri.set_axis(pri.index.astype(float)).reindex(code.to_numpy())
            got.index = idx
            out.loc[idx, cols] = got.reindex(columns=cols).to_numpy(dtype=float)
            team = (pd.to_numeric(df.loc[idx, "team_code"], errors="coerce").astype(float)
                    if "team_code" in df else pd.Series(np.nan, index=idx))
            last = got["last_team_code"].astype(float)
            out.loc[idx, "prior_changed_team"] = (team != last).astype(float).where(last.notna() & team.notna())
    return pd.concat([df.drop(columns=cols, errors="ignore"), out.astype(float)], axis=1)


PRIOR_MATCHES = 6.0  # weight of the prior in the blended season averages, in matches
BLEND_FEATURES = [f"{s}_blend" for s in PER_MATCH]


def add_blend_features(df: pd.DataFrame, k: float = PRIOR_MATCHES) -> pd.DataFrame:
    """Season averages shrunk toward the prior: (k x prior + this season's sum) / (k + matches).

    The prior counts as `k` matches, so it dominates in August and fades as the season goes on.
    Without a prior this is the plain season average. `pts_season` includes DEFCON points from
    2025-26, the prior doesn't: a small inconsistency for defenders, left to the model.
    """
    df = df.copy()
    n = df["n_prev"].astype(float)
    for short in PER_MATCH:
        season_mean = df[f"{short}_season"]
        prior = df[f"prior_{short}_pm"]
        total = season_mean.fillna(0.0) * n
        blended = (k * prior + total) / (k + n)
        df[f"{short}_blend"] = blended.where(prior.notna(), season_mean)
    return df
