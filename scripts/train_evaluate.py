"""Day 2: tune LightGBM on 2024-25, walk-forward test on 2025-26, compare with baselines.

Writes results/day2_model.md (+ csv/png) and models/lgbm.txt (trained on all seasons, for the agent).
--final-only refits just that saved model on all seasons with the settings in models/lgbm_meta.json
(no grid search, evaluation or results/): the weekly update's training step.
"""

from __future__ import annotations

import json
import argparse
import os
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))

import matplotlib  # noqa: E402

matplotlib.use("Agg")
import matplotlib.pyplot as plt  # noqa: E402
import pandas as pd  # noqa: E402

from scout_iq.data import ROOT  # noqa: E402
from scout_iq.evaluate import (  # noqa: E402
    baseline_form5, baseline_season_avg, gw_bootstrap, per_gameweek_mae, permutation_importance, relevant_mask,
    score_table,
)
from scout_iq.features import (  # noqa: E402
    DEFAULT_DEFCON_MODE, DEFAULT_OWNERSHIP, DEFAULT_PRIORS, DEFAULT_VENUE, DEFCON_MODES, OWNERSHIP_FEATURES,
    PRIOR_MODES, TARGET, VENUE_FEATURES, feature_columns,
)
from scout_iq.priors import PRIOR_MATCHES, add_blend_features
from scout_iq.fpl_metrics import per_player_gw, pick_quality  # noqa: E402
from scout_iq.model import BASE_PARAMS, fit, fit_split, select_params, walk_forward  # noqa: E402

FEATURES = ROOT / "data" / "processed" / "features.parquet"
RESULTS = ROOT / "results"
MODELS = ROOT / "models"
TRAIN_S, VALID_S, DEFAULT_TEST_S = "2023-24", "2024-25", "2025-26"


def save_final(final, feats: list[str], dc_feats: list[str] | None, priors: str, prior_matches: float,
               params: dict, n_est: int, trained_on: list[str]) -> None:
    """Save the final model (a LGBMRegressor or a SplitModel) and lgbm_meta.json to models/."""
    MODELS.mkdir(exist_ok=True)
    main_model = final.main if dc_feats is not None else final
    has_defcon = dc_feats is not None and final.defcon is not None
    # Write every file under a temporary name first, then swap them in: a crash halfway leaves the
    # old model complete instead of a meta file pointing at a missing DEFCON model.
    tmp = {name: MODELS / f"{name}.tmp" for name in ("lgbm.txt", "lgbm_defcon.txt", "lgbm_meta.json")}
    main_model.booster_.save_model(str(tmp["lgbm.txt"]))
    if has_defcon:
        final.defcon.booster_.save_model(str(tmp["lgbm_defcon.txt"]))
    tmp["lgbm_meta.json"].write_text(json.dumps(
        {"features": feats, "defcon_features": dc_feats if has_defcon else None,
         "priors": priors, "prior_matches": prior_matches,
         "params": {k: v for k, v in params.items() if k != "n_jobs"},
         "n_estimators": n_est, "trained_on": trained_on}, indent=2))
    os.replace(tmp["lgbm.txt"], MODELS / "lgbm.txt")
    if has_defcon:
        os.replace(tmp["lgbm_defcon.txt"], MODELS / "lgbm_defcon.txt")
    os.replace(tmp["lgbm_meta.json"], MODELS / "lgbm_meta.json")
    if not has_defcon:  # only after the new meta (without DEFCON) is in place
        (MODELS / "lgbm_defcon.txt").unlink(missing_ok=True)


