# Match Made: security, encryption and listing verification

This is how Match Made protects young people's data and keeps fake adverts out. Every point here is
built into the code and covered by automated tests (`backend/tests/test_security.py`,
`test_trust.py`, `test_intro_video.py`).

## 1. How we encrypt

| Where the data is | How it's protected |
|---|---|
| **Travelling** between phone and server | **HTTPS (TLS 1.2+)** in production, terminated by the hosting platform or a reverse proxy. The server sends `Strict-Transport-Security`, so browsers refuse plain HTTP after the first visit. |
| **Passwords** | Never stored. We keep a **bcrypt** hash (salted, deliberately slow), so a stolen database doesn't reveal passwords. |
| **Sign-in sessions** | Short-lived **signed tokens** (JWT, HS256, 30 minutes). They can't be forged without the server's secret. |
| **Photos and introduction videos** (the most personal files) | **Encrypted inside the database with AES-256-GCM** (`backend/app/crypto.py`). Each file gets its own random nonce. GCM is authenticated, so a tampered file is refused rather than decrypted into garbage. Even someone with a copy of the database sees only ciphertext. |
| **The whole database on disk** | In production, the managed database's **disk encryption** (for example Azure Database for PostgreSQL or AWS RDS encryption at rest), plus encrypted backups. |
| **Secrets** (JWT secret, encryption key, database password) | Only in environment variables / `.env`, **never in Git**. In production (`ENVIRONMENT=production`), the server **refuses to start** with the development secret or without an encryption key. |

**What we don't collect also protects people:** no ID numbers (we use birth year), and no Google passwords (Google sign-in hands us a signed token, never the password).

### Other protections
- **Security headers** on every response: `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY` (no clickjacking), `Referrer-Policy`, `Permissions-Policy` (camera and mic only for our own pages), and a **Content-Security-Policy** on the app that only allows our own scripts plus Google's sign-in script.
- **Uploads are checked**: photos and videos must really be the type they claim (we check the file's first bytes), with size limits (photo 2 MB, video 20 MB).
- **Login rate limit**: 10 attempts a minute per IP address, against password guessing.
- **Access control**: young people see only their own data. Recruiters see an applicant's profile, photo and video **only for their own listing, and only while the applicant's consent to share stands**. Admins can't see photos or videos.
- **POPIA**: consent before anything is stored, a data export (`GET /me/export`), and account deletion that removes the photo, video, documents and applications.

## 2. Sign in with Google

The app shows Google's official button. Google gives the app a signed **ID token**. The server (`backend/app/security.py`) checks:
1. the **signature** against Google's published keys (RS256);
2. the token was issued **for our app** (audience = our client ID);
3. it was issued **by Google** and **hasn't expired**;
4. Google has **verified the email address**.

New Google accounts are young people's accounts, and they still give POPIA consent before any data is stored. Staff and partner accounts can't be taken over through Google; they keep password sign-in.

**Switching it on:**
1. In [Google Cloud Console](https://console.cloud.google.com/apis/credentials), create an **OAuth client ID** of type **Web application**.
2. Under **Authorised JavaScript origins**, add every address the app runs on, for example `http://localhost:5173`, `http://localhost:8010` and `http://127.0.0.1:8010`, plus your real domain later.
3. Put the client ID in the repo-root `.env`: `GOOGLE_CLIENT_ID=1234-abc.apps.googleusercontent.com`
4. Restart the backend (`docker compose up -d`). The "Sign in with Google" button appears on Log in and Sign up.

## 3. How we know listings are legitimate

Every listing passes several independent checks before a young person sees it. The listing's page shows exactly which ones it passed, under **"Why you can trust this listing"**.

1. **Verified organisations.** A recruiter's organisation must be verified by a Match Made reviewer before its listings go live:
   - the **CIPC registration number** (format `2019/123456/07`) is checked on the CIPC BizPortal: the company exists and is active;
   - the **website** belongs to the organisation;
   - the **contact email uses the website's domain** (the admin screen flags it when it doesn't), or the reviewer confirms by phone.

   Until then, every listing they post **waits in the admin review queue**. Changing the registration details sends the organisation back for review, and an admin can withdraw verification at any time.
2. **Fee scam detection.** Every advert is scanned (by the AI reader and by rules) for requests for money: "pay R350 to secure your spot", "admin fee" and so on. These are **blocked automatically**; real employers never charge to apply.
3. **A person approves pasted adverts.** Adverts found elsewhere are read by the AI, but a reviewer checks the rules and confirms the closing date on the **official source** before publishing.
4. **Young people can report.** Three reports hide a listing until a reviewer checks it again.
5. **Feedback accountability.** Partners must give every applicant feedback, and overdue feedback blocks them from posting new roles.

## 4. Settings for production (`.env`)

```
ENVIRONMENT=production
JWT_SECRET=<random, at least 32 characters>
DATA_ENCRYPTION_KEY=<base64 32 bytes>
GOOGLE_CLIENT_ID=<from Google Cloud Console>    # optional
```

Generate the secrets with:
```
python -c "import secrets; print(secrets.token_urlsafe(48))"
python -c "import secrets,base64; print(base64.urlsafe_b64encode(secrets.token_bytes(32)).decode())"
```

Keep the `DATA_ENCRYPTION_KEY` safe and backed up: photos and videos can't be decrypted without it.

In development these can stay empty. The app derives an encryption key from `JWT_SECRET` so it works out of the box, and it logs a warning.
