"""
NestMatch — FastAPI Backend Server.

Exposes the multi-agent pipeline (Router, Search, Match, Privacy Guardian)
and dashboard services (saved properties, saved searches, notifications, consent)
as REST endpoints. Contains ONLY API routing logic.
"""

from __future__ import annotations

import os
import uuid
import json
from collections import defaultdict
from datetime import datetime, timedelta, timezone
from typing import Any, Optional

from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException, Depends, Header, BackgroundTasks
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field
from google import genai
from google.genai import types
from jose import jwt, JWTError

from agents.router import RouterAgent
from agents.search_agent import SearchAgent
from agents.match_agent import MatchAgent
from agents.privacy_guardian import PrivacyGuardian
from tools.match_tools import (
    find_matches as _find_matches_json,
    request_reveal as _request_reveal_json,
    reveal_profile as _reveal_profile_json,
    redact_profile,
)
from utils.database import (
    init_db,
    seed_from_json,
    seed_listings_from_json,
    create_user,
    verify_user,
    get_user_by_id,
    get_all_users,
    update_user,
    get_local_listings,
    _get_conn,
)
from utils.email_service import send_welcome_email
from utils.logger import get_logger

# ---------------------------------------------------------------------------
# Bootstrap
# ---------------------------------------------------------------------------

load_dotenv()
logger = get_logger("server")

GEMINI_API_KEY = os.getenv("GEMINI_API_KEY", "")
GEMINI_MODEL = os.getenv("GEMINI_MODEL", "gemini-2.5-flash")
JWT_SECRET = os.getenv("JWT_SECRET", "nestmatch-hackathon-secret-2026")
JWT_ALGORITHM = "HS256"
JWT_EXPIRE_HOURS = 72

# Initialise database on startup
init_db()
seed_from_json()
seed_listings_from_json()

# ---------------------------------------------------------------------------
# Gemini client & agents (singleton)
# ---------------------------------------------------------------------------

_client: genai.Client | None = None
_agents: dict[str, Any] = {}


def _get_client() -> genai.Client:
    """Return (and lazily create) the Gemini client."""
    global _client
    if _client is None:
        if not GEMINI_API_KEY:
            raise HTTPException(503, "Gemini API key not configured.")
        _client = genai.Client(api_key=GEMINI_API_KEY)
        logger.info("Gemini client initialised (model=%s)", GEMINI_MODEL)
    return _client


def _get_agents() -> dict[str, Any]:
    """Return (and lazily create) all four agents."""
    global _agents
    if not _agents:
        client = _get_client()
        _agents = {
            "router": RouterAgent(client, GEMINI_MODEL),
            "search": SearchAgent(client, GEMINI_MODEL),
            "match": MatchAgent(client, GEMINI_MODEL),
            "guardian": PrivacyGuardian(client, GEMINI_MODEL),
        }
        logger.info("All agents initialised.")
    return _agents


# ---------------------------------------------------------------------------
# In-memory session store (conversation history per session)
# ---------------------------------------------------------------------------

_sessions: dict[str, list[dict[str, str]]] = defaultdict(list)

# ---------------------------------------------------------------------------
# JWT helpers
# ---------------------------------------------------------------------------

def _create_token(user_id: str, email: str) -> str:
    """Create a JWT access token."""
    payload = {
        "sub": user_id,
        "email": email,
        "exp": datetime.now(timezone.utc) + timedelta(hours=JWT_EXPIRE_HOURS),
    }
    return jwt.encode(payload, JWT_SECRET, algorithm=JWT_ALGORITHM)


def _decode_token(token: str) -> dict[str, str]:
    """Decode and validate a JWT token."""
    try:
        payload = jwt.decode(token, JWT_SECRET, algorithms=[JWT_ALGORITHM])
        return {"user_id": payload["sub"], "email": payload["email"]}
    except JWTError:
        raise HTTPException(401, "Invalid or expired token.")


async def get_current_user(authorization: Optional[str] = Header(None)) -> dict[str, Any]:
    """FastAPI dependency: extract current user from Authorization header."""
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(401, "Missing or invalid Authorization header.")
    token = authorization.split(" ", 1)[1]
    token_data = _decode_token(token)
    user = get_user_by_id(token_data["user_id"])
    if not user:
        raise HTTPException(401, "User not found.")
    return user


# ---------------------------------------------------------------------------
# Match/Consent helpers (SQLite-backed)
# ---------------------------------------------------------------------------