def final_only() -> None:
    """Refit the deployed model on every season with the saved settings (features, DEFCON split,
    hyperparameters, number of trees). Same result as the last step of a full run on the same data."""
    meta_path = MODELS / "lgbm_meta.json"
    if not meta_path.exists():
        sys.exit("--final-only needs models/lgbm_meta.json: run scripts/train_evaluate.py once without it.")
    meta = json.loads(meta_path.read_text())
    df = pd.read_parquet(FEATURES)
    if meta.get("prior_matches", PRIOR_MATCHES) != PRIOR_MATCHES:
        df = add_blend_features(df, k=meta["prior_matches"])
    feats, dc_feats = meta["features"], meta.get("defcon_features")
    missing = sorted(set(feats + (dc_feats or [])) - set(df.columns))
    if missing:
        sys.exit(f"features.parquet lacks {missing}: rebuild it (scripts/build_dataset.py) or run a full training.")
    params = {**meta["params"], "n_jobs": BASE_PARAMS["n_jobs"]}
    n_est = int(meta["n_estimators"])
    seasons = sorted(df.season.unique().tolist())
    print(f"Final model only: {len(feats)} features, DEFCON split: {dc_feats is not None}, "
          f"{n_est} trees, seasons {seasons[0]} to {seasons[-1]}")
    final = fit_split(df, feats, dc_feats, params, n_est) if dc_feats else fit(df, feats, params, n_est)
    save_final(final, feats, dc_feats, meta.get("priors", DEFAULT_PRIORS), meta.get("prior_matches", PRIOR_MATCHES),
               params, n_est, seasons)
    print(f"Saved {MODELS.relative_to(ROOT)}/lgbm.txt" + (" + lgbm_defcon.txt" if dc_feats else ""))


