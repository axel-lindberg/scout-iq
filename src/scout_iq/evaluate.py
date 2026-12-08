"""Baselines and evaluation helpers."""

from __future__ import annotations

import numpy as np
import pandas as pd

from .features import TARGET


def baseline_form5(df: pd.DataFrame) -> pd.Series:
    """Average points over the player's last 5 fixtures; 0 with no history this season."""
    return df["pts_last5"].fillna(0.0)


def baseline_season_avg(df: pd.DataFrame) -> pd.Series:
    return df["pts_season"].fillna(0.0)


def relevant_mask(df: pd.DataFrame) -> pd.Series:
    """Players actually in contention: played minutes in at least one of their last 3 fixtures.

    Most rows in FPL data are squad players who never play and score 0. Predicting 0
    for them is trivial and makes every model look good, so we report this subset too.
    """
    return df["mins_last3"].fillna(0) > 0


def mae(y_true: pd.Series, y_pred: pd.Series) -> float:
    return float(np.mean(np.abs(y_true.to_numpy() - y_pred.to_numpy())))


def rmse(y_true: pd.Series, y_pred: pd.Series) -> float:
    return float(np.sqrt(np.mean((y_true.to_numpy() - y_pred.to_numpy()) ** 2)))


def score_table(df: pd.DataFrame, preds: dict[str, pd.Series]) -> pd.DataFrame:
    """MAE/RMSE per prediction method on all rows and on the relevant subset."""
    rel = relevant_mask(df)
    rows = []
    for name, p in preds.items():
        ok = p.notna()
        for subset, m in (("all", ok), ("relevant", ok & rel)):
            rows.append({
                "method": name, "subset": subset, "n": int(m.sum()),
                "MAE": mae(df.loc[m, TARGET], p[m]), "RMSE": rmse(df.loc[m, TARGET], p[m]),
            })
    return pd.DataFrame(rows)


def per_gameweek_mae(df: pd.DataFrame, pred: pd.Series, relevant_only: bool = True) -> pd.Series:
    m = relevant_mask(df) if relevant_only else pd.Series(True, index=df.index)
    err = (df[TARGET] - pred).abs()[m]
    return err.groupby(df.loc[m, "GW"]).mean()


def gw_bootstrap(df: pd.DataFrame, pred_a: pd.Series, pred_b: pd.Series, n_boot: int = 2000,
                 seed: int = 0, relevant_only: bool = True) -> pd.DataFrame:
    """Paired bootstrap over gameweeks of the error difference `a - b` (negative = a is better).

    Rows in one gameweek share fixtures, injuries and luck, so they are not independent: we resample
    whole gameweeks with replacement, recompute MAE and RMSE of both methods on the resample and keep
    the difference. Returns one row per metric: point estimate, 95% interval, share of resamples
    where a is better.
    """
    m = relevant_mask(df) if relevant_only else pd.Series(True, index=df.index)
    m &= pred_a.notna() & pred_b.notna()
    y = df.loc[m, TARGET]
    gw = df.loc[m, "GW"]
    parts = pd.DataFrame({
        "abs_a": (y - pred_a[m]).abs(), "abs_b": (y - pred_b[m]).abs(),
        "sq_a": (y - pred_a[m]) ** 2, "sq_b": (y - pred_b[m]) ** 2, "n": 1.0,
    }).groupby(gw).sum()  # per-gameweek sums, so a resample is a weighted sum of these rows
    sums = parts.to_numpy()
    rng = np.random.default_rng(seed)
    counts = rng.multinomial(len(parts), np.full(len(parts), 1 / len(parts)), size=n_boot)
    boot = counts @ sums  # (n_boot, 5): resampled sums
    full = sums.sum(axis=0)

    def metrics(s: np.ndarray) -> dict[str, np.ndarray]:
        abs_a, abs_b, sq_a, sq_b, n = (s[..., i] for i in range(5))
        return {"MAE": abs_a / n - abs_b / n, "RMSE": np.sqrt(sq_a / n) - np.sqrt(sq_b / n)}

    point, dist = metrics(full), metrics(boot)
    return pd.DataFrame([
        {"metric": k, "diff": float(point[k]), "ci_low": float(np.quantile(dist[k], 0.025)),
         "ci_high": float(np.quantile(dist[k], 0.975)), "p_a_better": float(np.mean(dist[k] < 0)),
         "n_gw": len(parts)}
        for k in point
    ])


def permutation_importance(predict, X: pd.DataFrame, y: pd.Series, features: list[str], n_repeats: int = 3,
                           seed: int = 0) -> pd.DataFrame:
    """MAE and RMSE increase when one feature is shuffled, averaged over `n_repeats` shuffles.

    Sorted by RMSE, the loss the model is trained and chosen on: a feature that moves predictions
    toward the mean (e.g. DEFCON, a 0-or-2 bonus) can lower RMSE while raising MAE.
    `predict` takes the whole frame `X`, so it works for a model made of several parts.
    """
    rng = np.random.default_rng(seed)

    def errors(frame: pd.DataFrame) -> tuple[float, float]:
        p = pd.Series(predict(frame), index=y.index)
        return mae(y, p), rmse(y, p)

    base_mae, base_rmse = errors(X)
    rows = []
    for f in features:
        incr = []
        for _ in range(n_repeats):
            Xp = X.copy()
            Xp[f] = rng.permutation(Xp[f].to_numpy())
            m, r = errors(Xp)
            incr.append((m - base_mae, r - base_rmse))
        mean = np.mean(incr, axis=0)
        rows.append({"feature": f, "RMSE_increase": float(mean[1]), "MAE_increase": float(mean[0])})
    return pd.DataFrame(rows).sort_values("RMSE_increase", ascending=False)


RUN_KEYS = ["season", "GW", "fixture", "element"]


def paired_runs(a: pd.DataFrame, b: pd.DataFrame) -> pd.DataFrame:
    """Join two runs' prediction files row by row -> `pred_lgbm_a`, `pred_lgbm_b`, `mins_last3`.

    Both runs must cover exactly the same rows with the same "in contention" flag; otherwise the
    comparison would silently use a subset (e.g. runs made after different gameweeks).
    """
    ka, kb = a.set_index(RUN_KEYS).index, b.set_index(RUN_KEYS).index
    if not ka.is_unique or not kb.is_unique:
        raise ValueError("a run has duplicate rows")
    if not ka.sort_values().equals(kb.sort_values()):
        only_a, only_b = len(ka.difference(kb)), len(kb.difference(ka))
        raise ValueError(f"runs cover different rows ({only_a} only in A, {only_b} only in B): "
                         "re-run both on the same data")
    df = a.merge(b[[*RUN_KEYS, "pred_lgbm", "in_contention"]], on=RUN_KEYS, suffixes=("_a", "_b"),
                 validate="one_to_one")
    if not (df["in_contention_a"] == df["in_contention_b"]).all():
        raise ValueError("runs disagree on which players are in contention: different feature data")
    df["in_contention"] = df.pop("in_contention_a")
    df = df.drop(columns="in_contention_b")
    df["mins_last3"] = df["in_contention"].astype(float)  # gw_bootstrap's contention mask reads this
    return df
