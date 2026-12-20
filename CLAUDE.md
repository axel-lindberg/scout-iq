# scout-iq: project memory

Read at the start of every session. Keep it under ~150 lines, factual and current.
**Keeping it current is part of every task.** At the end of any task that changes the architecture,
commands, conventions, results, status or a decision, update this file in the same branch without
being asked. Delete what is no longer true instead of appending.

## What it is

An FPL (Fantasy Premier League) scout. A LightGBM model predicts each player's expected points for
upcoming gameweeks; an OpenAI tool-calling agent answers questions ("who should I captain?") from
those predictions and official injury news; a FastAPI backend serves a React + TypeScript app.

Headline result (walk-forward: retrained before every gameweek, players in contention; model without
ownership, venue-adjusted fixture strength, DEFCON split model; sources `results/day2_*.csv` and
`results/experiments/test2627_split_2223/`; trained from 2022-23):

| season | method | MAE | RMSE | captain pts/GW | top-11 avg pts | Spearman |
|---|---|--:|--:|--:|--:|--:|
| 2025-26 | LightGBM | 1.900 | 2.734 | 6.35 | 4.85 | 0.455 |
| 2025-26 | season average to date (best baseline) | 1.994 | 2.895 | 6.22 | 4.53 | 0.376 |
| 2026-27 (GW1-13) | LightGBM | 1.887 | 2.712 | 6.00 | 4.70 | 0.464 |
| 2026-27 (GW1-13) | season average to date | 2.055 | 2.997 | 3.54 | 4.09 | 0.388 |

RMSE vs baseline on 2025-26: -0.161 [-0.225, -0.114] (gameweek bootstrap, `day2_ci.csv`).
Hyperparameters are chosen on 2024-25 (`day2_grid.csv`). The DEFCON choice was made on 2025-26
(no DEFCON data earlier), so 2025-26 is its validation season and 2026-27 its test.

## Architecture

