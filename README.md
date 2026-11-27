# Match Made

**Stop knocking on closed doors.**

Match Made is an AI opportunity matcher for young South Africans. It shows each person only the
opportunities they qualify for, explains every yes or no, and points to the one step that opens
the most new doors.

Built for the **NEMISA Hackathon 2026 · Challenge Area 02: Youth Employment and Digital Entrepreneurship**.

## The problem

Youth unemployment (ages 15–34) is 47.3%, and 3.7 million South Africans have stopped looking
for work (Stats SA, QLFS Q3 2026). The opportunities that do exist are hard to reach:

- Eligibility rules are hidden at the bottom of adverts.
- Closing dates differ between listing sites and official portals.
- Every advert needs different documents, and certified copies expire.
- Listings are scattered, cost data, and some are scams that ask for fees.

## What Match Made does

| Feature | What it answers |
|---|---|
| **Qualify** | "Do I qualify?" Yes, no or check needed, rule by rule, with the reason. |
| **Unlock** | "What's my next step?" The certificate that opens the most opportunities, free ones first. |
| **Verify** | "Is this real?" Dates checked on official sources; listings that ask for money are blocked. |
| **Readiness** | Which documents are missing or too old. |
| **Not just jobs** | Learnerships, bursaries, internships, funding, hackathons, competitions, courses, volunteering. |
| **Founder Path** | Funding young founders qualify for. |

**Everyone else lists opportunities. We read them.** A local AI turns each advert into rules;
a person reviews them; then plain rule checks decide eligibility, so every answer is explainable.

## Architecture

```mermaid
flowchart LR
    A[Advert text] --> B[Local AI: Ollama<br/>extracts rules]
    B --> C[Admin review<br/>and date check]
    C --> D[(PostgreSQL<br/>system of record)]
    D -- outbox --> E[(Neo4j<br/>knowledge graph)]
    D --> F[Rule engine<br/>yes / no / check needed]
    F --> G[API]
    G --> H[React web app]
```

- **PostgreSQL** holds users, profiles, listings, advert versions, rules, matches and consent
  (schema: `database/postgres/migrations`).
- **Neo4j** is a derived knowledge graph (fields of study, NQF levels, areas, skills,
  certificates, rules). It is updated from a transactional outbox and never holds personal data.
- **The AI never decides who qualifies.** It only extracts rules for a person to approve.

## Repository layout

```
matchmade/
├── backend/            FastAPI API, rule engine, Unlock, AI advert reader, graph sync
├── database/
│   ├── postgres/       SQL migrations (001 core schema, 002 backend alignment)
│   └── neo4j/cypher/   Graph constraints and reference seed
├── pipeline/           Try the AI advert reader from the command line
├── frontend/           Youth app (React PWA, Hlayi): live mode uses the API; demo mode runs in the browser
├── compose.yaml        PostgreSQL + Neo4j + API + graph sync
└── docs/
```

## Run it

### Option A: quick, no Docker (SQLite) — use this for the demo

You need Python 3.11+ and Node.js 20+. From the repo root, in PowerShell:

```powershell
Copy-Item .env.example .env      # set JWT_SECRET and ADMIN_PASSWORD; leave DEMO_TODAY empty

# 1. Build the youth app (once, and again after frontend changes)
cd frontend
npm install
$env:VITE_API_URL = "/"
npm run build
Remove-Item Env:VITE_API_URL
cd ..

# 2. Start the API, which also serves the app
cd backend
python -m venv .venv
.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
python -m app.seed
python -m uvicorn app.main:app --reload
```

- **The app:** http://127.0.0.1:8000/app/ → **Continue as Thandi** (live, real backend)
- **Admin:** log in with `ADMIN_EMAIL` / `ADMIN_PASSWORD` from `.env` → review queue → **Paste a new advert**
- **API docs:** http://127.0.0.1:8000/docs
- **Rehearsal reset:** `python -m app.seed --reset --yes` (demo dates always move to match today)

Working on the screens? Run `npm run dev` in `frontend/` with `$env:VITE_API_URL = "http://127.0.0.1:8000"`
for hot reload, or with no `VITE_API_URL` for demo mode (runs fully in the browser, no backend).

### Option B: everything (Docker: PostgreSQL, Neo4j, API, graph sync)

Start Docker Desktop, then from the repo root:

```powershell
Copy-Item .env.example .env      # set the passwords (see the comments in the file)
docker compose up -d --build
docker compose ps
```

- The app: http://localhost:8000/app/ · API docs: http://localhost:8000/docs
- Neo4j Browser: http://localhost:7474 (user `neo4j`, your `NEO4J_PASSWORD`).
  Try `MATCH (o:Opportunity)-[:CURRENT_VERSION]->(v)-[:HAS_RULE]->(r) RETURN o, v, r LIMIT 50`

The API applies the migrations and loads the demo data on start; the graph sync then copies
every live listing into Neo4j. `docker compose down` stops everything and keeps the data;
`docker compose down -v` deletes the databases.

### The AI advert reader

Install Ollama, run `ollama pull llama3.2:3b`, then from `backend/`:
`python ..\pipeline\extract_rules.py`. In the API, an admin uses `POST /admin/extract`.

## Tests

```powershell
cd backend
python -m pytest                 # 56 tests on SQLite
```

GitHub runs them on SQLite and on PostgreSQL 17 for every push.

## Privacy (POPIA)

Consent first (recorded with the policy version), minimal data, no ID numbers, download and
delete your data. Deleting an account removes the personal data and keeps only an anonymous,
revoked consent record as proof. Never commit `.env` or real people's details.

## Team

| Name | Role |
|---|---|
| Tumie | Back end and product |
| Thoriso | Back end: matching and Unlock |
| Thami | Data: PostgreSQL schema and Neo4j knowledge graph |
| Omphile | Front end |
| Hlayi | Front end |

See [CONTRIBUTING.md](CONTRIBUTING.md) and [backend/README.md](backend/README.md).
