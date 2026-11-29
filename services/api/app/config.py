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

    @property
    def live_ai(self) -> bool:
        """True when a language model is configured; otherwise demo mode."""
        keys = {"anthropic": self.anthropic_api_key, "openai": self.openai_api_key,
                "gemini": self.gemini_api_key, "openrouter": self.openrouter_api_key}
        wanted = self.llm_provider.strip().lower()
        return bool(keys.get(wanted)) if wanted else any(keys.values())


@lru_cache
def get_settings() -> Settings:
    return Settings()
