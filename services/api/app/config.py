from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """All configuration comes from environment variables (see .env.example)."""

    # The repo-root .env (running the API from services/api), then a local one.
    model_config = SettingsConfigDict(env_file=("../../.env", ".env"), extra="ignore")

    database_url: str = "postgresql+psycopg://sannidhi:sannidhi@localhost:5432/sannidhi"
    cors_origins: str = "*"
    seed_demo_data: bool = True
    # Language model: any one provider is enough (see app.llm).
    llm_provider: str = ""  # anthropic | openai | gemini | openrouter; empty = first with a key
    llm_model: str = ""  # empty = the provider's default
    llm_summary_model: str = ""
    anthropic_api_key: str = ""
    openai_api_key: str = ""
    gemini_api_key: str = ""
    openrouter_api_key: str = ""
    # Sannidhi's voice in calls (see app.tts): openai | gemini | sarvam; empty = the
    # device's own voice. VOICE_NAME is the character; empty = the provider's default.
    voice_provider: str = ""
    voice_name: str = ""
    voice_model: str = ""
    sarvam_api_key: str = ""
    # Wispr Flow writes call transcripts first (app.stt); Sarvam, OpenAI, Gemini follow.
    wispr_api_key: str = ""
    # Encrypts API keys saved from the admin page (open to all for now; a token check on
    # that page comes back later). Empty = a built-in secret: set one on a real server.
    admin_token: str = ""


@lru_cache
def get_settings() -> Settings:
    return Settings()
