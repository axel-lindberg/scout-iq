"""A snapshot: every prediction the API serves, written by the update job and read by the API.

    python scripts/export_snapshot.py               # -> snapshot/
    SCOUT_SNAPSHOT=snapshot python scripts/serve.py  # the API loads it instead of data/raw + the model

The live API never trains or reads the raw data: it loads this folder, a few MB, in about a second.
Files:
    meta.json            season, gameweek, first kickoff, horizon, data through GW, created_at
    predictions.parquet  Upcoming.predictions (one row per player: next GW + horizon totals)
    by_gw.parquet        Upcoming.by_gw (one row per player per horizon gameweek)
    players.parquet      Upcoming.players (every player, with FPL status and news)
    fixtures.json        the /api/fixtures payload (difficulty.to_records)
    model.json           the model card (headline evaluation) and the model's settings

Only pandas and pyarrow are needed to read it, so the serving image needs no LightGBM.

meta.json lists every other file's SHA-256. A bucket upload copies files one at a time, so a reader
can meet new files next to old ones: read_snapshot refuses any file that doesn't match its meta.json.
Upload meta.json last.
"""

from __future__ import annotations

import hashlib
import io
import json
import shutil
from dataclasses import dataclass
from datetime import datetime, timezone
from pathlib import Path

import pandas as pd

from .data import ROOT
from .upcoming import Upcoming

VERSION = 1
FRAMES = ("predictions", "by_gw", "players")
DATA_FILES = tuple(f"{name}.parquet" for name in FRAMES) + ("fixtures.json", "model.json")
DEFAULT_DIR = ROOT / "snapshot"


@dataclass
class Snapshot:
    upcoming: Upcoming
    fixtures: dict      # the /api/fixtures payload
    model_card: dict    # headline evaluation numbers ({} if results/ was missing at export)
    meta: dict          # meta.json


def model_card(results: Path = ROOT / "results") -> dict:
    """Headline evaluation numbers, read from results/day2_*.csv if they exist."""
    scores, picks = results / "day2_scores.csv", results / "day2_picks.csv"
    if not scores.exists():
        return {}
    s = pd.read_csv(scores)
    s = s[s.subset == "relevant"].set_index("method")
    card = {"test_season": "2025-26", "evaluation": "walk-forward, retrained before every gameweek",
            "mae": {m: round(float(s.loc[m, "MAE"]), 3) for m in s.index}}
    if picks.exists():
        p = pd.read_csv(picks).set_index("method")
        card["captain_points_per_gw"] = {m: round(float(p.loc[m, "captain_pts_per_GW"]), 2) for m in p.index}
    return card


def model_settings(meta_path: Path = ROOT / "models" / "lgbm_meta.json") -> dict:
    """lgbm_meta.json without the long feature lists (their lengths instead)."""
    if not meta_path.exists():
        return {}
    m = json.loads(meta_path.read_text())
    out = {k: v for k, v in m.items() if k not in ("features", "defcon_features")}
    out["n_features"] = len(m.get("features") or [])
    out["defcon_split"] = bool(m.get("defcon_features"))
    return out


