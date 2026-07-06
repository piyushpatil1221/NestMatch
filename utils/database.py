"""
SQLite database module for NestMatch.

Handles user registration, authentication, and profile storage.
Replaces the JSON-based seeker store for user data while keeping
backwards compatibility with existing agent tools.
"""

from __future__ import annotations

import json
import sqlite3
import string
import random
from datetime import datetime
from pathlib import Path
from typing import Any, Optional

import hashlib
import secrets

from utils.logger import get_logger

logger = get_logger("database")

_DB_PATH = Path(__file__).resolve().parent.parent / "data" / "nestmatch.db"


def _get_conn() -> sqlite3.Connection:
    """Get a SQLite connection with row factory."""
    conn = sqlite3.connect(str(_DB_PATH))
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA journal_mode=WAL")
    conn.execute("PRAGMA foreign_keys=ON")
    return conn


def init_db() -> None:
    """Create tables if they don't exist."""
    conn = _get_conn()

    # Check if we need to migrate listings table
    table_info = conn.execute("PRAGMA table_info(listings)").fetchall()
    columns = [col[1] for col in table_info]
    if columns and "deposit" not in columns:
        conn.execute("DROP TABLE listings")
        logger.info("Dropped legacy listings table for schema upgrade")

    conn.execute("""
        CREATE TABLE IF NOT EXISTS users (
            id              TEXT PRIMARY KEY,
            name            TEXT NOT NULL,
            email           TEXT UNIQUE NOT NULL,
            password_hash   TEXT NOT NULL,
            phone           TEXT DEFAULT '',
            gender          TEXT DEFAULT 'other',
            age             INTEGER DEFAULT 0,
            bio             TEXT DEFAULT '',
            budget_min      INTEGER DEFAULT 0,
            budget_max      INTEGER DEFAULT 0,
            preferred_localities TEXT DEFAULT '[]',
            bhk             INTEGER DEFAULT 2,
            move_in_month   TEXT DEFAULT '',
            lifestyle_tags  TEXT DEFAULT '[]',
            roommate_preference TEXT DEFAULT 'any',
            consent_given_to    TEXT DEFAULT '[]',
            consent_received_from TEXT DEFAULT '[]',
            saved_searches  TEXT DEFAULT '[]',
            saved_properties TEXT DEFAULT '[]',
            created_at      TEXT DEFAULT ''
        )
    """)
    conn.execute("""
        CREATE TABLE IF NOT EXISTS chats (
            id              TEXT PRIMARY KEY,
            user1_id        TEXT NOT NULL,
            user2_id        TEXT NOT NULL,
            created_at      TEXT NOT NULL,
            FOREIGN KEY(user1_id) REFERENCES users(id),
            FOREIGN KEY(user2_id) REFERENCES users(id)
        )
    """)
    conn.execute("""
        CREATE TABLE IF NOT EXISTS messages (
            id              INTEGER PRIMARY KEY AUTOINCREMENT,
            chat_id         TEXT NOT NULL,
            sender_id       TEXT NOT NULL,
            text            TEXT NOT NULL,
            created_at      TEXT NOT NULL,
            FOREIGN KEY(chat_id) REFERENCES chats(id)
        )
    """)
    conn.execute("""
        CREATE TABLE IF NOT EXISTS listings (
            id              TEXT PRIMARY KEY,
            title           TEXT NOT NULL,
            locality        TEXT NOT NULL,
            city            TEXT NOT NULL,
            rent            INTEGER NOT NULL,
            deposit         INTEGER DEFAULT 0,
            bhk             INTEGER NOT NULL,
            furnishing      TEXT NOT NULL,
            available_from  TEXT NOT NULL,
            amenities       TEXT NOT NULL, -- JSON list
            description     TEXT NOT NULL,
            rules           TEXT DEFAULT '[]', -- JSON list
            requirements    TEXT DEFAULT '',
            owner_id        TEXT DEFAULT '',
            owner_name      TEXT DEFAULT '',
            image_url       TEXT DEFAULT '',
            latitude        REAL DEFAULT 0.0,
            longitude       REAL DEFAULT 0.0
        )
    """)
    conn.commit()
    conn.close()
    logger.info("Database initialised at %s", _DB_PATH)


def _generate_id() -> str:
    """Generate the next seeker ID (e.g., SKR011)."""
    conn = _get_conn()
    row = conn.execute(
        "SELECT id FROM users WHERE id LIKE 'SKR%' ORDER BY id DESC LIMIT 1"
    ).fetchone()
    conn.close()
    if row:
        num = int(row["id"].replace("SKR", "")) + 1
    else:
        num = 1
    return f"SKR{num:03d}"