def _find_matches_db(seeker_id: str) -> list[dict[str, Any]]:
    """find_matches using SQLite data instead of JSON."""
    from tools.match_tools import _compute_compatibility
    users = get_all_users()
    current = None
    others = []
    for u in users:
        if u["id"] == seeker_id:
            current = u
        else:
            others.append(u)
    if current is None:
        return []
    matches = []
    for other in others:
        compat = _compute_compatibility(current, other)
        matches.append({"profile": redact_profile(other), "compatibility": compat})
    matches.sort(key=lambda m: m["compatibility"]["score"], reverse=True)
    return matches


def _request_reveal_db(requester_id: str, target_id: str) -> dict[str, Any]:
    """request_reveal using SQLite."""
    requester = get_user_by_id(requester_id)
    target = get_user_by_id(target_id)
    if not requester or not target:
        return {"status": "error", "message": "One or both seekers not found."}

    consent_list = list(requester.get("consent_given_to", []))
    if target_id not in consent_list:
        consent_list.append(target_id)
        update_user(requester_id, {"consent_given_to": consent_list})

    # Check mutual
    mutual = requester_id in target.get("consent_given_to", [])
    if mutual:
        try:
            from utils.database import get_or_create_chat
            get_or_create_chat(requester_id, target_id)
        except Exception as chat_exc:
            logger.error("Failed to create chat group: %s", chat_exc)
        return {"status": "mutual_consent", "message": "Both seekers have consented! Contact details are now available."}
    return {"status": "pending", "message": "Your connect request has been sent. Waiting for mutual consent."}


def _reveal_profile_db(requester_id: str, target_id: str) -> dict[str, Any]:
    """reveal_profile using SQLite."""
    requester = get_user_by_id(requester_id)
    target = get_user_by_id(target_id)
    if not requester or not target:
        return {"status": "error", "message": "One or both seekers not found."}

    req_consented = target_id in requester.get("consent_given_to", [])
    tgt_consented = requester_id in target.get("consent_given_to", [])

    if req_consented and tgt_consented:
        return {
            "status": "revealed",
            "name": target["name"],
            "email": target["email"],
            "phone": target.get("phone", "N/A"),
        }
    return {"status": "waiting", "message": "Waiting for mutual consent."}


# ---------------------------------------------------------------------------
# FastAPI app
# ---------------------------------------------------------------------------

