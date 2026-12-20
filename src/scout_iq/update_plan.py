"""What a scheduled update run should do: a full update, a quick one, or nothing.

    full   a gameweek newer than the live snapshot is finished and checked by FPL (or a new season,
           or no snapshot yet): download results, rebuild features, refit the model, export
    quick  prices, availability and news only (same model and match data), when the snapshot is
           older than QUICK_EVERY, or older than DEADLINE_EVERY with a deadline within DEADLINE_SOON
    none   the snapshot is fresh enough

Standard library only: the job decides before it installs anything, so a no-op run takes seconds.
"""

from __future__ import annotations

from datetime import datetime, timedelta, timezone

QUICK_EVERY = timedelta(hours=20)       # about once a day (FPL's price changes are overnight)
DEADLINE_SOON = timedelta(hours=36)
DEADLINE_EVERY = timedelta(hours=2, minutes=30)   # the job runs every 3 hours


def _time(iso: str) -> datetime:
    return datetime.fromisoformat(iso.replace("Z", "+00:00"))


def season_name(bootstrap: dict) -> str:
    """'2026-27' from the first gameweek's deadline (same rule as fpl_api.season_name)."""
    first = min(bootstrap["events"], key=lambda e: e["id"])
    year = _time(first["deadline_time"]).year
    return f"{year}-{(year + 1) % 100:02d}"


def latest_checked_gw(bootstrap: dict) -> int:
    """The latest gameweek that is finished and whose data FPL has checked (bonus points final)."""
    done = [e["id"] for e in bootstrap["events"] if e.get("finished") and e.get("data_checked")]
    return max(done) if done else 0


def next_deadline(bootstrap: dict, now: datetime) -> datetime | None:
    future = [_time(e["deadline_time"]) for e in bootstrap["events"] if _time(e["deadline_time"]) > now]
    return min(future) if future else None


def decide(bootstrap: dict, live_meta: dict | None, now: datetime | None = None,
           force: str | None = None) -> tuple[str, str]:
    """-> (mode, reason). live_meta: the live snapshot's meta.json, None if there is none."""
    now = now or datetime.now(timezone.utc)
    if force in ("full", "quick"):
        return force, f"forced {force} update"
    if not live_meta:
        return "full", "no live snapshot yet"
    season = season_name(bootstrap)
    if season != live_meta.get("season"):
        return "full", f"new season {season} (live snapshot: {live_meta.get('season')})"
    checked = latest_checked_gw(bootstrap)
    if checked > live_meta.get("data_through_gw", 0):
        return "full", f"GW {checked} is finished and checked; the snapshot has data through GW {live_meta.get('data_through_gw')}"
    age = now - _time(live_meta["created_at"])
    hours = age.total_seconds() / 3600
    deadline = next_deadline(bootstrap, now)
    if deadline is not None and deadline - now <= DEADLINE_SOON and age >= DEADLINE_EVERY:
        return "quick", f"deadline in {(deadline - now).total_seconds() / 3600:.0f} h, snapshot {hours:.1f} h old"
    if age >= QUICK_EVERY:
        return "quick", f"snapshot {hours:.1f} h old"
    return "none", f"snapshot {hours:.1f} h old, nothing new"