def _generate_password(length: int = 8) -> str:
    """Generate a random alphanumeric password."""
    chars = string.ascii_letters + string.digits
    return "".join(random.choices(chars, k=length))


def _row_to_dict(row: sqlite3.Row) -> dict[str, Any]:
    """Convert a database row to a seeker-compatible dict."""
    d = dict(row)
    # Parse JSON fields
    for field in ("preferred_localities", "lifestyle_tags",
                  "consent_given_to", "consent_received_from",
                  "saved_searches", "saved_properties"):
        val = d.get(field, "[]")
        try:
            d[field] = json.loads(val) if isinstance(val, str) else val
        except json.JSONDecodeError:
            d[field] = []
    return d


def create_user(
    name: str,
    email: str,
    phone: str = "",
    gender: str = "other",
    age: int = 0,
    bio: str = "",
    budget_min: int = 0,
    budget_max: int = 0,
    preferred_localities: list[str] | None = None,
    bhk: int = 2,
    move_in_month: str = "",
    lifestyle_tags: list[str] | None = None,
    roommate_preference: str = "any",
) -> dict[str, Any]:
    """Register a new user.

    Returns:
        Dict with ``id``, ``password`` (plaintext, shown once), and profile data.

    Raises:
        ValueError: If email is already registered.
    """
    conn = _get_conn()

    # Check duplicate email
    existing = conn.execute(
        "SELECT id FROM users WHERE email = ?", (email,)
    ).fetchone()
    if existing:
        conn.close()
        raise ValueError(f"Email '{email}' is already registered.")

    user_id = _generate_id()
    password = _generate_password()
    # Hash with PBKDF2
    salt = secrets.token_hex(16)
    hashed = hashlib.pbkdf2_hmac(
        "sha256", password.encode("utf-8"), salt.encode("utf-8"), 100000
    )
    password_hash = f"{salt}${hashed.hex()}"

    conn.execute(
        """INSERT INTO users (
            id, name, email, password_hash, phone, gender, age, bio,
            budget_min, budget_max, preferred_localities, bhk,
            move_in_month, lifestyle_tags, roommate_preference,
            consent_given_to, consent_received_from,
            saved_searches, saved_properties, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
        (
            user_id, name, email, password_hash, phone, gender, age, bio,
            budget_min, budget_max,
            json.dumps(preferred_localities or []),
            bhk, move_in_month,
            json.dumps(lifestyle_tags or []),
            roommate_preference,
            "[]", "[]", "[]", "[]",
            datetime.utcnow().isoformat(),
        ),
    )
    conn.commit()
    conn.close()

    logger.info("Created user %s (%s)", user_id, email)
    return {
        "id": user_id,
        "password": password,
        "name": name,
        "email": email,
    }


def verify_user(email: str, password: str) -> Optional[dict[str, Any]]:
    """Verify email + password. Returns user dict or None."""
    conn = _get_conn()
    row = conn.execute(
        "SELECT * FROM users WHERE email = ?", (email,)
    ).fetchone()
    conn.close()

    if row is None:
        return None
    
    # Verify PBKDF2 hash
    try:
        salt, hashed = row["password_hash"].split("$", 1)
        test_hashed = hashlib.pbkdf2_hmac(
            "sha256", password.encode("utf-8"), salt.encode("utf-8"), 100000
        )
        if not secrets.compare_digest(test_hashed.hex(), hashed):
            return None
    except Exception:
        return None

    return _row_to_dict(row)


def get_user_by_id(user_id: str) -> Optional[dict[str, Any]]:
    """Fetch a user by their SKR ID."""
    conn = _get_conn()
    row = conn.execute(
        "SELECT * FROM users WHERE id = ?", (user_id,)
    ).fetchone()
    conn.close()
    return _row_to_dict(row) if row else None


def get_user_by_email(email: str) -> Optional[dict[str, Any]]:
    """Fetch a user by email."""
    conn = _get_conn()
    row = conn.execute(
        "SELECT * FROM users WHERE email = ?", (email,)
    ).fetchone()
    conn.close()
    return _row_to_dict(row) if row else None


def get_all_users() -> list[dict[str, Any]]:
    """Fetch all users (for seeker listing / matching)."""
    conn = _get_conn()
    rows = conn.execute("SELECT * FROM users ORDER BY id").fetchall()
    conn.close()
    return [_row_to_dict(r) for r in rows]


def update_user(user_id: str, updates: dict[str, Any]) -> bool:
    """Update user fields. JSON fields are auto-serialised."""
    conn = _get_conn()

    # Serialise JSON fields
    serialised = {}
    json_fields = {
        "preferred_localities", "lifestyle_tags",
        "consent_given_to", "consent_received_from",
        "saved_searches", "saved_properties",
    }
    for k, v in updates.items():
        if k in json_fields and isinstance(v, (list, dict)):
            serialised[k] = json.dumps(v)
        else:
            serialised[k] = v

    if not serialised:
        conn.close()
        return False

    set_clause = ", ".join(f"{k} = ?" for k in serialised)
    values = list(serialised.values()) + [user_id]

    cursor = conn.execute(
        f"UPDATE users SET {set_clause} WHERE id = ?", values
    )
    conn.commit()
    updated = cursor.rowcount > 0
    conn.close()

    if updated:
        logger.info("Updated user %s: %s", user_id, list(serialised.keys()))
    return updated


def seed_from_json() -> int:
    """Seed existing seekers.json into the database (idempotent)."""
    json_path = Path(__file__).resolve().parent.parent / "data" / "seekers.json"
    if not json_path.exists():
        logger.warning("No seekers.json found for seeding")
        return 0

    with open(json_path, "r", encoding="utf-8") as f:
        seekers = json.load(f)

    # Add 15 diverse static synthetic seekers to list for seeding
    synthetic_seekers = [
        {
            "id": "SKR020",
            "name": "Kabir Kapoor",
            "email": "kabir.k@email.com",
            "phone": "+91-9998887771",
            "budget_min": 10000,
            "budget_max": 35000,
            "preferred_localities": ["Andheri West", "Powai", "Bandra East", "Goregaon East"],
            "bhk": 2,
            "move_in_month": "2026-08",
            "lifestyle_tags": ["early_riser", "non_smoker", "fitness_enthusiast", "remote_worker"],
            "roommate_preference": "any",
            "bio": "Remote software consultant. Keep normal hours, love running, non-smoker, quiet roommate."
        },
        {
            "id": "SKR021",
            "name": "Nisha Mehta",
            "email": "nisha.m@email.com",
            "phone": "+91-9998887772",
            "budget_min": 15000,
            "budget_max": 45000,
            "preferred_localities": ["Bandra East", "Worli", "Juhu", "Lower Parel"],
            "bhk": 2,
            "move_in_month": "2026-08",
            "lifestyle_tags": ["early_riser", "non_smoker", "social", "creative"],
            "roommate_preference": "female",
            "bio": "Interior designer who appreciates neat spaces. Love socialising but respect privacy."
        },
        {
            "id": "SKR022",
            "name": "Rahul Verma",
            "email": "rahul.v@email.com",
            "phone": "+91-9998887773",
            "budget_min": 12000,
            "budget_max": 25000,
            "preferred_localities": ["Powai", "Thane West", "Chembur"],
            "bhk": 2,
            "move_in_month": "2026-08",
            "lifestyle_tags": ["gamer", "night_owl", "non_smoker", "introvert"],
            "roommate_preference": "male",
            "bio": "Quiet data analyst who games on weekends. Tidy, respectful, and prefers cooking at home."
        },
        {
            "id": "SKR023",
            "name": "Zara Shaikh",
            "email": "zara.s@email.com",
            "phone": "+91-9998887774",
            "budget_min": 18000,
            "budget_max": 35000,
            "preferred_localities": ["Andheri West", "Juhu", "Goregaon East"],
            "bhk": 2,
            "move_in_month": "2026-08",
            "lifestyle_tags": ["vegetarian", "non_smoker", "yoga_practitioner", "early_riser"],
            "roommate_preference": "female",
            "bio": "Yoga trainer, vegetarian, non-smoker. Wake up early for meditation and prefer a clean home."
        },
        {
            "id": "SKR024",
            "name": "Devansh Sen",
            "email": "devansh.s@email.com",
            "phone": "+91-9998887775",
            "budget_min": 25000,
            "budget_max": 60000,
            "preferred_localities": ["Bandra East", "Lower Parel", "Worli"],
            "bhk": 3,
            "move_in_month": "2026-08",
            "lifestyle_tags": ["social", "foodie", "night_owl", "pet_lover"],
            "roommate_preference": "any",
            "bio": "Investment banker, busy on weekdays. Love trying new restaurants and hosting friends occasionally."
        },
        {
            "id": "SKR025",
            "name": "Aditi Rao",
            "email": "aditi.r@email.com",
            "phone": "+91-9998887776",
            "budget_min": 30000,
            "budget_max": 55000,
            "preferred_localities": ["Juhu", "Bandra West", "Santacruz West"],
            "bhk": 2,
            "move_in_month": "2026-08",
            "lifestyle_tags": ["non_smoker", "fitness_enthusiast", "early_riser", "yoga_practitioner"],
            "roommate_preference": "female",
            "bio": "Certified fitness instructor. Looking for flatmates interested in neat spaces, cooking healthy meals, and doing weekend runs."
        },
        {
            "id": "SKR026",
            "name": "Vikrant Singhania",
            "email": "vikrant.s@email.com",
            "phone": "+91-9998887777",
            "budget_min": 40000,
            "budget_max": 80000,
            "preferred_localities": ["Lower Parel", "Worli", "Prabhadevi"],
            "bhk": 2,
            "move_in_month": "2026-08",
            "lifestyle_tags": ["non_smoker", "remote_worker", "early_riser", "minimalist"],
            "roommate_preference": "male",
            "bio": "Management consultant. Minimalist layout preferences. Quiet, non-smoker, focused on work."
        },
        {
            "id": "SKR027",
            "name": "Riya Sharma",
            "email": "riya.s@email.com",
            "phone": "+91-9998887778",
            "budget_min": 15000,
            "budget_max": 30000,
            "preferred_localities": ["Powai", "Kanjurmarg", "Vikhroli"],
            "bhk": 1,
            "move_in_month": "2026-08",
            "lifestyle_tags": ["vegetarian", "introvert", "non_smoker", "bookworm"],
            "roommate_preference": "female",
            "bio": "Postgrad student at IIT. Quiet, loves reading, completely vegetarian, and respects privacy."
        },
        {
            "id": "SKR028",
            "name": "Manish Joshi",
            "email": "manish.j@email.com",
            "phone": "+91-9998887779",
            "budget_min": 15000,
            "budget_max": 28000,
            "preferred_localities": ["Andheri West", "Goregaon West", "Malad West"],
            "bhk": 2,
            "move_in_month": "2026-08",
            "lifestyle_tags": ["gamer", "social", "foodie", "night_owl"],
            "roommate_preference": "any",
            "bio": "Video editor at a media house. Late hours, gamer, loves ordering food and hosting friends on weekends."
        },
        {
            "id": "SKR029",
            "name": "Kriti Iyer",
            "email": "kriti.i@email.com",
            "phone": "+91-9998887780",
            "budget_min": 20000,
            "budget_max": 40000,
            "preferred_localities": ["Bandra East", "Khar", "Santacruz East"],
            "bhk": 2,
            "move_in_month": "2026-08",
            "lifestyle_tags": ["non_smoker", "vegetarian", "creative", "pet_lover"],
            "roommate_preference": "any",
            "bio": "Copywriter. Love cats/dogs, creative writing, and vegetarian food. Looking for a neat space with chill vibes."
        },
        {
            "id": "SKR030",
            "name": "Aman Gupta",
            "email": "aman.g@email.com",
            "phone": "+91-9998887781",
            "budget_min": 10000,
            "budget_max": 22000,
            "preferred_localities": ["Thane West", "Mulund West"],
            "bhk": 2,
            "move_in_month": "2026-08",
            "lifestyle_tags": ["non_smoker", "gamer", "early_riser", "remote_worker"],
            "roommate_preference": "male",
            "bio": "Customer support lead. Early riser, gamer, remote worker. Quiet and tidy."
        },
        {
            "id": "SKR031",
            "name": "Sneha Nair",
            "email": "sneha.n@email.com",
            "phone": "+91-9998887782",
            "budget_min": 25000,
            "budget_max": 45000,
            "preferred_localities": ["Dadar West", "Prabhadevi", "Mahim"],
            "bhk": 2,
            "move_in_month": "2026-08",
            "lifestyle_tags": ["non_smoker", "fitness_enthusiast", "foodie", "social"],
            "roommate_preference": "female",
            "bio": "HR professional. Love going to gym, food explorer, social, tidy and clean."
        },
        {
            "id": "SKR032",
            "name": "Rohan Malhotra",
            "email": "rohan.m@email.com",
            "phone": "+91-9998887783",
            "budget_min": 25000,
            "budget_max": 50000,
            "preferred_localities": ["Juhu", "Vile Parle West", "Andheri West"],
            "bhk": 2,
            "move_in_month": "2026-08",
            "lifestyle_tags": ["social", "night_owl", "non_smoker", "remote_worker"],
            "bio": "Ad agency copywriter. Work from home mostly, socialise on weekends, non-smoker, chill roommate."
        },
        {
            "id": "SKR033",
            "name": "Tanvi Hegde",
            "email": "tanvi.h@email.com",
            "phone": "+91-9998887784",
            "budget_min": 12000,
            "budget_max": 25000,
            "preferred_localities": ["Chembur", "Ghatkopar", "Kurla"],
            "bhk": 2,
            "move_in_month": "2026-08",
            "lifestyle_tags": ["vegetarian", "non_smoker", "introvert", "early_riser"],
            "roommate_preference": "female",
            "bio": "Chartered accountant. Respect boundaries, clean vegetarian kitchen, early sleeper."
        },
        {
            "id": "SKR034",
            "name": "Ishaan Shah",
            "email": "ishaan.s@email.com",
            "phone": "+91-9998887785",
            "budget_min": 35000,
            "budget_max": 70000,
            "preferred_localities": ["Bandra East", "Khar West", "Santacruz West"],
            "bhk": 3,
            "move_in_month": "2026-08",
            "lifestyle_tags": ["non_smoker", "foodie", "fitness_enthusiast", "pet_lover"],
            "roommate_preference": "any",
            "bio": "Marketing director. Tidy, pet friendly, foodie, love working out. Looking for a neat flat share."
        },
        {
            "id": "SKR035",
            "name": "Pooja Sen",
            "email": "pooja.s@email.com",
            "phone": "+91-9998887786",
            "budget_min": 20000,
            "budget_max": 35000,
            "preferred_localities": ["Andheri East", "Vile Parle East"],
            "bhk": 2,
            "move_in_month": "2026-08",
            "lifestyle_tags": ["early_riser", "non_smoker", "fitness_enthusiast", "vegetarian"],
            "roommate_preference": "female",
            "bio": "IT Analyst at TCS. Tidy, quiet, vegetarian. Looking for a peaceful shared flat."
        },
        {
            "id": "SKR036",
            "name": "Meera Nair",
            "email": "meera.n@email.com",
            "phone": "+91-9998887787",
            "budget_min": 15000,
            "budget_max": 28000,
            "preferred_localities": ["Powai", "Chandivali"],
            "bhk": 2,
            "move_in_month": "2026-08",
            "lifestyle_tags": ["non_smoker", "remote_worker", "introvert", "early_riser"],
            "roommate_preference": "female",
            "bio": "Data scientist working from home. I enjoy reading and baking on weekends."
        },
        {
            "id": "SKR037",
            "name": "Shreya Ghoshal",
            "email": "shreya.g@email.com",
            "phone": "+91-9998887788",
            "budget_min": 35000,
            "budget_max": 65000,
            "preferred_localities": ["Bandra West", "Santacruz West"],
            "bhk": 3,
            "move_in_month": "2026-08",
            "lifestyle_tags": ["non_smoker", "social", "foodie", "creative"],
            "roommate_preference": "any",
            "bio": "Fashion designer. Love art galleries, music, and cafes. Looking for fun roommates."
        },
        {
            "id": "SKR038",
            "name": "Neha Kulkarni",
            "email": "neha.k@email.com",
            "phone": "+91-9998887789",
            "budget_min": 25000,
            "budget_max": 45000,
            "preferred_localities": ["Worli", "Dadar West"],
            "bhk": 2,
            "move_in_month": "2026-08",
            "lifestyle_tags": ["non_smoker", "fitness_enthusiast", "early_riser", "social"],
            "roommate_preference": "female",
            "bio": "Consultant. Morning yoga person, non-smoker, respect flatmates' privacy."
        },
        {
            "id": "SKR039",
            "name": "Komal Patel",
            "email": "komal.p@email.com",
            "phone": "+91-9998887790",
            "budget_min": 12000,
            "budget_max": 20000,
            "preferred_localities": ["Ghatkopar East", "Chembur"],
            "bhk": 2,
            "move_in_month": "2026-08",
            "lifestyle_tags": ["vegetarian", "non_smoker", "introvert", "bookworm"],
            "roommate_preference": "female",
            "bio": "Student. Vegetarian, studious, looking for a clean and quiet space."
        }
    ]
    seekers.extend(synthetic_seekers)

    count = 0
    conn = _get_conn()
    for s in seekers:
        existing = conn.execute(
            "SELECT id FROM users WHERE id = ?", (s["id"],)
        ).fetchone()
        if existing:
            continue

        # Generate a default password for seeded users
        password = _generate_password()
        
        # Hash with PBKDF2
        salt = secrets.token_hex(16)
        hashed = hashlib.pbkdf2_hmac(
            "sha256", password.encode("utf-8"), salt.encode("utf-8"), 100000
        )
        password_hash = f"{salt}${hashed.hex()}"

        conn.execute(
            """INSERT INTO users (
                id, name, email, password_hash, phone, gender, age, bio,
                budget_min, budget_max, preferred_localities, bhk,
                move_in_month, lifestyle_tags, roommate_preference,
                consent_given_to, consent_received_from,
                saved_searches, saved_properties, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
            (
                s["id"], s["name"], s.get("email", ""),
                password_hash, s.get("phone", ""),
                s.get("gender") or ("female" if s["name"].split()[0].lower() in {
                    "priya", "sneha", "megha", "divya", "ananya", "nisha", "zara", "aditi", "riya", "kriti", "tanvi", "pooja", "meera", "shreya", "neha", "komal"
                } else "male"),
                0, s.get("bio", ""),
                s.get("budget_min", 0), s.get("budget_max", 0),
                json.dumps(s.get("preferred_localities", [])),
                s.get("bhk", 2), s.get("move_in_month", ""),
                json.dumps(s.get("lifestyle_tags", [])),
                s.get("roommate_preference", "any"),
                json.dumps(s.get("consent_given_to", [])),
                json.dumps(s.get("consent_received_from", [])),
                json.dumps(s.get("saved_searches", [])),
                json.dumps(s.get("saved_properties", [])),
                datetime.utcnow().isoformat(),
            ),
        )
        count += 1
        logger.info("Seeded user %s (%s) — password: %s", s["id"], s["name"], password)

    conn.commit()
    conn.close()
    logger.info("Seeded %d users from seekers.json", count)
    return count


def get_or_create_chat(user1_id: str, user2_id: str) -> dict[str, Any]:
    """Get or create a group chat between two users."""
    u1, u2 = sorted([user1_id, user2_id])
    chat_id = f"chat_{u1}_{u2}"
    
    conn = _get_conn()
    row = conn.execute("SELECT * FROM chats WHERE id = ?", (chat_id,)).fetchone()
    if row:
        conn.close()
        return dict(row)
        
    # Create the chat group
    conn.execute(
        "INSERT INTO chats (id, user1_id, user2_id, created_at) VALUES (?, ?, ?, ?)",
        (chat_id, u1, u2, datetime.utcnow().isoformat())
    )
    
    # Retrieve user names and details for matchmaking introduction
    u1_row = conn.execute("SELECT name, preferred_localities, lifestyle_tags FROM users WHERE id = ?", (u1,)).fetchone()
    u2_row = conn.execute("SELECT name, preferred_localities, lifestyle_tags FROM users WHERE id = ?", (u2,)).fetchone()
    
    u1_name = u1_row["name"] if u1_row else "User A"
    u2_name = u2_row["name"] if u2_row else "User B"
    
    # Try parsing shared preferences
    try:
        localities_1 = set(json.loads(u1_row["preferred_localities"])) if u1_row else set()
        localities_2 = set(json.loads(u2_row["preferred_localities"])) if u2_row else set()
        shared_locs = localities_1.intersection(localities_2)
    except:
        shared_locs = set()
        
    try:
        tags_1 = set(json.loads(u1_row["lifestyle_tags"])) if u1_row else set()
        tags_2 = set(json.loads(u2_row["lifestyle_tags"])) if u2_row else set()
        shared_tags = tags_1.intersection(tags_2)
    except:
        shared_tags = set()
    
    shared_locs_str = ", ".join(shared_locs) if shared_locs else "your preferred areas"
    shared_tags_str = ", ".join([t.replace("_", " ").title() for t in shared_tags]) if shared_tags else "common interests"
    
    agent_msg = (
        f"👋 Hi {u1_name} and {u2_name}! I have set up this group chat for you. "
        f"You both are looking to move into {shared_locs_str} and share similar preferences including: {shared_tags_str}! "
        f"Feel free to chat here to plan flat viewings or coordinate rent sharing."
    )
    
    conn.execute(
        "INSERT INTO messages (chat_id, sender_id, text, created_at) VALUES (?, ?, ?, ?)",
        (chat_id, "agent", agent_msg, datetime.utcnow().isoformat())
    )
    
    conn.commit()
    row = conn.execute("SELECT * FROM chats WHERE id = ?", (chat_id,)).fetchone()
    conn.close()
    return dict(row)


def create_message(chat_id: str, sender_id: str, text: str) -> dict[str, Any]:
    """Create and insert a chat message."""
    conn = _get_conn()
    cursor = conn.cursor()
    now_iso = datetime.utcnow().isoformat()
    cursor.execute(
        "INSERT INTO messages (chat_id, sender_id, text, created_at) VALUES (?, ?, ?, ?)",
        (chat_id, sender_id, text, now_iso)
    )
    msg_id = cursor.lastrowid
    conn.commit()
    row = conn.execute("SELECT * FROM messages WHERE id = ?", (msg_id,)).fetchone()
    conn.close()
    return dict(row)


def get_messages(chat_id: str) -> list[dict[str, Any]]:
    """Get all messages for a chat group."""
    conn = _get_conn()
    rows = conn.execute(
        "SELECT * FROM messages WHERE chat_id = ? ORDER BY id ASC",
        (chat_id,)
    ).fetchall()
    conn.close()
    return [dict(r) for r in rows]


def get_chats_for_user(user_id: str) -> list[dict[str, Any]]:
    """Get all active chat groups for a user, enriched with user details."""
    conn = _get_conn()
    
    # Fetch current user consent list
    user_row = conn.execute("SELECT consent_given_to FROM users WHERE id = ?", (user_id,)).fetchone()
    if not user_row:
        conn.close()
        return []
    
    user_consent = set(json.loads(user_row["consent_given_to"] or "[]"))
    
    rows = conn.execute(
        "SELECT * FROM chats WHERE user1_id = ? OR user2_id = ?",
        (user_id, user_id)
    ).fetchall()
    
    chats = []
    for r in rows:
        chat_dict = dict(r)
        other_id = chat_dict["user2_id"] if chat_dict["user1_id"] == user_id else chat_dict["user1_id"]
        
        # Check if consent is mutual
        other_row = conn.execute("SELECT name, email, phone, consent_given_to FROM users WHERE id = ?", (other_id,)).fetchone()
        if not other_row:
            continue
        other_user = dict(other_row)
        other_consent = set(json.loads(other_user["consent_given_to"] or "[]"))
        
        # Mutual consent check
        is_mutual = (other_id in user_consent) and (user_id in other_consent)
        
        # We only show the chat to the user if:
        # 1. They have initiated consent (seeker who sent inquiry wants to see their pending chat), OR
        # 2. It is mutual (both accepted)
        if (other_id not in user_consent) and (not is_mutual):
            continue
            
        chat_dict["accepted"] = is_mutual
        chat_dict["other_user"] = {
            "id": other_id,
            "name": other_user.get("name", "Co-Seeker"),
            "email": other_user.get("email", "") if is_mutual else "Awaiting owner response...",
            "phone": other_user.get("phone", "") if is_mutual else "Awaiting owner response..."
        }
        
        # Fetch last message
        last_msg_row = conn.execute(
            "SELECT * FROM messages WHERE chat_id = ? ORDER BY id DESC LIMIT 1",
            (chat_dict["id"],)
        ).fetchone()
        chat_dict["last_message"] = dict(last_msg_row) if last_msg_row else None
        chats.append(chat_dict)
        
    conn.close()
    return chats


def delete_chat_db(chat_id: str, user1_id: str, user2_id: str) -> bool:
    """Delete a chat and reset consent for both users."""
    conn = _get_conn()
    try:
        # 1. Delete messages first (child records referencing chats)
        conn.execute("DELETE FROM messages WHERE chat_id = ?", (chat_id,))
        # 2. Delete chat (parent record)
        conn.execute("DELETE FROM chats WHERE id = ?", (chat_id,))
        
        # 3. Reset consent_given_to for both users
        for uid, target_id in [(user1_id, user2_id), (user2_id, user1_id)]:
            row = conn.execute("SELECT consent_given_to FROM users WHERE id = ?", (uid,)).fetchone()
            if row:
                try:
                    consent_list = json.loads(row["consent_given_to"])
                except Exception:
                    consent_list = []
                if target_id in consent_list:
                    consent_list.remove(target_id)
                    conn.execute(
                        "UPDATE users SET consent_given_to = ? WHERE id = ?",
                        (json.dumps(consent_list), uid)
                    )
        conn.commit()
        return True
    except Exception as exc:
        logger.error("Failed to delete chat: %s", exc)
        return False
    finally:
        conn.close()


def seed_listings_from_json() -> int:
    """Seed existing listings.json into the database (idempotent)."""
    json_path = Path(__file__).resolve().parent.parent / "data" / "listings.json"
    if not json_path.exists():
        logger.warning("No listings.json found for seeding")
        return 0

    with open(json_path, "r", encoding="utf-8") as f:
        listings = json.load(f)

    # Locality coordinate mapping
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

    # Premium Unsplash interior/apartment photo pool
    images = [
        "https://images.unsplash.com/photo-1522708323590-d24dbb6b0267?auto=format&fit=crop&w=800&q=80",
        "https://images.unsplash.com/photo-1502672260266-1c1ef2d93688?auto=format&fit=crop&w=800&q=80",
        "https://images.unsplash.com/photo-1560448204-e02f11c3d0e2?auto=format&fit=crop&w=800&q=80",
        "https://images.unsplash.com/photo-1484154218962-a197022b5858?auto=format&fit=crop&w=800&q=80",
        "https://images.unsplash.com/photo-1502005229762-fc1b2b812ca5?auto=format&fit=crop&w=800&q=80",
        "https://images.unsplash.com/photo-1505691938895-1758d7feb511?auto=format&fit=crop&w=800&q=80",
        "https://images.unsplash.com/photo-1513694203232-719a280e022f?auto=format&fit=crop&w=800&q=80"
    ]

    count = 0
    conn = _get_conn()
    for item in listings:
        # Get coordinates or use center of Mumbai
        loc = item.get("locality", "").lower().strip()
        lat, lon = coords.get(loc, (19.0760, 72.8777))

        # Pick photo deterministically based on ID
        id_num = int(item["id"].replace("LST", "")) if "LST" in item["id"] else count
        image_url = images[id_num % len(images)]

        # Setup owner details
        owner_id = f"OWNER_{id_num:03d}"
        owner_name = f"{['Suresh Mehta', 'Ramesh Patel', 'Anjali Rao', 'Rajesh Sharma', 'Vikram Singh'][id_num % 5]}"
        owner_email = f"{owner_name.lower().replace(' ', '.')}.{id_num}@email.com"

        # Check if owner already registered as a user
        owner_user = conn.execute(
            "SELECT id FROM users WHERE id = ?", (owner_id,)
        ).fetchone()
        if not owner_user:
            password_hash = "seedsalt123$a22b9f004611f6f4d4d784e00e52daccd3016166a19def7894ada83878448fba"  # Password123
            conn.execute(
                """INSERT INTO users (
                    id, name, email, password_hash, phone, gender, age, bio,
                    budget_min, budget_max, preferred_localities, bhk,
                    move_in_month, lifestyle_tags, roommate_preference,
                    consent_given_to, consent_received_from,
                    saved_searches, saved_properties, created_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                (
                    owner_id, owner_name, owner_email, password_hash, "+91-9988776655",
                    "other", 35 + (id_num % 15), "Verified property owner on NestMatch.",
                    0, 0, "[]", 0, "", "[]", "any", "[]", "[]", "[]", "[]",
                    datetime.utcnow().isoformat()
                )
            )

        deposit = item["rent"] * 2
        rules = [
            ["No late night parties", "No smoking inside", "Pets allowed"],
            ["Vegetarians preferred only", "No smoking", "Quiet hours after 10 PM"],
            ["No loud music", "No pets allowed", "Cleanliness is mandatory"],
            ["No smoking", "Guests allowed with prior notice", "Pets welcome"]
        ][id_num % 4]
        requirements = "Salaried professional with stable background, minimum 11-month lease agreement."

        existing = conn.execute(
            "SELECT id, owner_id FROM listings WHERE id = ?", (item["id"],)
        ).fetchone()
        
        if existing:
            # If the listing exists but has no owner_id, update it!
            if not existing["owner_id"]:
                conn.execute(
                    """UPDATE listings SET 
                        deposit = ?, rules = ?, requirements = ?, owner_id = ?, owner_name = ?
                       WHERE id = ?""",
                    (deposit, json.dumps(rules), requirements, owner_id, owner_name, item["id"])
                )
            continue

        conn.execute(
            """INSERT INTO listings (
                id, title, locality, city, rent, deposit, bhk, furnishing,
                available_from, amenities, description, rules, requirements,
                owner_id, owner_name, image_url, latitude, longitude
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
            (
                item["id"], item["title"], item["locality"], item.get("city", "Mumbai"),
                item["rent"], deposit, item["bhk"], item["furnishing"], item["available_from"],
                json.dumps(item.get("amenities", [])), item["description"], json.dumps(rules),
                requirements, owner_id, owner_name, image_url, lat, lon
            )
        )
        count += 1
        logger.info("Seeded listing %s (%s) with owner %s", item["id"], item["title"], owner_name)

    conn.commit()
    conn.close()
    logger.info("Seeded %d flat listings from listings.json", count)
    return count


def get_local_listings(
    query: Optional[str] = None,
    max_budget: Optional[int] = None,
    bhk: Optional[int] = None,
    furnishing: Optional[str] = None,
) -> list[dict[str, Any]]:
    """Fetch and filter listings from the local database."""
    conn = _get_conn()
    sql = "SELECT * FROM listings WHERE 1=1"
    params = []

    if max_budget is not None:
        sql += " AND rent <= ?"
        params.append(max_budget)

    if bhk is not None:
        sql += " AND bhk = ?"
        params.append(bhk)

    if furnishing and furnishing != "all":
        sql += " AND furnishing = ?"
        params.append(furnishing)

    if query:
        # Case insensitive substring search on title, description, and locality
        sql += " AND (title LIKE ? OR description LIKE ? OR locality LIKE ?)"
        term = f"%{query}%"
        params.extend([term, term, term])

    rows = conn.execute(sql, params).fetchall()
    
    results = []
    for r in rows:
        d = dict(r)
        # Parse JSON columns
        for key in ["amenities", "rules"]:
            try:
                if key in d and isinstance(d[key], str):
                    d[key] = json.loads(d[key])
            except Exception:
                d[key] = []
        results.append(d)
        
    conn.close()
    return results
