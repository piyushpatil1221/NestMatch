"""
Tests for listing search tools.

All tests are deterministic and require no network calls.
"""

from __future__ import annotations

import json
import os
import sys
from pathlib import Path
from typing import Any

import pytest

# Ensure project root is on the path
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from tools.listing_tools import search_listings
from utils.data_store import DataStore


# =========================================================================
# Fixtures
# =========================================================================

@pytest.fixture(autouse=True)
def _patch_data_dir(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    """Redirect DataStore to a temp directory with test data."""
    listings = [
        {
            "id": "T001",
            "title": "Test 2BHK Andheri",
            "locality": "Andheri West",
            "city": "Mumbai",
            "bhk": 2,
            "rent": 25000,
            "deposit": 50000,
            "furnishing": "Semi-Furnished",
            "amenities": ["Gym", "Parking"],
            "description": "Test listing in Andheri.",
            "available_from": "2026-08-01",
            "owner_verified": True,
            "pet_friendly": False,
            "floor": 4,
            "total_floors": 12,
            "area_sqft": 850,
        },
        {
            "id": "T002",
            "title": "Test 1BHK Bandra",
            "locality": "Bandra East",
            "city": "Mumbai",
            "bhk": 1,
            "rent": 22000,
            "deposit": 44000,
            "furnishing": "Fully Furnished",
            "amenities": ["Gym", "Pool"],
            "description": "Test listing in Bandra.",
            "available_from": "2026-07-15",
            "owner_verified": True,
            "pet_friendly": True,
            "floor": 8,
            "total_floors": 20,
            "area_sqft": 550,
        },
        {
            "id": "T003",
            "title": "Test 2BHK Powai",
            "locality": "Powai",
            "city": "Mumbai",
            "bhk": 2,
            "rent": 28000,
            "deposit": 56000,
            "furnishing": "Semi-Furnished",
            "amenities": ["Parking", "Garden"],
            "description": "Test listing in Powai.",
            "available_from": "2026-08-01",
            "owner_verified": True,
            "pet_friendly": False,
            "floor": 6,
            "total_floors": 15,
            "area_sqft": 900,
        },
        {
            "id": "T004",
            "title": "Test 3BHK Worli",
            "locality": "Worli",
            "city": "Mumbai",
            "bhk": 3,
            "rent": 65000,
            "deposit": 130000,
            "furnishing": "Fully Furnished",
            "amenities": ["Gym", "Pool", "Parking"],
            "description": "Luxury listing in Worli.",
            "available_from": "2026-09-01",
            "owner_verified": True,
            "pet_friendly": True,
            "floor": 22,
            "total_floors": 40,
            "area_sqft": 1400,
        },
        {
            "id": "T005",
            "title": "Test 1BHK Malad",
            "locality": "Malad West",
            "city": "Mumbai",
            "bhk": 1,
            "rent": 15000,
            "deposit": 30000,
            "furnishing": "Unfurnished",
            "amenities": ["Parking"],
            "description": "Budget listing in Malad.",
            "available_from": "2026-07-20",
            "owner_verified": False,
            "pet_friendly": False,
            "floor": 2,
            "total_floors": 7,
            "area_sqft": 450,
        },
        {
            "id": "T006",
            "title": "Cheap 2BHK Andheri East",
            "locality": "Andheri East",
            "city": "Mumbai",
            "bhk": 2,
            "rent": 18000,
            "deposit": 36000,
            "furnishing": "Semi-Furnished",
            "amenities": ["Lift"],
            "description": "Affordable Andheri East.",
            "available_from": "2026-08-15",
            "owner_verified": True,
            "pet_friendly": False,
            "floor": 3,
            "total_floors": 10,
            "area_sqft": 700,
        },
    ]

    data_path = tmp_path / "data"
    data_path.mkdir()
    (data_path / "listings.json").write_text(json.dumps(listings), encoding="utf-8")
    (data_path / "seekers.json").write_text("[]", encoding="utf-8")

    # Patch the module-level _DATA_DIR
    import utils.data_store as ds_mod
    monkeypatch.setattr(ds_mod, "_DATA_DIR", data_path)


# =========================================================================
# Tests
# =========================================================================

class TestSearchListings:
    """Tests for the search_listings tool."""

    def test_no_filters_returns_top_5(self) -> None:
        """With no filters, return up to 5 results sorted by rent."""
        results = search_listings()
        assert len(results) == 5
        rents = [r["rent"] for r in results]
        assert rents == sorted(rents), "Results should be sorted by rent ascending"

    def test_locality_filter(self) -> None:
        """Filter by locality returns only matching listings."""
        results = search_listings(locality="Andheri")
        assert len(results) >= 1
        for r in results:
            assert "andheri" in r["locality"].lower()

    def test_locality_case_insensitive(self) -> None:
        """Locality matching should be case-insensitive."""
        results = search_listings(locality="andheri west")
        assert len(results) >= 1
        for r in results:
            assert "andheri west" in r["locality"].lower()

    def test_budget_filter(self) -> None:
        """Budget filter excludes listings above the threshold."""
        results = search_listings(budget=20000)
        for r in results:
            assert r["rent"] <= 20000

    def test_bhk_filter(self) -> None:
        """BHK filter returns only matching BHK type."""
        results = search_listings(bhk=2)
        for r in results:
            assert r["bhk"] == 2

    def test_move_in_date_filter(self) -> None:
        """Move-in filter excludes listings available after the date."""
        results = search_listings(move_in_date="2026-08")
        for r in results:
            assert r["available_from"] <= "2026-08-31"

    def test_combined_filters(self) -> None:
        """Multiple filters combine correctly."""
        results = search_listings(locality="Andheri", budget=26000, bhk=2)
        for r in results:
            assert "andheri" in r["locality"].lower()
            assert r["rent"] <= 26000
            assert r["bhk"] == 2

    def test_no_match_returns_empty(self) -> None:
        """Non-existent locality returns empty list."""
        results = search_listings(locality="Timbuktu")
        assert results == []

    def test_results_are_copies(self) -> None:
        """Returned dicts should not be references to stored data."""
        results = search_listings()
        if results:
            results[0]["title"] = "MUTATED"
            fresh = search_listings()
            assert fresh[0]["title"] != "MUTATED"

    def test_max_5_results(self) -> None:
        """Never return more than 5 results."""
        results = search_listings()
        assert len(results) <= 5

    def test_sort_order_cheapest_first(self) -> None:
        """Results are sorted by rent in ascending order."""
        results = search_listings(bhk=2)
        if len(results) > 1:
            for i in range(len(results) - 1):
                assert results[i]["rent"] <= results[i + 1]["rent"]
