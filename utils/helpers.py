"""
Shared helper functions for NestMatch.

Pure utility functions with no side effects — safe to call from
any layer (tools, agents, UI).
"""

from datetime import datetime
from typing import Optional


def parse_month(value: str) -> Optional[datetime]:
    """Parse a ``YYYY-MM`` or ``YYYY-MM-DD`` string into a datetime.

    Args:
        value: Date or month string, e.g. ``"2026-08"`` or ``"2026-08-15"``.

    Returns:
        A :class:`datetime` set to the first of the given month,
        or ``None`` if parsing fails.
    """
    for fmt in ("%Y-%m", "%Y-%m-%d"):
        try:
            dt = datetime.strptime(value, fmt)
            return dt.replace(day=1)
        except ValueError:
            continue
    return None


def month_distance(a: str, b: str) -> Optional[int]:
    """Return the absolute distance in months between two date strings.

    Args:
        a: First date/month string (``YYYY-MM`` or ``YYYY-MM-DD``).
        b: Second date/month string.

    Returns:
        Non-negative integer month distance, or ``None`` if either
        string cannot be parsed.
    """
    da = parse_month(a)
    db = parse_month(b)
    if da is None or db is None:
        return None
    return abs((da.year - db.year) * 12 + (da.month - db.month))


def format_currency(amount: int | float) -> str:
    """Format *amount* as an Indian-style currency string.

    Args:
        amount: Numeric value in INR.

    Returns:
        Formatted string, e.g. ``"₹25,000"``.
    """
    return f"₹{amount:,.0f}"


def budget_band(budget_min: int, budget_max: int) -> str:
    """Convert a min/max budget range into a human-friendly band.

    Args:
        budget_min: Lower bound of the seeker's budget.
        budget_max: Upper bound of the seeker's budget.

    Returns:
        A string like ``"₹15K – ₹25K"``.
    """
    def _k(v: int) -> str:
        if v >= 1000:
            return f"₹{v // 1000}K"
        return f"₹{v}"
    return f"{_k(budget_min)} – {_k(budget_max)}"


def normalize_locality(locality: str) -> str:
    """Normalize a locality name for comparison.

    Lowercases, strips whitespace, and removes common suffixes so that
    ``"Andheri West"`` matches ``"andheri west"`` etc.

    Args:
        locality: Raw locality string.

    Returns:
        Normalized string.
    """
    return locality.strip().lower()


def lifestyle_tag_label(tag: str) -> str:
    """Convert a snake_case lifestyle tag to a display label.

    Args:
        tag: Internal tag, e.g. ``"early_riser"``.

    Returns:
        Human-friendly label, e.g. ``"Early Riser"``.
    """
    return tag.replace("_", " ").title()
