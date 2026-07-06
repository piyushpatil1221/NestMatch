<p align="center">
  <h1 align="center">🏠 NestMatch</h1>
  <p align="center">
    <strong>Privacy-First Flat Search & Co-Seeker Matching Agent</strong>
  </p>
  <p align="center">
    An intelligent AI concierge that helps users discover rental properties and find compatible co-seekers while preserving complete privacy through AI agents, deterministic matching, real-time chat, and double-consent information sharing.
  </p>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Python-3.10+-3776AB?style=for-the-badge&logo=python&logoColor=white" alt="Python">
  <img src="https://img.shields.io/badge/React-61DAFB?style=for-the-badge&logo=react&logoColor=black" alt="React">
  <img src="https://img.shields.io/badge/FastAPI-009688?style=for-the-badge&logo=fastapi&logoColor=white" alt="FastAPI">
  <img src="https://img.shields.io/badge/Google_Gemini-886FBF?style=for-the-badge&logo=googlegemini&logoColor=white" alt="Gemini">
  <img src="https://img.shields.io/badge/Vite-646CFF?style=for-the-badge&logo=vite&logoColor=white" alt="Vite">
  <img src="https://img.shields.io/badge/License-MIT-green?style=for-the-badge" alt="License">
</p>

---

## 📋 Table of Contents

