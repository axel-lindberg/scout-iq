# Day 2: LightGBM vs baselines (ownership: none, venue: strength, defcon: off, test: 2025-26, seed: 1)

Walk-forward on 2025-26: for every gameweek the model is retrained on all fixtures that
kicked off before it, then predicts that gameweek. Hyperparameters were chosen on
2024-25 (trained on 2023-24) before the test season was touched.

**LightGBM improves MAE by 5.8% over the best baseline** for players in contention.

## Players in contention

| method                 |   MAE |   RMSE |
|:-----------------------|------:|-------:|
| LightGBM               | 1.877 |  2.741 |
| season average to date | 1.994 |  2.895 |
| form: mean of last 5   | 2.084 |  3.003 |

## All rows

| method                 |   MAE |   RMSE |
|:-----------------------|------:|-------:|
| LightGBM               | 1.004 |  1.938 |
| season average to date | 1.064 |  2.078 |
| form: mean of last 5   | 1.047 |  2.127 |

## LightGBM minus season average, 95% interval

Paired bootstrap over gameweeks (2000 resamples, players in contention). Negative = LightGBM
has the lower error; `p_a_better` is the share of resamples where it does.

| metric   |   diff |   ci_low |   ci_high |   p_a_better |   n_gw |
|:---------|-------:|---------:|----------:|-------------:|-------:|
| MAE      | -0.116 |   -0.148 |    -0.09  |            1 |     37 |
| RMSE     | -0.154 |   -0.219 |    -0.108 |            1 |     37 |

## Picks (one row per player per gameweek, players in contention)

`captain_pts_per_GW`: average actual points of each method's #1 pick. `top11_avg_pts`: average
actual points of its 11 highest predictions. `spearman_rho`: rank correlation between predicted
and actual points within each gameweek. `oracle` knows the results and shows the ceiling.

| method                 |   captain_pts_per_GW |   top11_avg_pts |   spearman_rho |
|:-----------------------|---------------------:|----------------:|---------------:|
| LightGBM               |                6.432 |           4.848 |          0.452 |
| season average to date |                6.216 |           4.526 |          0.376 |
| form: mean of last 5   |                4.811 |           4.187 |          0.365 |
| oracle                 |               17.189 |          12.666 |        nan     |

![MAE per gameweek](day2_mae_per_gw.png)

## Feature importance

Permutation importance: how much RMSE (and MAE) gets worse when one feature is shuffled, on the second
half of 2025-26 (from GW20), with a model trained on every match before it.

| feature       |   RMSE_increase |   MAE_increase |
|:--------------|----------------:|---------------:|
| mins_last3    |          0.0661 |         0.0727 |
| pts_season    |          0.0316 |         0.0421 |
| pts_last3     |          0.0167 |         0.0121 |
| fx_cs_prob    |          0.0103 |         0.0074 |
| value         |          0.004  |         0.0054 |
| ict_last3     |          0.0031 |         0.0053 |
| team_xg_last5 |          0.002  |         0.003  |
| mins_last5    |          0.0018 |         0.0022 |
| fx_xg_against |          0.0016 |         0.0016 |
| xgi_season    |          0.0014 |        -0.0002 |
| bps_season    |          0.0009 |         0.0158 |
| mins_season   |          0.0009 |         0.003  |
| threat_last3  |          0.0007 |        -0.0034 |
| opp_xgc_last5 |          0.0007 |         0.0006 |
| starts_last3  |          0.0007 |        -0.0022 |

![Feature importance](day2_feature_importance.png)

## Hyperparameters

Chosen: num_leaves=15, min_child_samples=100,
n_estimators=115 (early stopping), learning_rate=0.03.
Full grid in `day2_grid.csv`.
