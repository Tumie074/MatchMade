"""Settings, read from environment variables or a .env file (never committed)."""

from __future__ import annotations

from datetime import date
from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    # Repo-root .env, then backend/.env. Empty values (e.g. "DEMO_TODAY=") mean "use the default".
    model_config = SettingsConfigDict(env_file=("../.env", ".env"), extra="ignore", env_ignore_empty=True)

    # SQLite works with no setup; docker-compose sets a PostgreSQL URL.
    database_url: str = "sqlite:///./matchmade.db"

    # "production" turns on the safety checks in app.main (real secrets required, HTTPS-only headers).
    environment: str = "development"

    jwt_secret: str = "dev-only-change-me"
    jwt_algorithm: str = "HS256"
    access_token_minutes: int = 30
    login_rate_limit_per_minute: int = 10  # per IP address; 0 turns it off

    # Front-end origins allowed to call the API (comma-separated), e.g. the GitHub Pages URL.
    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173,http://localhost:4173"

    # Business-rule defaults from the Functional Specification (team to confirm).
    certified_copy_default_days: int = 90         # BR-06
    report_hide_threshold: int = 3                # BR-10
    extraction_confidence_threshold: float = 0.8  # BR-04
    reminder_days: str = "7,3,1"                  # BR-11
    feedback_due_days: int = 7                    # partners reply to every applicant this long after closing

    # Neo4j knowledge graph (optional). Empty = run without it.
    neo4j_uri: str = ""
    neo4j_user: str = "neo4j"
    neo4j_password: str = ""

    privacy_policy_version: str = "2026-11"

    # Local AI (Ollama). Free and offline.
    ollama_url: str = "http://localhost:11434"
    ollama_model: str = "llama3.2:3b"
    ollama_timeout_seconds: int = 180

    # Normally empty: the seed moves demo dates to match the real date. Set it only to freeze
    # "today" for the API (e.g. DEMO_TODAY=2026-11-14 with data seeded for that day).
    demo_today: date | None = None

    # Encryption at rest for photos and introduction videos (AES-256-GCM). A base64 32-byte key:
    #   python -c "import secrets,base64;print(base64.urlsafe_b64encode(secrets.token_bytes(32)).decode())"
    # Empty in development: a key is derived from JWT_SECRET. Required in production.
    data_encryption_key: str = ""

    # "Sign in with Google": the OAuth client ID from Google Cloud Console. Empty = the button is hidden.
    google_client_id: str = ""

    # First admin account, created by `python -m app.seed`.
    admin_email: str = "admin@matchmade.local"
    admin_password: str = ""

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]

    @property
    def reminder_day_list(self) -> list[int]:
        return [int(d) for d in self.reminder_days.split(",") if d.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()


def today() -> date:
    """The date the app treats as today. A FastAPI dependency, so tests can override it."""
    return get_settings().demo_today or date.today()
