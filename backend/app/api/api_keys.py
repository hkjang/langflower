# API Keys Router

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from typing import List
import uuid
import secrets as secret_lib
import hashlib
from datetime import datetime

from app.core.database import get_db
from app.core.rbac import require_viewer, require_editor, require_admin
from app.models.database import APIKey as APIKeyModel, User
from app.schemas.schema import APIKeyCreate, APIKey, APIKeyWithSecret

router = APIRouter()


def hash_api_key(key: str) -> str:
    return hashlib.sha256(key.encode()).hexdigest()


def generate_api_key() -> tuple[str, str]:
    full_key = f"lf_live_{secret_lib.token_urlsafe(32)}"
    key_prefix = full_key[:12]
    return full_key, key_prefix


@router.get("/", response_model=List[APIKey])
async def list_api_keys(
    project_id: str = None, skip: int = 0, limit: int = 100,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_viewer)
):
    """List all API keys"""
    query = select(APIKeyModel)
    if project_id:
        query = query.where(APIKeyModel.project_id == project_id)
    query = query.offset(skip).limit(limit).order_by(APIKeyModel.created_at.desc())
    result = await db.execute(query)
    return result.scalars().all()


@router.post("/", response_model=APIKeyWithSecret, status_code=status.HTTP_201_CREATED)
async def create_api_key(
    api_key: APIKeyCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_editor)
):
    """Create a new API key"""
    full_key, key_prefix = generate_api_key()
    key_hash = hash_api_key(full_key)

    db_api_key = APIKeyModel(
        id=str(uuid.uuid4()), project_id=api_key.project_id,
        key_hash=key_hash, key_prefix=key_prefix, name=api_key.name,
        permissions=api_key.permissions, rate_limit=api_key.rate_limit,
        ip_whitelist=api_key.ip_whitelist, expires_at=api_key.expires_at,
        created_by=current_user.id,
    )
    db.add(db_api_key)
    await db.commit()
    await db.refresh(db_api_key)

    return APIKeyWithSecret(**db_api_key.__dict__, secret=full_key)


@router.get("/{api_key_id}", response_model=APIKey)
async def get_api_key(
    api_key_id: str,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_viewer)
):
    result = await db.execute(select(APIKeyModel).where(APIKeyModel.id == api_key_id))
    api_key = result.scalar_one_or_none()
    if not api_key:
        raise HTTPException(status_code=404, detail="API key not found")
    return api_key


@router.delete("/{api_key_id}", status_code=status.HTTP_204_NO_CONTENT)
async def revoke_api_key(
    api_key_id: str,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_admin)
):
    result = await db.execute(select(APIKeyModel).where(APIKeyModel.id == api_key_id))
    api_key = result.scalar_one_or_none()
    if not api_key:
        raise HTTPException(status_code=404, detail="API key not found")
    api_key.is_active = False
    await db.commit()
    return None


@router.post("/verify")
async def verify_api_key(key: str, db: AsyncSession = Depends(get_db)):
    """Verify an API key and return the associated project"""
    key_hash = hash_api_key(key)
    result = await db.execute(
        select(APIKeyModel).where(APIKeyModel.key_hash == key_hash, APIKeyModel.is_active == True)
    )
    api_key = result.scalar_one_or_none()
    if not api_key:
        raise HTTPException(status_code=401, detail="Invalid API key")
    if api_key.expires_at and api_key.expires_at < datetime.utcnow():
        raise HTTPException(status_code=401, detail="API key has expired")
    api_key.last_used_at = datetime.utcnow()
    await db.commit()
    return {"valid": True, "project_id": api_key.project_id, "permissions": api_key.permissions, "rate_limit": api_key.rate_limit}
