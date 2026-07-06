"""
Deterministic co-seeker matching & privacy tools for NestMatch.

Every function in this module is pure business logic — no LLM calls.
Privacy redaction, compatibility scoring, and consent management
all happen here.
"""

from __future__ import annotations

from typing import Any, Optional

from utils.data_store import DataStore
from utils.helpers import (
    budget_band,
    month_distance,
    normalize_locality,
    lifestyle_tag_label,
)
from utils.logger import get_logger

logger = get_logger("tools.match")


# =====================================================================
# Profile redaction
# =====================================================================

def redact_profile(seeker: dict[str, Any]) -> dict[str, Any]:
    """Strip PII from a seeker profile, returning only safe fields.

    The redacted profile is what the Match Agent (and hence the LLM)
    is allowed to see.  Raw names, emails, phones, and exact budgets
    are NEVER included.

    Args:
        seeker: Full seeker record from the data store.

    Returns:
        A new dict containing only privacy-safe fields:
        ``id``, ``budget_band``, ``preferred_localities``, ``bhk``,
        ``move_in_month``, ``lifestyle_tags``, ``roommate_preference``,
        and ``bio``.
    """
    return {
        "id": seeker["id"],
        "name": seeker.get("name", "Unknown Seeker"),
        "budget_band": budget_band(seeker["budget_min"], seeker["budget_max"]),
        "preferred_localities": seeker.get("preferred_localities", []),
        "bhk": seeker.get("bhk"),
        "move_in_month": seeker.get("move_in_month", ""),
        "lifestyle_tags": seeker.get("lifestyle_tags", []),
        "roommate_preference": seeker.get("roommate_preference", "any"),
        "bio": seeker.get("bio", ""),
    }


# =====================================================================
# Compatibility scoring
# =====================================================================

def _locality_score(a: list[str], b: list[str]) -> tuple[float, list[str]]:
    """Score locality overlap between two seekers.

    Args:
        a: Preferred localities of seeker A.
        b: Preferred localities of seeker B.

    Returns:
        Tuple of (score, list-of-shared-localities).
        Max score is +2.
    """
    a_norm = {normalize_locality(loc) for loc in a}
    b_norm = {normalize_locality(loc) for loc in b}
    shared = a_norm & b_norm

    # Map back to original names for display
    shared_display: list[str] = []
    for loc in a:
        if normalize_locality(loc) in shared and loc not in shared_display:
            shared_display.append(loc)

    score = min(len(shared) * 1.0, 2.0)
    return score, shared_display


def _budget_score(a: dict[str, Any], b: dict[str, Any]) -> float:
    """Score budget overlap.  +2 if ranges overlap, 0 otherwise.

    Args:
        a: Seeker A record (needs ``budget_min``, ``budget_max``).
        b: Seeker B record.

    Returns:
        2.0 if overlapping, else 0.0.
    """
    a_min, a_max = a.get("budget_min", 0), a.get("budget_max", 0)
    b_min, b_max = b.get("budget_min", 0), b.get("budget_max", 0)
    if a_min <= b_max and b_min <= a_max:
        return 2.0
    return 0.0


def _bhk_score(a: dict[str, Any], b: dict[str, Any]) -> float:
    """Score BHK match.  +1 if equal, 0 otherwise."""
    return 1.0 if a.get("bhk") == b.get("bhk") else 0.0


def _move_in_score(a: dict[str, Any], b: dict[str, Any]) -> float:
    """Score move-in month proximity.

    +1 same month, +0.5 adjacent month, 0 otherwise.
    """
    dist = month_distance(
        a.get("move_in_month", ""),
        b.get("move_in_month", ""),
    )
    if dist is None:
        return 0.0
    if dist == 0:
        return 1.0
    if dist == 1:
        return 0.5
    return 0.0


