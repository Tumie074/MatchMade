# API cheat sheet: the 4 demo screens

Base URL: `http://127.0.0.1:8000` · Live docs: `/docs` · Every example below is a real response
from the demo data (examples recorded as if today were 14 November 2026). Ids are UUID strings and change when you re-seed, so
always take them from a previous response.

**Auth header:** after sign-in, send `Authorization: Bearer <access_token>` on every request.
Tokens last 30 minutes; on a `401`, send the user back to sign-in.

## 1. Sign up and sign in

**Sign up:** `POST /auth/register` (JSON)

```json
{"email": "sipho@example.com", "password": "a-good-password"}
```

Response `201`:
```json
{
  "access_token": "eyJhbGciOiJIUzI1NiIs...(long token)",
  "token_type": "bearer",
  "role": "youth"
}
```

Then **record consent** before saving any profile data (POPIA): `POST /consent` with
`{"accept": true}`. Without it, profile and matches return `403`.

**Sign in:** `POST /auth/login` as **form data** (not JSON): `username` = email, `password`.

```js
const res = await fetch(`${API}/auth/login`, {
  method: "POST",
  headers: { "Content-Type": "application/x-www-form-urlencoded" },
  body: new URLSearchParams({ username: email, password }),
});
```

Response `200`:
```json
{
  "access_token": "eyJhbGciOiJIUzI1NiIs...(long token)",
  "token_type": "bearer",
  "role": "youth"
}
```

Errors: `401` wrong email or password · `409` email already registered · `429` too many tries
(wait a minute; the `Retry-After` header says how long).

**Profile:** `GET /me/profile` and `PUT /me/profile` (send the whole object back):
```json
{
  "qualification_level": "degree",
  "field_of_study": "IT",
  "average_pct": 68,
  "province": "Gauteng",
  "area": "Mamelodi",
  "birth_year": 2004,
  "employment_status": "unemployed",
  "experience_months": 0,
  "been_on_graduate_programme": false,
  "interests": [
    "cloud",
    "data"
  ],
  "certificates": [
    "Cloud Fundamentals"
  ],
  "updated_at": "2026-11-27T16:42:09.052341"
}
```
`qualification_level` is one of `matric, certificate, diploma, degree, honours, masters`.

## 2. Matches: "You qualify for 7"

`GET /me/matches` · optional filters: `?type=hackathon&province=Gauteng&closes_before=2026-12-31&mode=online&free_only=true`

Three lists: `qualify` (every rule passes), `check_needed` (profile missing something; see
`missing_profile_fields`), `near_misses` (exactly one rule fails). Show `summary` as the headline.

```json
{
  "summary": "You qualify for 7 opportunities. 1 closes within a week.",
  "qualify": [
    {
      "opportunity": {
        "id": "5c6700db-6631-48fb-9013-7617ded5fb28",
        "type": "graduate_programme",
        "title": "IT Graduate Programme 2027",
        "organisation": "Lumo Bank (fictional)",
        "province": "Gauteng",
        "closes_on": "2026-11-20",
        "official_url": "https://example.org/lumo/graduates",
        "verified_on": "2026-11-10",
        "starts_on": null,
        "ends_on": null,
        "mode": null,
        "cost_zar": 0
      },
      "result": "yes",
      "reasons": [
        {
          "field": "age_range",
          "status": "pass",
          "reason": "Age 30 or younger; you qualify."
        },
        {
          "field": "employment",
          "status": "pass",
          "reason": "Open to people who are unemployed; you are unemployed."
        },
        {
          "field": "field_of_study",
          "status": "pass",
          "reason": "Needs a qualification in IT, Computer Science or Information Systems; you studied IT."
        },
        {
          "field": "min_average",
          "status": "pass",
          "reason": "Needs an average of 65% or more; yours is 68%."
        },
        {
          "field": "no_previous_graduate_programme",
          "status": "pass",
          "reason": "Only for people who have never been on a graduate programme."
        },
        {
          "field": "qualification",
          "status": "pass",
          "reason": "Needs at least a degree (NQF 7); you have a degree."
        }
      ],
      "missing_profile_fields": [],
      "documents": [
        {
          "document_type": "cv",
          "ready": true,
          "reason": "Your cv is ready."
        },
        {
          "document_type": "certified_id_copy",
          "ready": false,
          "reason": "Your certified id copy is older than 3 months; get it recertified."
        },
        {
          "document_type": "transcript",
          "ready": true,
          "reason": "Your transcript is ready."
        }
      ],
      "readiness_pct": 89,
      "days_left": 6,
      "saved": false
    }
  ],
  "check_needed": "[...]",
  "near_misses": "[...]"
}
```

