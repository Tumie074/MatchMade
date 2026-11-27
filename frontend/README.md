# Match Made — Youth PWA (frontend)

React + Vite Progressive Web App for **Match Made** (NEMISA Discothon 2026, Challenge Area 02).
Built to the *Frontend Contextual Overview v0.2*.

> Stop knocking on closed doors.

## Run it

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # production build in dist/ (~100 KB gzipped in total)
npm run preview    # serve the production build
```

### Demo mode vs live mode

| Mode | How | What happens |
|---|---|---|
| **Demo** (default) | no `VITE_API_URL` | Runs fully in the browser on Thandi's dataset (`src/api/demoData.js`). Use **Continue as Thandi** or **Open admin review queue** on the landing page. |
| **Live** | `VITE_API_URL=https://your-api.azurewebsites.net npm run build` | Calls the FastAPI backend with the endpoints in `src/api/http.js`. |

Both modes expose the **same functions** (`src/api/mock.js` and `src/api/http.js`), so the screens don't change when the backend is ready.

## Screens (overview v0.2 → code)

| # | Screen | File | Endpoints |
|---|---|---|---|
| 1 | Landing, sign-up, POPIA consent | `screens/Landing.jsx`, `Auth.jsx`, `Consent.jsx` | `POST /auth/register`, `/auth/login`, `/consent` |
| 2 | 3-minute profile builder (incl. skills) | `screens/Profile.jsx` | `GET/PUT /me/profile` |
| 3 | Home dashboard: Qualified / 1 rule away / Check | `screens/Home.jsx` | `GET /me/matches`, `GET /me/unlock` |
| 4 | Opportunity detail: rules + **why** path, documents, scam shield, change notice, partner consent, .ics | `screens/Detail.jsx` | `GET /opportunities/{id}`, `POST …/reports`, `POST/DELETE /me/saved/{id}` |
| 5 | Document vault with certification dates | `screens/Documents.jsx` | `GET/POST /me/documents`, `DELETE /me/documents/{id}` |
| 6 | **My path**: pick goals → ordered study plan (courses + qualifications) | `screens/Path.jsx` | `GET /me/path`, `POST/DELETE /me/liked/programmes/{id}` |
| — | **Calendar**: everything you like (closing dates, reminders, events, interviews, study deadlines, feedback due) | `screens/Calendar.jsx` | `GET /me/calendar`, `GET /events`, `POST/DELETE /me/liked/events/{id}` |
| — | **Applied**: application tracking + recruiter feedback | `screens/Applications.jsx` | `GET/POST /me/applications` |
| — | **Recruiter portal**: feedback is mandatory | `screens/Recruiter.jsx` | `GET /recruiter/overview`, `POST /recruiter/applications/{id}/status`, `POST /recruiter/opportunities` |
| 7 | Reminders + POPIA export/delete | `screens/Settings.jsx` | `GET/PUT /me/notification-preferences`, `GET /me/export`, `DELETE /me` |
| 8 | Admin review queue | `screens/Admin.jsx` | `GET /admin/review-queue`, `POST /admin/opportunities/{id}/decisions` |

## Recruiters: all levels, minimal effort

- **Levels:** every listing is Graduate / entry (0 years), Junior (1–2) or Intermediate (3–5). Levels set an `EXPERIENCE` rule (`min_years`, optional `field`). Applicants record years and field of experience; Home filters by level.
- **Post by pasting:** paste the advert → `extractRules()` fills title, level, NQF, fields, skills, province, average (the live API should run the AI extractor and return the same shape). Adverts that mention a fee are refused.
- **Live talent count before posting:** `POST /recruiter/pool-preview` returns how many Match Made candidates already qualify, by level, and how many are one requirement away — **counts only**, never identities.
- **Invite qualified candidates** in one tap (`POST /recruiter/opportunities/{id}/invite`). They're notified anonymously; recruiters see them only if they apply and consent.
- **Pre-screened pipeline:** every applicant already meets the rules; sorted by document readiness.
- **Feedback drafted for you:** picking a reason drafts the message (`draftFeedback()`); **Send feedback to all remaining** writes a personal message per applicant in one go.
- **Graduates aren't left behind:** when a goal's roles need experience, My path lists open internships/learnerships that build it.

## Mandatory recruiter feedback (rules the API must enforce)

