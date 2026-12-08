"""Shared test setup."""

from __future__ import annotations

import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))

from scout_iq import difficulty  # noqa: E402


@pytest.fixture(autouse=True)
def no_raw_data(tmp_path, monkeypatch):
    """Tests never read data/raw: last season's strengths are unknown unless a test injects them."""
    monkeypatch.setattr(difficulty, "RAW_DIR", tmp_path / "raw")
    difficulty.season_start.cache_clear()
    yield
    difficulty.season_start.cache_clear()