Each `reasons[].status` is `pass`, `fail` or `unknown`; show the `reason` text as it is.
`days_left` is `null` when there is no closing date.

## 3. Opportunity detail and readiness

`GET /opportunities/{id}`: same shape as one match. Use `readiness_pct` for the progress bar and
`documents[]` for the checklist (`ready: false` + `reason` = what to fix).

```json
{
  "opportunity": {
    "id": "5c6700db-6631-48fb-9013-7617ded5fb28",
    "type": "graduate_programme",
    "title": "IT Graduate Programme 2027",
    "organisation": "Lumo Bank (fictional)",
    "province": "Gauteng",
    "closes_on": "2026-11-20",
    "official_url": "https://example.org/lumo/graduates",
    "verified_on": "2026-11-10",
    "starts_on": null,
    "ends_on": null,
    "mode": null,
    "cost_zar": 0
  },
  "result": "yes",
  "reasons": [
    {
      "field": "age_range",
      "status": "pass",
      "reason": "Age 30 or younger; you qualify."
    },
    {
      "field": "employment",
      "status": "pass",
      "reason": "Open to people who are unemployed; you are unemployed."
    },
    {
      "field": "field_of_study",
      "status": "pass",
      "reason": "Needs a qualification in IT, Computer Science or Information Systems; you studied IT."
    },
    "..."
  ],
  "missing_profile_fields": [],
  "documents": [
    {
      "document_type": "cv",
      "ready": true,
      "reason": "Your cv is ready."
    },
    {
      "document_type": "certified_id_copy",
      "ready": false,
      "reason": "Your certified id copy is older than 3 months; get it recertified."
    },
    {
      "document_type": "transcript",
      "ready": true,
      "reason": "Your transcript is ready."
    }
  ],
  "readiness_pct": 89,
  "days_left": 6,
  "saved": false
}
```

Save it: `POST /me/saved/{id}` → reminder dates · Calendar: `GET /me/saved/{id}/calendar.ics`
· Report a scam: `POST /opportunities/{id}/reports` with `{"reason": "..."}`.

## 4. Unlock: the wow moment

**Next steps:** `GET /me/unlock` (ranked: most doors, then free first, then quickest)
```json
[
  {
    "name": "Cloud Fundamentals",
    "opens": 2,
    "opportunity_ids": [
      "e969e2d0-9271-4b0b-a71d-826fbf40fae3",
      "45e11e13-2d83-4ab8-990e-8aa87be1f0e6"
    ],
    "cost_zar": 0,
    "duration_hours": 20,
    "url": null,
    "skills": [
      "CLOUD"
    ]
  },
  {
    "name": "SQL for Data Analysis",
    "opens": 1,
    "opportunity_ids": [
      "314ac3a6-9efd-4c1c-a067-ca75a4a5e700"
    ],
    "cost_zar": 0,
    "duration_hours": 15,
    "url": null,
    "skills": [
      "SQL"
    ]
  },
  {
    "name": "Data Analytics Basics",
    "opens": 1,
    "opportunity_ids": [
      "314ac3a6-9efd-4c1c-a067-ca75a4a5e700"
    ],
    "cost_zar": 500,
    "duration_hours": 40,
    "url": null,
    "skills": [
      "SQL",
      "EXCEL"
    ]
  }
]
```

