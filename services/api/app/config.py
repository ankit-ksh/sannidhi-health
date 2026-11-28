from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """All configuration comes from environment variables (see .env.example)."""

    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    database_url: str = "postgresql+psycopg://sannidhi:sannidhi@localhost:5432/sannidhi"
    cors_origins: str = "*"
    seed_demo_data: bool = True
    anthropic_api_key: str = ""

    @property
    def live_ai(self) -> bool:
        """True when real AI providers are configured; otherwise demo mode."""
        return bool(self.anthropic_api_key)


@lru_cache
def get_settings() -> Settings:
    return Settings()