def main() -> None:
    ap = argparse.ArgumentParser(description="Tune, walk-forward evaluate and (optionally) save LightGBM.")
    ap.add_argument("--ownership", choices=sorted(OWNERSHIP_FEATURES), default=DEFAULT_OWNERSHIP)
    ap.add_argument("--venue", choices=sorted(VENUE_FEATURES), default=DEFAULT_VENUE,
                    help="home/away features: fixture strength (fx_*), venue-split form, both or none")
    ap.add_argument("--defcon", choices=DEFCON_MODES, default=DEFAULT_DEFCON_MODE,
                    help="defensive contributions (data from 2025-26): ignore, as features, or a split "
                         "model (points without DEFCON + 2 x P(threshold))")
    ap.add_argument("--priors", choices=list(PRIOR_MODES), default=DEFAULT_PRIORS,
                    help="player priors from the 2 previous seasons: none, prior columns, or those plus "
                         "season averages shrunk toward the prior")
    ap.add_argument("--prior-matches", type=float, default=PRIOR_MATCHES,
                    help="weight of the prior in the blended averages, in matches (experiments only)")
    ap.add_argument("--test-season", default=DEFAULT_TEST_S,
                    help="walk-forward season (2026-27 = the held-out current season, experiments only)")
    ap.add_argument("--seed", type=int, default=0,
                    help="LightGBM seed for the grid search and every fit (to measure seed noise)")
    ap.add_argument("--experiment", metavar="NAME",
                    help="write to results/experiments/NAME/ and don't save the deployed model")
    ap.add_argument("--final-only", action="store_true",
                    help="only refit the saved model on all seasons with models/lgbm_meta.json's settings "
                         "(the weekly update; no grid search, evaluation or results/)")
    args = ap.parse_args()
    if args.final_only:
        if len(sys.argv) > 2:
            ap.error("--final-only takes its settings from models/lgbm_meta.json: give no other options")
        final_only()
        return
    if not args.experiment and (args.test_season != DEFAULT_TEST_S or args.seed != 0
                                or args.prior_matches != PRIOR_MATCHES):
        ap.error("--test-season, --seed and --prior-matches are for experiments: add --experiment NAME")
    TEST_S = args.test_season
    
    out_dir = RESULTS / "experiments" / args.experiment if args.experiment else RESULTS
    out_dir.mkdir(parents=True, exist_ok=True)
    MODELS.mkdir(exist_ok=True)
    
    df = pd.read_parquet(FEATURES)
    if args.prior_matches != PRIOR_MATCHES:
        df = add_blend_features(df, k=args.prior_matches)
    cols = dict(ownership=args.ownership, venue=args.venue, priors=args.priors)
    feats = feature_columns(df, **cols, defcon=args.defcon == "features")
    dc_feats = feature_columns(df, **cols, defcon=True) if args.defcon == "split" else None

    def train(rows: pd.DataFrame):
        """-> (predict function on whole rows, fitted model)."""
        if dc_feats is not None:
            m = fit_split(rows, feats, dc_feats, params, n_est, seed=args.seed)
            return m.predict, m
        m = fit(rows, feats, params, n_est, seed=args.seed)
        return (lambda X: m.predict(X[feats])), m
    print(f"Ownership: {args.ownership}, venue: {args.venue}, defcon: {args.defcon}, priors: {args.priors} "
          f"(k={args.prior_matches:g}), test: {TEST_S}, seed: {args.seed} ({len(feats)} features) -> {out_dir.relative_to(ROOT)}")
    # RESULTS.mkdir(exist_ok=True)
    # MODELS.mkdir(exist_ok=True)

    # 1. Hyperparameters: train on 2023-24, validate on 2024-25. The test season is not touched.
    print(f"1/4 Selecting hyperparameters (train {TRAIN_S}, validate {VALID_S})")
    params, n_est, grid = select_params(df[df.season == TRAIN_S], df[df.season == VALID_S], feats, seed=args.seed)
    grid.to_csv(out_dir / "day2_grid.csv", index=False)
    print(grid.head(5).round(4).to_string(index=False))

    # 2. Walk-forward on the test season.
    print(f"2/4 Walk-forward evaluation on {TEST_S}")
    pred = walk_forward(df, TEST_S, feats, params, n_est, seed=args.seed, defcon_features=dc_feats)
    test = df[df.season == TEST_S]
    preds = {
        "LightGBM": pred.loc[test.index],
        "season average to date": baseline_season_avg(test),
        "form: mean of last 5": baseline_form5(test),
    }
    table = score_table(test, preds)
    table.to_csv(out_dir / "day2_scores.csv", index=False)
    out = test[["season", "GW", "fixture", "element", "name", "team_name", "position", TARGET]].copy()
    out["pred_lgbm"] = pred.loc[test.index]
    out["in_contention"] = relevant_mask(test)  # for scripts/compare_runs.py
    pred_dir = out_dir if args.experiment else ROOT / "data" / "processed"
    out.to_parquet(pred_dir / f"predictions_{TEST_S}.parquet", index=False)
    # out.to_parquet(ROOT / "data" / "processed" / f"predictions_{TEST_S}.parquet", index=False)

    # 3. FPL pick quality.
    pgw = per_player_gw(test, preds)
    picks = pick_quality(pgw, list(preds))
    picks.to_csv(out_dir / "day2_picks.csv", index=False)
    ci = gw_bootstrap(test, preds["LightGBM"], preds["season average to date"])
    ci.to_csv(out_dir / "day2_ci.csv", index=False)

    # 4. Feature importance: permutation importance on the second half of the test season, with a
    # model trained on everything before it. The first half is in training so that features which
    # only exist from 2025-26 (DEFCON) are learned and get measured.
    print("3/4 Feature importance")
    gws = sorted(test.GW.unique())
    mid_gw = gws[len(gws) // 2]
    predict_pre, _ = train(df[df.kickoff_time < test.loc[test.GW == mid_gw, "kickoff_time"].min()])
    later = test[(test.GW >= mid_gw) & relevant_mask(test)]
    rel = later.sample(n=min(15000, len(later)), random_state=0)
    imp = permutation_importance(predict_pre, rel, rel[TARGET], dc_feats or feats)
    imp.to_csv(out_dir / "day2_feature_importance.csv", index=False)

    # Final model on all seasons, for predictions in the agent.
    if not args.experiment:
        print("4/4 Training final model on all seasons")
        _, final = train(df)
        save_final(final, feats, dc_feats, args.priors, args.prior_matches, params, n_est,
                   sorted(df.season.unique().tolist()))
    else:
        print("4/4 Skipped final model (experiment run)")

    # Plots.
    fig, ax = plt.subplots(figsize=(9, 4))
    for name in ("LightGBM", "season average to date", "form: mean of last 5"):
        per_gameweek_mae(test, preds[name]).plot(ax=ax, label=name, marker="o", ms=3)
    ax.set(title=f"MAE per gameweek, {TEST_S} walk-forward (players in contention)",
           xlabel="Gameweek", ylabel="MAE (points)")
    ax.grid(alpha=0.3)
    ax.legend()
    fig.tight_layout()
    fig.savefig(out_dir / "day2_mae_per_gw.png", dpi=140)

    top = imp.head(15).iloc[::-1]
    fig, ax = plt.subplots(figsize=(7, 5))
    ax.barh(top.feature, top.RMSE_increase, color="#1f5fbf")
    ax.set(title="Permutation importance (RMSE increase when shuffled)", xlabel="RMSE increase (points)")
    ax.grid(alpha=0.3, axis="x")
    fig.tight_layout()
    fig.savefig(out_dir / "day2_feature_importance.png", dpi=140)

    # Report.
    rel_t = table[table.subset == "relevant"].set_index("method")[["MAE", "RMSE"]]
    all_t = table[table.subset == "all"].set_index("method")[["MAE", "RMSE"]]
    base = rel_t.loc["season average to date", "MAE"]
    gain = 100 * (base - rel_t.loc["LightGBM", "MAE"]) / base
    best_row = grid.iloc[0]
    md = [
        f"# Day 2: LightGBM vs baselines (ownership: {args.ownership}, venue: {args.venue}, "
        f"defcon: {args.defcon}, priors: {args.priors}"
        + (f" k={args.prior_matches:g}" if args.priors == "blend" else "")
        + f", test: {TEST_S}, seed: {args.seed})",
        "",
        f"Walk-forward on {TEST_S}: for every gameweek the model is retrained on all fixtures that",
        "kicked off before it, then predicts that gameweek. Hyperparameters were chosen on",
        f"{VALID_S} (trained on {TRAIN_S}) before the test season was touched.",
        "",
        f"**LightGBM improves MAE by {gain:.1f}% over the best baseline** for players in contention.",
        "",
        "## Players in contention",
        "",
        rel_t.round(3).to_markdown(),
        "",
        "## All rows",
        "",
        all_t.round(3).to_markdown(),
        "",
        "## LightGBM minus season average, 95% interval",
        "",
        "Paired bootstrap over gameweeks (2000 resamples, players in contention). Negative = LightGBM",
        "has the lower error; `p_a_better` is the share of resamples where it does.",
        "",
        ci.round(3).to_markdown(index=False),
        "",
        "## Picks (one row per player per gameweek, players in contention)",
        "",
        "`captain_pts_per_GW`: average actual points of each method's #1 pick. `top11_avg_pts`: average",
        "actual points of its 11 highest predictions. `spearman_rho`: rank correlation between predicted",
        "and actual points within each gameweek. `oracle` knows the results and shows the ceiling.",
        "",
        picks.round(3).to_markdown(index=False),
        "",
        "![MAE per gameweek](day2_mae_per_gw.png)",
        "",
        "## Feature importance",
        "",
        "Permutation importance: how much RMSE (and MAE) gets worse when one feature is shuffled, on the second",
        f"half of {TEST_S} (from GW{mid_gw}), with a model trained on every match before it.",
        "",
        imp.head(15).round(4).to_markdown(index=False),
        "",
        "![Feature importance](day2_feature_importance.png)",
        "",
        "## Hyperparameters",
        "",
        f"Chosen: num_leaves={int(best_row.num_leaves)}, min_child_samples={int(best_row.min_child_samples)},",
        f"n_estimators={int(best_row.n_estimators)} (early stopping), learning_rate={params['learning_rate']}.",
        "Full grid in `day2_grid.csv`.",
    ]
    (out_dir / "day2_model.md").write_text("\n".join(md) + "\n")
    print("\n".join(md[6:24]))
    print(picks.round(3).to_string(index=False))
    print(imp.head(10).round(4).to_string(index=False))


if __name__ == "__main__":
    main()
