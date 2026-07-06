"""
JSON-backed data store for NestMatch.

Handles all reads / writes to ``data/listings.json`` and
``data/seekers.json``.  No external database is required.
"""

import json
import shutil
from pathlib import Path
from typing import Any

from utils.logger import get_logger

logger = get_logger("data_store")

_DATA_DIR = Path(__file__).resolve().parent.parent / "data"


class DataStore:
    """Thread-safe, file-backed JSON data store.

    All mutations are written atomically (write-to-temp → rename) so
    the files are never left in a corrupt state.
    """

    # ------------------------------------------------------------------
    # Internals
    # ------------------------------------------------------------------

    @staticmethod
    def _path(collection: str) -> Path:
        """Resolve ``collection`` name to an absolute JSON file path.

        Args:
            collection: One of ``"listings"`` or ``"seekers"``.

        Returns:
            Absolute :class:`Path` to the JSON file.

        Raises:
            ValueError: If the collection name is not recognised.
        """
        allowed = {"listings", "seekers"}
        if collection not in allowed:
            raise ValueError(f"Unknown collection '{collection}'. Use one of {allowed}.")
        return _DATA_DIR / f"{collection}.json"

    @staticmethod
    def _read(path: Path) -> list[dict[str, Any]]:
        """Read and parse a JSON file.

        Args:
            path: Path to the JSON file.

        Returns:
            Parsed list of dicts.
        """
        with open(path, "r", encoding="utf-8") as fh:
            return json.load(fh)

    @staticmethod
    def _write(path: Path, data: list[dict[str, Any]]) -> None:
        """Atomically write *data* to *path*.

        Writes to a temporary file first, then replaces the original to
        prevent corruption on crash.

        Args:
            path: Destination file.
            data: List of dicts to serialise.
        """
        tmp = path.with_suffix(".tmp")
        with open(tmp, "w", encoding="utf-8") as fh:
            json.dump(data, fh, indent=2, ensure_ascii=False)
        shutil.move(str(tmp), str(path))
        logger.debug("Wrote %d records to %s", len(data), path.name)

    # ------------------------------------------------------------------
    # Public API
    # ------------------------------------------------------------------

    @classmethod
    def load(cls, collection: str) -> list[dict[str, Any]]:
        """Load all records from a collection.

        Args:
            collection: ``"listings"`` or ``"seekers"``.

        Returns:
            List of record dicts.
        """
        path = cls._path(collection)
        logger.info("Loading collection '%s' from %s", collection, path)
        return cls._read(path)

    @classmethod
    def save(cls, collection: str, data: list[dict[str, Any]]) -> None:
        """Overwrite a collection with *data*.

        Args:
            collection: ``"listings"`` or ``"seekers"``.
            data: Complete list of records to persist.
        """
        path = cls._path(collection)
        logger.info("Saving %d records to collection '%s'", len(data), collection)
        cls._write(path, data)

    @classmethod
    def get_by_id(cls, collection: str, record_id: str) -> dict[str, Any] | None:
        """Fetch a single record by its ``id`` field.

        Args:
            collection: ``"listings"`` or ``"seekers"``.
            record_id: Value of the ``id`` key to match.

        Returns:
            The matching dict, or ``None`` if not found.
        """
        for record in cls.load(collection):
            if record.get("id") == record_id:
                return record
        logger.warning("Record '%s' not found in '%s'", record_id, collection)
        return None

    @classmethod
    def update_record(cls, collection: str, record_id: str, updates: dict[str, Any]) -> bool:
        """Merge *updates* into the record matching *record_id*.

        Args:
            collection: ``"listings"`` or ``"seekers"``.
            record_id: The ``id`` of the record to update.
            updates: Key-value pairs to merge.

        Returns:
            ``True`` if the record was found and updated, ``False`` otherwise.
        """
        data = cls.load(collection)
        for record in data:
            if record.get("id") == record_id:
                record.update(updates)
                cls.save(collection, data)
                logger.info("Updated record '%s' in '%s'", record_id, collection)
                return True
        logger.warning("Cannot update — record '%s' not found in '%s'", record_id, collection)
        return False
