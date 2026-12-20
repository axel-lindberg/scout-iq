"""The scheduled update's decision: full, quick or nothing."""

from __future__ import annotations

import subprocess
import sys
from datetime import datetime, timezone
from pathlib import Path

from scout_iq.update_plan import decide, latest_checked_gw, season_name

NOW = datetime(2026, 12, 20, 12, 0, tzinfo=timezone.utc)


def _bootstrap(finished=15, checked=15):
    """GW n has its deadline on Saturday Aug 15 2026 + 7(n-1) days at 11:00."""
    events = []
    for n in range(1, 39):
        day = datetime(2026, 8, 15, 11, tzinfo=timezone.utc).toordinal() + 7 * (n - 1)
        deadline = datetime.fromordinal(day).replace(hour=11, tzinfo=timezone.utc)
        events.append({"id": n, "deadline_time": deadline.isoformat().replace("+00:00", "Z"),
                       "finished": n <= finished, "data_checked": n <= checked})
    return {"events": events}


def _meta(gw=15, created="2026-12-20T06:00:00+00:00", season="2026-27"):
    return {"season": season, "data_through_gw": gw, "created_at": created}


def test_helpers():
    b = _bootstrap(finished=16, checked=15)
    assert season_name(b) == "2026-27" and latest_checked_gw(b) == 15


def test_full_when_a_checked_gameweek_is_newer_than_the_snapshot():
    mode, reason = decide(_bootstrap(finished=16, checked=16), _meta(gw=15), NOW)
    assert mode == "full" and "GW 16" in reason


def test_not_full_until_fpl_has_checked_the_data():
    mode, _ = decide(_bootstrap(finished=16, checked=15), _meta(gw=15, created="2026-12-20T11:00:00+00:00"), NOW)
    assert mode == "none"


def test_full_with_no_snapshot_or_a_new_season():
    assert decide(_bootstrap(), None, NOW)[0] == "full"
    assert decide(_bootstrap(), _meta(season="2025-26", gw=38), NOW)[0] == "full"


def test_quick_once_a_day():
    # GW 17's deadline is Dec 26: not soon on Dec 20.
    assert decide(_bootstrap(), _meta(created="2026-12-19T13:00:00+00:00"), NOW)[0] == "quick"   # 23 h old
    assert decide(_bootstrap(), _meta(created="2026-12-20T00:00:00+00:00"), NOW)[0] == "none"    # 12 h old


def test_quick_more_often_before_a_deadline():
    before = datetime(2026, 12, 25, 12, 0, tzinfo=timezone.utc)   # 23 h before GW 17's deadline
    mode, reason = decide(_bootstrap(), _meta(created="2026-12-25T09:00:00+00:00"), before)
    assert mode == "quick" and "deadline in 23 h" in reason
    assert decide(_bootstrap(), _meta(created="2026-12-25T10:30:00+00:00"), before)[0] == "none"   # 1.5 h old


def test_forced():
    assert decide(_bootstrap(), _meta(created="2026-12-20T11:59:00+00:00"), NOW, force="full")[0] == "full"
    assert decide(_bootstrap(), _meta(created="2026-12-20T11:59:00+00:00"), NOW, force="quick")[0] == "quick"


def test_standard_library_only():
    """The job runs the decision before installing anything."""
    src = Path(__file__).resolve().parents[1] / "src"
    code = ("import sys; sys.path.insert(0, %r); import scout_iq.update_plan; "
            "print(sorted(m for m in ('pandas', 'numpy') if m in sys.modules))" % str(src))
    assert subprocess.run([sys.executable, "-c", code], capture_output=True, text=True,
                          check=True).stdout.strip() == "[]"
