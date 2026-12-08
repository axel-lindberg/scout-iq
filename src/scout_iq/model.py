"""LightGBM model: training, hyperparameter selection and walk-forward evaluation."""

from __future__ import annotations

import itertools
import time
import warnings
from dataclasses import dataclass

import lightgbm as lgb
import numpy as np
import pandas as pd

from .evaluate import mae, relevant_mask, rmse

warnings.filterwarnings("ignore", category=lgb.basic.LGBMDeprecationWarning if hasattr(lgb.basic, "LGBMDeprecationWarning") else DeprecationWarning)
warnings.filterwarnings("ignore", message=".*eval_set.*")
from .features import TARGET

BASE_PARAMS = {
    "objective": "regression",  # squared error -> predicts expected points, which is what FPL decisions need
    "learning_rate": 0.03,
    "min_child_samples": 50,
    "subsample": 0.8,
    "subsample_freq": 1,
    "colsample_bytree": 0.8,
    "reg_lambda": 1.0,
    "verbose": -1,
    "n_jobs": -1,
}

GRID = {
    "num_leaves": [15, 31, 63],
    "min_child_samples": [20, 50, 100],
}


def fit(train: pd.DataFrame, features: list[str], params: dict, n_estimators: int,
        seed: int = 0) -> lgb.LGBMRegressor:
    model = lgb.LGBMRegressor(**params, n_estimators=n_estimators, random_state=seed)
    model.fit(train[features], train[TARGET])
    return model


DEFCON_POINTS = 2       # points for reaching the defensive-contribution threshold in a match
DEFCON_MIN_ROWS = 2000  # fewer outfield rows with DEFCON data than this: no DEFCON term (0)


def defcon_points(df: pd.DataFrame) -> pd.Series:
    """DEFCON points earned in each row (0 in seasons before the rule)."""
    return DEFCON_POINTS * df["dc_hit"].fillna(0.0)


@dataclass
class SplitModel:
    """Expected points = E[points excluding DEFCON] + 2 x P(reaches the DEFCON threshold).

    DEFCON points exist only from 2025-26. One model on total points would have to learn the rule
    change from a minority of rows, so the regressor learns points without DEFCON (the same target in
    every season) and a classifier, trained on seasons with DEFCON data only, adds the new term.
    `main` / `defcon` are fitted sklearn models or Boosters loaded from disk. With too little DEFCON
    data `defcon` is None and `main` is trained on total points instead (see `fit_split`).
    """
    main: object
    defcon: object | None
    features: list[str]
    defcon_features: list[str]

    @property
    def all_features(self) -> list[str]:
        return list(dict.fromkeys([*self.features, *self.defcon_features]))

    def p_defcon(self, X: pd.DataFrame) -> np.ndarray:
        if self.defcon is None:
            return np.zeros(len(X))
        Xd = X[self.defcon_features]
        p = self.defcon.predict_proba(Xd)[:, 1] if hasattr(self.defcon, "predict_proba") else self.defcon.predict(Xd)
        return p * (1 - X["pos_GK"].to_numpy())  # goalkeepers can't earn DEFCON points

    def predict(self, X: pd.DataFrame) -> np.ndarray:
        return self.main.predict(X[self.features]) + DEFCON_POINTS * self.p_defcon(X)


def fit_split(train: pd.DataFrame, features: list[str], defcon_features: list[str], params: dict,
              n_estimators: int, seed: int = 0) -> SplitModel:
    dc = train[train["dc_hit"].notna() & (train["pos_GK"] == 0)]
    clf = None
    if len(dc) >= DEFCON_MIN_ROWS:
        # Same tree settings as the regressor (not tuned separately: 2024-25 has no DEFCON data).
        clf = lgb.LGBMClassifier(**{**params, "objective": "binary"}, n_estimators=n_estimators,
                                 random_state=seed)
        clf.fit(dc[defcon_features], dc["dc_hit"])
    # Without a classifier nothing adds DEFCON back, so the regressor keeps it in its target.
    target = train[TARGET] - defcon_points(train) if clf is not None else train[TARGET]
    main = lgb.LGBMRegressor(**params, n_estimators=n_estimators, random_state=seed)
    main.fit(train[features], target)
    return SplitModel(main, clf, features, defcon_features)


def select_params(train: pd.DataFrame, valid: pd.DataFrame, features: list[str],
                  seed: int = 0) -> tuple[dict, int, pd.DataFrame]:
    """Small grid search on players in contention.

    Early stopping and model choice use squared error (RMSE), the same loss the model optimises.
    Stopping on MAE instead rewards under-trained models that shrink every prediction towards the
    median, which looks good on MAE but is useless for ranking players.
    """
    rel = relevant_mask(valid)
    rows, best = [], None
    for leaves, mcs in itertools.product(GRID["num_leaves"], GRID["min_child_samples"]):
        params = {**BASE_PARAMS, "num_leaves": leaves, "min_child_samples": mcs}
        model = lgb.LGBMRegressor(**params, n_estimators=3000, random_state=seed)
        model.fit(
            train[features], train[TARGET],
            eval_set=[(valid.loc[rel, features], valid.loc[rel, TARGET])],
            eval_metric="l2",
            callbacks=[lgb.early_stopping(100, verbose=False)],
        )
        n = model.best_iteration_ or 3000
        p = pd.Series(model.predict(valid.loc[rel, features], num_iteration=n))
        y = valid.loc[rel, TARGET].reset_index(drop=True)
        score = rmse(y, p)
        rows.append({"num_leaves": leaves, "min_child_samples": mcs, "n_estimators": n,
                     "valid_RMSE": score, "valid_MAE": mae(y, p)})
        if best is None or score < best[0]:
            best = (score, params, n)
    return best[1], best[2], pd.DataFrame(rows).sort_values("valid_RMSE")


def walk_forward(df: pd.DataFrame, test_season: str, features: list[str], params: dict,
                 n_estimators: int, log=print, seed: int = 0,
                 defcon_features: list[str] | None = None) -> pd.Series:
    """For each gameweek of the test season, train on everything that kicked off earlier and predict it.

    With `defcon_features`, each gameweek's model is a `SplitModel` instead of one regressor.
    """
    preds = pd.Series(np.nan, index=df.index)
    test = df[df.season == test_season]
    for gw in sorted(test.GW.unique()):
        gw_rows = test[test.GW == gw]
        cutoff = gw_rows.kickoff_time.min()
        train = df[df.kickoff_time < cutoff]
        t0 = time.time()
        if defcon_features is None:
            model = fit(train, features, params, n_estimators, seed=seed)
            preds.loc[gw_rows.index] = model.predict(gw_rows[features])
        else:
            model = fit_split(train, features, defcon_features, params, n_estimators, seed=seed)
            preds.loc[gw_rows.index] = model.predict(gw_rows)
        log(f"  GW{gw:>2}: trained on {len(train):>6,} rows in {time.time() - t0:4.1f}s")
    return preds
