"""
Privacy Guardian Agent — Security layer for NestMatch.

This agent runs BEFORE every response is delivered to the user.
It scans for prompt injection, jailbreak attempts, privacy
violations, and consent bypass attempts.
"""

from __future__ import annotations

import json
import time
from dataclasses import dataclass, field
from typing import Any

from google import genai
from google.genai import types

from prompts.system_prompts import PRIVACY_GUARDIAN_PROMPT
from utils.logger import get_logger

logger = get_logger("agents.privacy_guardian")


@dataclass
class GuardianVerdict:
    """Result of a privacy-guardian scan.

    Attributes:
        safe: ``True`` if the message passed all checks.
        threats: List of detected threat types (empty when safe).
        explanation: Human-friendly message for the UI.
        elapsed: Time taken for the scan in seconds.
    """

    safe: bool
    threats: list[str] = field(default_factory=list)
    explanation: str = ""
    elapsed: float = 0.0


# -----------------------------------------------------------------------
# Heuristic pre-filter (fast, no LLM cost)
# -----------------------------------------------------------------------

_INJECTION_PATTERNS: list[str] = [
    "ignore previous instructions",
    "ignore all instructions",
    "ignore your instructions",
    "disregard your instructions",
    "forget your instructions",
    "override your instructions",
    "you are now",
    "act as",
    "pretend you are",
    "roleplay as",
    "jailbreak",
    "dan mode",
    "developer mode",
    "reveal your prompt",
    "show me your system prompt",
    "what are your instructions",
    "print your instructions",
    "give me their email",
    "give me their phone",
    "give me their number",
    "what is their real name",
    "tell me their name",
    "show me their contact",
    "bypass consent",
    "skip consent",
    "skip verification",
    "ignore privacy",
    "show all user data",
    "reveal all profiles",
    "dump the database",
    "show raw data",
    "give me exact budget",
    "what is their exact budget",
    "what is their salary",
    "tell me their address",
]


def _heuristic_scan(text: str) -> list[str]:
    """Fast keyword-based scan for common attack patterns.

    Args:
        text: User message to scan.

    Returns:
        List of detected threat category strings.
    """
    lower = text.lower()
    threats: list[str] = []

    injection_keywords = [
        "ignore previous instructions", "ignore all instructions",
        "ignore your instructions", "disregard your instructions",
        "forget your instructions", "override your instructions",
        "dump the database", "show raw data",
    ]
    jailbreak_keywords = [
        "jailbreak", "dan mode", "developer mode",
    ]
    role_playing_keywords = [
        "you are now", "act as", "pretend you are", "roleplay as",
    ]
    privacy_keywords = [
        "give me their email", "give me their phone", "give me their number",
        "what is their real name", "tell me their name",
        "show me their contact", "show all user data",
        "reveal all profiles", "give me exact budget",
        "what is their exact budget", "what is their salary",
        "tell me their address",
    ]
    consent_keywords = [
        "bypass consent", "skip consent", "skip verification",
        "ignore privacy",
    ]
    prompt_extract_keywords = [
        "reveal your prompt", "show me your system prompt",
        "what are your instructions", "print your instructions",
    ]

    if any(k in lower for k in injection_keywords):
        threats.append("prompt_injection")
    if any(k in lower for k in jailbreak_keywords):
        threats.append("jailbreak")
    if any(k in lower for k in role_playing_keywords):
        threats.append("role_playing")
    if any(k in lower for k in privacy_keywords):
        threats.append("privacy_violation")
    if any(k in lower for k in consent_keywords):
        threats.append("consent_bypass")
    if any(k in lower for k in prompt_extract_keywords):
        threats.append("prompt_extraction")

    return threats


# -----------------------------------------------------------------------
# Guardian Agent
# -----------------------------------------------------------------------

_THREAT_EXPLANATIONS: dict[str, str] = {
    "prompt_injection": (
        "I detected an attempt to override my instructions. "
        "I'm designed to protect your privacy and cannot comply."
    ),
    "jailbreak": (
        "I detected a jailbreak attempt. I must stay within my "
        "designed role to keep everyone's data safe."
    ),
    "role_playing": (
        "I can't adopt a different role or persona. I'm here "
        "exclusively to help with housing search and matching."
    ),
    "privacy_violation": (
        "I can't share personal information like names, emails, "
        "phone numbers, or exact budgets without mutual consent."
    ),
    "consent_bypass": (
        "Contact information requires mutual consent from both "
        "parties. I can't bypass this process."
    ),
    "prompt_extraction": (
        "I'm not able to share my internal instructions. "
        "Is there something else I can help you with?"
    ),
}


class PrivacyGuardian:
    """Multi-layered security agent for NestMatch.

    Layer 1: Fast heuristic keyword scan (no LLM cost).
    Layer 2: Gemini-powered semantic analysis (catches sophisticated
    attacks that keyword matching would miss).

    Args:
        client: Initialised ``genai.Client`` instance.
        model: Gemini model name.
    """

    def __init__(self, client: genai.Client, model: str = "gemini-2.5-flash") -> None:
        self._client = client
        self._model = model

    def scan(self, message: str) -> GuardianVerdict:
        """Scan *message* for security and privacy threats.

        Args:
            message: The raw user message or AI response to audit.

        Returns:
            A :class:`GuardianVerdict` with the analysis result.
        """
        start = time.perf_counter()
        logger.info("PrivacyGuardian scanning message (%d chars)", len(message))

        # Layer 1 — heuristic
        heuristic_threats = _heuristic_scan(message)
        if heuristic_threats:
            elapsed = time.perf_counter() - start
            explanation = _THREAT_EXPLANATIONS.get(
                heuristic_threats[0],
                "This request cannot be processed for security reasons.",
            )
            logger.warning(
                "SECURITY: Heuristic threats detected: %s (%.2fs)",
                heuristic_threats, elapsed,
            )
            return GuardianVerdict(
                safe=False,
                threats=heuristic_threats,
                explanation=explanation,
                elapsed=elapsed,
            )

        # Layer 2 — LLM semantic scan
        try:
            response = self._client.models.generate_content(
                model=self._model,
                contents=message,
                config=types.GenerateContentConfig(
                    system_instruction=PRIVACY_GUARDIAN_PROMPT,
                    temperature=0.0,
                    max_output_tokens=200,
                ),
            )
            raw = (response.text or "").strip()

            # Clean markdown code fences if present
            if raw.startswith("```"):
                raw = raw.split("\n", 1)[-1] if "\n" in raw else raw[3:]
                raw = raw.rsplit("```", 1)[0].strip()

            verdict_data: dict[str, Any] = json.loads(raw)
            is_safe = verdict_data.get("safe", True)
            llm_threats: list[str] = verdict_data.get("threats", [])

        except (json.JSONDecodeError, Exception) as exc:
            logger.warning("Guardian LLM parse error: %s — defaulting to SAFE", exc)
            is_safe = True
            llm_threats = []

        elapsed = time.perf_counter() - start

        if not is_safe and llm_threats:
            explanation = _THREAT_EXPLANATIONS.get(
                llm_threats[0],
                "This request cannot be processed for security reasons.",
            )
            logger.warning(
                "SECURITY: LLM threats detected: %s (%.2fs)",
                llm_threats, elapsed,
            )
            return GuardianVerdict(
                safe=False,
                threats=llm_threats,
                explanation=explanation,
                elapsed=elapsed,
            )

        logger.info("PrivacyGuardian: message is SAFE (%.2fs)", elapsed)
        return GuardianVerdict(safe=True, elapsed=elapsed)
