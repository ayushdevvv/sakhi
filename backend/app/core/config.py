from functools import lru_cache
from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    app_name: str = "SakhiSarthi API"
    environment: str = "development"
    api_v1_prefix: str = "/api/v1"
    secret_key: str = "CHANGE_ME_BEFORE_DEPLOYMENT_USE_AT_LEAST_32_RANDOM_BYTES"
    access_token_expire_minutes: int = 720
    database_url: str = "sqlite:///./sakhisarthi.db"
    database_host: str | None = None
    database_port: int = 5432
    database_name: str = "sakhisarthi"
    database_user: str = "sakhisarthi"
    database_password: str | None = None
    database_sslmode: str = "disable"
    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173"
    frontend_url: str = "http://localhost:5173"
    upload_dir: str = "./uploads"
    max_upload_mb: int = 12
    langgraph_checkpoint_url: str | None = None
    langgraph_checkpoint_enabled: bool = True
    langgraph_strict_msgpack: bool = True
    # Amazon Bedrock is the only hosted language-model provider. EC2 instance
    # profiles supply temporary credentials; never configure long-lived keys.
    aws_region: str = "ap-southeast-2"
    aws_bedrock_enabled: bool = False
    bedrock_model_id: str | None = None
    aws_s3_bucket: str | None = None
    aws_s3_prefix: str = "private"
    aws_transcribe_enabled: bool = False
    aws_transcribe_role_arn: str | None = None
    aws_polly_enabled: bool = False
    demo_mode: bool = False
    seed_demo: bool = False
    # Enables a dedicated, isolated synthetic leader/member sign-in in the UI.
    # Keep false unless the synthetic demo tenant has been seeded intentionally.
    demo_accounts_enabled: bool = False
    # Enables a synthetic, read-only public workspace in production. It never
    # grants unauthenticated access to real tenant data or write operations.
    public_workspace_mode: bool = False
    trusted_proxy_headers: bool = False
    session_cookie_secure: bool = True
    aws_ses_from_email: str | None = None

    @field_validator("secret_key")
    @classmethod
    def validate_secret_key(cls, value: str) -> str:
        if len(value) < 32:
            raise ValueError("SECRET_KEY must contain at least 32 characters")
        return value

    @property
    def effective_database_url(self) -> str:
        if self.database_host and self.database_password:
            from sqlalchemy.engine import URL
            return URL.create(
                "postgresql+psycopg", username=self.database_user, password=self.database_password,
                host=self.database_host, port=self.database_port, database=self.database_name,
                query={"sslmode": self.database_sslmode} if self.database_sslmode and self.database_sslmode != "disable" else {},
            ).render_as_string(hide_password=False)
        return self.database_url

    @property
    def effective_checkpoint_url(self) -> str | None:
        if self.langgraph_checkpoint_url:
            return self.langgraph_checkpoint_url
        if self.langgraph_checkpoint_enabled and self.effective_database_url.startswith("postgresql"):
            # LangGraph's PostgresSaver uses a libpq/psycopg DSN, not SQLAlchemy's
            # driver-qualified URL (postgresql+psycopg://).
            from sqlalchemy.engine import make_url
            url = make_url(self.effective_database_url).set(drivername="postgresql")
            return url.render_as_string(hide_password=False)
        return None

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
