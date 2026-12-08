# Plan: decision backtest

Status: planned 2026-12-08, not started. Branch `decision-backtest`, off `multi-season-priors`
(it needs the 2022-23 data and the retrained model; rebase onto main once that PR is merged).

## Goal

Score what the app actually decides, not per-row error: replay a past season gameweek by gameweek,
let `team.py` manage a squad from the predictions available at each deadline, and add up the real
FPL points it would have scored. Main questions:

1. How many points does the model-driven manager score in a season, against simple strategies?
2. Does a better model (lower RMSE) turn into more points? If a 0.003 RMSE change is invisible
   here, feature tinkering can stop for good.
3. How fast does accuracy fall 1-5 gameweeks ahead (the "horizon accuracy" next step)? That
   comes for free from the same predictions.

## Rules the backtest must respect

- **No leakage.** The decision for GW g uses a model trained on matches that kicked off before
  GW g's first kickoff, and features with form frozen at that point for every target GW g..g+4.
  This is `upcoming.upcoming_features()` (one build per slot) fed with history before the cutoff,
  not the walk-forward predictions in `predictions_<season>.parquet`: those use form up to each
  match and would leak 1-4 gameweeks of future form.
- **Seasons.** Policy settings (for example the minimum gain before making a transfer) are chosen
  on 2024-25 and reported on 2025-26. 2026-27 stays untouched (partial, the only clean test left).
- **Deterministic.** Same inputs, same squad history: ties broken by element id, fixed seeds.

## Pieces

### 1. Predictions as of each deadline (`src/scout_iq/backtest.py`)

`deadline_predictions(raw, season, gw, predictor) -> by_gw table` (element, GW, xpts) for GW
g..g+4, with history = rows before GW g's first kickoff.

- Model: the deployed configuration (split model, `feature_columns` defaults, hyperparameters from
  `models/lgbm_meta.json`), retrained on every row before the cutoff.
- Baselines through the same interface: season average to date, form (last 5), and an
  oracle (actual points), for the upper bound.
- About 38 retrains plus 5 feature builds per gameweek: likely 10-15 min a season. Cache in
  `data/processed/backtest/<season>_<predictor>.parquet`. Training runs one at a time (CLAUDE.md).
- Horizon accuracy: MAE/RMSE by k = 0..4 gameweeks ahead from this table, players in contention.

### 2. Season simulator

`simulate(season, preds, policy) -> per-GW log`: squad, bank, free transfers, transfers, hits,
XI, captain, actual points.

- **Prices.** `value` per player per gameweek from `merged_gw.csv`. Selling price follows FPL:
  purchase price + half of any rise, rounded down to £0.1m. Unlike the live app, we know purchase
  prices here. `suggest_transfers` takes today's prices for outgoing players: add an optional
  `sell_prices` argument.
- **Free transfers.** Same roll-over as `plan.planStates` in the frontend: left + 1, max 5,
  1 after a hit. 4 points per extra transfer.
- **Scoring.** Real points of the XI, plus the captain's again. The vice-captain takes over if
  the captain played 0 minutes. Auto-subs in bench order when a starter played 0 minutes, keeping
  a legal formation (bench GK only for the GK). Double gameweeks sum, blanks score 0.
- **Initial squad.** All policies start from the same squad: the best legal 15 for GW1-5 summed,
  from `perfect_squad` with a `horizon` option (objective: summed xPts, XI and captain chosen on
  the sum). Also report runs starting from GW6, 11, 16... to get more than one season path.
- **Chips** (wildcard, free hit, bench boost, triple captain): left out at first and stated in the
  report.

### 3. Policies

Each one runs from the same start with its own predictions:

- `hold`: never transfer; best XI and captain each gameweek from the model.
- `model`: each gameweek run `analyze_squad` (5-GW horizon); make the best single or pair transfer
  if its net gain (after hits) is above a threshold, otherwise roll the free transfer. The
  threshold (for example 0 / 1 / 2 points) is chosen on 2024-25.
- `baseline`: the same policy fed with season-average predictions.
- `oracle`: the same policy fed with actual points. This is the ceiling for this policy, not the
  best possible manager.

### 4. Script and report

`scripts/backtest.py --season 2025-26 --policy model --predictor lgbm --experiment NAME` writes
`results/backtest/NAME/` (`backtest.md`, `per_gw.csv`, `squads.csv`). The report shows:

- total points and points per GW for each policy;
- hits taken, transfers made, and captain points;
- the paired difference against `hold` and `baseline`, with the gameweek bootstrap;
- the horizon-accuracy table.

Where it's available, compare with the average manager's score (FPL `events[].average_entry_score`
for the current season only, so probably not for past seasons).

### 5. Tests (`tests/test_backtest.py`, toy data, no network, no `data/raw`)

- Selling price rounding (a rise of 0.1 keeps the purchase price, 0.3 gives +0.1).
- Auto-subs: bench order and keeping a legal formation; the vice-captain takes over.
- Free transfers roll and cap; a hit costs 4.
- Leakage: changing results in GW g or later never changes the predictions for the GW g decision.
- Determinism: two runs give the same log.

## Known limits (state them in the report)

- **No historical availability.** FPL's chance of playing and the injury news are snapshots of
  today, so past gameweeks have none. The backtest manager sees injured players as available, while
  the live app scales by chance of playing, so live decisions should be somewhat better. Every
  policy is compared on the same footing.
- **One path per season.** Path dependence makes a single season total noisy, so use paired
  per-gameweek points, several start gameweeks, and 2024-25 + 2025-26.
- **No chips, no price-change timing** (prices taken at each gameweek, not intraday).

## Order of work

1. Deadline predictions + horizon-accuracy table (useful on their own; answers question 3).
2. Simulator with `hold`, then `model`, tests alongside.
3. Baseline and oracle policies; choose the threshold on 2024-25; report on 2025-26.
4. Update CLAUDE.md (architecture, commands, decisions log, headline) and the README results.
