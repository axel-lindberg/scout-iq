# Day 2: LightGBM vs baselines (ownership: none, venue: strength, defcon: split, priors: blend k=3, test: 2024-25, seed: 0)

Walk-forward on 2024-25: for every gameweek the model is retrained on all fixtures that
kicked off before it, then predicts that gameweek. Hyperparameters were chosen on
2024-25 (trained on 2023-24) before the test season was touched.

**LightGBM improves MAE by 4.5% over the best baseline** for players in contention.

## Players in contention

| method                 |   MAE |   RMSE |
|:-----------------------|------:|-------:|
| LightGBM               | 1.729 |  2.586 |
| season average to date | 1.81  |  2.721 |
| form: mean of last 5   | 1.894 |  2.818 |

## All rows

| method                 |   MAE |   RMSE |
|:-----------------------|------:|-------:|
| LightGBM               | 1.056 |  1.999 |
| season average to date | 1.105 |  2.126 |
| form: mean of last 5   | 1.09  |  2.177 |

## LightGBM minus season average, 95% interval

Paired bootstrap over gameweeks (2000 resamples, players in contention). Negative = LightGBM
has the lower error; `p_a_better` is the share of resamples where it does.

| metric   |   diff |   ci_low |   ci_high |   p_a_better |   n_gw |
|:---------|-------:|---------:|----------:|-------------:|-------:|
| MAE      | -0.081 |   -0.106 |    -0.058 |            1 |     37 |
| RMSE     | -0.135 |   -0.185 |    -0.098 |            1 |     37 |

## Picks (one row per player per gameweek, players in contention)

`captain_pts_per_GW`: average actual points of each method's #1 pick. `top11_avg_pts`: average
actual points of its 11 highest predictions. `spearman_rho`: rank correlation between predicted
and actual points within each gameweek. `oracle` knows the results and shows the ceiling.

| method                 |   captain_pts_per_GW |   top11_avg_pts |   spearman_rho |
|:-----------------------|---------------------:|----------------:|---------------:|
| LightGBM               |                8.811 |           5.86  |          0.487 |
| season average to date |                9.135 |           5.029 |          0.42  |
| form: mean of last 5   |                8.757 |           4.99  |          0.412 |
| oracle                 |               17.892 |          12.501 |        nan     |

![MAE per gameweek](day2_mae_per_gw.png)

## Feature importance

Permutation importance: how much RMSE (and MAE) gets worse when one feature is shuffled, on the second
half of 2024-25 (from GW20), with a model trained on every match before it.

| feature        |   RMSE_increase |   MAE_increase |
|:---------------|----------------:|---------------:|
| mins_last3     |          0.0807 |         0.0709 |
| pts_blend      |          0.018  |         0.0115 |
| fx_xg_against  |          0.0129 |         0.0055 |
| value          |          0.007  |         0.006  |
| fx_xg_for      |          0.0069 |         0.0018 |
| ict_last3      |          0.0051 |         0.0114 |
| pts_last3      |          0.0028 |         0.0065 |
| ict_last5      |          0.0021 |        -0.0013 |
| team_xg_last5  |          0.0017 |         0.002  |
| fx_cs_prob     |          0.0017 |         0.0016 |
| pos_DEF        |          0.0017 |         0.0036 |
| prior_pts90    |          0.0013 |         0.0011 |
| played60_rate5 |          0.0012 |        -0.0008 |
| threat_last3   |          0.0011 |         0.0006 |
| pts_season     |          0.0007 |         0.0012 |

![Feature importance](day2_feature_importance.png)

## Hyperparameters

Chosen: num_leaves=15, min_child_samples=100,
n_estimators=104 (early stopping), learning_rate=0.03.
Full grid in `day2_grid.csv`.
