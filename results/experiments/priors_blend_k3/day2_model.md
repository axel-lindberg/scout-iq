# Day 2: LightGBM vs baselines (ownership: none, venue: strength, defcon: split, priors: blend k=3, test: 2025-26, seed: 0)

Walk-forward on 2025-26: for every gameweek the model is retrained on all fixtures that
kicked off before it, then predicts that gameweek. Hyperparameters were chosen on
2024-25 (trained on 2023-24) before the test season was touched.

**LightGBM improves MAE by 4.7% over the best baseline** for players in contention.

## Players in contention

| method                 |   MAE |   RMSE |
|:-----------------------|------:|-------:|
| LightGBM               | 1.9   |  2.734 |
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
| MAE      | -0.094 |   -0.128 |    -0.067 |            1 |     37 |
| RMSE     | -0.161 |   -0.225 |    -0.115 |            1 |     37 |

## Picks (one row per player per gameweek, players in contention)

`captain_pts_per_GW`: average actual points of each method's #1 pick. `top11_avg_pts`: average
actual points of its 11 highest predictions. `spearman_rho`: rank correlation between predicted
and actual points within each gameweek. `oracle` knows the results and shows the ceiling.

| method                 |   captain_pts_per_GW |   top11_avg_pts |   spearman_rho |
|:-----------------------|---------------------:|----------------:|---------------:|
| LightGBM               |                6.541 |           4.767 |          0.454 |
| season average to date |                6.216 |           4.526 |          0.376 |
| form: mean of last 5   |                4.811 |           4.187 |          0.365 |
| oracle                 |               17.189 |          12.666 |        nan     |

![MAE per gameweek](day2_mae_per_gw.png)

## Feature importance

Permutation importance: how much RMSE (and MAE) gets worse when one feature is shuffled, on the second
half of 2025-26 (from GW20), with a model trained on every match before it.

| feature       |   RMSE_increase |   MAE_increase |
|:--------------|----------------:|---------------:|
| mins_last3    |          0.0486 |         0.051  |
| pts_blend     |          0.0185 |         0.0347 |
| pts_last3     |          0.0089 |         0.0104 |
| fx_cs_prob    |          0.0086 |         0.0074 |
| xgi_blend     |          0.0024 |        -0.0011 |
| ict_last3     |          0.0022 |         0.0058 |
| value         |          0.0022 |         0.0015 |
| bps_blend     |          0.0017 |         0.0132 |
| prior_xgi90   |          0.0013 |        -0.0019 |
| fx_xg_against |          0.0013 |         0.0022 |
| threat_last3  |          0.0011 |        -0.0019 |
| starts_last5  |          0.001  |         0.0002 |
| saves_last3   |          0.0009 |        -0.0016 |
| mins_last5    |          0.0009 |         0.0014 |
| team_xg_last5 |          0.0008 |         0.0017 |

![Feature importance](day2_feature_importance.png)

## Hyperparameters

Chosen: num_leaves=15, min_child_samples=100,
n_estimators=112 (early stopping), learning_rate=0.03.
Full grid in `day2_grid.csv`.
