# Day 2: LightGBM vs baselines (ownership: none, venue: strength, defcon: split, priors: off, test: 2024-25, seed: 0)

Walk-forward on 2024-25: for every gameweek the model is retrained on all fixtures that
kicked off before it, then predicts that gameweek. Hyperparameters were chosen on
2024-25 (trained on 2023-24) before the test season was touched.

**LightGBM improves MAE by 4.4% over the best baseline** for players in contention.

## Players in contention

| method                 |   MAE |   RMSE |
|:-----------------------|------:|-------:|
| LightGBM               | 1.73  |  2.587 |
| season average to date | 1.81  |  2.721 |
| form: mean of last 5   | 1.894 |  2.818 |

## All rows

| method                 |   MAE |   RMSE |
|:-----------------------|------:|-------:|
| LightGBM               | 1.051 |  2.001 |
| season average to date | 1.105 |  2.126 |
| form: mean of last 5   | 1.09  |  2.177 |

## LightGBM minus season average, 95% interval

Paired bootstrap over gameweeks (2000 resamples, players in contention). Negative = LightGBM
has the lower error; `p_a_better` is the share of resamples where it does.

| metric   |   diff |   ci_low |   ci_high |   p_a_better |   n_gw |
|:---------|-------:|---------:|----------:|-------------:|-------:|
| MAE      | -0.08  |   -0.106 |    -0.058 |            1 |     37 |
| RMSE     | -0.134 |   -0.183 |    -0.096 |            1 |     37 |

## Picks (one row per player per gameweek, players in contention)

`captain_pts_per_GW`: average actual points of each method's #1 pick. `top11_avg_pts`: average
actual points of its 11 highest predictions. `spearman_rho`: rank correlation between predicted
and actual points within each gameweek. `oracle` knows the results and shows the ceiling.

| method                 |   captain_pts_per_GW |   top11_avg_pts |   spearman_rho |
|:-----------------------|---------------------:|----------------:|---------------:|
| LightGBM               |                9.297 |           5.796 |          0.488 |
| season average to date |                9.135 |           5.029 |          0.42  |
| form: mean of last 5   |                8.757 |           4.99  |          0.412 |
| oracle                 |               17.892 |          12.501 |        nan     |

![MAE per gameweek](day2_mae_per_gw.png)

## Feature importance

Permutation importance: how much RMSE (and MAE) gets worse when one feature is shuffled, on the second
half of 2024-25 (from GW20), with a model trained on every match before it.

| feature       |   RMSE_increase |   MAE_increase |
|:--------------|----------------:|---------------:|
| mins_last3    |          0.0819 |         0.0729 |
| value         |          0.0174 |         0.0151 |
| pts_season    |          0.014  |         0.008  |
| fx_xg_against |          0.013  |         0.0079 |
| fx_xg_for     |          0.0065 |         0.0017 |
| ict_last3     |          0.0059 |         0.0055 |
| pts_last3     |          0.004  |         0.0039 |
| team_xg_last5 |          0.0023 |         0.0034 |
| xgi_season    |          0.0018 |        -0.0005 |
| ict_last5     |          0.0014 |        -0.0015 |
| fx_cs_prob    |          0.0014 |         0.0004 |
| pos_DEF       |          0.0013 |         0.004  |
| mins_season   |          0.0011 |         0.002  |
| threat_last3  |          0.001  |         0.0002 |
| n_prev        |          0.0005 |         0.0005 |

![Feature importance](day2_feature_importance.png)

## Hyperparameters

Chosen: num_leaves=15, min_child_samples=100,
n_estimators=117 (early stopping), learning_rate=0.03.
Full grid in `day2_grid.csv`.
