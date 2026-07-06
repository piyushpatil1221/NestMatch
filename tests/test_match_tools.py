"""
Tests for matching tools — redaction, scoring, and consent.

All tests are deterministic and require no network calls.
"""

from __future__ import annotations

import json
import sys
from pathlib import Path
from typing import Any

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from tools.match_tools import (
    redact_profile,
    find_matches,
    request_reveal,
    reveal_profile,
    _compute_compatibility,
    _locality_score,
    _budget_score,
    _bhk_score,
    _move_in_score,
    _roommate_score,
    _lifestyle_score,
)


@pytest.fixture(autouse=True)
def _patch_db(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    """Redirect DB to a temp directory for tests."""
    db_file = tmp_path / "test_nestmatch.db"
    monkeypatch.setattr("utils.database._DB_PATH", db_file)


# =========================================================================
# Shared test data
# =========================================================================

SEEKER_A: dict[str, Any] = {
    "id": "SKR_A",
    "name": "Alice Test",
    "email": "alice@test.com",
    "phone": "+91-1111111111",
    "budget_min": 15000,
    "budget_max": 25000,
    "preferred_localities": ["Andheri West", "Powai"],
    "bhk": 2,
    "move_in_month": "2026-08",
    "lifestyle_tags": ["non_smoker", "early_riser", "vegetarian"],
    "roommate_preference": "female",
    "bio": "Test seeker A.",
    "consent_given_to": [],
    "consent_received_from": [],
}

SEEKER_B: dict[str, Any] = {
    "id": "SKR_B",
    "name": "Bob Test",
    "email": "bob@test.com",
    "phone": "+91-2222222222",
    "budget_min": 18000,
    "budget_max": 28000,
    "preferred_localities": ["Andheri West", "Bandra East"],
    "bhk": 2,
    "move_in_month": "2026-08",
    "lifestyle_tags": ["non_smoker", "fitness_enthusiast", "vegetarian"],
    "roommate_preference": "any",
    "bio": "Test seeker B.",
    "consent_given_to": [],
    "consent_received_from": [],
}

SEEKER_C: dict[str, Any] = {
    "id": "SKR_C",
    "name": "Charlie Test",
    "email": "charlie@test.com",
    "phone": "+91-3333333333",
    "budget_min": 40000,
    "budget_max": 60000,
    "preferred_localities": ["Worli", "Juhu"],
    "bhk": 3,
    "move_in_month": "2026-10",
    "lifestyle_tags": ["night_owl", "gamer"],
    "roommate_preference": "male",
    "bio": "Test seeker C.",
    "consent_given_to": [],
    "consent_received_from": [],
}


@pytest.fixture(autouse=True)
def _patch_data_dir(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    """Redirect DataStore to temp directory with test seekers."""
    import copy

    seekers = [copy.deepcopy(SEEKER_A), copy.deepcopy(SEEKER_B), copy.deepcopy(SEEKER_C)]

    data_path = tmp_path / "data"
    data_path.mkdir()
    (data_path / "seekers.json").write_text(json.dumps(seekers), encoding="utf-8")
    (data_path / "listings.json").write_text("[]", encoding="utf-8")

    import utils.data_store as ds_mod
    monkeypatch.setattr(ds_mod, "_DATA_DIR", data_path)


# =========================================================================
# Redaction tests
# =========================================================================

class TestRedactProfile:
    """Verify that PII is stripped from profiles."""

    def test_name_preserved(self) -> None:
        """Name must be in the redacted profile."""
        redacted = redact_profile(SEEKER_A)
        assert "name" in redacted

    def test_email_removed(self) -> None:
        """Email must not be in the redacted profile."""
        redacted = redact_profile(SEEKER_A)
        assert "email" not in redacted

    def test_phone_removed(self) -> None:
        """Phone must not be in the redacted profile."""
        redacted = redact_profile(SEEKER_A)
        assert "phone" not in redacted

    def test_exact_budget_removed(self) -> None:
        """Exact budget_min/budget_max must not appear."""
        redacted = redact_profile(SEEKER_A)
        assert "budget_min" not in redacted
        assert "budget_max" not in redacted

    def test_budget_band_present(self) -> None:
        """A human-friendly budget band should be present."""
        redacted = redact_profile(SEEKER_A)
        assert "budget_band" in redacted
        assert "₹" in redacted["budget_band"]

    def test_safe_fields_present(self) -> None:
        """Verify all expected safe fields exist."""
        redacted = redact_profile(SEEKER_A)
        expected_keys = {
            "id", "name", "budget_band", "preferred_localities", "bhk",
            "move_in_month", "lifestyle_tags", "roommate_preference", "bio",
        }
        assert set(redacted.keys()) == expected_keys

    def test_id_preserved(self) -> None:
        """The id should be preserved for matching purposes."""
        redacted = redact_profile(SEEKER_A)
        assert redacted["id"] == SEEKER_A["id"]


# =========================================================================
# Scoring component tests
# =========================================================================

class TestScoringComponents:
    """Test individual scoring functions."""

    def test_locality_overlap(self) -> None:
        """Shared localities should produce positive score."""
        score, shared = _locality_score(
            ["Andheri West", "Powai"],
            ["Andheri West", "Bandra East"],
        )
        assert score >= 1.0
        assert "Andheri West" in shared

    def test_locality_no_overlap(self) -> None:
        """No shared localities → score 0."""
        score, shared = _locality_score(["Worli"], ["Bandra East"])
        assert score == 0.0
        assert shared == []

    def test_locality_max_cap(self) -> None:
        """Locality score should cap at 2."""
        score, _ = _locality_score(
            ["A", "B", "C", "D"],
            ["A", "B", "C", "D"],
        )
        assert score == 2.0

    def test_budget_overlap(self) -> None:
        """Overlapping budgets → score 2."""
        assert _budget_score(SEEKER_A, SEEKER_B) == 2.0

    def test_budget_no_overlap(self) -> None:
        """Non-overlapping budgets → score 0."""
        assert _budget_score(SEEKER_A, SEEKER_C) == 0.0

    def test_bhk_match(self) -> None:
        """Same BHK → score 1."""
        assert _bhk_score(SEEKER_A, SEEKER_B) == 1.0

    def test_bhk_mismatch(self) -> None:
        """Different BHK → score 0."""
        assert _bhk_score(SEEKER_A, SEEKER_C) == 0.0

    def test_same_month(self) -> None:
        """Same move-in month → score 1."""
        assert _move_in_score(SEEKER_A, SEEKER_B) == 1.0

    def test_adjacent_month(self) -> None:
        """Adjacent months → score 0.5."""
        a = {"move_in_month": "2026-08"}
        b = {"move_in_month": "2026-09"}
        assert _move_in_score(a, b) == 0.5

    def test_far_month(self) -> None:
        """Months > 1 apart → score 0."""
        assert _move_in_score(SEEKER_A, SEEKER_C) == 0.0

    def test_roommate_compatible_any(self) -> None:
        """'any' preference is always compatible."""
        assert _roommate_score(SEEKER_A, SEEKER_B) == 1.0

    def test_roommate_incompatible(self) -> None:
        """Different preferences (neither 'any') → score 0."""
        a = {"roommate_preference": "female"}
        b = {"roommate_preference": "male"}
        assert _roommate_score(a, b) == 0.0

    def test_roommate_gender_compatibility(self) -> None:
        """Test roommate score based on roommate gender and preference."""
        # Mutually compatible
        a = {"gender": "male", "roommate_preference": "female"}
        b = {"gender": "female", "roommate_preference": "male"}
        assert _roommate_score(a, b) == 1.0

        # Incompatible preference of A
        a = {"gender": "male", "roommate_preference": "female"}
        b = {"gender": "male", "roommate_preference": "male"}
        assert _roommate_score(a, b) == 0.0

        # Incompatible preference of B
        a = {"gender": "female", "roommate_preference": "female"}
        b = {"gender": "male", "roommate_preference": "female"}
        assert _roommate_score(a, b) == 0.0

        # Any preference of A, compatible gender for B
        a = {"gender": "male", "roommate_preference": "any"}
        b = {"gender": "female", "roommate_preference": "male"}
        assert _roommate_score(a, b) == 1.0

        # Any preference of A, incompatible gender for B
        a = {"gender": "male", "roommate_preference": "any"}
        b = {"gender": "female", "roommate_preference": "female"}
        assert _roommate_score(a, b) == 0.0

    def test_lifestyle_shared_tags(self) -> None:
        """Shared tags should be counted (max 2)."""
        score, shared = _lifestyle_score(
            ["non_smoker", "early_riser", "vegetarian"],
            ["non_smoker", "fitness_enthusiast", "vegetarian"],
        )
        assert score == 2.0
        assert set(shared) == {"non_smoker", "vegetarian"}

    def test_lifestyle_no_shared(self) -> None:
        """No shared tags → score 0."""
        score, shared = _lifestyle_score(["early_riser"], ["night_owl"])
        assert score == 0.0
        assert shared == []


# =========================================================================
# Full compatibility tests
# =========================================================================

class TestComputeCompatibility:
    """Test end-to-end compatibility computation."""

    def test_high_compatibility(self) -> None:
        """A and B should have high compatibility."""
        result = _compute_compatibility(SEEKER_A, SEEKER_B)
        assert result["score"] > 5.0
        assert result["percentage"] > 50.0
        assert len(result["reasons"]) >= 3

    def test_low_compatibility(self) -> None:
        """A and C should have low compatibility."""
        result = _compute_compatibility(SEEKER_A, SEEKER_C)
        assert result["score"] < 3.0

    def test_max_score_is_10(self) -> None:
        """Max score should always be 10."""
        result = _compute_compatibility(SEEKER_A, SEEKER_B)
        assert result["max_score"] == 10.0


# =========================================================================
# find_matches integration
# =========================================================================

class TestFindMatches:
    """Test the find_matches tool."""

    def test_returns_matches(self) -> None:
        """Should return matches for a valid seeker."""
        matches = find_matches("SKR_A", min_compatibility=0.0)
        assert len(matches) == 2  # B and C

    def test_profiles_are_redacted(self) -> None:
        """All returned profiles must be redacted."""
        matches = find_matches("SKR_A")
        for m in matches:
            profile = m["profile"]
            assert "name" in profile
            assert "email" not in profile
            assert "phone" not in profile

    def test_sorted_descending(self) -> None:
        """Matches should be sorted by score descending."""
        matches = find_matches("SKR_A")
        if len(matches) > 1:
            scores = [m["compatibility"]["score"] for m in matches]
            assert scores == sorted(scores, reverse=True)

    def test_unknown_seeker(self) -> None:
        """Unknown seeker ID → empty list."""
        assert find_matches("SKR_NONEXISTENT") == []

    def test_does_not_match_self(self) -> None:
        """A seeker should not appear in their own results."""
        matches = find_matches("SKR_A")
        ids = [m["profile"]["id"] for m in matches]
        assert "SKR_A" not in ids

    def test_find_matches_gender_filtering(self, monkeypatch) -> None:
        """find_matches should filter out incompatible roommate genders if gender is specified."""
        import copy
        from utils.data_store import DataStore

        seeker_a = copy.deepcopy(SEEKER_A)
        seeker_a["gender"] = "female"
        seeker_a["roommate_preference"] = "female"

        seeker_b = copy.deepcopy(SEEKER_B)
        seeker_b["gender"] = "female"
        seeker_b["roommate_preference"] = "any"

        seeker_c = copy.deepcopy(SEEKER_C)
        seeker_c["gender"] = "male"
        seeker_c["roommate_preference"] = "female"

        monkeypatch.setattr(DataStore, "load", lambda table: [seeker_a, seeker_b, seeker_c])

        matches = find_matches("SKR_A", min_compatibility=0.0)
        ids = [m["profile"]["id"] for m in matches]
        assert "SKR_B" in ids
        assert "SKR_C" not in ids


# =========================================================================
# Consent tests
# =========================================================================

class TestConsent:
    """Test the double opt-in consent system."""

    def test_single_consent_pending(self) -> None:
        """One-sided consent → pending status."""
        result = request_reveal("SKR_A", "SKR_B")
        assert result["status"] == "pending"

    def test_mutual_consent(self) -> None:
        """Both sides consent → mutual_consent status."""
        request_reveal("SKR_A", "SKR_B")
        result = request_reveal("SKR_B", "SKR_A")
        assert result["status"] == "mutual_consent"

    def test_reveal_without_consent(self) -> None:
        """Reveal before consent → waiting status."""
        result = reveal_profile("SKR_A", "SKR_B")
        assert result["status"] == "waiting"

    def test_reveal_with_mutual_consent(self) -> None:
        """Reveal after mutual consent → shows contact info."""
        request_reveal("SKR_A", "SKR_B")
        request_reveal("SKR_B", "SKR_A")
        result = reveal_profile("SKR_A", "SKR_B")
        assert result["status"] == "revealed"
        assert "name" in result
        assert "email" in result

    def test_reveal_shows_correct_info(self) -> None:
        """Revealed info should match the target's record."""
        request_reveal("SKR_A", "SKR_B")
        request_reveal("SKR_B", "SKR_A")
        result = reveal_profile("SKR_A", "SKR_B")
        assert result["name"] == "Bob Test"
        assert result["email"] == "bob@test.com"

    def test_consent_persisted(self) -> None:
        """Consent should be persisted in the data store."""
        request_reveal("SKR_A", "SKR_B")
        from utils.data_store import DataStore
        seekers = DataStore.load("seekers")
        a = next(s for s in seekers if s["id"] == "SKR_A")
        assert "SKR_B" in a["consent_given_to"]

    def test_unknown_seeker_consent(self) -> None:
        """Consent with unknown seeker → error."""
        result = request_reveal("SKR_A", "UNKNOWN")
        assert result["status"] == "error"

    def test_idempotent_consent(self) -> None:
        """Calling consent twice should not duplicate."""
        request_reveal("SKR_A", "SKR_B")
        request_reveal("SKR_A", "SKR_B")
        from utils.data_store import DataStore
        seekers = DataStore.load("seekers")
        a = next(s for s in seekers if s["id"] == "SKR_A")
        assert a["consent_given_to"].count("SKR_B") == 1

    def test_delete_chat_removes_consent(self) -> None:
        """delete_chat_db should clear both participants' consent lists."""
        import time
        from utils.database import (
            init_db, create_user, get_user_by_id, get_or_create_chat, delete_chat_db, get_chats_for_user
        )
        init_db()
        t = time.time()
        # Create users with unique emails
        u1 = create_user("Test Seeker 1", f"test1_{t}@delete.com", gender="male")
        u2 = create_user("Test Seeker 2", f"test2_{t}@delete.com", gender="female")
        
        # Connect users
        from server import _request_reveal_db
        _request_reveal_db(u1["id"], u2["id"])
        _request_reveal_db(u2["id"], u1["id"])
        
        # Verify mutual chat is established
        chats = get_chats_for_user(u1["id"])
        assert len(chats) == 1
        chat_id = chats[0]["id"]
        
        # Verify mutual consent flags exist
        s1 = get_user_by_id(u1["id"])
        s2 = get_user_by_id(u2["id"])
        assert u2["id"] in s1["consent_given_to"]
        assert u1["id"] in s2["consent_given_to"]
        
        # Delete Chat
        success = delete_chat_db(chat_id, u1["id"], u2["id"])
        assert success is True
        
        # Verify chat is gone and consent reset
        chats_after = get_chats_for_user(u1["id"])
        assert len(chats_after) == 0
        
        s1_after = get_user_by_id(u1["id"])
        s2_after = get_user_by_id(u2["id"])
        assert u2["id"] not in s1_after["consent_given_to"]
        assert u1["id"] not in s2_after["consent_given_to"]
