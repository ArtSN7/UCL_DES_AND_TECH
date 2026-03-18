from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    app_name: str = "FunFund API"
    app_env: str = "development"
    debug: bool = True

    supabase_db_url: str = "postgresql+psycopg://postgres:postgres@localhost:5432/postgres"
    supabase_url: str = ""
    supabase_jwks_url: str = "https://example.supabase.co/auth/v1/.well-known/jwks.json"
    supabase_jwt_secret: str | None = None
    supabase_anon_key: str | None = None
    vite_supabase_anon_key: str | None = None
    supabase_audience: str | None = None
    supabase_issuer: str | None = None

    cors_origins: str = "http://localhost:8080"
    celery_broker_url: str = "redis://redis:6379/0"
    celery_result_backend: str = "redis://redis:6379/1"
    celery_timezone: str = "UTC"

    model_config = SettingsConfigDict(env_file=".env", case_sensitive=False)

    @property
    def cors_origin_list(self) -> list[str]:
        return [origin.strip() for origin in self.cors_origins.split(",") if origin.strip()]


settings = Settings()