app = FastAPI(
    title="NestMatch API",
    description="Privacy-First AI Flat Search & Co-Seeker Matching API",
    version="2.1.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:5174",
        "http://127.0.0.1:5174",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# ---------------------------------------------------------------------------
# Request / Response models
# ---------------------------------------------------------------------------

class RegisterRequest(BaseModel):
    """Body for user registration."""
    name: str = Field(..., min_length=1)
    email: str = Field(..., min_length=3)
    phone: str = Field(default="")
    gender: str = Field(default="other")
    age: int = Field(default=0)
    bio: str = Field(default="")
    budget_min: int = Field(default=0)
    budget_max: int = Field(default=0)
    preferred_localities: list[str] = Field(default_factory=list)
    bhk: int = Field(default=2)
    move_in_month: str = Field(default="")
    lifestyle_tags: list[str] = Field(default_factory=list)
    roommate_preference: str = Field(default="any")


class UpdateProfileRequest(BaseModel):
    """Body for updating user profile."""
    name: Optional[str] = None
    phone: Optional[str] = None
    gender: Optional[str] = None
    age: Optional[int] = None
    bio: Optional[str] = None
    lifestyle_tags: Optional[list[str]] = None
    budget_min: Optional[int] = None
    budget_max: Optional[int] = None
    preferred_localities: Optional[list[str]] = None
    bhk: Optional[int] = None
    move_in_month: Optional[str] = None
    roommate_preference: Optional[str] = None


class LoginRequest(BaseModel):
    """Body for login."""
    email: str
    password: str


class SearchRequest(BaseModel):
    """Body for the search endpoint."""
    query: str = Field(..., min_length=1, description="Natural-language search query")
    session_id: str = Field(default_factory=lambda: str(uuid.uuid4()))


class LocalSearchRequest(BaseModel):
    """Body for local listings search request."""
    query: Optional[str] = None
    max_budget: Optional[int] = None
    bhk: Optional[int] = None
    furnishing: Optional[str] = None


class ContactOwnerRequest(BaseModel):
    """Body for contacting owner inquiry."""
    message: str = Field(..., min_length=1)


class CreateListingRequest(BaseModel):
    """Body for creating a new property listing."""
    title: str = Field(..., min_length=3)
    locality: str = Field(..., min_length=3)
    city: str = Field(default="Mumbai")
    rent: int = Field(..., gt=0)
    deposit: int = Field(..., gt=0)
    bhk: int = Field(..., ge=1, le=5)
    furnishing: str = Field(...)
    available_from: str = Field(..., min_length=7)
    amenities: list[str] = Field(default=[])
    rules: list[str] = Field(default=[])
    requirements: str = Field(default="")
    description: str = Field(..., min_length=10)
    image_url: Optional[str] = None


class SearchResponse(BaseModel):
    """Response from the search endpoint."""
    response: str
    listings: list[dict[str, Any]]
    tool_args: dict[str, Any]
    intent: str
    elapsed: float
    session_id: str


class MatchRequest(BaseModel):
    """Body for the match endpoint."""
    seeker_id: str = Field(..., description="ID of the requesting seeker")
    message: str = Field(default="Find me compatible flatmates.")
    session_id: str = Field(default_factory=lambda: str(uuid.uuid4()))


class MatchResponse(BaseModel):
    """Response from the match endpoint."""
    response: str
    matches: list[dict[str, Any]]
    elapsed: float
    session_id: str


class ConsentRequest(BaseModel):
    """Body for consent / reveal endpoints."""
    requester_id: str
    target_id: str


class SavePropertyRequest(BaseModel):
    """Request to save a property to dashboard."""
    property_data: dict[str, Any]


class SaveSearchRequest(BaseModel):
    """Request to save a search query."""
    query: str


class ChatMessageRequest(BaseModel):
    """Body for chat assistant message."""
    message: str
    session_id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    current_seeker_id: Optional[str] = None


# ---------------------------------------------------------------------------
# Auth Endpoints
# ---------------------------------------------------------------------------

@app.post("/api/auth/register")
def register(req: RegisterRequest) -> dict[str, Any]:
    """Register a new user and return credentials."""
    try:
        result = create_user(
            name=req.name,
            email=req.email,
            phone=req.phone,
            gender=req.gender,
            age=req.age,
            bio=req.bio,
            budget_min=req.budget_min,
            budget_max=req.budget_max,
            preferred_localities=req.preferred_localities,
            bhk=req.bhk,
            move_in_month=req.move_in_month,
            lifestyle_tags=req.lifestyle_tags,
            roommate_preference=req.roommate_preference,
        )
    except ValueError as exc:
        raise HTTPException(409, str(exc))

    # Send/display credentials
    email_result = send_welcome_email(
        email=req.email,
        user_id=result["id"],
        password=result["password"],
        name=req.name,
    )

    # Create JWT
    token = _create_token(result["id"], req.email)

    return {
        "token": token,
        "user_id": result["id"],
        "password": result["password"],
        "name": req.name,
        "email": req.email,
        "email_status": email_result,
    }


@app.post("/api/auth/login")
def login(req: LoginRequest) -> dict[str, Any]:
    """Login with email + password."""
    user = verify_user(req.email, req.password)
    if not user:
        raise HTTPException(401, "Invalid email or password.")

    token = _create_token(user["id"], user["email"])
    return {
        "token": token,
        "user_id": user["id"],
        "name": user["name"],
        "email": user["email"],
    }


@app.get("/api/auth/profile")
def get_profile(user: dict = Depends(get_current_user)) -> dict[str, Any]:
    """Get the logged-in user's full profile."""
    safe = {k: v for k, v in user.items() if k != "password_hash"}
    return safe


@app.put("/api/auth/profile")
def update_profile(req: UpdateProfileRequest, user: dict = Depends(get_current_user)) -> dict[str, Any]:
    """Update the logged-in user's profile details."""
    updates = {k: v for k, v in req.dict(exclude_unset=True).items() if v is not None}
    if updates:
        success = update_user(user["id"], updates)
        if not success:
            raise HTTPException(500, "Failed to update profile.")
    
    updated = get_user_by_id(user["id"])
    return {k: v for k, v in updated.items() if k != "password_hash"}


class SendMessageRequest(BaseModel):
    """Request body for sending a message."""
    text: str


@app.get("/api/incoming-requests")
def get_incoming_requests(user: dict = Depends(get_current_user)) -> list[dict[str, Any]]:
    """Get connection requests that have been sent to this user but not yet accepted."""
    from utils.database import get_all_users, get_user_by_id
    from tools.match_tools import redact_profile
    current_id = user["id"]
    
    all_users = get_all_users()
    current_user = get_user_by_id(current_id)
    if not current_user:
        return []
        
    consented_by_current = set(current_user.get("consent_given_to", []))
    
    requests = []
    for u in all_users:
        if current_id in u.get("consent_given_to", []) and u["id"] not in consented_by_current:
            requests.append(redact_profile(u))
    return requests


@app.get("/api/chats")
def list_chats(user: dict = Depends(get_current_user)) -> list[dict[str, Any]]:
    """List all chat groups for the current user."""
    from utils.database import get_chats_for_user
    return get_chats_for_user(user["id"])


@app.get("/api/chats/{chat_id}/messages")
def list_messages(chat_id: str, user: dict = Depends(get_current_user)) -> list[dict[str, Any]]:
    """Get message history for a specific chat group."""
    from utils.database import get_messages
    parts = chat_id.replace("chat_", "").split("_")
    if user["id"] not in parts:
        raise HTTPException(status_code=403, detail="Access denied.")
    return get_messages(chat_id)


@app.post("/api/chats/{chat_id}/messages")
def send_chat_message(
    chat_id: str,
    req: SendMessageRequest,
    user: dict = Depends(get_current_user)
) -> dict[str, Any]:
    """Send a message to a chat group."""
    from utils.database import create_message
    parts = chat_id.replace("chat_", "").split("_")
    if user["id"] not in parts:
        raise HTTPException(status_code=403, detail="Access denied.")
    return create_message(chat_id, user["id"], req.text)


class UpdateMessageRequest(BaseModel):
    text: str


@app.put("/api/messages/{message_id}")
def update_message(
    message_id: int,
    req: UpdateMessageRequest,
    user: dict = Depends(get_current_user)
) -> dict[str, Any]:
    """Update message text (for sharing flat feedback likes/dislikes)."""
    conn = _get_conn()
    msg = conn.execute("SELECT chat_id FROM messages WHERE id = ?", (message_id,)).fetchone()
    if not msg:
        conn.close()
        raise HTTPException(status_code=404, detail="Message not found.")
        
    parts = msg["chat_id"].replace("chat_", "").split("_")
    if user["id"] not in parts:
        conn.close()
        raise HTTPException(status_code=403, detail="Access denied.")
        
    conn.execute("UPDATE messages SET text = ? WHERE id = ?", (req.text, message_id))
    conn.commit()
    conn.close()
    return {"status": "success", "message": "Message updated successfully."}


@app.delete("/api/chats/{chat_id}")
def delete_chat(chat_id: str, user: dict = Depends(get_current_user)) -> dict[str, Any]:
    """Delete a chat group and reset consent for both participants."""
    parts = chat_id.replace("chat_", "").split("_")
    if user["id"] not in parts:
        raise HTTPException(status_code=403, detail="Access denied.")
    u1, u2 = parts[0], parts[1]
    from utils.database import delete_chat_db
    success = delete_chat_db(chat_id, u1, u2)
    if not success:
        raise HTTPException(status_code=500, detail="Failed to delete chat.")
    return {"status": "success", "message": "Chat deleted and consent reset."}


# ---------------------------------------------------------------------------
# Existing Endpoints (updated for SQLite)
# ---------------------------------------------------------------------------

@app.get("/api/health")
def health_check() -> dict[str, str]:
    """Health-check endpoint."""
    status = "ok" if GEMINI_API_KEY else "no_api_key"
    return {"status": status, "model": GEMINI_MODEL}


@app.get("/api/seekers")
def list_seekers() -> list[dict[str, Any]]:
    """Return all seekers with ID and name."""
    users = get_all_users()
    return [{"id": u["id"], "name": u["name"]} for u in users]


@app.get("/api/seekers/{seeker_id}/profile")
def get_redacted_profile(seeker_id: str) -> dict[str, Any]:
    """Return the redacted (privacy-safe) profile for a seeker."""
    user = get_user_by_id(seeker_id)
    if not user:
        raise HTTPException(404, f"Seeker '{seeker_id}' not found.")
    return redact_profile(user)


@app.get("/api/seekers/{seeker_id}/dashboard")
def get_dashboard_data(seeker_id: str) -> dict[str, Any]:
    """Get saved searches, saved homes, recent matches, and notifications."""
    user = get_user_by_id(seeker_id)
    if not user:
        raise HTTPException(404, f"Seeker '{seeker_id}' not found.")

    notifications = []
    consent_received = user.get("consent_received_from", [])
    consent_given = user.get("consent_given_to", [])

    for sender_id in consent_received:
        if sender_id not in consent_given:
            notifications.append({
                "id": str(uuid.uuid4()),
                "type": "connect_request",
                "message": f"Seeker {sender_id} wants to connect with you.",
                "sender_id": sender_id,
            })

    return {
        "saved_properties": user.get("saved_properties", []),
        "saved_searches": user.get("saved_searches", []),
        "notifications": notifications,
        "privacy_status": {
            "profile_redacted": True,
            "consent_required": True,
            "total_consent_given": len(consent_given),
        },
    }


@app.post("/api/seekers/{seeker_id}/save-property")
def save_property(seeker_id: str, req: SavePropertyRequest) -> dict[str, Any]:
    """Save a property listing to user's saved list."""
    user = get_user_by_id(seeker_id)
    if not user:
        raise HTTPException(404, f"Seeker '{seeker_id}' not found.")

    saved = list(user.get("saved_properties", []))
    prop = req.property_data
    if not any(item.get("id") == prop.get("id") for item in saved):
        saved.append(prop)
        update_user(seeker_id, {"saved_properties": saved})
        return {"status": "success", "message": "Property saved to dashboard."}
    return {"status": "already_saved", "message": "Property already saved."}


@app.post("/api/seekers/{seeker_id}/unsave-property/{property_id}")
def unsave_property(seeker_id: str, property_id: str) -> dict[str, Any]:
    """Remove a property from user's saved list."""
    user = get_user_by_id(seeker_id)
    if not user:
        raise HTTPException(404, f"Seeker '{seeker_id}' not found.")

    saved = [item for item in user.get("saved_properties", []) if item.get("id") != property_id]
    update_user(seeker_id, {"saved_properties": saved})
    return {"status": "success", "message": "Property removed from dashboard."}


@app.post("/api/seekers/{seeker_id}/save-search")
def save_search_query(seeker_id: str, req: SaveSearchRequest) -> dict[str, Any]:
    """Save search query to user's dashboard."""
    user = get_user_by_id(seeker_id)
    if not user:
        raise HTTPException(404, f"Seeker '{seeker_id}' not found.")

    searches = list(user.get("saved_searches", []))
    if req.query not in searches:
        searches.append(req.query)
        update_user(seeker_id, {"saved_searches": searches})
        return {"status": "success", "message": "Search saved."}
    return {"status": "already_saved", "message": "Search already saved."}


@app.post("/api/search", response_model=SearchResponse)
def search_properties(req: SearchRequest) -> SearchResponse:
    """Run the live search pipeline: Guardian → Router → Search Agent."""
    agents = _get_agents()

    # Step 1: Privacy scan
    verdict = agents["guardian"].scan(req.query)
    if not verdict.safe:
        logger.warning("Search blocked: threats=%s", verdict.threats)
        raise HTTPException(
            status_code=422,
            detail={
                "blocked": True,
                "threats": verdict.threats,
                "explanation": verdict.explanation,
            },
        )

    # Step 2: Router
    intent = agents["router"].classify(req.query)
    logger.info("Router intent: %s", intent)

    # Step 3: Search
    history = _sessions[req.session_id]
    result = agents["search"].search(req.query, conversation_history=history)

    # Update session history
    history.append({"role": "user", "text": req.query})
    history.append({"role": "model", "text": result.get("response", "")})

    return SearchResponse(
        response=result.get("response", ""),
        listings=result.get("listings", []),
        tool_args=result.get("tool_args", {}),
        intent=intent,
        elapsed=result.get("elapsed", 0.0),
        session_id=req.session_id,
    )


@app.post("/api/match", response_model=MatchResponse)
def match_seekers(req: MatchRequest) -> MatchResponse:
    """Run the match pipeline: Guardian → Match Agent."""
    agents = _get_agents()

    # Privacy scan
    verdict = agents["guardian"].scan(req.message)
    if not verdict.safe:
        logger.warning("Match blocked: threats=%s", verdict.threats)
        raise HTTPException(
            status_code=422,
            detail={
                "blocked": True,
                "threats": verdict.threats,
                "explanation": verdict.explanation,
            },
        )

    # Match
    history = _sessions[req.session_id]
    result = agents["match"].match(
        seeker_id=req.seeker_id,
        user_message=req.message,
        conversation_history=history,
    )

    return MatchResponse(
        response=result.get("response", ""),
        matches=result.get("matches", []),
        elapsed=result.get("elapsed", 0.0),
        session_id=req.session_id,
    )


@app.post("/api/consent")
def consent(req: ConsentRequest) -> dict[str, Any]:
    """Record a connect / consent request (double opt-in)."""
    return _request_reveal_db(req.requester_id, req.target_id)


@app.post("/api/reveal")
def reveal(req: ConsentRequest) -> dict[str, Any]:
    """Reveal contact info if mutual consent exists."""
    return _reveal_profile_db(req.requester_id, req.target_id)


@app.post("/api/chat")
def chat_assistant(req: ChatMessageRequest) -> dict[str, Any]:
    """Floating AI assistant endpoint."""
    agents = _get_agents()

    # Step 1: Security Scan
    verdict = agents["guardian"].scan(req.message)
    if not verdict.safe:
        return {
            "response": verdict.explanation,
            "blocked": True,
            "threats": verdict.threats,
        }

    # Step 2: Route request
    intent = agents["router"].classify(req.message)

    # Step 3: Run pipeline or talk directly
    history = _sessions[req.session_id]

    if intent in ("SEARCH", "BOTH"):
        logger.info("Floating AI assistant routing to property search.")
        search_result = agents["search"].search(req.message, conversation_history=history)
        history.append({"role": "user", "text": req.message})
        history.append({"role": "model", "text": search_result.get("response", "")})
        return {
            "response": search_result.get("response", ""),
            "listings": search_result.get("listings", []),
            "intent": "SEARCH",
            "elapsed": search_result.get("elapsed", 0.0),
        }
    elif intent == "MATCH" and req.current_seeker_id:
        logger.info("Floating AI assistant routing to roommate matching.")
        result = agents["match"].match(
            seeker_id=req.current_seeker_id,
            user_message=req.message,
            conversation_history=history,
        )
        history.append({"role": "user", "text": req.message})
        history.append({"role": "model", "text": result.get("response", "")})
        return {
            "response": result.get("response", ""),
            "matches": result.get("matches", []),
            "intent": "MATCH",
            "elapsed": result.get("elapsed", 0.0),
        }
    else:
        chat_prompt = (
            "You are NestMatch's friendly AI concierge assistant. Answer the user's question. "
            "Help them understand how to search for properties, how co-seeker matching works, "
            "or guide them to update their parameters. Do not discuss unrelated topics.\n"
            f"User: {req.message}"
        )
        try:
            client = _get_client()
            resp = client.models.generate_content(
                model=GEMINI_MODEL,
                contents=chat_prompt,
                config=types.GenerateContentConfig(temperature=0.7),
            )
            resp_text = resp.text or "I'm here to help you find flats and co-seekers."
        except Exception as exc:
            logger.error("Chat assistant error: %s", exc)
            resp_text = "I ran into a slight issue. How else can I assist?"

        history.append({"role": "user", "text": req.message})
        history.append({"role": "model", "text": resp_text})
        return {
            "response": resp_text,
            "intent": "CONVERSATION",
            "elapsed": 0.0,
        }


@app.get("/api/listings")
def get_listings(
    q: Optional[str] = None,
    max_budget: Optional[int] = None,
    bhk: Optional[int] = None,
    furnishing: Optional[str] = None,
) -> list[dict[str, Any]]:
    """Get all local listings from the SQLite database."""
    return get_local_listings(query=q, max_budget=max_budget, bhk=bhk, furnishing=furnishing)


@app.post("/api/listings/search")
def search_local_listings(req: LocalSearchRequest) -> list[dict[str, Any]]:
    """Search and filter local listings from the SQLite database."""
    return get_local_listings(
        query=req.query,
        max_budget=req.max_budget,
        bhk=req.bhk,
        furnishing=req.furnishing,
    )



@app.post("/api/listings/{listing_id}/contact")
def contact_owner(
    listing_id: str,
    req: ContactOwnerRequest,
    background_tasks: BackgroundTasks,
    user: dict = Depends(get_current_user)
) -> dict[str, Any]:
    """Contact the owner of a listing and initiate chat creation in pending state."""
    conn = _get_conn()
    listing_row = conn.execute(
        "SELECT * FROM listings WHERE id = ?", (listing_id,)
    ).fetchone()
    if not listing_row:
        conn.close()
        raise HTTPException(404, "Listing not found.")
    
    listing = dict(listing_row)
    owner_id = listing.get("owner_id")
    owner_name = listing.get("owner_name")
    conn.close()
    
    if not owner_id:
        raise HTTPException(400, "Listing has no registered owner.")
        
    seeker_id = user["id"]
    if seeker_id == owner_id:
        raise HTTPException(400, "You cannot contact yourself as the owner.")

    # Establish seeker's consent to the owner
    from utils.database import get_user_by_id, update_user
    seeker_user = get_user_by_id(seeker_id)
    owner_user = get_user_by_id(owner_id)
    
    if not owner_user:
        raise HTTPException(404, f"Owner user {owner_id} not found in user database.")
    
    # Seeker consent list
    seeker_consent = seeker_user.get("consent_given_to") or []
    if isinstance(seeker_consent, str):
        seeker_consent = json.loads(seeker_consent)
    seeker_consent = list(seeker_consent)
    
    if owner_id not in seeker_consent:
        seeker_consent.append(owner_id)
        update_user(seeker_id, {"consent_given_to": seeker_consent})
        
    # Owner received list
    owner_received = owner_user.get("consent_received_from") or []
    if isinstance(owner_received, str):
        owner_received = json.loads(owner_received)
    owner_received = list(owner_received)
    
    if seeker_id not in owner_received:
        owner_received.append(seeker_id)
        update_user(owner_id, {"consent_received_from": owner_received})

    # Create or get chat room immediately to store the message
    from utils.database import get_or_create_chat, create_message
    chat_room = get_or_create_chat(seeker_id, owner_id)
    chat_id = chat_room["id"]

    # Insert seeker's message
    create_message(chat_id, seeker_id, req.message)

    # Insert automated acknowledgment from the owner immediately
    auto_reply = f"Hello! Thanks for the inquiry regarding my flat '{listing['title']}'. I'll get back to you soon!"
    create_message(chat_id, owner_id, auto_reply)

    # Returns chat room object in pending state (email/phone redacted)
    return {
        "id": chat_id,
        "accepted": False,
        "other_user": {
            "id": owner_id,
            "name": owner_name,
            "email": "Awaiting owner response...",
            "phone": "Awaiting owner response..."
        }
    }


@app.get("/api/chats/{chat_id}")
def get_chat_details(chat_id: str, user: dict = Depends(get_current_user)) -> dict[str, Any]:
    """Get metadata for a specific chat group, checking mutual consent and redacting details if pending."""
    parts = chat_id.replace("chat_", "").split("_")
    if user["id"] not in parts:
        raise HTTPException(status_code=403, detail="Access denied.")
        
    other_id = parts[0] if parts[1] == user["id"] else parts[1]
    
    conn = _get_conn()
    
    # Check consent status
    user_row = conn.execute("SELECT consent_given_to FROM users WHERE id = ?", (user["id"],)).fetchone()
    other_row = conn.execute("SELECT name, email, phone, consent_given_to FROM users WHERE id = ?", (other_id,)).fetchone()
    conn.close()
    
    if not other_row:
        raise HTTPException(status_code=404, detail="Other participant not found.")
        
    user_consent = set(json.loads(user_row["consent_given_to"] or "[]")) if user_row else set()
    other_consent = set(json.loads(other_row["consent_given_to"] or "[]"))
    
    is_mutual = (other_id in user_consent) and (user["id"] in other_consent)
    
    # Redact email and phone if not mutual
    other_user = {
        "id": other_id,
        "name": other_row["name"],
        "email": other_row["email"] if is_mutual else "Awaiting owner response...",
        "phone": other_row["phone"] if is_mutual else "Awaiting owner response..."
    }
    
    return {
        "id": chat_id,
        "accepted": is_mutual,
        "other_user": other_user
    }


@app.post("/api/listings")
def create_listing(
    req: CreateListingRequest,
    user: dict = Depends(get_current_user)
) -> dict[str, Any]:
    """Create a new local listing where the current user is the owner."""
    import uuid
    import random
    listing_id = f"LST_USR_{str(uuid.uuid4())[:8].upper()}"
    
    # Locality coordinates map
    coords = {
        "andheri west": (19.1363, 72.8276),
        "powai": (19.1176, 72.9060),
        "bandra east": (19.0607, 72.8550),
        "goregaon east": (19.1634, 72.8560),
        "malad west": (19.1861, 72.8251),
        "kandivali west": (19.2062, 72.8201),
        "thane west": (19.2183, 72.9781),
        "borivali east": (19.2294, 72.8601),
        "lower parel": (19.0023, 72.8315),
        "vashi": (19.0745, 73.0010),
        "andheri east": (19.1158, 72.8716),
        "dadar west": (19.0205, 72.8398),
        "chembur": (19.0622, 72.8973),
        "worli": (19.0178, 72.8173),
        "juhu": (19.1005, 72.8248),
    }
    
    loc = req.locality.lower().strip()
    lat, lon = coords.get(loc, (19.0760, 72.8777))
    
    # Pick a random nice photo or use user provided one
    images = [
        "https://images.unsplash.com/photo-1522708323590-d24dbb6b0267?auto=format&fit=crop&w=800&q=80",
        "https://images.unsplash.com/photo-1502672260266-1c1ef2d93688?auto=format&fit=crop&w=800&q=80",
        "https://images.unsplash.com/photo-1560448204-e02f11c3d0e2?auto=format&fit=crop&w=800&q=80",
        "https://images.unsplash.com/photo-1484154218962-a197022b5858?auto=format&fit=crop&w=800&q=80",
        "https://images.unsplash.com/photo-1502005229762-fc1b2b812ca5?auto=format&fit=crop&w=800&q=80",
        "https://images.unsplash.com/photo-1505691938895-1758d7feb511?auto=format&fit=crop&w=800&q=80"
    ]
    image_url = req.image_url.strip() if (req.image_url and req.image_url.strip()) else random.choice(images)
    
    conn = _get_conn()
    try:
        conn.execute(
            """INSERT INTO listings (
                id, title, locality, city, rent, deposit, bhk, furnishing,
                available_from, amenities, description, rules, requirements,
                owner_id, owner_name, image_url, latitude, longitude
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
            (
                listing_id, req.title, req.locality, req.city,
                req.rent, req.deposit, req.bhk, req.furnishing, req.available_from,
                json.dumps(req.amenities), req.description, json.dumps(req.rules),
                req.requirements, user["id"], user["name"], image_url, lat, lon
            )
        )
        conn.commit()
    except Exception as e:
        conn.close()
        raise HTTPException(500, f"Database insert failed: {str(e)}")
    conn.close()
    
    return {"id": listing_id, "message": "Property listed successfully!"}


@app.get("/api/listings/owner")
def get_owner_listings(user: dict = Depends(get_current_user)) -> list[dict[str, Any]]:
    """Get all properties listed by the current logged-in user."""
    conn = _get_conn()
    rows = conn.execute("SELECT * FROM listings WHERE owner_id = ?", (user["id"],)).fetchall()
    results = []
    for r in rows:
        d = dict(r)
        for key in ["amenities", "rules"]:
            try:
                if key in d and isinstance(d[key], str):
                    d[key] = json.loads(d[key])
            except:
                d[key] = []
        results.append(d)
    conn.close()
    return results


@app.put("/api/listings/{listing_id}")
def update_listing(
    listing_id: str,
    req: CreateListingRequest,
    user: dict = Depends(get_current_user)
) -> dict[str, Any]:
    """Update an existing property listing."""
    conn = _get_conn()
    row = conn.execute("SELECT owner_id, image_url FROM listings WHERE id = ?", (listing_id,)).fetchone()
    if not row:
        conn.close()
        raise HTTPException(404, "Listing not found.")
    if row["owner_id"] != user["id"]:
        conn.close()
        raise HTTPException(403, "Access denied. You do not own this listing.")
        
    # Locality coordinates map
    coords = {
        "andheri west": (19.1363, 72.8276),
        "powai": (19.1176, 72.9060),
        "bandra east": (19.0607, 72.8550),
        "goregaon east": (19.1634, 72.8560),
        "malad west": (19.1861, 72.8251),
        "kandivali west": (19.2062, 72.8201),
        "thane west": (19.2183, 72.9781),
        "borivali east": (19.2294, 72.8601),
        "lower parel": (19.0023, 72.8315),
        "vashi": (19.0745, 73.0010),
        "andheri east": (19.1158, 72.8716),
        "dadar west": (19.0205, 72.8398),
        "chembur": (19.0622, 72.8973),
        "worli": (19.0178, 72.8173),
        "juhu": (19.1005, 72.8248),
    }
    
    loc = req.locality.lower().strip()
    lat, lon = coords.get(loc, (19.0760, 72.8777))
    
    # Keep old image if not supplied
    image_url = req.image_url.strip() if (req.image_url and req.image_url.strip()) else row["image_url"]
    
    try:
        conn.execute(
            """UPDATE listings SET
                title = ?, locality = ?, rent = ?, deposit = ?, bhk = ?, furnishing = ?,
                available_from = ?, amenities = ?, description = ?, rules = ?, requirements = ?,
                image_url = ?, latitude = ?, longitude = ?
               WHERE id = ?""",
            (
                req.title, req.locality, req.rent, req.deposit, req.bhk, req.furnishing,
                req.available_from, json.dumps(req.amenities), req.description, json.dumps(req.rules),
                req.requirements, image_url, lat, lon, listing_id
            )
        )
        conn.commit()
    except Exception as e:
        conn.close()
        raise HTTPException(500, f"Database update failed: {str(e)}")
    conn.close()
    
    return {"message": "Listing updated successfully!"}
