"""
Match Agent — Privacy-preserving co-seeker matching for NestMatch.

Uses Gemini Function Calling to invoke :func:`find_matches` and
generate compatibility explanations.  The LLM **never** sees raw
PII — only redacted profiles.
"""

from __future__ import annotations

import time
from typing import Any

from google import genai
from google.genai import types

from prompts.system_prompts import MATCH_SYSTEM_PROMPT
from tools.match_tools import find_matches, FIND_MATCHES_DECLARATION
from utils.logger import get_logger

logger = get_logger("agents.match")


class MatchAgent:
    """Co-seeker match agent with built-in privacy guarantees.

    The agent registers ``find_matches`` as a Gemini tool.  Because
    ``find_matches`` internally calls ``redact_profile``, the LLM only
    ever receives anonymised data.

    Args:
        client: Initialised ``genai.Client`` instance.
        model: Gemini model name.
    """

    def __init__(self, client: genai.Client, model: str = "gemini-2.5-flash") -> None:
        self._client = client
        self._model = model
        self._tool = types.Tool(
            function_declarations=[
                types.FunctionDeclaration(**FIND_MATCHES_DECLARATION)
            ]
        )

    def match(
        self,
        seeker_id: str,
        user_message: str = "Find me compatible flatmates.",
        conversation_history: list[dict[str, str]] | None = None,
    ) -> dict[str, Any]:
        """Run the full matching pipeline.

        Args:
            seeker_id: ID of the seeker requesting matches.
            user_message: Natural-language request from the user.
            conversation_history: Optional prior conversation turns.

        Returns:
            Dict with keys:

            - ``response`` (str): AI-generated match summary.
            - ``matches`` (list): Redacted match results with scores.
            - ``elapsed`` (float): Wall-clock seconds.
        """
        start = time.perf_counter()
        logger.info("MatchAgent invoked for %s: %s", seeker_id, user_message[:80])

        # Build message history
        prompt = (
            f"The current user's seeker ID is {seeker_id}. "
            f"Their request: {user_message}"
        )

        contents: list[types.Content] = []
        if conversation_history:
            for turn in conversation_history:
                contents.append(
                    types.Content(
                        role=turn["role"],
                        parts=[types.Part.from_text(text=turn["text"])],
                    )
                )
        contents.append(
            types.Content(
                role="user",
                parts=[types.Part.from_text(text=prompt)],
            )
        )

        # Step 1: Ask Gemini to call find_matches
        try:
            response = self._client.models.generate_content(
                model=self._model,
                contents=contents,
                config=types.GenerateContentConfig(
                    system_instruction=MATCH_SYSTEM_PROMPT,
                    tools=[self._tool],
                    temperature=0.3,
                ),
            )
        except Exception as exc:
            logger.error("MatchAgent Gemini error (step 1): %s", exc, exc_info=True)
            logger.info("Falling back to local deterministic matching")
            try:
                matches = find_matches(seeker_id=seeker_id)
                ai_text = "Calculated compatible seekers matching your preferences (local backup system active)."
            except Exception as inner_exc:
                logger.error("Local matching fallback failed: %s", inner_exc, exc_info=True)
                matches = []
                ai_text = "Unable to process matches. Please verify profile preferences."
            
            elapsed = time.perf_counter() - start
            return {
                "response": ai_text,
                "matches": matches,
                "elapsed": elapsed,
            }

        # Step 2: Execute function call
        matches: list[dict[str, Any]] = []

        if response.candidates and response.candidates[0].content.parts:
            for part in response.candidates[0].content.parts:
                if part.function_call:
                    fc = part.function_call
                    args = dict(fc.args) if fc.args else {}
                    logger.info("Gemini called %s(%s)", fc.name, args)

                    # Override seeker_id to prevent manipulation
                    args["seeker_id"] = seeker_id
                    matches = find_matches(**args)

                    # Feed results back
                    contents.append(response.candidates[0].content)
                    contents.append(
                        types.Content(
                            role="user",
                            parts=[
                                types.Part.from_function_response(
                                    name=fc.name,
                                    response={"matches": matches},
                                )
                            ],
                        )
                    )

                    try:
                        follow_up = self._client.models.generate_content(
                            model=self._model,
                            contents=contents,
                            config=types.GenerateContentConfig(
                                system_instruction=MATCH_SYSTEM_PROMPT,
                                tools=[self._tool],
                                temperature=0.5,
                            ),
                        )
                        ai_text = follow_up.text or "Here are your potential flatmates."
                    except Exception as exc:
                        logger.error("MatchAgent Gemini error (step 2): %s", exc, exc_info=True)
                        ai_text = "I found matches but had trouble formatting them."

                    elapsed = time.perf_counter() - start
                    logger.info("MatchAgent complete: %d matches, %.2fs", len(matches), elapsed)
                    return {
                        "response": ai_text,
                        "matches": matches,
                        "elapsed": elapsed,
                    }

        # No function call
        ai_text = response.text or "Let me find some flatmate matches for you."
        elapsed = time.perf_counter() - start
        logger.info("MatchAgent (no tool call): %.2fs", elapsed)
        return {
            "response": ai_text,
            "matches": [],
            "elapsed": elapsed,
        }

    @staticmethod
    def _error_result(message: str, start: float) -> dict[str, Any]:
        """Build an error-result dict."""
        return {
            "response": message,
            "matches": [],
            "elapsed": time.perf_counter() - start,
        }
