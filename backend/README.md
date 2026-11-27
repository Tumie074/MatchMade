# Match Made back end (v0.3)

FastAPI + SQLAlchemy on Thami's PostgreSQL schema, with a Neo4j knowledge graph kept in sync.
Zero cost: everything runs locally. See the root README for Docker and quick-start setup.

## Run it

See the [root README](../README.md): Option A (SQLite, no Docker) or Option B (Docker: PostgreSQL,
Neo4j, API and graph sync). Settings live in the repo-root `.env` (copy `.env.example`).

Useful commands (from `backend/`):

| Command | What it does |
|---|---|
| `python -m app.migrate` | Apply `database/postgres` migrations in order (PostgreSQL only; safe to repeat) |
| `python -m app.seed` | Load the fictional demo data (safe to repeat) |
| `python -m app.seed --reset --yes` | Wipe everything and reload the demo (for rehearsals) |
| `python -m uvicorn app.main:app --reload` | Start the API at http://127.0.0.1:8000/docs |
| `python -m app.graph_sync --init --watch` | Set up Neo4j and keep it in sync (needs `NEO4J_URI`) |
| `python ..\pipeline\extract_rules.py` | Try the AI advert reader (needs Ollama) |

## Tests

```bash
cd backend && python -m pytest     # 47 tests on SQLite
# The same tests on PostgreSQL with the real migrations:
TEST_DATABASE_URL=postgresql+psycopg://user:pass@localhost:5432/matchmade_test python -m pytest
```

## Layout

| Path | What it is | Owner |
|---|---|---|
| `app/engine/matching.py` | Rule checks: yes / no / check needed, readiness, document age | Tumie, Thoriso |
| `app/engine/unlock.py` | Unlock ranking (BR-07) | Tumie, Thoriso |
| `app/models.py` | ORM mapping of the SQL schema in `database/postgres/migrations` | Thami |
| `app/migrate.py` | Applies the SQL migrations | Thami |
| `app/graph_sync.py` | Outbox worker that mirrors listings into Neo4j | Thami |
| `app/extraction.py` | AI advert reader (Ollama) | Tumie |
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
| `POST /me/certificates` | "I've done this": add a certificate, get the new matches back | Youth | FR-09 |
| `DELETE /me/certificates/{name}` | Undo a certificate | Youth | |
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
- **Sign-in rate limit:** 10 attempts per minute per IP address (`LOGIN_RATE_LIMIT_PER_MINUTE`).
- **Thami's knowledge model:** an IT student matches an ICT rule (SUBFIELD_OF), an area gives its
  province (IN_PROVINCE), certificates teach skills (TEACHES), qualifications are stored as NQF levels.
- **POPIA delete:** personal data is deleted; the account is anonymised and the consent record is kept, revoked.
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

## Schema changes

Never edit an applied migration. Add a new file, e.g. `database/postgres/migrations/003_something.sql`,
update `app/models.py` to match, and run the tests on PostgreSQL.

## Next stages

1. Document file upload to MinIO with short-lived links.
2. A scheduled collector that feeds adverts into the extractor.
3. Web push reminders (hourly job, BR-11) and new-match alerts.
4. CV drafts and interview practice (Ollama).
5. Partner portal: listings and consenting eligible applicants (FR-19, FR-20, BR-13).
6. Rate limiting (`slowapi`) and Alembic migrations.
