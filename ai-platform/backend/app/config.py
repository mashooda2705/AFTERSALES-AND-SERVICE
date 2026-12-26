"""Environment-based settings. Secrets come only from the environment or .env."""
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    secret_key: str = "dev-only-change-me"
    database_url: str = "sqlite:///./data/platform.db"
    registration: str = "first"  # "first" or "open"
    cookie_secure: bool = False
    cors_origins: str = "http://localhost:5173"
    session_hours: int = 72

    # Providers (empty = disabled)
    ollama_url: str = "http://localhost:11434"
    gemini_api_key: str = ""
    groq_api_key: str = ""
    openrouter_api_key: str = ""
    cloudflare_account_id: str = ""
    cloudflare_api_token: str = ""

    # Local safety caps (requests). Kept below each provider's published free
    # allowance so the platform stops itself before the provider does.
    gemini_rpm: int = 8
    gemini_rpd: int = 900
    groq_rpm: int = 8
    groq_rpd: int = 90
    openrouter_rpm: int = 15
    openrouter_rpd: int = 45
    cloudflare_rpm: int = 20
    cloudflare_rpd: int = 150
    ollama_rpm: int = 120
    ollama_rpd: int = 100000

    # Model name patterns that are never used, on any provider.
    blocked_model_patterns: str = "pro,ultra,image,imagen,veo,tts,audio,embedding,guard,whisper,orpheus,live"

    request_timeout_s: float = 120.0

    @property
    def cors_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]


_active: Settings | None = None


def get_settings() -> Settings:
    global _active
    if _active is None:
        _active = Settings()
    return _active


def set_settings(settings: Settings) -> None:
    global _active
    _active = settings
