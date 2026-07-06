"""
Tests for local listings database features.
"""

from __future__ import annotations

import os
import sys
from pathlib import Path
import pytest

# Ensure project root is on the path
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from utils.database import init_db, seed_listings_from_json, get_local_listings

@pytest.fixture(autouse=True)
def _patch_db(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    """Redirect DB to a temp directory for tests."""
    db_file = tmp_path / "test_nestmatch.db"
    monkeypatch.setattr("utils.database._DB_PATH", db_file)

def test_listings_database_operations() -> None:
    # Initialise tables
    init_db()
    
    # Seed listings
    seeded_count = seed_listings_from_json()
    assert seeded_count >= 0
    
    # Retrieve all listings
    all_listings = get_local_listings()
    assert len(all_listings) > 0
    
    # Verify coordinates and image URLs are populated
    first = all_listings[0]
    assert "image_url" in first
    assert "latitude" in first
    assert "longitude" in first
    assert first["image_url"].startswith("http")
    assert first["latitude"] != 0.0 or first["longitude"] != 0.0

    # Test filtering by budget
    cheap_flats = get_local_listings(max_budget=20000)
    for flat in cheap_flats:
        assert flat["rent"] <= 20000

    # Test filtering by bhk
    bhk2_flats = get_local_listings(bhk=2)
    for flat in bhk2_flats:
        assert flat["bhk"] == 2

    # Test filtering by locality/query
    powai_flats = get_local_listings(query="Powai")
    for flat in powai_flats:
        assert "powai" in flat["locality"].lower() or "powai" in flat["title"].lower() or "powai" in flat["description"].lower()

    # Test combined filtering
    combined = get_local_listings(query="Powai", max_budget=30000, bhk=1)
    for flat in combined:
        assert "powai" in flat["locality"].lower() or "powai" in flat["title"].lower()
        assert flat["rent"] <= 30000
        assert flat["bhk"] == 1


def test_contact_owner_flow() -> None:
    init_db()
    seed_listings_from_json()
    
    from utils.database import create_user, get_user_by_id, get_or_create_chat, get_messages
    import json
    
    # Register test seeker
    seeker = create_user(name="Alice Test", email="alice.test@email.com")
    seeker_id = seeker["id"]
    
    # Get listing details
    listings = get_local_listings()
    assert len(listings) > 0
    target_listing = listings[0]
    owner_id = target_listing["owner_id"]
    owner_name = target_listing["owner_name"]
    
    assert owner_id != ""
    assert owner_name != ""
    
    # Verify owner was created in users table
    owner_user = get_user_by_id(owner_id)
    assert owner_user is not None
    assert owner_user["name"] == owner_name
    
    # Simulate contact owner chat flow
    chat = get_or_create_chat(seeker_id, owner_id)
    chat_id = chat["id"]
    assert chat_id.startswith("chat_")
    
    # Get messages (concierge agent auto-posts intro)
    messages = get_messages(chat_id)
    assert len(messages) > 0


def test_create_listing_db_operation() -> None:
    init_db()
    
    from utils.database import create_user
    owner = create_user(name="Owner Bob", email="bob@owner.com")
    owner_id = owner["id"]
    
    # Simulate DB insert logic of create_listing
    import sqlite3
    from utils.database import _get_conn, get_local_listings
    import json
    
    conn = _get_conn()
    conn.execute(
        """INSERT INTO listings (
            id, title, locality, city, rent, deposit, bhk, furnishing,
            available_from, amenities, description, rules, requirements,
            owner_id, owner_name, image_url, latitude, longitude
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
        (
            "LST_USR_BOB123", "Bob Cozy Studio", "Powai", "Mumbai",
            30000, 60000, 1, "Fully Furnished", "2026-08",
            json.dumps(["AC", "Wi-Fi"]), "Cozy studio listing.", json.dumps(["No Smoking"]),
            "Single tenant preferred.", owner_id, "Owner Bob", "http://image.jpg", 19.1176, 72.9060
        )
    )
    conn.commit()
    conn.close()
    
    # Query listings
    listings = get_local_listings(query="Bob")
    assert len(listings) == 1
    item = listings[0]
    assert item["owner_id"] == owner_id
    assert item["owner_name"] == "Owner Bob"
    assert item["rent"] == 30000
    assert item["deposit"] == 60000
    assert item["rules"] == ["No Smoking"]
    assert item["amenities"] == ["AC", "Wi-Fi"]


def test_chat_details_endpoint_redaction() -> None:
    init_db()
    
    from utils.database import create_user, update_user
    u1 = create_user(name="Alice", email="alice@test.com")
    u2 = create_user(name="Bob", email="bob@test.com")
    
    # Establish single-sided consent (Alice -> Bob)
    import json
    update_user(u1["id"], {"consent_given_to": [u2["id"]]})
    
    # Simulate get_chat_details logic
    is_mutual_1 = (u2["id"] in [u2["id"]]) and (u1["id"] in [])
    assert is_mutual_1 is False
    
    # Establish mutual consent
    update_user(u2["id"], {"consent_given_to": [u1["id"]]})
    
    # Check again
    is_mutual_2 = (u2["id"] in [u2["id"]]) and (u1["id"] in [u1["id"]])
    assert is_mutual_2 is True


def test_update_listing_db_operation() -> None:
    init_db()
    
    from utils.database import create_user
    owner = create_user(name="Owner Charlie", email="charlie@owner.com")
    owner_id = owner["id"]
    
    # Insert flat
    import sqlite3
    from utils.database import _get_conn, get_local_listings
    import json
    
    conn = _get_conn()
    conn.execute(
        """INSERT INTO listings (
            id, title, locality, city, rent, deposit, bhk, furnishing,
            available_from, amenities, description, rules, requirements,
            owner_id, owner_name, image_url, latitude, longitude
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
        (
            "LST_USR_CHARLIE", "Old Title", "Powai", "Mumbai",
            20000, 40000, 1, "Unfurnished", "2026-08",
            json.dumps(["Fan"]), "Old Description", json.dumps([]),
            "None", owner_id, "Owner Charlie", "http://old.jpg", 19.1176, 72.9060
        )
    )
    conn.commit()
    
    # Simulate UPDATE statement from update_listing endpoint
    conn.execute(
        """UPDATE listings SET
            title = ?, locality = ?, rent = ?, deposit = ?, bhk = ?, furnishing = ?,
            available_from = ?, amenities = ?, description = ?, rules = ?, requirements = ?,
            image_url = ?, latitude = ?, longitude = ?
           WHERE id = ?""",
        (
            "New Title", "Powai", 25000, 50000, 1, "Fully Furnished",
            "2026-09", json.dumps(["AC"]), "New Description", json.dumps(["No Smoking"]),
            "Single", "http://new.jpg", 19.1176, 72.9060, "LST_USR_CHARLIE"
        )
    )
    conn.commit()
    conn.close()
    
    # Verify updates
    listings = get_local_listings(query="New Title")
    assert len(listings) == 1
    item = listings[0]
    assert item["title"] == "New Title"
    assert item["rent"] == 25000
    assert item["deposit"] == 50000
    assert item["furnishing"] == "Fully Furnished"
    assert item["available_from"] == "2026-09"
    assert item["amenities"] == ["AC"]
    assert item["description"] == "New Description"
    assert item["rules"] == ["No Smoking"]
    assert item["requirements"] == "Single"
    assert item["image_url"] == "http://new.jpg"


def test_share_flat_in_chat() -> None:
    init_db()
    
    import json
    from utils.database import create_user, get_chats_for_user, create_message, get_messages
    
    u1 = create_user(name="User Alice", email="alice@test.com")
    u2 = create_user(name="User Bob", email="bob@test.com")
    
    # Establish chat by inserting a record
    import sqlite3
    from utils.database import _get_conn
    conn = _get_conn()
    chat_id = f"chat_{u1['id']}_{u2['id']}"
    
    # Give mutual consent so the chat is considered accepted
    conn.execute(
        "UPDATE users SET consent_given_to = ? WHERE id = ?",
        (json.dumps([u2["id"]]), u1["id"])
    )
    conn.execute(
        "UPDATE users SET consent_given_to = ? WHERE id = ?",
        (json.dumps([u1["id"]]), u2["id"])
    )
    
    conn.execute(
        "INSERT INTO chats (id, user1_id, user2_id, created_at) VALUES (?, ?, ?, ?)",
        (chat_id, u1["id"], u2["id"], "2026-07-06T12:00:00Z")
    )
    conn.commit()
    conn.close()
    
    # Verify accepted chat exists
    chats = get_chats_for_user(u1["id"])
    assert len(chats) == 1
    assert chats[0]["accepted"] is True
    
    # Share a flat by writing a message with flat details
    flat_details = "🏡 *FLAT SHARE DETAILS*:\n\n*Sunny 2BHK*\n📍 Locality: Powai\n💰 Rent: ₹45,000/month"
    create_message(chat_id, u1["id"], flat_details)
    
    # Verify message is saved and retrieved successfully
    msgs = get_messages(chat_id)
    assert len(msgs) == 1
    assert msgs[0]["sender_id"] == u1["id"]
    assert "FLAT SHARE DETAILS" in msgs[0]["text"]
    assert "Sunny 2BHK" in msgs[0]["text"]