def write_snapshot(up: Upcoming, fixtures: dict, out_dir: Path = DEFAULT_DIR, card: dict | None = None,
                   model: dict | None = None, created_at: datetime | None = None) -> dict:
    """Write `up` to out_dir and return its meta. Written to a temporary folder first and then
    swapped in, so a crash halfway leaves the previous snapshot whole."""
    created = (created_at or datetime.now(timezone.utc)).astimezone(timezone.utc)
    meta = {"version": VERSION, "season": up.season, "gameweek": int(up.gameweek),
            "first_kickoff": pd.Timestamp(up.deadline).isoformat(),
            "data_through_gw": int(up.last_played_gw), "gameweeks": [int(g) for g in up.gameweeks],
            "players": int(len(up.players)), "created_at": created.isoformat(timespec="seconds")}
    out_dir = Path(out_dir).resolve()      # resolve: "." has no name to put .tmp / .old after
    if out_dir.exists() and any(out_dir.iterdir()) and not (out_dir / "meta.json").is_file():
        # The old folder is deleted after the swap: never do that to a folder that isn't a snapshot.
        raise FileExistsError(f"{out_dir} exists and isn't a snapshot (no meta.json): choose another folder.")
    tmp = out_dir.with_name(out_dir.name + ".tmp")
    shutil.rmtree(tmp, ignore_errors=True)
    tmp.mkdir(parents=True)
    for name in FRAMES:
        getattr(up, name).to_parquet(tmp / f"{name}.parquet", index=False)
    (tmp / "fixtures.json").write_text(json.dumps(fixtures))
    (tmp / "model.json").write_text(json.dumps({"card": card or {}, "settings": model or {}}, indent=2))
    meta["files"] = {f: hashlib.sha256((tmp / f).read_bytes()).hexdigest() for f in DATA_FILES}
    (tmp / "meta.json").write_text(json.dumps(meta, indent=2))   # last: its presence marks a whole snapshot
    old = out_dir.with_name(out_dir.name + ".old")
    shutil.rmtree(old, ignore_errors=True)
    if out_dir.exists():
        out_dir.rename(old)
    tmp.rename(out_dir)
    shutil.rmtree(old, ignore_errors=True)
    return meta


def read_snapshot(path: Path | str) -> Snapshot:
    path = Path(path)
    if not (path / "meta.json").is_file():
        raise FileNotFoundError(f"No snapshot in {path} (meta.json is missing). "
                                "Run scripts/export_snapshot.py first.")
    meta = json.loads((path / "meta.json").read_text())
    if meta.get("version") != VERSION:
        raise ValueError(f"Snapshot version {meta.get('version')} in {path}, this code reads {VERSION}.")
    expected = meta.get("files")
    if not isinstance(expected, dict) or set(expected) != set(DATA_FILES):
        raise ValueError(f"meta.json in {path} doesn't list the files' checksums: re-export the snapshot.")
    raw = {}
    for f in DATA_FILES:
        raw[f] = (path / f).read_bytes()
        if hashlib.sha256(raw[f]).hexdigest() != expected[f]:
            raise ValueError(f"{f} in {path} doesn't match meta.json: the snapshot is mixed or half "
                             "uploaded (upload meta.json last).")
    frames = {name: pd.read_parquet(io.BytesIO(raw[f"{name}.parquet"])) for name in FRAMES}
    up = Upcoming(season=meta["season"], gameweek=meta["gameweek"],
                  deadline=pd.Timestamp(meta["first_kickoff"]), last_played_gw=meta["data_through_gw"],
                  gameweeks=list(meta["gameweeks"]), **frames)
    model = json.loads(raw["model.json"])
    return Snapshot(upcoming=up, fixtures=json.loads(raw["fixtures.json"]),
                    model_card=model.get("card", {}), meta=meta)


# ---- checks before publishing ---------------------------------------------------------------

MIN_PLAYERS = 600     # a Premier League season has ~650-850 players in FPL
TEAMS = 20


