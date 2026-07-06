"""
Structured logging configuration for NestMatch.

Provides a unified logger with console + rotating-file output,
JSON-like structured formatting, and per-module naming.
"""

import logging
import os
import sys
from pathlib import Path
from datetime import datetime, timezone


# ---------------------------------------------------------------------------
# Formatter
# ---------------------------------------------------------------------------

class StructuredFormatter(logging.Formatter):
    """Emit structured log lines suitable for grep / JSON ingestion."""

    def format(self, record: logging.LogRecord) -> str:
        """Format a log record into a structured string.

        Args:
            record: The log record to format.

        Returns:
            A formatted log string with timestamp, level, module, and message.
        """
        ts = datetime.fromtimestamp(record.created, tz=timezone.utc).strftime(
            "%Y-%m-%dT%H:%M:%S.%fZ"
        )
        return (
            f"[{ts}] [{record.levelname:<8}] "
            f"[{record.name}] {record.getMessage()}"
        )


# ---------------------------------------------------------------------------
# Factory
# ---------------------------------------------------------------------------

_CONFIGURED = False


def _configure_root() -> None:
    """One-time root-logger setup (console + file)."""
    global _CONFIGURED
    if _CONFIGURED:
        return

    level_name = os.getenv("LOG_LEVEL", "INFO").upper()
    level = getattr(logging, level_name, logging.INFO)

    root = logging.getLogger("nestmatch")
    root.setLevel(level)

    formatter = StructuredFormatter()

    # Console handler -------------------------------------------------------
    console = logging.StreamHandler(sys.stdout)
    console.setLevel(level)
    console.setFormatter(formatter)
    root.addHandler(console)

    # File handler ----------------------------------------------------------
    log_dir = Path(__file__).resolve().parent.parent / "logs"
    log_dir.mkdir(exist_ok=True)
    log_file = log_dir / f"nestmatch_{datetime.now().strftime('%Y%m%d')}.log"

    file_handler = logging.FileHandler(log_file, encoding="utf-8")
    file_handler.setLevel(level)
    file_handler.setFormatter(formatter)
    root.addHandler(file_handler)

    _CONFIGURED = True


def get_logger(name: str) -> logging.Logger:
    """Return a child logger under the ``nestmatch`` namespace.

    Args:
        name: Dot-separated module identifier, e.g. ``"agents.router"``.

    Returns:
        A configured :class:`logging.Logger` instance.
    """
    _configure_root()
    return logging.getLogger(f"nestmatch.{name}")