**The button "I've done this":** `POST /me/certificates` with `{"name": "Cloud Fundamentals"}`
returns the **new matches** in the same shape as `GET /me/matches`, so redraw the list from it:
```json
{
  "summary": "You qualify for 9 opportunities. 1 closes within a week.",
  "qualify": "[... now includes the 2 internships ...]"
}
```
Undo (handy in rehearsals): `DELETE /me/certificates/Cloud Fundamentals`.

**Graph view:** `GET /me/unlock/graph` → nodes and edges for a simple graph library
```json
{
  "nodes": [
    {
      "id": "you",
      "label": "You",
      "type": "you"
    },
    {
      "id": "cert-0",
      "label": "Cloud Fundamentals",
      "type": "certificate"
    },
    {
      "id": "opp-e969e2d0-9271-4b0b-a71d-826fbf40fae3",
      "label": "Cloud Engineering Internship",
      "type": "opportunity"
    },
    {
      "id": "opp-45e11e13-2d83-4ab8-990e-8aa87be1f0e6",
      "label": "Data Analyst Internship",
      "type": "opportunity"
    },
    "..."
  ],
  "edges": [
    {
      "source": "you",
      "target": "cert-0",
      "type": "next_step"
    },
    {
      "source": "cert-0",
      "target": "opp-e969e2d0-9271-4b0b-a71d-826fbf40fae3",
      "type": "opens"
    },
    {
      "source": "cert-0",
      "target": "opp-45e11e13-2d83-4ab8-990e-8aa87be1f0e6",
      "type": "opens"
    },
    "..."
  ]
}
```

## 5. Recruiter portal and applications

Partner accounts have role `partner` (the app calls it "recruiter") and belong to one partner organisation.
Partners only ever see **counts** of candidates, until a person applies and agrees to share their profile
with that partner (`POST /consent` with `consent_type: "partner_share"` and the listing id).

| Who | Call | What it does |
| --- | --- | --- |
| Youth | `POST /me/applications/{opportunity_id}` | "I've applied". Partner listings need `partner_share` consent first (409 otherwise). |
| Youth | `GET /me/applications` | Every tracked application, with `interview`, `feedback`, `feedback_due_on`, `overdue`. |
| Partner | `GET /partner/overview` | Listings, pre-screened applicants, anonymous pool counts, feedback stats, `can_post`. |
| Partner | `POST /partner/preview` `{rules}` | How many candidates already qualify for these rules (counts only). |
| Partner | `POST /partner/listings` | Post a role. Goes live at once. 409 while feedback is overdue; 422 if the advert asks for money. |
| Partner | `POST /partner/listings/{id}/invite` | Records an invite to everyone who qualifies (delivery comes with the notification worker). |
| Partner | `POST /partner/applications/{id}/status` | `shortlisted`, `interview` (date + Teams/Meet link or address), or `unsuccessful` / `successful` (feedback: a reason + 40 characters). |

Feedback is due `FEEDBACK_DUE_DAYS` (default 7) after the listing closes. Rules use the engine's fields, plus
`min_experience_months` (operator `gte`):

```json
POST /partner/listings
{
  "title": "Junior Data Engineer", "type": "job", "level": "junior", "closes_on": "2026-12-10",
  "pay": "R25 000 / month",
  "rules": [
    {"field": "field_of_study", "operator": "in", "value": ["Computer Science"]},
    {"field": "qualification", "operator": "gte", "value": "degree"},
    {"field": "min_experience_months", "operator": "gte", "value": 12},
    {"field": "location", "operator": "in", "value": ["Gauteng"]},
    {"field": "skill", "operator": "has", "value": "python"}
  ]
}
```

## Demo rehearsal

Reset everything between runs (from `backend/`): `python -m app.seed --reset --yes`.
Demo user: `thandi@demo.matchmade.local` / `thandi-demo-2026`.
Demo recruiter: `recruiter@demo.matchmade.local` / `recruiter-demo-2026` (Khanyisa Skills Institute, fictional).
Its Data Capturer Learnership has closed with 3 applicants still waiting for feedback, so posting is locked
until the recruiter replies. That's the feedback promise in action.