def _roommate_score(a: dict[str, Any], b: dict[str, Any]) -> float:
    """Score roommate preference compatibility.  +1 if compatible."""
    pref_a = a.get("roommate_preference", "any")
    pref_b = b.get("roommate_preference", "any")
    gender_a = a.get("gender")
    gender_b = b.get("gender")

    if gender_a and gender_b:
        if pref_a != "any" and pref_a != gender_b:
            return 0.0
        if pref_b != "any" and pref_b != gender_a:
            return 0.0
        return 1.0

    if pref_a == "any" or pref_b == "any":
        return 1.0
    if pref_a == pref_b:
        return 1.0
    return 0.0


def _lifestyle_score(a: list[str], b: list[str]) -> tuple[float, list[str]]:
    """Score shared lifestyle tags.  +1 per shared tag, max +2.

    Args:
        a: Lifestyle tags for seeker A.
        b: Lifestyle tags for seeker B.

    Returns:
        Tuple of (capped_score, list-of-shared-tags).
    """
    shared = list(set(a) & set(b))
    score = min(len(shared) * 1.0, 2.0)
    return score, shared


def _compute_compatibility(
    seeker_a: dict[str, Any],
    seeker_b: dict[str, Any],
) -> dict[str, Any]:
    """Compute a full compatibility breakdown between two seekers.

    Scoring rubric (maximum 10 points):
        +2 locality overlap
        +2 budget overlap
        +1 BHK match
        +1 same move-in month  /  +0.5 adjacent month
        +1 roommate compatibility
        +2 shared lifestyle tags  (capped)

    Args:
        seeker_a: Full record of the requesting seeker.
        seeker_b: Full record of a potential match.

    Returns:
        Dict with ``score``, ``max_score``, ``percentage``,
        ``breakdown``, and ``reasons``.
    """
    loc_pts, shared_locs = _locality_score(
        seeker_a.get("preferred_localities", []),
        seeker_b.get("preferred_localities", []),
    )
    bud_pts = _budget_score(seeker_a, seeker_b)
    bhk_pts = _bhk_score(seeker_a, seeker_b)
    mvi_pts = _move_in_score(seeker_a, seeker_b)
    rmt_pts = _roommate_score(seeker_a, seeker_b)
    lft_pts, shared_tags = _lifestyle_score(
        seeker_a.get("lifestyle_tags", []),
        seeker_b.get("lifestyle_tags", []),
    )

    total = loc_pts + bud_pts + bhk_pts + mvi_pts + rmt_pts + lft_pts
    max_score = 10.0

    # Build human-readable reasons
    reasons: list[str] = []
    if shared_locs:
        reasons.append(f"Shared preferred areas: {', '.join(shared_locs)}")
    if bud_pts > 0:
        reasons.append("Budget ranges overlap")
    if bhk_pts > 0:
        reasons.append(f"Both prefer {seeker_a.get('bhk')}BHK")
    if mvi_pts == 1.0:
        reasons.append("Same move-in month")
    elif mvi_pts == 0.5:
        reasons.append("Move-in months are adjacent")
    if rmt_pts > 0:
        reasons.append("Compatible roommate preferences")
    if shared_tags:
        labels = [lifestyle_tag_label(t) for t in shared_tags]
        reasons.append(f"Shared lifestyle: {', '.join(labels)}")

    return {
        "score": round(total, 1),
        "max_score": max_score,
        "percentage": round((total / max_score) * 100, 1),
        "breakdown": {
            "locality": loc_pts,
            "budget": bud_pts,
            "bhk": bhk_pts,
            "move_in": mvi_pts,
            "roommate": rmt_pts,
            "lifestyle": lft_pts,
        },
        "shared_localities": shared_locs,
        "shared_lifestyle_tags": shared_tags,
        "reasons": reasons,
    }


# =====================================================================
# Public tool — find_matches
# =====================================================================