1. An application can only be closed (`unsuccessful` / `successful`) **with feedback**: at least one reason and a message of 40+ characters. Recruiters can link a suggested course.
2. Every applicant gets feedback within **7 days of the closing date** (`FEEDBACK_DUE_DAYS`).
3. While any feedback is overdue, `POST /recruiter/opportunities` returns **409** — the recruiter can't post new listings.
4. Applicants see the due date, and partner listings show "Feedback guaranteed within 7 days of closing".
5. Interview invites need a date and are added to the applicant's calendar.

Recruiters only see applicants who tapped **I've applied** and consented to share their profile for that listing (BR-13). Match Made still never submits applications.

## My path (goal-based study planner)

`planPath()` in `engine.js`: for every open opportunity tagged with the goal, find the gaps a course or qualification can close (skill, NQF level, field), then greedily pick the step that unlocks the most opportunities, preferring **free and short** (cost and hours are penalised), re-checking after each step. Programmes are only suggested if the user meets their entry requirements. Rules no course can change (average, age, location, status) are listed honestly under "Out of reach for now".

## The rule engine is the spec

`src/api/engine.js` implements the shared definitions from the overview (Section 4):
`met` / `not_met` / `unknown`, Yes / No / Check needed, near miss = exactly one failed rule,
age from birth year (ambiguous year → Check needed), readiness = valid documents ÷ required documents,
and Unlock ranking (doors opened → free first → cheapest → shortest).

**Backend team:** port these functions to Python and return the same shape from `GET /me/matches`:

```json
{
  "opportunity_id": "o1",
  "result": "yes | no | check_needed",
  "near_miss": false,
  "rules": [{ "id": "r1a", "kind": "FIELD", "label": "Field: ICT", "badge": "ICT",
              "status": "met", "user_value": "Computer Science",
              "evidence_path": ["Your Computer Science", "part of ICT", "this advert asks for ICT"] }],
  "rules_met": [], "rules_failed": [], "rules_unknown": [],
  "readiness_pct": 80,
  "checklist": [{ "type": "certified_id", "max_age_days": 90, "status": "expired", "days_left": -30 }],
  "opportunity": { "id": "o1", "type": "internship", "title": "…", "org": { "name": "…" }, "closes_on": "2026-11-27", "verified_on": "…", "source": { "name": "…", "trusted": true } },
  "saved": true, "advert_version": 2, "changed_since_saved": true
}
```

Reference codes (fields, NQF levels, provinces, areas, statuses, skills, document types) are in
`src/api/reference.js` and must match the backend seed data.

## Guardrails built in

- **Low data (NFR-01–03):** system fonts, no UI or icon library, SVG art instead of photos, code-split screens. The **data meter** at the bottom of Home and Me shows usage live.
- **Offline (NFR-04):** `public/sw.js` caches the app shell and saved/match API responses (never documents or auth).
- **POPIA:** profile is locked until consent; birth year instead of ID number; export and delete in *Me*; per-listing partner consent.
- **Auth:** access token kept in memory only; refresh token expected as an `HttpOnly` cookie from FastAPI (`/auth/refresh`).
- **Accessibility:** semantic landmarks, labelled controls, status always written out (not colour only), 44px+ touch targets, focus rings, reduced-motion support.

## Demo script (2 minutes)

1. Landing → **Continue as Thandi** → "You qualify for 6 opportunities · 1 closes Friday".
2. Tap **You're 80% ready** → see each rule's *why* path (Computer Science → part of ICT ✓), the advert-change notice, and the expired certified ID with the fix.
3. Back → **1 rule away** tab → Cloud Support Internship needs *Cloud fundamentals*.
4. **Unlock** → Free Cloud Fundamentals Certificate opens 2 doors → **I've finished it** → Home now says 8.
5. **My path** → Cloud engineer: 2 free courses (32 hours) unlock 3 more opportunities. Tap the heart on a programme to put its apply-by date in the **Calendar**.
6. **Applied** → Thandi's Data Capturer feedback is **overdue**.
7. Sign out → **Open recruiter portal** → posting is locked (3 overdue). Give Thandi feedback (pick a reason — the message drafts itself — add a suggested course), then **Send feedback to all remaining** → posting unlocks. **+ Post a role** → paste an intermediate advert → **Fill in the rules for me** → see how many candidates already qualify → post → **Invite them to apply**.
8. Sign out → **Continue as Thandi** → **Applied** shows the feedback and the suggested course.
9. **Open admin review queue** → the R350-fee advert is flagged and can't be approved. (**Reset demo data** on the landing page restores everything.)

All organisations in the demo are fictional, modelled on real South African adverts. Dates are relative to today, so nothing is closed on demo day.