- [Overview](#-overview)
- [Architecture](#-architecture)
- [Features](#-features)
- [Project Structure](#-project-structure)
- [Installation](#-installation)
- [Configuration](#-configuration)
- [Running](#-running)
- [Testing](#-testing)
- [Privacy & Double-Consent Design](#-privacy--double-consent-design)
- [AI Agent Architecture](#-ai-agent-architecture)
- [Interactive Onboarding Tutorial](#-interactive-onboarding-tutorial)
- [Search Grounding & Quota Fallback](#-search-grounding--quota-fallback)
- [Future Improvements](#-future-improvements)

---

## 🌟 Overview

**NestMatch** is a production-quality co-living application built for the **Google × Kaggle AI Agents Hackathon**. It solves a real-world housing problem: finding the right flat **and** the right flatmate — without compromising anyone's privacy.

NestMatch integrates advanced AI Agent design patterns, including multi-agent routing, Gemini Function Calling, structured output generation, prompt injection protection, real-time local database sync, dynamic chatrooms, and double-consent coordinate disclosures.

---

## 🏗 Architecture

```
┌─────────────────────────────────────────────┐
│          React Frontend (Vite)              │
│                Components                   │
└──────────────────┬──────────────────────────┘
                   │ REST API (fetch)
┌──────────────────▼──────────────────────────┐
│           FastAPI Backend                   │
│              server.py                      │
└──────────────────┬──────────────────────────┘
                   │
         ┌─────────▼─────────┐
         │  Privacy Guardian  │  ← Scans EVERY message
         │  (Layer 1: Rules)  │
         │  (Layer 2: LLM)   │
         └─────────┬─────────┘
                   │ safe?
         ┌─────────▼─────────┐
         │   Router Agent     │  ← Classifies intent
         │  SEARCH|MATCH|BOTH │
         └────┬─────────┬────┘
               │         │
     ┌─────────▼──┐ ┌────▼────────┐
     │  Search    │ │   Match     │
     │  Agent     │ │   Agent     │
     │            │ │             │
     │ Gemini FC  │ │  Gemini FC  │
     └─────┬──────┘ └──────┬─────┘
           │               │
     ┌─────▼──────┐ ┌──────▼─────┐
     │ search_    │ │ find_      │
     │ listings() │ │ matches()  │
     │ (Tool)     │ │ (Tool)     │
     └────────────┘ └────────────┘
           │               │
     ┌─────▼───────────────▼─────┐
     │    SQLite database        │  ← Persistence Store
     │     (nestmatch.db)        │    (Users, Chats, Messages)
     └───────────────────────────┘
```

---

## ✨ Features

### 🔍 Smart Property Search & Fallback
- Natural language queries: *"2BHK in Powai under 40K next month"*
- Gemini Function Calling extracts parameters automatically.
- **Quota / 429 Fallback**: If the Google Search Grounding API reaches rate limits, the search agent automatically falls back to generating high-quality Mumbai listings dynamically via standard Gemini LLM content generation, ensuring the search never crashes.

### 🤝 Co-Seeker Matching
- **10-point compatibility algorithm** covering:
  - Locality overlap (+2)
  - Budget overlap (+2)
  - BHK match (+1)
  - Move-in timing (+1)
  - Roommate preference (+1)
  - Lifestyle tags (+2, capped)
- Results ranked with detailed compatibility breakdowns.

### 💬 Real-Time Chat & Sharing
- Interactive chatrooms between co-seekers or owner listings.
- Shared properties can be "liked" or "rejected" directly in-chat by both seekers.
- Mutual consent updates automatically when both click like, showing prompt buttons to contact the owner directly.

### 🔒 Double-Consent Privacy System
- Seeker emails and phone numbers are redacted.
- Contact coordinates are decrypted and revealed only when both parties mutually click the **"Connect"** button.
- Local SQLite persistence stores the state of consent atomically.

### 🕶️ Persistent Dark Mode & Tutorial
- Persistent Dark Mode synced across the app and toggled in the header.
- **Interactive Tutorial Tour** using spotlights to guide first-time users step-by-step through the workspace interface.

---

## 📁 Project Structure

```
nestmatch/
├── server.py                     # FastAPI backend (endpoints & router orchestration)
├── requirements.txt              # Python dependencies
├── .env.example                  # Environment template
├── README.md                     # Setup instructions & developer guide
├── .vscode/
│   └── settings.json             # Workspace settings
│
├── agents/                       # AI Agent layer
│   ├── router.py                 # Intent classifier (SEARCH/MATCH/BOTH/UNCLEAR)
│   ├── search_agent.py           # Property search (Gemini Grounding + LLM Fallback)
│   ├── match_agent.py            # Co-seeker matching with profile filters
│   └── privacy_guardian.py       # Two-layer security scanner
│
├── tools/                        # Business logic
│   ├── listing_tools.py          # search_listings() tool schemas
│   └── match_tools.py            # find_matches() scoring algorithms
│
├── utils/                        # Shared utilities
│   ├── database.py               # SQLite database initializer, queries, migrations
│   ├── logger.py                 # console + file logs
│   └── helpers.py                # helper utilities
│
├── data/                         # Initial JSON seed datasets
│   ├── listings.json             # Seed listings
│   └── seekers.json              # Seed seekers
│
├── tests/                        # Offline pytest test suite (80 unit tests)
│
└── frontend/                     # React application (Vite)
    ├── package.json
    └── src/
        ├── App.jsx               # Navigation, state machine, modals
        ├── index.css             # Vanilla CSS design system
        └── components/
            ├── TutorialTour.jsx  # Spotlight tour overlay
            ├── ChatRoom.jsx      # Double-consent chatbox
            ├── Sidebar.jsx       # Side-navigation & Recent Chats list
            └── Hero.jsx          # Feature guide cards
```

---

## 🚀 Installation

### Prerequisites
- **Python 3.10** or higher
- **Node.js 18+** and npm
- A Google Gemini API key ([get one here](https://aistudio.google.com/app/apikey))

### Setup Steps

1. **Clone the repository**:
   ```bash
   git clone https://github.com/piyushpatil1221/NestMatch.git
   cd NestMatch
   ```

2. **Setup the Python Backend**:
   ```bash
   python -m venv .venv
   source .venv/bin/activate    # Linux/Mac
   # .venv\Scripts\activate     # Windows
   pip install -r requirements.txt
   ```

3. **Setup the React Frontend**:
   ```bash
   cd frontend
   npm install
   cd ..
   ```

---

## ⚙️ Configuration

Create your environment configuration file:
```bash
cp .env.example .env
```

Edit the `.env` file to add your Gemini API key:
```env
GEMINI_API_KEY=your_actual_gemini_api_key_here
GEMINI_MODEL=gemini-2.5-flash
LOG_LEVEL=INFO
```

---

## ▶️ Running the Application

To run the application, open **two separate terminal shells**:

### Terminal 1: Start Backend (FastAPI + SQLite Initialization)
```bash
source .venv/bin/activate
uvicorn server:app --reload --port 8000
```
*On initial boot, NestMatch automatically creates the SQLite database (`data/nestmatch.db`) and seeds it from `data/seekers.json` and `data/listings.json`.*

### Terminal 2: Start Frontend (Vite Dev Server)
```bash
cd frontend
npm run dev
```

Open your browser and navigate to `http://localhost:5173`.
To explore the API documentation, open `http://localhost:8000/docs` (Swagger UI).

---

## 🧪 Testing

The unit test suite runs completely offline with mocked Gemini responses to verify all matching algorithms, database migrations, and double-consent redaction logic.

```bash
# Run all tests
pytest -q
```
*Total: **80 tests passing**.*

---

## 🔒 Privacy & Double-Consent Design

NestMatch enforces privacy programmatically rather than by policy constraints:
1. **Data Redaction**: Personally Identifiable Information (PII) is automatically stripped from profiles before being fed to Gemini models.
2. **Double-Consent Reveal**: Emails and phone numbers are encrypted. Clicking the **"Connect"** button registers consent. Only when both parties mutually consent are contact details revealed.
3. **Privacy Guardian**: All search queries are evaluated by a two-layer classifier to prevent prompt injection, role-play bypass, and data leaks.

---

## 🤖 AI Agent Architecture

- **Router Agent**: Analyzes user input to dispatch queries to `SEARCH`, `MATCH`, or `BOTH` pipelines.
- **Search Agent**: Formulates queries and fetches listings (using Gemini Grounding with standard LLM fallback).
- **Match Agent**: Calculates compatibility indices and returns matched co-seekers.
- **Privacy Guardian**: An inline safety layer scanning queries to prevent malicious system instruction bypasses.

---

## 🎬 Interactive Onboarding Tutorial

When a user logs in for the first time, `localStorage` triggers an onboarding walkthrough. The overlay calculates spotlight coordinates around the active screen elements and guides the user through the interface:
- **Flats search** navigation.
- **Flatmate matching** compatibility cards.
- **Dashboard** alerts and listing forms.
- **Connection chatrooms**.

---

## 🔮 Search Grounding & Quota Fallback

Because Google Search Grounding can hit strict rate limits under standard project quotas, the `SearchAgent` has a built-in recovery logic. If the search grounding tool raises a rate-limit exception (`429 RESOURCE_EXHAUSTED`), the agent automatically handles it by generating highly realistic Mumbai listing profiles via standard Gemini LLM content generation, keeping the search active and crash-free.

---

## 📄 License

This project is licensed under the MIT License.

---

<p align="center">
  Built with ❤️ for the <strong>Google × Kaggle AI Agents Hackathon</strong>
  -ameyvichave,piyushpatil
</p>
