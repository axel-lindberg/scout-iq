# Day 2: LightGBM vs baselines (ownership: none, venue: strength, defcon: split, priors: blend k=6, test: 2025-26, seed: 0)

Walk-forward on 2025-26: for every gameweek the model is retrained on all fixtures that
kicked off before it, then predicts that gameweek. Hyperparameters were chosen on
2024-25 (trained on 2023-24) before the test season was touched.

**LightGBM improves MAE by 4.8% over the best baseline** for players in contention.

## Players in contention

| method                 |   MAE |   RMSE |
|:-----------------------|------:|-------:|
| LightGBM               | 1.898 |  2.735 |
| season average to date | 1.994 |  2.895 |
| form: mean of last 5   | 2.084 |  3.003 |

## All rows

| method                 |   MAE |   RMSE |
|:-----------------------|------:|-------:|
| LightGBM               | 1.019 |  1.933 |
| season average to date | 1.064 |  2.078 |
| form: mean of last 5   | 1.047 |  2.127 |

## LightGBM minus season average, 95% interval

Paired bootstrap over gameweeks (2000 resamples, players in contention). Negative = LightGBM
has the lower error; `p_a_better` is the share of resamples where it does.

| metric   |   diff |   ci_low |   ci_high |   p_a_better |   n_gw |
|:---------|-------:|---------:|----------:|-------------:|-------:|
| MAE      | -0.096 |   -0.129 |    -0.069 |            1 |     37 |
| RMSE     | -0.16  |   -0.223 |    -0.115 |            1 |     37 |

## Picks (one row per player per gameweek, players in contention)

`captain_pts_per_GW`: average actual points of each method's #1 pick. `top11_avg_pts`: average
actual points of its 11 highest predictions. `spearman_rho`: rank correlation between predicted
and actual points within each gameweek. `oracle` knows the results and shows the ceiling.

| method                 |   captain_pts_per_GW |   top11_avg_pts |   spearman_rho |
|:-----------------------|---------------------:|----------------:|---------------:|
| LightGBM               |                6.297 |           4.735 |          0.454 |
| season average to date |                6.216 |           4.526 |          0.376 |
| form: mean of last 5   |                4.811 |           4.187 |          0.365 |
| oracle                 |               17.189 |          12.666 |        nan     |

![MAE per gameweek](day2_mae_per_gw.png)

## Feature importance

Permutation importance: how much RMSE (and MAE) gets worse when one feature is shuffled, on the second
half of 2025-26 (from GW20), with a model trained on every match before it.

| feature       |   RMSE_increase |   MAE_increase |
|:--------------|----------------:|---------------:|
| mins_last3    |          0.0475 |         0.0498 |
| pts_blend     |          0.0197 |         0.0343 |
| pts_last3     |          0.0093 |         0.0117 |
| fx_cs_prob    |          0.0065 |         0.0054 |
| ict_last3     |          0.003  |         0.0055 |
| fx_xg_against |          0.003  |         0.0032 |
| bps_blend     |          0.0023 |         0.0179 |
| value         |          0.0022 |         0.0014 |
| xgi_season    |          0.0018 |         0.0004 |
| xgi_blend     |          0.0014 |        -0.0007 |
| prior_xgi90   |          0.0013 |        -0.0013 |
| pos_DEF       |          0.0011 |         0.0002 |
| pts_season    |          0.0011 |         0.0057 |
| dc_last3      |          0.001  |        -0.0048 |
| starts_last5  |          0.0009 |        -0.0013 |

![Feature importance](day2_feature_importance.png)

## Hyperparameters

Chosen: num_leaves=15, min_child_samples=100,
n_estimators=112 (early stopping), learning_rate=0.03.
Full grid in `day2_grid.csv`.