def validate_snapshot(snap: Snapshot, previous: dict | None = None, min_players: int = MIN_PLAYERS,
                      teams: int = TEAMS, horizon: int = 5) -> list[str]:
    """Problems that should stop a snapshot from going live ([] = fine).

    previous: the live snapshot's meta.json, so an update never moves the data backwards.
    """
    up, meta, problems = snap.upcoming, snap.meta, []
    if len(up.players) < min_players:
        problems.append(f"only {len(up.players)} players (expected at least {min_players})")
    if len(up.predictions) < min_players:
        problems.append(f"only {len(up.predictions)} players with predictions (expected at least {min_players})")
    gws = list(up.gameweeks)
    if gws != list(range(up.gameweek, up.gameweek + len(gws))) or not 1 <= len(gws) <= horizon:
        problems.append(f"gameweeks {gws} aren't 1-{horizon} consecutive gameweeks from {up.gameweek}")
    if len(gws) < horizon and gws and gws[-1] < 38:
        problems.append(f"only {len(gws)} gameweeks predicted before the end of the season")
    if up.gameweek <= meta["data_through_gw"]:
        problems.append(f"predicts GW {up.gameweek} but the data already runs through GW {meta['data_through_gw']}")
    expected_rows = up.predictions["element"].nunique() * len(gws)
    if len(up.by_gw) != expected_rows or set(up.by_gw["GW"]) != set(gws):
        problems.append(f"by_gw has {len(up.by_gw)} rows for GWs {sorted(set(up.by_gw['GW']))}, "
                        f"expected {expected_rows} for {gws}")
    for name, cols in (("predictions", ["element", "web_name", "team_short", "position", "price", "xpts",
                                        "xpts_adjusted", "chance_of_playing", "xpts_horizon_adjusted"]),
                       ("by_gw", ["element", "GW", "xpts", "xpts_adjusted", "chance_of_playing"]),
                       ("players", ["element", "web_name", "team_short", "position", "price", "status"])):
        df = getattr(up, name)
        missing = [c for c in cols if c not in df.columns]
        empty = [c for c in cols if c in df.columns and df[c].isna().any()]
        if missing:
            problems.append(f"{name} lacks columns {missing}")
        if empty:
            problems.append(f"{name} has empty values in {empty}")
    if "xpts" in up.predictions and up.predictions["xpts"].notna().all():
        x = up.predictions["xpts"]
        if not (0.3 <= x.mean() <= 4 and x.min() >= -1 and x.max() <= 25):
            problems.append(f"implausible expected points: mean {x.mean():.2f}, min {x.min():.2f}, max {x.max():.2f}")
    if len(snap.fixtures.get("teams", [])) != teams:
        problems.append(f"fixtures has {len(snap.fixtures.get('teams', []))} teams, expected {teams}")
    if previous:
        if previous.get("season") == meta["season"]:
            if meta["data_through_gw"] < previous.get("data_through_gw", 0):
                problems.append(f"data through GW {meta['data_through_gw']} is older than the live "
                                f"snapshot's GW {previous['data_through_gw']}")
        elif previous.get("season", "") > meta["season"]:
            problems.append(f"season {meta['season']} is older than the live snapshot's {previous['season']}")
    return problems


# ---- reloading in the API -------------------------------------------------------------------

class SnapshotWatcher:
    """Rereads meta.json at most every `every` seconds and loads the snapshot when it has changed.

    The update job uploads a new snapshot into the same folder (meta.json last), so a running API
    picks it up without a redeploy. A snapshot that fails to load (e.g. caught half uploaded:
    read_snapshot's checksums) is skipped: the old one keeps serving and the next check retries.
    """

    def __init__(self, path: Path | str, every: float = 300, clock=None, log=print):
        import time
        self.path, self.every = Path(path), every
        self.clock = clock or time.monotonic
        self.log = log
        self.last_check = self.clock()
        self.seen = self._meta_bytes()

    def _meta_bytes(self) -> bytes | None:
        try:
            return (self.path / "meta.json").read_bytes()
        except OSError:
            return None

    def check(self) -> Snapshot | None:
        """A newly loaded snapshot, or None (not time to check yet, unchanged, or unreadable)."""
        now = self.clock()
        if now - self.last_check < self.every:
            return None
        self.last_check = now
        current = self._meta_bytes()
        if current is None or current == self.seen:
            return None
        try:
            snap = read_snapshot(self.path)
        except Exception as e:   # half uploaded, a newer format, a network blip on the mount...
            self.log(f"snapshot in {self.path} changed but didn't load ({type(e).__name__}: {e}); keeping the old one")
            return None
        self.seen = current
        self.log(f"loaded snapshot {snap.meta['created_at']} (data through GW {snap.meta['data_through_gw']})")
        return snap
