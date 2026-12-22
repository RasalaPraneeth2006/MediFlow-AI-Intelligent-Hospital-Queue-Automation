from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_prefix="MEDIFLOW_", extra="ignore")

    database_url: str = "sqlite:///./mediflow.db"
    # Demo mode: synthetic data only, OTP returned in API response (no SMS provider).
    demo_mode: bool = True
    jwt_secret: str = "dev-only-change-me-please-32-bytes-min"
    jwt_algorithm: str = "HS256"
    access_token_minutes: int = 60
    otp_ttl_seconds: int = 300
    otp_max_attempts: int = 5
    otp_requests_per_window: int = 3
    otp_window_seconds: int = 600
    login_attempts_per_window: int = 10
    login_window_seconds: int = 900
    cors_origins: list[str] = ["http://localhost:3000", "http://127.0.0.1:3000"]
    version: str = "0.1.0"
    # AI Patient Assistant configuration
    ai_daily_query_limit: int = 30
    ai_provider: str = "auto"  # auto | ollama | local
    ollama_base_url: str = "http://localhost:11434"
    ollama_model: str = "qwen2.5:7b"
    ollama_timeout_seconds: float = 20.0


@lru_cache
def get_settings() -> Settings:
    return Settings()