Data flow: FPL API (current season) / vaastav repo (past seasons) -> `data/raw/<season>/` (vaastav's
CSV format) -> `features.py` -> LightGBM (`models/lgbm.txt`) -> `upcoming.py` (predictions for the
next 5 gameweeks) -> `tools.py` / `agent.py` -> `api.py` (FastAPI) -> React app in `frontend/`.
Deployed: `scripts/export_snapshot.py` writes those predictions to `snapshot/` (`snapshot.py`) and the API
loads only that (`SCOUT_SNAPSHOT`), no `data/raw`, model or LightGBM; training happens in the update job.
Google Cloud project `scoutiq-518319`, region `europe-north1`: Cloud Run service `scout-iq-api`
(https://scout-iq-api-147381838345.europe-north1.run.app; image from `Dockerfile` = `src/` +
`requirements-serve.txt`, SA `scout-iq-api`, 0-2 instances, 1 GiB, `SCOUT_AI=off`); bucket
`scoutiq-518319-snapshots` (`latest/` + `snapshots/<time>-gw<n>/`) mounted read-only at `/snapshot`;
images in Artifact Registry `scout-iq`. `.github/workflows/deploy.yml` builds and deploys on pushes to
`main` (after its own pytest job) as SA `github-deploy` via Workload Identity Federation (pool `github`, provider `scout-iq`, which
only accepts this repo's `main`). All IDs are in the workflow's `env:` (none are secrets).
`.github/workflows/update.yml` (every 3 h + Run workflow, as SA `github-update`, bucket write only):
`update_decide.py` (`update_plan.py`, stdlib) picks full (a GW finished and `data_checked` past the
snapshot's, new season, no snapshot) / quick (snapshot >20 h old, or >2.5 h within 36 h of a deadline) /
none; restores `state/state.tar.gz` (data/raw, FPL cache, last model), runs download (+ build +
`--final-only`), export, `check_snapshot.py` (`validate_snapshot`: 600+ players, 5 GWs, no empty
values, plausible xPts, never backwards), publishes to `snapshots/<time>-gw<n>/` (newest 5 kept) and
`latest/`, meta.json last, then saves the state. The API's `SnapshotWatcher` rereads `latest/meta.json`
on API requests at most every `SCOUT_RELOAD_SECONDS` (300) and swaps the data in (`_Data` in `api.py`).
Frontend on Vercel (project `scout-iq-pink`, Root Directory `frontend`; production = `main` at
https://scout-iq-pink.vercel.app, a preview per push): `frontend/vercel.json` rewrites `/api/*` to the
Cloud Run URL (so no CORS) and everything else to `index.html`; Node from `package.json` engines (24.x);
Vercel Web Analytics via `<Analytics />` in `main.tsx`.
Accounts: Supabase project `fhqmnrbuildmsisrundm` (EU). Browser: supabase-js (`lib/supabase.ts`, PKCE),
URL + publishable key + Google client ID in `frontend/.env.production` (public by design; `npm run dev` and tests have no
accounts, so every page is open). Sign-in: Google's own button (`lib/googleSignIn.ts`, ID token -> `signInWithIdToken`, nonce) on
`VITE_GOOGLE_ORIGINS` (production + localhost:5173; = the OAuth client's JavaScript origins), the redirect
through Supabase elsewhere (previews) or if Google's script fails. `features/auth/`: `session.ts` (`useAuth`, signing out clears the saved
team), `AuthPages.tsx` (Google only: `/sign-in`, `RequireAuth` on My team + Paths, header `AccountLink`,
  `/account` with Delete account = `rpc('delete_my_account')`, `supabase/migrations/0002`),
`profile.ts` (`profiles.fpl_team_id`: saved on load by ID, auto-loaded when no team is loaded). `apiFetch`
sends `Authorization: Bearer`. API: `auth.py` checks the token against the project's JWKS (ES256) on
`/api/team/analyze` when `SUPABASE_URL` + `SUPABASE_ANON_KEY` are set (else open; then 60 a minute per
  user, `RateLimiter`, 429 + Retry-After), and inserts one
`events` row per analysis with the user's own token (no service_role key anywhere). Tables + row-level
security: `supabase/migrations/0001_profiles_and_events.sql` (run in the SQL editor; usage queries at
its end). The update job pings Supabase so the free project isn't paused.
Fixture difficulty: played matches' xG -> `difficulty.py` (inside `predict_upcoming`) -> `/api/fixtures`.
My team: FPL entry endpoints (`fpl_api.fetch_entry_team`) or 15 hand-picked ids -> `team.py`
(per-GW xPts from `Upcoming.by_gw`) -> `POST /api/team/analyze` and the agent's `analyze_my_team`.

`src/scout_iq/`
- `data.py`: load and clean `merged_gw.csv` per season into one row per player per fixture, with
  `player_code` / `team_code` (FPL codes, stable across seasons). `mark_unrecorded`: a gameweek where
  xG/xGC/starts are 0 for everyone becomes NaN (2022-23 GW1-15); team xG and fx_* skip those matches.
- `fpl_api.py`: HTTP client for the official FPL API; writes the current season in vaastav's format;
  loads a manager's squad from the public entry endpoints and estimates free transfers.
- `features.py`: leakage-safe rolling features; `feature_columns()` is the whitelist the model sees.
  `venue=`: `strength` (default, `fx_*`), `split` (season xG at this venue), `both`, `none`.
  DEFCON features (`dc_*`, `dchit_*`, `dc90_season`; NaN before 2025-26) only with `defcon=True`.
  `priors=`: `off` (default), `raw` (`prior_*`), `blend` (+ `*_blend`); see `priors.py`.
- `priors.py`: player priors from the 2 previous seasons in `data/raw` (linked by `player_code`,
  last season weight 1, the one before 0.5, points without DEFCON, cached per season), and season
  averages shrunk toward them (`*_blend`, prior worth `PRIOR_MATCHES` = 6 matches). Not in the model.
- `evaluate.py`: baselines, MAE/RMSE, "players in contention" mask, `gw_bootstrap` (paired 95%
  interval over gameweeks), `permutation_importance` (RMSE and MAE increase, any predict function).
- `model.py`: LightGBM fit, grid search with early stopping (on l2), walk-forward evaluation.
  `SplitModel` (default): regressor on points minus DEFCON points (same target in every season) +
  2 x P(DEFCON threshold) from a binary LightGBM trained on 2025+ outfield rows; saved as
  `models/lgbm.txt` + `models/lgbm_defcon.txt`, loaded by `upcoming._model()` from `lgbm_meta.json`.
- `fpl_metrics.py`: captain / top-11 pick quality and rank correlation.
- `upcoming.py`: predictions for the next `HORIZON` (5) gameweeks: "not yet played" rows + the normal
  pipeline, built per slot (a team plays at most once per slot) so every future fixture uses form as
  of today; double gameweeks sum, blanks are 0. `by_gw` = one row per player per gameweek. Chance of
  playing: FPL's next-GW figure, kept for later GWs unless the news gives a return date.
  `_load_players` maps each player's team id -> FPL team `code` (`teams.csv`) as `team_code`.
- `difficulty.py`: per-fixture attack / defence / overall scores (1.0 = average) from opponents'
  venue-neutral, recency-weighted, shrunk xG; `to_records()` = the `/api/fixtures` JSON.
  `pre_match_strength` (model features `fx_*`): per fixture from earlier matches, own attack x opp
  defence / league x home factor; starts each season from last season's (`season_start`, reads
  `data/raw`; the Fixtures page starts from the league average).
- `team.py`: deterministic squad feedback: rules check, best XI (try all 8 formations), captain,
  bench order, weakest players, exact single-transfer search, pairs (sum-of-singles estimate, then
  exact re-score). Objective: best XI + captain per GW, summed over the horizon, minus 4 per hit.
  `analyze_squad` also returns the best XI for every GW (`lineups`, used by the pitch's GW arrows).
  `perfect_squad`: the best legal 15 of all players for one GW, an exact integer programme (scipy
  `milp`/HiGHS, ~0.2 s, cached per GW and budget in `tools.py`); returned as `perfect_teams`.
- `snapshot.py`: `write_snapshot` / `read_snapshot`: `Upcoming`'s 3 tables as parquet + `fixtures.json`
  (the `/api/fixtures` payload) + `model.json` (model card from `results/`, settings from `lgbm_meta.json`)
  + `meta.json` (written last; `created_at` = `/api/status` `updated_at`; SHA-256 of every other file,
  so `read_snapshot` refuses a mixed or half-uploaded snapshot). Written to `.tmp` and swapped in.
  `upcoming.py` imports LightGBM only inside `_model()`, so `api.py` imports without it (tested).
- `news.py`: RAG over injury news (OpenAI embeddings, cosine similarity, cached index).
- `tools.py`: the agent's tools and their JSON schemas (`horizon`, `rank_by`, `analyze_my_team`);
  strict name matching; `analyze_team()` shared by the API and the agent.
- `agent.py`: tool-calling loop, system prompt, optional LangSmith tracing; `ask(q, team=...)` adds a
  system note when the user's squad changes and passes it to `analyze_my_team`.
- `api.py`: FastAPI routes + Pydantic response models; serves `frontend/dist/`. Stateless except chat
  sessions: `/api/team/analyze` takes `team_id` or `player_ids` each time; `/api/players`, `/api/fixtures`.
  `SCOUT_AI=off` (`ai_enabled()`) skips OpenAI and leaves the chat/news routes out (`ai_routes=False`).

`frontend/src/`
- `api/`: `client.ts` (fetch + ApiError), `endpoints.ts` (one function per route), `queries.ts`
  (TanStack Query hooks), `schema.gen.ts` (generated, never edit by hand).
- `app/`: `routes.tsx` (all pages), `Layout.tsx` (header + outlet + footer: not-affiliated line, Privacy, Star on GitHub link).
- `pages/`: `ScoutPage` (predictions + chat), `MyTeamPage` (team + chat), `PathsPage`, `FixturesPage`, `PrivacyPage`, `NotFoundPage`.
- `features/`: `predictions/` (ranked list + player card: `PlayerRow`, `PlayerDetail`, `Filters`,
  `usePredictionsState`, client-side name `search.ts` over `/api/players`), `compare/`, `chat/`
  (`ChatPanel` inside `ChatLauncher`, a round button bottom right on Predictions and My team,
  shown only when `/api/status` says `chat_available`),
  `fixtures/` (`FixturesPanel` table, `TeamPicker` dropdown, `useFixturesView` = data + URL state), `status/`, `team/` (`MyTeamPanel`: load by ID or `SquadBuilder`;
  `Planner` = `usePlan` (all planner state, no markup) + `Pitch` + `BuyList` + `parts.tsx` (stats,
  actions, transfer suggestions, weakest, squad table); `useDraftEditor` = pitch editing (select/swap,
  sell, buy, armband) shared with Paths, `DraftView` = what `Pitch`/`BuyList`/`SelectionBar` take),
  `paths/` (`usePathTree` (state, no markup), `PathGraph` (cards + SVG connectors), `PathsPanel`).
- `components/` (Card, Tooltip, AvailabilityBadge, `Shirt`, `Badge`; `ui/`: Segmented, Tag/FixtureTags,
  SectionHead, SearchBox, TrendChart, MultiTrendChart), `lib/`: `kits.ts` (our own drawn kits per team
  `code`: colours, stripes, collar, trims; `Shirt` renders them as inline SVG),
  `teamStore.ts` (loaded squad + saved plan with a squad/lineup per GW in localStorage; the chat sends
  the first GW's planned squad),
  `squad.ts` (squad rules), `plan.ts` (pure draft logic: slots, swaps, armband, per-GW transfers,
  `carryOnto`, `bestLineup` = a copy of `team.best_xi`), `pathTree.ts` (Paths tree: nodes, layout, edits carried to descendants, per-node
  stats), `pathStore.ts` (the tree in localStorage, per squad),
  `difficulty.ts` (5 colour steps (`--fdr-*` tokens, `LEVEL_FILL`), the 1.00-rating levels used by
  Predictions' fixture tags, Fixtures URL state), `fixtureValues.ts` (Fixtures page values: goal
  difference / xG / clean-sheet chance per fixture, run sums, percentile colour cut-offs),
  `grade.ts` (xPts grade: percentile vs players in contention that GW, same 5 colours).
- `test/`: fixtures, mocked fetch (`mockApi.ts`), `renderApp()`.
- Design system (`styles.css`): Apple-like dark only, Axel's tokens (`--bg` charcoal #141416, `--surface*`,
  `--border*`, `--text`/`-2`/`-3`/`-tag`, one accent `--accent` #0a84ff), Inter, radii card 28 / tile 24 /
  media 18 / pill, `ui-*` base classes (card, seg, btn, btn-2, tag, input, section-head, caption, num,
  xpts, check + 44px `check-hit`, table). Rules: `.claude/skills/apple-design/SKILL.md`. Older classes
  (`.btn`, `.btn-primary`, `.heading`, `--ink`/`--muted`/`--line`) remain only in `NotFoundPage` and
  `ComparePanel`.

## Commands

```bash
source .venv/bin/activate && pip install -r requirements.txt     # setup (Python 3.10+)
                                     # requirements-serve.txt = API only (no openai/langsmith/matplotlib)
cd frontend && npm ci                                            # setup (Node 24, see .nvmrc)
python scripts/download_data.py      # past seasons + current season
python scripts/update.py             # weekly, after a gameweek finishes: download, rebuild, retrain
python scripts/update.py --quick     # prices, status and news only
python scripts/build_dataset.py      # -> data/processed/features.parquet (evaluate_baseline.py: baselines)
python scripts/train_evaluate.py     # tune, walk-forward, save model -> results/day2_*, models/
python scripts/train_evaluate.py --final-only   # refit models/ with lgbm_meta.json's settings (~5 s, no results/)
python scripts/train_evaluate.py --experiment NAME   # writes results/experiments/NAME/, model untouched
python scripts/train_evaluate.py --venue none --experiment NAME   # feature-set variants (--ownership too)
python scripts/train_evaluate.py --defcon off --experiment NAME   # DEFCON: off | features | split (default)
python scripts/train_evaluate.py --test-season 2026-27 --seed 1 --experiment NAME   # held-out season, seed noise
python scripts/train_evaluate.py --priors blend --prior-matches 3 --experiment NAME   # priors: off | raw | blend
python scripts/compare_runs.py results/experiments/A results/experiments/B   # A - B with 95% interval (--gw 1-8)
python scripts/serve.py              # API (+ built app) on :8000; reads data once at startup
SCOUT_AI=off python scripts/serve.py # no agent or news; /api/chat and /api/news 404 (the deployed build)
python scripts/export_snapshot.py    # predictions -> snapshot/ (gitignored), ~40 s
SCOUT_SNAPSHOT=snapshot SCOUT_AI=off python scripts/serve.py   # as deployed: starts in ~1 s from snapshot/ only
python3 scripts/update_decide.py --meta snapshot/meta.json   # what the update job would do now
python scripts/check_snapshot.py snapshot [--previous live_meta.json]   # the job's pre-publish check
docker build -t scout-iq-api . && docker run -p 8080:8080 -v "$PWD/snapshot:/snapshot/latest:ro" scout-iq-api
# roll back: copy a dated snapshot into latest/, meta.json last (the API reloads within ~5 min)
gcloud storage cp gs://scoutiq-518319-snapshots/snapshots/ID/{*.parquet,fixtures.json,model.json} gs://scoutiq-518319-snapshots/latest/ \
  && gcloud storage cp gs://scoutiq-518319-snapshots/snapshots/ID/meta.json gs://scoutiq-518319-snapshots/latest/
cd frontend && npm run dev           # dev UI on :5173, proxies /api to :8000
pytest -q                            # backend tests, no network or API key
cd frontend && npm run typecheck && npm run lint && npm run test && npm run build   # build -> dist/
cd frontend && npm run gen:api       # after changing an API response model
```

First deploy (the workflow then only swaps the image; rerun this to change settings):
```bash
gcloud run deploy scout-iq-api --region europe-north1 --image europe-north1-docker.pkg.dev/scoutiq-518319/scout-iq/api:TAG \
  --service-account scout-iq-api@scoutiq-518319.iam.gserviceaccount.com --min-instances 0 --max-instances 2 \
  --memory 1Gi --cpu 1 --concurrency 40 --timeout 60 --execution-environment gen2 --allow-unauthenticated \
  --add-volume name=snapshots,type=cloud-storage,bucket=scoutiq-518319-snapshots,readonly=true \
  --add-volume-mount volume=snapshots,mount-path=/snapshot \
  --update-env-vars SUPABASE_URL=https://fhqmnrbuildmsisrundm.supabase.co,SUPABASE_ANON_KEY=<publishable key>
```

## Rules that must not break

- Features only use matches that kicked off before the row: sort by kickoff, `shift(1)` before every
  rolling/expanding window, group by player and season. The model only sees `feature_columns()`.
  The perturbation test in `tests/test_features.py` must keep passing; extend it for new features.
- Never evaluate on data used for tuning: hyperparameters come from 2024-25, the test season is 2025-26.
  Choices that need DEFCON data (2025-26 on) are made on 2025-26 and tested on 2026-27.
- Past-season evaluation results in `results/` must stay unchanged unless a change is intended and
  explained in the PR and in the decisions log below.
- FPL's own `xP` is never a feature (it was sometimes recorded after the deadline).
- Never ask for the user's FPL password or use logged-in endpoints (`/my-team/`).
- Squad optimisation is deterministic code in `team.py`, never the LLM; the agent only explains it.

## Conventions

- Work on a branch, open a PR, ask Axel before merging. CI (`.github/workflows/ci.yml`) runs pytest
  and the frontend typecheck/lint/test/build plus a check that `schema.gen.ts` matches `openapi.json`.
- One commit per logical change, imperative message describing it (never "Day N").
  Author: `Axel Lindberg <axelahus@gmail.com>`.
- New logic needs tests. Backend tests never hit the network or read `data/raw` (`conftest.py`):
  use saved JSON in `tests/fixtures/` and fake OpenAI clients.
- Run training jobs one at a time: LightGBM uses every core, and parallel runs slow down ~20x.
- API types: routes declare Pydantic response models; `npm run gen:api` writes `frontend/openapi.json`
  and `src/api/schema.gen.ts`; `test_committed_openapi_schema_is_current` fails if they are stale.
- Frontend: TanStack Query for every call, Tailwind tokens from `styles.css`, accessible markup.
- Shirts are our own SVG drawings (`lib/kits.ts`, keyed by team `code`, not id): no crests, sponsors or
  maker marks (three shoulder stripes become one band). A promoted club needs a kit there, else it gets
  the plain grey shirt. No club crests or other Premier League images anywhere (the site is public):
  `components/Badge` (Fixtures, team picker) draws the club's shirt in a square box.

## Current status

- **Deployed** (2026-12-20, release PR #21; plan in `scout-iq deployment plan.md`): phases 1-6 live at
  https://scout-iq-pink.vercel.app. First runs on `main` passed: deploy (tests, WIF sign-in, Cloud Run) and
  a manual quick update (FPL answers GitHub's runners; live API reloaded the snapshot in ~3 min). Phase 7
  (release PR #23): footer, Account page with Delete account, rate limit, club marks drawn by us. Google
  consent screen published and launch checklist done (2026-12-20): sign-in is open to everyone.
- **Frontend redesign done and merged into `development`** (PR #13 + follow-ups), built on `design/predictions-exploration` (from
  `development`); tag `pre-redesign-baseline` = the original UI. Predictions is done (2026-12-17): top 20
  list with shirts + player card (xPts, 5-GW trend, fixtures), name search, header logo "ScoutIQ".
  My team is done (2026-12-17): green pitch + sticky side panel (points, share of the perfect team per
  GW, transfers, bank, Save/Optimise/Reset), suggestions, weakest and squad table below; the chat is a
  launcher button. Fixtures is done (2026-12-17), with club shirts as marks. The Predictions variants are in
  git history only.
- Compare (Predictions): 2-4 players, a five-row table (next GW, next 5, per £m, form, minutes; best
  in bold) beside one line chart of xPts per GW (`MultiTrendChart`: 3 validated hues + grey, a marker
  shape and end label per player). Asks `/api/compare` for horizon 5.

- Predictions cover the next 5 gameweeks (`/api/predictions?horizon=5`; per-GW rows in the player card).
- Fixtures page (`/fixtures`): Overall = projected goal difference (xG − xG conceded), Attack = xG,
  Defence = clean-sheet chance, each summed over the run; pills coloured by percentile among all shown
  fixtures (10/20/40/20/10%); "Show values" puts the number in each pill; a Teams dropdown (stays
  open, Clear) filters. Mode, sort and teams are in the URL. In Overall a blank counts as the worst
  fixture shown (a 0 would beat a negative goal difference).
- My team page + `analyze_my_team` + transfer planner on the pitch (hover a player for C / V / ×,
  + buys from a list of affordable players, click two players to swap, Optimise/Save/Reset).
  Substitutions, bench order and the armband save at once; Save is for transfers and bank edits only
  (unsaved transfers aren't persisted). Chips show the price under the xPts bar.
- Paths page (`/paths`, header): a tree of plans left to right. Root = the loaded squad (no changes,
  not editable), one column per predicted GW; each card = one GW's team (points minus hits,
  transfers vs its parent, free transfers and bank left after them); the last card of a path shows its total and how far behind the best path
  over the same GWs it is. Every add makes a whole path to the last GW (New path from the root,
  Branch from here, Duplicate = the card and what follows). Each card plays its squad's best XI for
  its GW (`bestLineup`) unless its lineup was set by hand ("own XI", Use best XI to undo); a transfer
  carries into the cards after it and makes every card whose squad changed automatic again.
  Delete (+ Undo) / Start over. Saved in localStorage for that squad and first GW (a new GW starts
  a new tree: cards are GWs by depth), re-optimised on load (new
  predictions); independent of My team's saved plan.
- Pitch GW arrows (‹ ›) step through the 5 predicted GWs; each GW has its own squad, lineup and
  armband (`plan.lineups[gw]`). A transfer in GW k carries into later GWs (`plan.carryForward`, which
  keeps their own transfers), never earlier ones. `plan.planStates` rolls free transfers (left + 1,
  max 5, 1 after a hit), hits and bank week to week. The Bank box is editable per GW (a correction
  for real selling prices, `plan.bankAdjust[gw]`, carried on). Defaults: saved lineup, else that GW's
  best XI, else the previous GW's. Optimise changes the GW shown only. The analysis (best XI,
  suggestions) is for the shown GW's squad but still over all 5 GWs from the next one.
- Pitch chips: dark name bar (`--chip` token); the fixture/xPts bar coloured by the player's xPts that
  GW vs every player above 0.5 xPts (top 2% / 18% / 50% / 20% / bottom 10%; real cut-offs ~4.3,
  3.1, 1.5, 0.8: dark green ~9 players a GW, by Axel's choice). A blank is bottom 10%.
- Difficulty/grade colours (white text): #26462e, #427b50, medium unchanged, #8a4243,
  #572b2a (Axel's palette, 2026-11-20).
- GW score strip: each GW's lineup points (minus the hit in GW1) as a % of that GW's perfect team;
  click a score to jump to that GW.
- Known limits: no selling prices (public API), free transfers estimated, the agent sometimes adds
  claims the tool didn't give (e.g. "reliable"): an agent eval would catch this.

## Next steps

- Horizon accuracy: how MAE grows when predicting 1, 2, 3+ gameweeks ahead with form frozen at the
  cutoff (walk-forward, cutoff = kickoff of GW g, predict g+k); `upcoming_features()` is the piece to reuse.
- Goalkeepers are under-predicted by ~0.5 pts/match on 2026-27 (~0.14 on 2025-26), with or without
  DEFCON: look at saves / clean-sheet features or a GK-specific term.
- Tune the DEFCON classifier separately (it reuses the regressor's tree settings), e.g. on 2025-26.
- Small feature ideas: `mins_last1`/`start_last1`, days since last match, per-90
  rates for xG/xA/BPS, recency weights for older seasons. Decide with `compare_runs.py` on 2025-26.
- An agent evaluation set (questions with expected tools and facts), traced in LangSmith.
- Transfer suggestions from a later GW's point of view (analysis with a start gameweek in `team.py`).
- Bench value / auto-subs in the team objective (bench points count 0 now), and a "roll the
  transfer" option valued explicitly.
- Early season: priors (`priors.py`) help GW1 RMSE on both 2024-25 and 2025-26 but not the season.
  Options: use them only for the first gameweeks, or an evaluation that covers GW1-3 (the "in
  contention" mask drops GW1 entirely). 2025-26 has been looked at, so 2026-27 is the only clean test.
- Fixtures page: start each season from last season's strengths too (`season_start`), as the model does.

## Decisions log

- 2026-11-11: Squared-error objective and l2 early stopping: FPL decisions need the mean, and MAE
  early stopping picked an under-trained model that shrank predictions to the median.
- 2026-11-13: Current season from the official FPL API in vaastav's format; only finished gameweeks.
- 2026-11-15: Ownership dropped: same-week, previous-week and no ownership within 0.006 MAE.
- 2026-11-15: Vite + React, not Next.js (no server rendering needed); API types from OpenAPI.
- 2026-11-17: Multi-gameweek predictions build each slot separately instead of one build with all
  future rows, which would count unplayed matches inside the rolling windows. Next-GW output unchanged.
- 2026-11-17: Team optimisation in Python, not the LLM: hard rules (formation, budget, club limit)
  must always hold and the answer must be reproducible and testable.
- 2026-11-17: Team endpoint stateless; the frontend keeps the squad in localStorage.
- 2026-11-17: Planned transfers are counted against the loaded squad, not the last save: buying a sold
  player back is free and Reset just drops the plan. Lineup points are summed in the browser (from
  `/api/players` per-GW xPts) for instant feedback; the best XI still comes only from `team.py`.
- 2026-11-18: Shirt team code mapped in the backend from `teams.csv`; pitch is the main My team view.
- 2026-11-18: Fixture difficulty from our own xG, not FPL (strength_attack/defence are 0 this season)
  or the model's `opp_*_last5` (noisy, ~3% of gain). Half-life 12 matches + shrinkage 5 tuned on
  2024-25 (next-match xG MSE 0.653 vs 0.704 for last-3 unshrunk); FPL `strength_overall` only before
  any match. Runs are summed, not averaged: a double counts twice and a blank adds 0.
- 2026-11-20: GW score = your points / the perfect team's (best 15 of all players, FPL rules, per GW),
  not / your own best XI, so it also reflects transfers. Budget = max(£100m, squad value + bank) so a
  squad that rose in value can't pass 100% just by costing more. Solved exactly (MILP), not greedily.
- 2026-11-20: Transfers per gameweek, counted against the week before, with FPL's roll-over (left + 1,
  max 5). Bank corrections are typed per GW instead of modelling selling prices (not in the public API).
- 2026-12-08: Home/away via fixture xG (`--venue strength`; season start worth 15 matches, tuned on
  2024-25), chosen on 2024-25 (RMSE 2.603 -> 2.595; split 2.599). Test is a tie (MAE 1.877 -> 1.876,
  captain 6.97 -> 6.62, CIs include 0). A buggy version once won on test and was briefly picked by
  looking at it: choose on validation only. Runs in `results/experiments/venue_*`.
- 2026-12-08: DEFCON (2 pts, from 2025-26) as a split model: points without DEFCON + 2 x P(threshold).
  Chosen on 2025-26, the first season with DEFCON data, since 2024-25 can't judge it. RMSE -0.0069
  [-0.0110, -0.0034] vs no DEFCON (seed 1, grid included: -0.0051); DEFCON as plain features only
  -0.0035. Seed noise ~0.0006. Test 2026-27: RMSE -0.0027 [-0.0088, +0.0029] (a tie) and defender bias
  +0.27 -> +0.08 pts/match on both seasons. MAE rises ~0.027 (a 0-or-2 bonus moves the mean from the
  median); picked on RMSE because FPL needs the mean. Until 2000 DEFCON rows exist (early 2025-26) the
  regressor keeps DEFCON in its target. 2025-26 headline: MAE 1.876 -> 1.903, RMSE 2.740 -> 2.733.
  Feature importance is now RMSE-first, measured on the test season's second half (DEFCON features
  lower MAE when shuffled, for the same mean-vs-median reason).
- 2026-12-08: 2022-23 added (FPL only recorded xG/starts from its GW16: earlier = NaN). 2023-24
  now starts from 2022-23's team strengths, which shifts fx_* in every later season. On 2025-26 a tie
  vs without it: RMSE +0.0009 [-0.0039, +0.0055], MAE -0.0022; kept as planned. Headline 2025-26:
  MAE 1.903 -> 1.900, RMSE 2.733 -> 2.734; 2026-27 rerun for reporting only (MAE 1.884 -> 1.887).
- 2026-12-08: Multi-season player priors not adopted (`--priors off` stays the default). First run
  (4 seasons, chosen on 2025-26 since 2024-25's training had no priors): RMSE vs off raw +0.0016,
  blend k=3/6/12 +0.0012 / +0.0016 / +0.0028. With 2022-23 the choice moved to 2024-25 (the normal
  rule): raw -0.0010 [-0.0033, +0.0015], blend k=3 -0.0013 [-0.0040, +0.0015], k=6 -0.0001, k=12
  -0.0002: all ties, near seed noise (~0.0006). Blend raises MAE in GW1-8 (k=6 +0.012). The one
  consistent gain is GW1 (last season's regulars, ~190 rows): RMSE 3.05 -> 2.87-2.97 on 2024-25,
  3.13 -> 2.98 on 2025-26. Price (`value`) already carries most of the prior. Runs in
  `results/experiments/priors_*` (4 seasons, 2025-26) and `p5_*_2425` (with 2022-23, 2024-25).
- 2026-12-17: Frontend redesign in Axel's Apple-like dark style, dark only (the light theme is gone),
  chosen from rounds of variants. Predictions lists the top 20 (was 30) since name search reaches every
  player; the model-evaluation strip left the page (results stay in this file and `results/`).
- 2026-12-17: My team: lineup changes (subs, bench order, armband) save at once, transfers wait for
  Save, by Axel's choice. A lineup edit in a GW with unsaved transfers waits for Save too (it holds
  the new player). The buy list hides your own players and, by default, ones you can't afford.
- 2026-12-17: Fixtures shows real quantities, not the 1.00-relative ratings, by Axel's choice:
  goal difference, xG and clean-sheet chance from the same xG-based fixture strengths (`difficulty.py`;
  not the points model). Colours are percentiles of the shown fixtures. Predictions' fixture tags
  still use the ratings' fixed cut-offs.
- 2026-12-18: Shirts drawn as our own SVGs (`lib/kits.ts` + `Shirt`) instead of hotlinked FPL kit
  images, which are copyrighted. Each follows the club's 2026-27 home and goalkeeper kit: outline,
  stripe layouts (centre colour, widths) and print positions measured from FPL's renders; collars,
  trims and prints matched by eye. No logos, sponsors or maker marks (chevrons left out).
- 2026-12-18: Paths as a tree in the browser (no backend change): each node stores its whole draft,
  transfers counted against the parent with FPL's roll-over along the path, and a parent's squad
  change carried into its descendants (`carryOnto`, the same rule as My team's later GWs). Saved
  at once, not on Save: it's a scratchpad for comparing, not the plan the chat sends.
- 2026-12-18: Paths cards use the best XI by default, computed in the browser by `bestLineup`, a line-
  for-line copy of `team.best_xi` (same pool xPts from `/api/players`, same formation order and id
  tie-breaks; checked against Python in `plan.test.ts`'s case). Asking `team.py` per squad would lag
  behind every transfer across many cards. My team still takes its best XI from `team.py`.
- 2026-12-20: Deployed API serves a snapshot (`snapshot.py`) instead of predicting at startup: starts in
  ~1 s without `data/raw`, the model or LightGBM. Checked equal to the live build on every endpoint (real
  data, incl. team analysis). `--final-only` refits with the saved settings and reproduced the full run's
  model files byte for byte. `SCOUT_SNAPSHOT` is a folder path; on Cloud Run the bucket is to be mounted
  as a volume, so the API needs no Cloud Storage client.
- 2026-12-20: Cloud Run reads the snapshot through a read-only Cloud Storage volume mount, not a storage
  client, and the bucket stays private (only SA `scout-iq-api` reads it). Deploy IDs live in the
  workflow, not GitHub variables: they aren't secrets, and Workload Identity Federation (main only)
  replaces any key file.
- 2026-12-20: Update job state (data/raw, FPL download cache, last model) is one tarball in the bucket,
  not git or an Actions cache: quick updates need the season's match data and model, and the cache
  keeps a full update to the ~700 player histories once per gameweek. Hyperparameters still come from
  git (`lgbm_meta.json`); only weights live in the bucket. The job runs every 3 h and decides itself
  (stdlib check first), instead of several cron lines. The API checks for a new snapshot on requests,
  not a background thread: Cloud Run gives no CPU between requests.
- 2026-12-20: Sign-in tokens are checked in the API against Supabase's public keys (PyJWT + JWKS,
  asymmetric algorithms only), not by calling Supabase per request. Usage events are written by the API
  with the user's own token under row-level security, so no Supabase secret exists in any service.
  Only `/api/team/analyze` needs an account: the planner and Paths compute in the browser, and
  predictions, compare and fixtures stay open.
- 2026-12-20: Google is the only sign-in, by Axel's choice: email + password needs an email service
  (Supabase's built-in one only reaches the project team) for confirmations and resets. Supabase's
  Email provider is to be turned off. Add email sign-up later with a domain + SMTP (e.g. Resend).
- 2026-12-21: Sign-in through Google's own button (ID token passed to Supabase) instead of the redirect
  through Supabase, so Google's screen names our site, not `fhqmnrbuildmsisrundm.supabase.co`, which
  looked suspect (Axel). Free; a Supabase custom domain needs a paid plan. Origins must be exact, so
  previews keep the redirect. A domain of our own would also allow Google brand verification (app name).
