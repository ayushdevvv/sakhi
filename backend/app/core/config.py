from functools import lru_cache
from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    app_name: str = "Sangath API"
    environment: str = "development"
    api_v1_prefix: str = "/api/v1"
    secret_key: str = "CHANGE_ME_BEFORE_DEPLOYMENT_USE_AT_LEAST_32_RANDOM_BYTES"
    access_token_expire_minutes: int = 720
    database_url: str = "sqlite:///./sangath.db"
    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173"
    frontend_url: str = "http://localhost:5173"
    upload_dir: str = "./uploads"
    max_upload_mb: int = 12
    langgraph_checkpoint_url: str | None = None
    langgraph_strict_msgpack: bool = True
    groq_api_key: str | None = None
    groq_model: str = "llama-3.3-70b-versatile"
    bhashini_inference_key: str | None = None
    bhashini_pipeline_config: str | None = None
    bhashini_compute_url: str = "https://dhruva-api.bhashini.gov.in/services/inference/pipeline"
    data_gov_api_key: str | None = None
    nrlm_resource_id: str | None = None
    demo_mode: bool = True
    seed_demo: bool = True
    # Enables a synthetic, read-only public workspace in production. It never
    # grants unauthenticated access to real tenant data or write operations.
    public_workspace_mode: bool = False
    trusted_proxy_headers: bool = False
    session_cookie_secure: bool = True
    smtp_host: str | None = None
    smtp_port: int = 587
    smtp_user: str | None = None
    smtp_password: str | None = None
    smtp_from: str | None = None

    @field_validator("secret_key")
    @classmethod
    def validate_secret_key(cls, value: str) -> str:
        if len(value) < 32:
            raise ValueError("SECRET_KEY must contain at least 32 characters")
        return value

    @property
    def cors_list(self) -> list[str]:
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]

    @property
    def is_production(self) -> bool:
        return self.environment.lower() == "production"


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
