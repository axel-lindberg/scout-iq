# Day 2: LightGBM vs baselines (ownership: none, venue: strength, defcon: split, priors: off, test: 2026-27, seed: 0)

Walk-forward on 2026-27: for every gameweek the model is retrained on all fixtures that
kicked off before it, then predicts that gameweek. Hyperparameters were chosen on
2024-25 (trained on 2023-24) before the test season was touched.

**LightGBM improves MAE by 8.2% over the best baseline** for players in contention.

## Players in contention

| method                 |   MAE |   RMSE |
|:-----------------------|------:|-------:|
| LightGBM               | 1.887 |  2.712 |
| season average to date | 2.055 |  2.997 |
| form: mean of last 5   | 2.07  |  3.022 |

## All rows

| method                 |   MAE |   RMSE |
|:-----------------------|------:|-------:|
| LightGBM               | 1.192 |  2.119 |
| season average to date | 1.256 |  2.358 |
| form: mean of last 5   | 1.246 |  2.37  |

## LightGBM minus season average, 95% interval

Paired bootstrap over gameweeks (2000 resamples, players in contention). Negative = LightGBM
has the lower error; `p_a_better` is the share of resamples where it does.

| metric   |   diff |   ci_low |   ci_high |   p_a_better |   n_gw |
|:---------|-------:|---------:|----------:|-------------:|-------:|
| MAE      | -0.168 |   -0.257 |    -0.096 |            1 |     13 |
| RMSE     | -0.285 |   -0.475 |    -0.151 |            1 |     13 |

## Picks (one row per player per gameweek, players in contention)

`captain_pts_per_GW`: average actual points of each method's #1 pick. `top11_avg_pts`: average
actual points of its 11 highest predictions. `spearman_rho`: rank correlation between predicted
and actual points within each gameweek. `oracle` knows the results and shows the ceiling.

| method                 |   captain_pts_per_GW |   top11_avg_pts |   spearman_rho |
|:-----------------------|---------------------:|----------------:|---------------:|
| LightGBM               |                6     |           4.699 |          0.464 |
| season average to date |                3.538 |           4.091 |          0.388 |
| form: mean of last 5   |                3.308 |           4.105 |          0.39  |
| oracle                 |               16.846 |          12.252 |        nan     |

![MAE per gameweek](day2_mae_per_gw.png)

## Feature importance

Permutation importance: how much RMSE (and MAE) gets worse when one feature is shuffled, on the second
half of 2026-27 (from GW8), with a model trained on every match before it.

| feature        |   RMSE_increase |   MAE_increase |
|:---------------|----------------:|---------------:|
| mins_last3     |          0.0615 |         0.0624 |
| pts_season     |          0.0159 |         0.0289 |
| value          |          0.007  |         0.0051 |
| pts_last3      |          0.0036 |        -0.0008 |
| saves_last3    |          0.0034 |        -0.0001 |
| opp_xgc_last5  |          0.0021 |         0.0012 |
| starts_last3   |          0.0017 |        -0.0041 |
| dc_last3       |          0.0015 |        -0.0052 |
| ict_last5      |          0.0013 |        -0      |
| opp_ga_last5   |          0.0012 |         0.0008 |
| team_xg_last5  |          0.001  |         0.0014 |
| saves_last5    |          0.0007 |         0.0001 |
| opp_gf_last5   |          0.0007 |         0.0007 |
| xg_last5       |          0.0007 |         0.0005 |
| played60_rate5 |          0.0005 |        -0.0004 |

![Feature importance](day2_feature_importance.png)

## Hyperparameters

Chosen: num_leaves=15, min_child_samples=100,
n_estimators=117 (early stopping), learning_rate=0.03.
Full grid in `day2_grid.csv`.
