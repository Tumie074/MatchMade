# Match Made back end (v0.2)

FastAPI + SQLAlchemy, following the Technical Specification v0.2. Zero cost: everything runs locally.

## Run it

**Quick start (SQLite, no Docker):**

```bash
cd backend
python -m venv .venv
source .venv/bin/activate          # Windows: .venv\Scripts\activate
pip install -r requirements.txt
cp ../.env.example .env            # then set JWT_SECRET and ADMIN_PASSWORD
python -m app.seed                 # fictional demo data
uvicorn app.main:app --reload
```

**With PostgreSQL (Docker):** from the repo root, `docker compose up --build`.

Open http://127.0.0.1:8000/docs, click **Authorize**, and sign in as the demo user:
`thandi@demo.matchmade.local` / `thandi-demo-2026`.

Keep `DEMO_TODAY=2026-11-14` in `.env` so the fictional listings stay open.

## Tests

```bash
cd backend && pytest        # 31 tests: rule engine, Unlock ranking and every endpoint
```

## Layout

| Path | What it is | Owner |
|---|---|---|
| `app/engine/matching.py` | Rule checks: yes / no / check needed, readiness, document age | Tumie, Thoriso |
| `app/engine/unlock.py` | Unlock ranking (BR-07) | Tumie, Thoriso |
| `app/models.py` | Database tables | Thami |
| `app/schemas.py` | API request and response shapes (the front-end contract) | Everyone |
| `app/routers/` | Endpoints: `auth`, `me`, `opportunities`, `admin` | Tumie, Thoriso |
| `app/security.py` | Passwords, JWT, role checks | Tumie |
| `app/seed.py`, `data/demo_data.json` | Fictional demo data and the Unlock graph | Thami |

## Endpoints

| Method and path | Purpose | Role | Spec |
|---|---|---|---|
| `POST /auth/register` | Create a youth or founder account | Public | FR-01 |
| `POST /auth/login` | Get an access token (form: `username`, `password`) | Public | |
| `POST /consent` | Record POPIA consent | Youth | FR-01 |
| `GET/PUT /me/profile` | Read or update the profile | Youth | FR-02 |
| `GET /me/export` | Download everything we hold | Youth | FR-03 |
| `DELETE /me` | Delete account and all data | Youth | FR-03 |
| `GET/POST/DELETE /me/documents` | Document records and certification dates | Youth | FR-08 |
| `GET /me/matches?type=&province=&closes_before=&mode=&free_only=` | Qualify, check needed, near misses | Youth | FR-04–06 |
| `GET /opportunities/{id}` | Rules met and not met, documents, readiness | Youth | FR-07 |
| `GET /me/unlock` | Ranked next steps | Youth | FR-09, BR-07 |
| `GET /me/unlock/graph` | Nodes and edges for the graph view | Youth | FR-22 |
| `GET /me/saved`, `POST/DELETE /me/saved/{id}` | Saved items with reminder dates | Youth | BR-11 |
| `GET /me/saved/{id}/calendar.ics` | Calendar file for the closing date | Youth | FR-14 |
| `POST /opportunities/{id}/reports` | Report a listing; hidden at 3 reports | Youth | FR-12, BR-10 |
| `POST /admin/extract` | Paste an advert; local AI turns it into rules and saves a pending listing | Admin | FR-18, BR-04 |
| `GET /admin/review-queue` | Pending, low-confidence and reported listings | Admin | FR-21 |
| `POST /admin/listings/{id}/decision` | Publish or block, written to the audit log | Admin | BR-08, BR-09 |

## Opportunity types

Jobs, learnerships, bursaries, internships, graduate programmes and funding, plus **hackathons,
competitions, short courses, workshops, volunteering and fellowships**. Events also carry
`starts_on`, `ends_on`, `mode` (in person, online, hybrid) and `cost_zar` (0 = free). A ticket
price for an event is shown to the user; a fee to *apply* for a job is still blocked (BR-08).

## Business rules in the code

- **BR-02/03:** a user qualifies only if every rule passes; missing profile data gives *check needed*, never a guessed yes.
- **BR-05:** readiness = (rules passed + documents ready) ÷ (rules + documents).
- **BR-06:** certified copies are valid for the advert's period, else 90 days.
- **BR-07:** Unlock re-runs the rule engine with each candidate certificate; ranked by doors opened, then cost, then time.
- **BR-08/09:** fee-asking or unverified listings can't be published.
- **BR-10:** 3 reports hide a listing until an admin reviews it.
- **BR-12:** closed listings are never shown.
- Age uses birth year only, so a borderline age gives *check needed* instead of a guess.

## The AI advert reader (Ollama)

1. Install Ollama and run `ollama pull llama3.2:3b`.
2. Try it on its own: `python ../pipeline/extract_rules.py` (from `backend/`).
3. In the API: sign in as admin, `POST /admin/extract` with the advert text. It creates a
   **pending** listing. Check the rules and the closing date on the official site, then
   `POST /admin/listings/{id}/decision` with `{"action": "publish", "verified_on": "YYYY-MM-DD"}`.

Safeguards: the advert is treated as data, the answer must fit a fixed form, numbers the advert
doesn't contain get low confidence and go to review, and fee keywords are caught even if the AI
misses them.

## Next stages

1. Document file upload to MinIO with short-lived links.
2. A scheduled collector that feeds adverts into the extractor.
3. Web push reminders (hourly job, BR-11) and new-match alerts.
4. CV drafts and interview practice (Ollama).
5. Partner portal: listings and consenting eligible applicants (FR-19, FR-20, BR-13).
6. Rate limiting (`slowapi`) and Alembic migrations.
