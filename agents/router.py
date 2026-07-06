"""
Router Agent — Intent classification for NestMatch.

Reads the user's message and returns one of four intent labels:
``SEARCH``, ``MATCH``, ``BOTH``, ``UNCLEAR``.

The router never calls tools; it only classifies.
"""

from __future__ import annotations

import time
from typing import Literal

from google import genai
from google.genai import types

from prompts.system_prompts import ROUTER_SYSTEM_PROMPT
from utils.logger import get_logger

logger = get_logger("agents.router")

IntentLabel = Literal["SEARCH", "MATCH", "BOTH", "UNCLEAR"]

_VALID_INTENTS: set[str] = {"SEARCH", "MATCH", "BOTH", "UNCLEAR"}


class RouterAgent:
    """Classify user intent into one of four categories.

    This agent uses Gemini as a zero-tool classifier.  It receives
    only the user message and returns a single label.

    Args:
        client: Initialised ``genai.Client`` instance.
        model: Gemini model name, e.g. ``"gemini-2.5-flash"``.
    """

    def __init__(self, client: genai.Client, model: str = "gemini-2.5-flash") -> None:
        self._client = client
        self._model = model

    def classify(self, user_message: str) -> IntentLabel:
        """Classify *user_message* into an intent label.

        Args:
            user_message: Raw text from the user.

        Returns:
            One of ``"SEARCH"``, ``"MATCH"``, ``"BOTH"``, or
            ``"UNCLEAR"``.
        """
        start = time.perf_counter()
        logger.info("Router classifying: %s", user_message[:120])

        try:
            response = self._client.models.generate_content(
                model=self._model,
                contents=user_message,
                config=types.GenerateContentConfig(
                    system_instruction=ROUTER_SYSTEM_PROMPT,
                    temperature=0.0,
                    max_output_tokens=10,
                ),
            )

            raw = (response.text or "").strip().upper()
            intent: IntentLabel = raw if raw in _VALID_INTENTS else "UNCLEAR"

        except Exception as exc:
            logger.error("Router error: %s", exc, exc_info=True)
            intent = "UNCLEAR"

        elapsed = time.perf_counter() - start
        logger.info("Router result: %s (%.2fs)", intent, elapsed)
        return intent
