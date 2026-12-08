# Day 2: LightGBM vs baselines (ownership: none, venue: strength, defcon: split, test: 2026-27, seed: 0)

Walk-forward on 2026-27: for every gameweek the model is retrained on all fixtures that
kicked off before it, then predicts that gameweek. Hyperparameters were chosen on
2024-25 (trained on 2023-24) before the test season was touched.

**LightGBM improves MAE by 8.3% over the best baseline** for players in contention.

## Players in contention

| method                 |   MAE |   RMSE |
|:-----------------------|------:|-------:|
| LightGBM               | 1.884 |  2.711 |
| season average to date | 2.055 |  2.997 |
| form: mean of last 5   | 2.07  |  3.022 |

## All rows

| method                 |   MAE |   RMSE |
|:-----------------------|------:|-------:|
| LightGBM               | 1.192 |  2.118 |
| season average to date | 1.256 |  2.358 |
| form: mean of last 5   | 1.246 |  2.37  |

## LightGBM minus season average, 95% interval

Paired bootstrap over gameweeks (2000 resamples, players in contention). Negative = LightGBM
has the lower error; `p_a_better` is the share of resamples where it does.

| metric   |   diff |   ci_low |   ci_high |   p_a_better |   n_gw |
|:---------|-------:|---------:|----------:|-------------:|-------:|
| MAE      | -0.171 |   -0.258 |    -0.1   |            1 |     13 |
| RMSE     | -0.286 |   -0.471 |    -0.154 |            1 |     13 |

## Picks (one row per player per gameweek, players in contention)

`captain_pts_per_GW`: average actual points of each method's #1 pick. `top11_avg_pts`: average
actual points of its 11 highest predictions. `spearman_rho`: rank correlation between predicted
and actual points within each gameweek. `oracle` knows the results and shows the ceiling.

| method                 |   captain_pts_per_GW |   top11_avg_pts |   spearman_rho |
|:-----------------------|---------------------:|----------------:|---------------:|
| LightGBM               |                7.308 |           4.685 |          0.461 |
| season average to date |                3.538 |           4.091 |          0.388 |
| form: mean of last 5   |                3.308 |           4.105 |          0.39  |
| oracle                 |               16.846 |          12.252 |        nan     |

![MAE per gameweek](day2_mae_per_gw.png)

## Feature importance

Permutation importance: how much RMSE (and MAE) gets worse when one feature is shuffled, on the second
half of 2026-27 (from GW8), with a model trained on every match before it.

| feature        |   RMSE_increase |   MAE_increase |
|:---------------|----------------:|---------------:|
| mins_last3     |          0.0529 |         0.0541 |
| pts_season     |          0.0154 |         0.0267 |
| pts_last3      |          0.0074 |         0.0014 |
| value          |          0.005  |         0.0068 |
| saves_last3    |          0.0038 |         0.0002 |
| opp_xgc_last5  |          0.0023 |         0.0018 |
| dc_last3       |          0.002  |        -0.0047 |
| xgi_season     |          0.0019 |        -0.0045 |
| fx_xg_against  |          0.0014 |         0.0037 |
| starts_last3   |          0.0011 |        -0.0025 |
| mins_last5     |          0.001  |         0.0038 |
| starts_last5   |          0.0009 |         0.0001 |
| opp_ga_last5   |          0.0009 |         0.0004 |
| ict_last5      |          0.0008 |        -0.0006 |
| played60_rate5 |          0.0008 |        -0.0002 |

![Feature importance](day2_feature_importance.png)

## Hyperparameters

Chosen: num_leaves=15, min_child_samples=100,
n_estimators=112 (early stopping), learning_rate=0.03.
Full grid in `day2_grid.csv`.
