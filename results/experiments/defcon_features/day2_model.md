# Day 2: LightGBM vs baselines (ownership: none, venue: strength, defcon: features, test: 2025-26, seed: 0)

Walk-forward on 2025-26: for every gameweek the model is retrained on all fixtures that
kicked off before it, then predicts that gameweek. Hyperparameters were chosen on
2024-25 (trained on 2023-24) before the test season was touched.

**LightGBM improves MAE by 5.6% over the best baseline** for players in contention.

## Players in contention

| method                 |   MAE |   RMSE |
|:-----------------------|------:|-------:|
| LightGBM               | 1.882 |  2.736 |
| season average to date | 1.994 |  2.895 |
| form: mean of last 5   | 2.084 |  3.003 |

## All rows

| method                 |   MAE |   RMSE |
|:-----------------------|------:|-------:|
| LightGBM               | 1.008 |  1.936 |
| season average to date | 1.064 |  2.078 |
| form: mean of last 5   | 1.047 |  2.127 |

## LightGBM minus season average, 95% interval

Paired bootstrap over gameweeks (2000 resamples, players in contention). Negative = LightGBM
has the lower error; `p_a_better` is the share of resamples where it does.

| metric   |   diff |   ci_low |   ci_high |   p_a_better |   n_gw |
|:---------|-------:|---------:|----------:|-------------:|-------:|
| MAE      | -0.111 |   -0.144 |    -0.085 |            1 |     37 |
| RMSE     | -0.159 |   -0.223 |    -0.112 |            1 |     37 |

## Picks (one row per player per gameweek, players in contention)

`captain_pts_per_GW`: average actual points of each method's #1 pick. `top11_avg_pts`: average
actual points of its 11 highest predictions. `spearman_rho`: rank correlation between predicted
and actual points within each gameweek. `oracle` knows the results and shows the ceiling.

| method                 |   captain_pts_per_GW |   top11_avg_pts |   spearman_rho |
|:-----------------------|---------------------:|----------------:|---------------:|
| LightGBM               |                6.405 |           4.786 |          0.454 |
| season average to date |                6.216 |           4.526 |          0.376 |
| form: mean of last 5   |                4.811 |           4.187 |          0.365 |
| oracle                 |               17.189 |          12.666 |        nan     |

![MAE per gameweek](day2_mae_per_gw.png)

## Feature importance

Permutation importance: how much RMSE (and MAE) gets worse when one feature is shuffled, on the second
half of 2025-26 (from GW20), with a model trained on every match before it.

| feature         |   RMSE_increase |   MAE_increase |
|:----------------|----------------:|---------------:|
| mins_last3      |          0.0635 |         0.0701 |
| pts_season      |          0.0281 |         0.0403 |
| pts_last3       |          0.0161 |         0.0157 |
| fx_cs_prob      |          0.0107 |         0.0083 |
| value           |          0.0058 |         0.0054 |
| dc_last3        |          0.0019 |         0.0022 |
| ict_last3       |          0.0018 |         0.0048 |
| bps_season      |          0.0017 |         0.0135 |
| xgi_season      |          0.0017 |        -0.0002 |
| fx_xg_against   |          0.0015 |         0.0018 |
| mins_last5      |          0.0011 |         0.0042 |
| team_xg_last5   |          0.001  |         0.0023 |
| mins_season     |          0.001  |         0.0016 |
| threat_last3    |          0.0009 |        -0.0041 |
| influence_last3 |          0.0006 |        -0.0002 |

![Feature importance](day2_feature_importance.png)

## Hyperparameters

Chosen: num_leaves=15, min_child_samples=100,
n_estimators=112 (early stopping), learning_rate=0.03.
Full grid in `day2_grid.csv`.