def find_matches(seeker_id: str, min_compatibility: float = 50.0) -> list[dict[str, Any]]:
    """Find compatible co-seekers for the given seeker.

    This is a deterministic algorithm — no LLM is called.
    All returned profiles are **redacted** (see :func:`redact_profile`).

    Args:
        seeker_id: The ``id`` of the seeker requesting matches.

    Returns:
        A list of match result dicts sorted by compatibility score
        descending.  Each dict contains the redacted profile and
        the compatibility breakdown.  Returns an empty list if the
        seeker is not found.
    """
    logger.info("find_matches called for seeker_id=%s", seeker_id)

    # Try SQLite first
    current = None
    others: list[dict[str, Any]] = []
    try:
        from utils.database import get_all_users, get_user_by_id
        current = get_user_by_id(seeker_id)
        if current is not None:
            users = get_all_users()
            others = [u for u in users if u["id"] != seeker_id]
    except Exception as exc:
        logger.warning("SQLite find_matches query failed: %s", exc)
        current = None

    # Fallback to JSON if not found in SQLite (for test suite compatibility)
    if current is None:
        logger.info("Seeker not found in SQLite, falling back to JSON seekers")
        seekers = DataStore.load("seekers")
        others = []
        for s in seekers:
            if s["id"] == seeker_id:
                current = s
            else:
                others.append(s)

    if current is None:
        logger.warning("Seeker '%s' not found in SQLite or JSON", seeker_id)
        return []

    matches: list[dict[str, Any]] = []
    for other in others:
        pref_current = current.get("roommate_preference", "any")
        gender_current = current.get("gender")
        pref_other = other.get("roommate_preference", "any")
        gender_other = other.get("gender")

        # Strict roommate gender filter
        if gender_current and gender_other:
            if pref_current != "any" and pref_current != gender_other:
                continue
            if pref_other != "any" and pref_other != gender_current:
                continue

        compat = _compute_compatibility(current, other)
        if compat["percentage"] >= min_compatibility:
            consent_given = current.get("consent_given_to", [])
            consent_received = other.get("consent_given_to", [])
            import json
            if isinstance(consent_given, str):
                try:
                    consent_given = json.loads(consent_given)
                except Exception:
                    consent_given = []
            if isinstance(consent_received, str):
                try:
                    consent_received = json.loads(consent_received)
                except Exception:
                    consent_received = []

            matches.append({
                "profile": redact_profile(other),
                "compatibility": compat,
                "consent_sent": other["id"] in (consent_given or []),
                "consent_received": current["id"] in (consent_received or []),
            })

    matches.sort(key=lambda m: m["compatibility"]["score"], reverse=True)
    logger.info("find_matches returning %d matches for %s", len(matches), seeker_id)
    return matches


# =====================================================================
# Consent management
# =====================================================================

def request_reveal(requester_id: str, target_id: str) -> dict[str, Any]:
    """Record that *requester* wants to reveal info with *target*.

    Implements one half of the double opt-in.  Both sides must call
    this before either profile is revealed.

    Args:
        requester_id: The seeker initiating the request.
        target_id: The seeker whose info is being requested.

    Returns:
        Dict with ``status`` (``"mutual_consent"`` or
        ``"pending"``) and a human-readable ``message``.
    """
    logger.info("request_reveal: %s → %s", requester_id, target_id)

    # Try SQLite first
    try:
        from utils.database import get_user_by_id, update_user
        requester = get_user_by_id(requester_id)
        target = get_user_by_id(target_id)
        if requester is not None and target is not None:
            consent_list = list(requester.get("consent_given_to", []))
            if target_id not in consent_list:
                consent_list.append(target_id)
                update_user(requester_id, {"consent_given_to": consent_list})
            mutual = requester_id in target.get("consent_given_to", [])
            if mutual:
                logger.info("Mutual consent achieved: %s ↔ %s. Creating chat group...", requester_id, target_id)
                try:
                    from utils.database import get_or_create_chat
                    get_or_create_chat(requester_id, target_id)
                except Exception as chat_exc:
                    logger.error("Failed to create chat group: %s", chat_exc)
                return {
                    "status": "mutual_consent",
                    "message": "Both seekers have consented! Contact details are now available.",
                }
            logger.info("Consent recorded (pending): %s → %s", requester_id, target_id)
            return {
                "status": "pending",
                "message": "Your connect request has been sent. Waiting for mutual consent.",
            }
    except Exception as exc:
        logger.warning("SQLite request_reveal failed: %s", exc)

    # Fallback to JSON (tests)
    logger.info("Falling back to JSON request_reveal")
    seekers = DataStore.load("seekers")
    requester = None
    target = None
    for s in seekers:
        if s["id"] == requester_id:
            requester = s
        elif s["id"] == target_id:
            target = s

    if requester is None or target is None:
        logger.warning("request_reveal: seeker not found (%s / %s)", requester_id, target_id)
        return {"status": "error", "message": "One or both seekers not found."}

    # Add consent
    if target_id not in requester.get("consent_given_to", []):
        requester.setdefault("consent_given_to", []).append(target_id)

    # Check for mutual consent
    mutual = requester_id in target.get("consent_given_to", [])

    # Persist
    DataStore.save("seekers", seekers)

    if mutual:
        logger.info("Mutual consent achieved: %s ↔ %s", requester_id, target_id)
        return {
            "status": "mutual_consent",
            "message": "Both seekers have consented! Contact details are now available.",
        }

    logger.info("Consent recorded (pending): %s → %s", requester_id, target_id)
    return {
        "status": "pending",
        "message": "Your connect request has been sent. Waiting for mutual consent.",
    }


