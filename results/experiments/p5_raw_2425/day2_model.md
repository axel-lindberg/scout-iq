# Day 2: LightGBM vs baselines (ownership: none, venue: strength, defcon: split, priors: raw, test: 2024-25, seed: 0)

Walk-forward on 2024-25: for every gameweek the model is retrained on all fixtures that
kicked off before it, then predicts that gameweek. Hyperparameters were chosen on
2024-25 (trained on 2023-24) before the test season was touched.

**LightGBM improves MAE by 4.4% over the best baseline** for players in contention.

## Players in contention

| method                 |   MAE |   RMSE |
|:-----------------------|------:|-------:|
| LightGBM               | 1.73  |  2.586 |
| season average to date | 1.81  |  2.721 |
| form: mean of last 5   | 1.894 |  2.818 |

## All rows

| method                 |   MAE |   RMSE |
|:-----------------------|------:|-------:|
| LightGBM               | 1.059 |  2     |
| season average to date | 1.105 |  2.126 |
| form: mean of last 5   | 1.09  |  2.177 |

## LightGBM minus season average, 95% interval

Paired bootstrap over gameweeks (2000 resamples, players in contention). Negative = LightGBM
has the lower error; `p_a_better` is the share of resamples where it does.

| metric   |   diff |   ci_low |   ci_high |   p_a_better |   n_gw |
|:---------|-------:|---------:|----------:|-------------:|-------:|
| MAE      | -0.08  |   -0.106 |    -0.057 |            1 |     37 |
| RMSE     | -0.135 |   -0.185 |    -0.097 |            1 |     37 |

## Picks (one row per player per gameweek, players in contention)

`captain_pts_per_GW`: average actual points of each method's #1 pick. `top11_avg_pts`: average
actual points of its 11 highest predictions. `spearman_rho`: rank correlation between predicted
and actual points within each gameweek. `oracle` knows the results and shows the ceiling.

| method                 |   captain_pts_per_GW |   top11_avg_pts |   spearman_rho |
|:-----------------------|---------------------:|----------------:|---------------:|
| LightGBM               |                8.514 |           5.808 |          0.487 |
| season average to date |                9.135 |           5.029 |          0.42  |
| form: mean of last 5   |                8.757 |           4.99  |          0.412 |
| oracle                 |               17.892 |          12.501 |        nan     |

![MAE per gameweek](day2_mae_per_gw.png)

## Feature importance

Permutation importance: how much RMSE (and MAE) gets worse when one feature is shuffled, on the second
half of 2024-25 (from GW20), with a model trained on every match before it.

| feature       |   RMSE_increase |   MAE_increase |
|:--------------|----------------:|---------------:|
| mins_last3    |          0.0832 |         0.0766 |
| pts_season    |          0.016  |         0.0102 |
| fx_xg_against |          0.0119 |         0.0072 |
| value         |          0.0101 |         0.0096 |
| ict_last3     |          0.0057 |         0.0107 |
| fx_xg_for     |          0.0047 |         0.0002 |
| pts_last3     |          0.004  |         0.0075 |
| fx_cs_prob    |          0.0021 |         0.0005 |
| pos_DEF       |          0.0018 |         0.0039 |
| team_xg_last5 |          0.0015 |         0.0027 |
| xgi_season    |          0.0015 |        -0.0007 |
| ict_last5     |          0.0014 |        -0.0026 |
| threat_last3  |          0.0013 |        -0.0002 |
| opp_gf_last5  |          0.0012 |         0.0012 |
| mins_season   |          0.0011 |        -0.0001 |

![Feature importance](day2_feature_importance.png)

## Hyperparameters

Chosen: num_leaves=15, min_child_samples=100,
n_estimators=101 (early stopping), learning_rate=0.03.
Full grid in `day2_grid.csv`.
