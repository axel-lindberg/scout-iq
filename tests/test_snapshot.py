"""Snapshot round trip: an API loaded from a snapshot answers exactly like one built from the predictions."""

from __future__ import annotations

import json
import shutil
import subprocess
import sys
from datetime import datetime, timezone
from pathlib import Path

import pandas as pd
import pytest
from fastapi.testclient import TestClient

sys.path.insert(0, str(Path(__file__).resolve().parent))

from scout_iq.api import create_app  # noqa: E402
from scout_iq.snapshot import (  # noqa: E402
    DATA_FILES, SnapshotWatcher, model_settings, read_snapshot, validate_snapshot, write_snapshot,
)  # noqa: E402
from scout_iq.tools import ScoutTools  # noqa: E402
from team_data import upcoming  # noqa: E402

FIXTURES = {"gameweeks": [11, 12], "league_xg": 1.4, "home_factor": 1.1, "half_life": 12.0,
            "prior_matches": 5.0, "teams": []}
CARD = {"test_season": "2025-26", "mae": {"LightGBM": 1.9}}
CREATED = datetime(2026, 11, 20, 9, 30, tzinfo=timezone.utc)


def _write(tmp_path: Path):
    up, ids = upcoming()
    meta = write_snapshot(up, FIXTURES, tmp_path / "snap", card=CARD, model={"n_estimators": 117},
                          created_at=CREATED)
    return up, ids, meta


def test_round_trip_keeps_every_table(tmp_path):
    up, _, meta = _write(tmp_path)
    assert meta == {"version": 1, "season": "2026-27", "gameweek": 11,
                    "first_kickoff": "2026-11-21T00:00:00+00:00", "data_through_gw": 10,
                    "gameweeks": [11, 12], "players": len(up.players), "created_at": "2026-11-20T09:30:00+00:00",
                    "files": meta["files"]}
    assert sorted(meta["files"]) == sorted(DATA_FILES) and all(len(h) == 64 for h in meta["files"].values())
    snap = read_snapshot(tmp_path / "snap")
    for name in ("predictions", "by_gw", "players"):
        pd.testing.assert_frame_equal(getattr(snap.upcoming, name), getattr(up, name).reset_index(drop=True))
    assert (snap.upcoming.season, snap.upcoming.gameweek, snap.upcoming.gameweeks) == ("2026-27", 11, [11, 12])
    assert snap.upcoming.deadline == up.deadline and snap.upcoming.last_played_gw == 10
    assert snap.fixtures == FIXTURES and snap.model_card == CARD and snap.meta == meta


def test_api_from_snapshot_answers_the_same(tmp_path):
    up, ids, _ = _write(tmp_path)
    snap = read_snapshot(tmp_path / "snap")
    live = TestClient(create_app(up, ScoutTools(up), None, fixtures=FIXTURES, model_card=CARD))
    s = snap.upcoming
    loaded = TestClient(create_app(s, ScoutTools(s), None, fixtures=snap.fixtures, model_card=snap.model_card,
                                   updated_at=snap.meta["created_at"]))
    for path, kw in [("/api/predictions", {"params": {"horizon": 2, "top_n": 30, "include_unavailable": True}}),
                     ("/api/compare", {"params": {"names": ["Gk1", "Def0"], "horizon": 2}}),
                     ("/api/players", {}), ("/api/fixtures", {})]:
        assert loaded.get(path, **kw).json() == live.get(path, **kw).json(), path
    body = {"player_ids": ids, "bank": 1.5}
    assert loaded.post("/api/team/analyze", json=body).status_code == 200
    assert loaded.post("/api/team/analyze", json=body).json() == live.post("/api/team/analyze", json=body).json()
    status = loaded.get("/api/status").json()
    assert status["updated_at"] == "2026-11-20T09:30:00+00:00" and status["data_through_gw"] == 10
    assert status["model_card"] == CARD


def test_rewrite_replaces_the_old_snapshot(tmp_path):
    _write(tmp_path)
    up, _ = upcoming()
    up.season = "2027-28"
    write_snapshot(up, FIXTURES, tmp_path / "snap")
    assert read_snapshot(tmp_path / "snap").meta["season"] == "2027-28"
    assert sorted(p.name for p in tmp_path.iterdir()) == ["snap"]       # no .tmp / .old left behind