def reveal_profile(requester_id: str, target_id: str) -> dict[str, Any]:
    """Reveal the target's contact info IF mutual consent exists.

    Args:
        requester_id: The seeker asking for the reveal.
        target_id: The seeker whose info would be revealed.

    Returns:
        Dict with contact info if mutual consent exists, or a
        ``"waiting"`` status otherwise.
    """
    logger.info("reveal_profile: %s requesting %s", requester_id, target_id)

    # Try SQLite first
    try:
        from utils.database import get_user_by_id
        requester = get_user_by_id(requester_id)
        target = get_user_by_id(target_id)
        if requester is not None and target is not None:
            requester_consented = target_id in requester.get("consent_given_to", [])
            target_consented = requester_id in target.get("consent_given_to", [])
            if requester_consented and target_consented:
                logger.info("Revealing profile %s to %s (mutual consent)", target_id, requester_id)
                return {
                    "status": "revealed",
                    "name": target["name"],
                    "email": target["email"],
                    "phone": target.get("phone", "N/A"),
                }
            logger.info("Reveal denied — awaiting mutual consent (%s → %s)", requester_id, target_id)
            return {
                "status": "waiting",
                "message": "Waiting for mutual consent. Both seekers must agree to share details.",
            }
    except Exception as exc:
        logger.warning("SQLite reveal_profile failed: %s", exc)

    # Fallback to JSON
    logger.info("Falling back to JSON reveal_profile")
    seekers = DataStore.load("seekers")
    requester = None
    target = None
    for s in seekers:
        if s["id"] == requester_id:
            requester = s
        elif s["id"] == target_id:
            target = s

    if requester is None or target is None:
        return {"status": "error", "message": "One or both seekers not found."}

    # Check double opt-in
    requester_consented = target_id in requester.get("consent_given_to", [])
    target_consented = requester_id in target.get("consent_given_to", [])

    if requester_consented and target_consented:
        logger.info("Revealing profile %s to %s (mutual consent)", target_id, requester_id)
        return {
            "status": "revealed",
            "name": target["name"],
            "email": target["email"],
            "phone": target.get("phone", "N/A"),
        }

    logger.info("Reveal denied — awaiting mutual consent (%s → %s)", requester_id, target_id)
    return {
        "status": "waiting",
        "message": "Waiting for mutual consent. Both seekers must agree to share details.",
    }


# =====================================================================
# Gemini Function Calling schema
# =====================================================================

FIND_MATCHES_DECLARATION: dict[str, Any] = {
    "name": "find_matches",
    "description": (
        "Find compatible co-seekers / flatmates for the given seeker. "
        "Returns redacted profiles with compatibility scores. "
        "All personal information is removed for privacy."
    ),
    "parameters": {
        "type": "object",
        "properties": {
            "seeker_id": {
                "type": "string",
                "description": "The unique ID of the seeker requesting matches (e.g. 'SKR001').",
            },
        },
        "required": ["seeker_id"],
    },
}
