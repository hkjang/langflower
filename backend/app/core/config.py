from typing import Optional, List
from pydantic_settings import BaseSettings
from functools import lru_cache


class Settings(BaseSettings):
    # App
    APP_NAME: str = "Langflow Management Service"
    DEBUG: bool = True
    API_V1_PREFIX: str = "/api/v1"
    
    # Database (separate from Langflow's DB)
    DATABASE_URL: str = "sqlite+aiosqlite:///./langflow_mgmt.db"
    
    # Redis
    REDIS_URL: str = "redis://localhost:6379/0"
    
    # Security
    SECRET_KEY: str = "your-secret-key-change-in-production"
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 60 * 24  # 24 hours
    
    # Langflow API
    LANGFLOW_API_URL: str = "http://localhost:7860"
    LANGFLOW_API_KEY: Optional[str] = "sk-lM1SPnMuZWWMy7gQ7PV7mVOyH-coLcJ_yUBR4djThzU"
    
    # CORS
    BACKEND_CORS_ORIGINS: List[str] = [
        "http://localhost:3000",
        "http://localhost:3001",
        "http://localhost:3002",
        "http://localhost:3010",
        "http://localhost:3011",
        "http://localhost:8000",
        "http://localhost:8001",
        "http://localhost:8003",
    ]
    
    class Config:
        env_file = ".env"
        case_sensitive = True


@lru_cache()
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