def test_never_replaces_a_folder_that_isnt_a_snapshot(tmp_path):
    up, _ = upcoming()
    other = tmp_path / "raw"
    other.mkdir()
    (other / "keep.csv").write_text("x")
    with pytest.raises(FileExistsError, match="isn't a snapshot"):
        write_snapshot(up, FIXTURES, other)
    assert (other / "keep.csv").read_text() == "x" and sorted(p.name for p in tmp_path.iterdir()) == ["raw"]
    (tmp_path / "empty").mkdir()
    write_snapshot(up, FIXTURES, tmp_path / "empty")          # an empty folder is fine
    assert read_snapshot(tmp_path / "empty").meta["gameweek"] == 11


def test_out_dir_dot_works(tmp_path, monkeypatch):
    up, _ = upcoming()
    (tmp_path / "snap").mkdir()
    monkeypatch.chdir(tmp_path / "snap")
    write_snapshot(up, FIXTURES, Path("."))
    assert read_snapshot(tmp_path / "snap").meta["gameweek"] == 11


def test_missing_or_newer_snapshot_is_refused(tmp_path):
    with pytest.raises(FileNotFoundError, match="export_snapshot"):
        read_snapshot(tmp_path / "nothing")
    _write(tmp_path)
    meta = tmp_path / "snap" / "meta.json"
    meta.write_text(json.dumps({**json.loads(meta.read_text()), "version": 99}))
    with pytest.raises(ValueError, match="version 99"):
        read_snapshot(tmp_path / "snap")


def test_a_mixed_snapshot_is_refused(tmp_path):
    """A half-finished upload: one new file next to the old meta.json."""
    up, _, _ = _write(tmp_path)
    up.predictions = up.predictions.assign(xpts=up.predictions["xpts"] + 1)
    write_snapshot(up, FIXTURES, tmp_path / "new")
    shutil.copy(tmp_path / "new" / "predictions.parquet", tmp_path / "snap" / "predictions.parquet")
    with pytest.raises(ValueError, match="predictions.parquet .* doesn't match meta.json"):
        read_snapshot(tmp_path / "snap")
    shutil.copy(tmp_path / "new" / "meta.json", tmp_path / "snap" / "meta.json")   # still mixed
    with pytest.raises(ValueError, match="doesn't match meta.json"):
        read_snapshot(tmp_path / "snap")
    meta = tmp_path / "snap" / "meta.json"
    meta.write_text(json.dumps({k: v for k, v in json.loads(meta.read_text()).items() if k != "files"}))
    with pytest.raises(ValueError, match="checksums"):
        read_snapshot(tmp_path / "snap")


def test_model_settings_drops_feature_lists(tmp_path):
    p = tmp_path / "lgbm_meta.json"
    p.write_text(json.dumps({"features": ["a", "b"], "defcon_features": ["a", "b", "c"], "n_estimators": 117}))
    assert model_settings(p) == {"n_estimators": 117, "n_features": 2, "defcon_split": True}
    assert model_settings(tmp_path / "missing.json") == {}


def test_serving_imports_no_training_or_ai_packages():
    """The API image installs requirements-serve.txt only: api.py must import without these."""
    src = Path(__file__).resolve().parents[1] / "src"
    code = ("import sys; sys.path.insert(0, %r); import scout_iq.api, scout_iq.snapshot; "
            "print(sorted(m for m in ('lightgbm', 'sklearn', 'matplotlib', 'openai', 'langsmith', 'dotenv') "
            "if m in sys.modules))" % str(src))
    out = subprocess.run([sys.executable, "-c", code], capture_output=True, text=True, check=True).stdout
    assert out.strip() == "[]"


# ---- validation ---------------------------------------------------------------------------

SMALL = {"min_players": 10, "teams": 0, "horizon": 2}   # the test universe: ~16 players, 2 GWs


def _snap(tmp_path, **changes):
    up, _ = upcoming()
    for k, v in changes.items():
        setattr(up, k, v)
    write_snapshot(up, FIXTURES, tmp_path / "v")
    return read_snapshot(tmp_path / "v")


def test_a_good_snapshot_passes(tmp_path):
    assert validate_snapshot(_snap(tmp_path), **SMALL) == []
    real_size = validate_snapshot(_snap(tmp_path))               # the real thresholds
    assert any("only" in p and "players" in p for p in real_size)
    assert any("fixtures has 0 teams" in p for p in real_size)


