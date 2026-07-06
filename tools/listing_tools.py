"""
Deterministic property-search tool for NestMatch.

This module contains ONLY pure business logic — no LLM calls.
It is designed to be invoked by the Search Agent via Gemini
Function Calling.
"""

from __future__ import annotations

from typing import Any, Optional

from utils.data_store import DataStore
from utils.helpers import normalize_locality, parse_month
from utils.logger import get_logger

logger = get_logger("tools.listing")


def search_listings(
    locality: Optional[str] = None,
    budget: Optional[int] = None,
    bhk: Optional[int] = None,
    move_in_date: Optional[str] = None,
) -> list[dict[str, Any]]:
    """Search rental listings with optional filters.

    All filtering is deterministic — no LLM involvement.
    Results are sorted by rent ascending (cheapest first) and
    capped at the top 5.

    Args:
        locality: Target area name, e.g. ``"Andheri West"``.
                  Matches as a case-insensitive substring.
        budget: Maximum monthly rent the user can afford.
        bhk: Desired number of bedrooms (1, 2, 3 …).
        move_in_date: Earliest acceptable move-in date
                      (``YYYY-MM`` or ``YYYY-MM-DD``).

    Returns:
        A list of matching listing dicts, sorted by rent ascending,
        limited to 5 results.  Each dict is a copy of the original
        record (never a reference).
    """
    logger.info(
        "search_listings called — locality=%s, budget=%s, bhk=%s, move_in=%s",
        locality, budget, bhk, move_in_date,
    )

    listings: list[dict[str, Any]] = DataStore.load("listings")
    results: list[dict[str, Any]] = []

    target_month = parse_month(move_in_date) if move_in_date else None

    for listing in listings:
        # --- Locality filter -------------------------------------------
        if locality:
            listing_loc = normalize_locality(listing.get("locality", ""))
            query_loc = normalize_locality(locality)
            if query_loc not in listing_loc:
                continue

        # --- Budget filter ---------------------------------------------
        if budget is not None:
            if listing.get("rent", float("inf")) > budget:
                continue

        # --- BHK filter ------------------------------------------------
        if bhk is not None:
            if listing.get("bhk") != bhk:
                continue

        # --- Move-in date filter ---------------------------------------
        if target_month is not None:
            listing_available = parse_month(listing.get("available_from", ""))
            if listing_available is not None and listing_available > target_month:
                continue

        results.append(dict(listing))  # shallow copy

    # Sort cheapest first
    results.sort(key=lambda r: r.get("rent", 0))

    top = results[:5]
    logger.info("search_listings returning %d of %d matches", len(top), len(results))
    return top


# -----------------------------------------------------------------------
# Gemini Function Calling schema
# -----------------------------------------------------------------------
# This dict is importable by the Search Agent to register the tool
# with the Gemini SDK.

SEARCH_LISTINGS_DECLARATION: dict[str, Any] = {
    "name": "search_listings",
    "description": (
        "Search for rental property listings. Filters by locality, "
        "maximum budget (rent), BHK type, and desired move-in date. "
        "Returns up to 5 results sorted by rent ascending."
    ),
    "parameters": {
        "type": "object",
        "properties": {
            "locality": {
                "type": "string",
                "description": "Target locality or area name, e.g. 'Andheri West'.",
            },
            "budget": {
                "type": "integer",
                "description": "Maximum monthly rent in INR the user can afford.",
            },
            "bhk": {
                "type": "integer",
                "description": "Number of bedrooms desired (e.g. 1, 2, 3).",
            },
            "move_in_date": {
                "type": "string",
                "description": (
                    "Desired move-in date or month in YYYY-MM or "
                    "YYYY-MM-DD format."
                ),
            },
        },
        "required": [],
    },
}