def test_validation_catches_broken_data(tmp_path):
    up, _ = upcoming()
    bad = up.predictions.copy()
    bad.loc[0, "xpts"] = float("nan")
    assert any("predictions has empty values in ['xpts']" in p
               for p in validate_snapshot(_snap(tmp_path, predictions=bad), **SMALL))
    assert any("by_gw has" in p for p in validate_snapshot(_snap(tmp_path, by_gw=up.by_gw.iloc[:-1]), **SMALL))
    assert any("implausible" in p for p in validate_snapshot(
        _snap(tmp_path, predictions=up.predictions.assign(xpts=0.0)), **SMALL))
    assert any("data already runs through" in p
               for p in validate_snapshot(_snap(tmp_path, last_played_gw=11), **SMALL))
    assert any("before the end of the season" in p
               for p in validate_snapshot(_snap(tmp_path), **{**SMALL, "horizon": 5}))


def test_validation_never_moves_backwards(tmp_path):
    snap = _snap(tmp_path)    # 2026-27, data through GW 10
    assert validate_snapshot(snap, {"season": "2026-27", "data_through_gw": 10}, **SMALL) == []
    assert any("older than the live" in p
               for p in validate_snapshot(snap, {"season": "2026-27", "data_through_gw": 11}, **SMALL))
    assert any("season 2026-27 is older" in p
               for p in validate_snapshot(snap, {"season": "2027-28", "data_through_gw": 1}, **SMALL))
    assert validate_snapshot(snap, {"season": "2025-26", "data_through_gw": 38}, **SMALL) == []   # new season


# ---- reloading -------------------------------------------------------------------------

class Clock:
    def __init__(self):
        self.t = 0.0

    def __call__(self):
        return self.t


def test_watcher_loads_a_new_snapshot_only_after_the_interval(tmp_path):
    _write(tmp_path)
    clock, logs = Clock(), []
    w = SnapshotWatcher(tmp_path / "snap", every=300, clock=clock, log=logs.append)
    clock.t = 400
    assert w.check() is None                         # unchanged
    up, _ = upcoming()
    up.last_played_gw = 11
    up.gameweeks, up.gameweek = [12, 13], 12
    up.by_gw = up.by_gw.assign(GW=up.by_gw["GW"] + 1)
    write_snapshot(up, FIXTURES, tmp_path / "snap")
    clock.t = 500
    assert w.check() is None                         # only 100 s since the last check
    clock.t = 700
    snap = w.check()
    assert snap is not None and snap.meta["data_through_gw"] == 11 and "loaded snapshot" in logs[-1]
    clock.t = 1000
    assert w.check() is None                         # the same one isn't loaded twice


def test_watcher_keeps_the_old_snapshot_when_the_new_one_is_half_uploaded(tmp_path):
    _write(tmp_path)
    clock, logs = Clock(), []
    w = SnapshotWatcher(tmp_path / "snap", every=60, clock=clock, log=logs.append)
    meta = tmp_path / "snap" / "meta.json"
    m = json.loads(meta.read_text())
    meta.write_text(json.dumps({**m, "created_at": "2026-11-27T09:30:00+00:00",
                                "files": {**m["files"], "by_gw.parquet": "0" * 64}}))
    clock.t = 61
    assert w.check() is None and "didn't load" in logs[-1]
    meta.write_text(json.dumps({**m, "created_at": "2026-11-27T09:30:00+00:00"}))   # the upload finishes
    clock.t = 122
    assert w.check().meta["created_at"] == "2026-11-27T09:30:00+00:00"


def test_api_swaps_in_a_new_snapshot(tmp_path):
    _write(tmp_path)
    snap = read_snapshot(tmp_path / "snap")
    clock = Clock()
    w = SnapshotWatcher(tmp_path / "snap", every=300, clock=clock, log=lambda *_: None)
    s = snap.upcoming
    c = TestClient(create_app(s, ScoutTools(s), None, fixtures=snap.fixtures, model_card=snap.model_card,
                              updated_at=snap.meta["created_at"], watcher=w))
    assert c.get("/api/status").json()["data_through_gw"] == 10
    up, _ = upcoming()
    up.last_played_gw = 11
    up.predictions = up.predictions.assign(price=up.predictions["price"] + 0.5)
    write_snapshot(up, FIXTURES, tmp_path / "snap", created_at=datetime(2026, 11, 27, tzinfo=timezone.utc))
    assert c.get("/api/status").json()["data_through_gw"] == 10       # not checked yet
    clock.t = 301
    status = c.get("/api/status").json()
    assert status["data_through_gw"] == 11 and status["updated_at"] == "2026-11-27T00:00:00+00:00"
    prices = {p["name"]: p["price"] for p in c.get("/api/predictions", params={"top_n": 30}).json()["players"]}
    assert prices["Gk1"] == 5.5
