# Secrets Router

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from typing import List
import uuid
import base64
from datetime import datetime

from app.core.database import get_db
from app.core.rbac import require_admin
from app.models.database import Secret, User
from app.schemas.schema import SecretCreate, SecretUpdate, Secret as SecretSchema

router = APIRouter()


def encrypt_value(value: str) -> str:
    """Simple base64 encoding (in production, use proper encryption)"""
    return base64.b64encode(value.encode()).decode()


def decrypt_value(encrypted: str) -> str:
    """Simple base64 decoding (in production, use proper decryption)"""
    return base64.b64decode(encrypted.encode()).decode()


@router.get("/", response_model=List[SecretSchema])
async def list_secrets(
    project_id: str = None,
    skip: int = 0,
    limit: int = 100,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_admin)
):
    """List all secrets (without values)"""
    query = select(Secret)

    if project_id:
        query = query.where(Secret.project_id == project_id)

    query = query.offset(skip).limit(limit).order_by(Secret.created_at.desc())
    result = await db.execute(query)
    return result.scalars().all()


@router.post("/", response_model=SecretSchema, status_code=201)
async def create_secret(
    secret: SecretCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_admin)
):
    """Create a new secret"""
    encrypted_value = encrypt_value(secret.value)

    db_secret = Secret(
        id=str(uuid.uuid4()),
        project_id=secret.project_id,
        name=secret.name,
        value_encrypted=encrypted_value,
        description=secret.description,
        scope=secret.scope,
        environment=secret.environment,
    )
    db.add(db_secret)
    await db.commit()
    await db.refresh(db_secret)
    return db_secret


@router.get("/{secret_id}", response_model=SecretSchema)
async def get_secret(
    secret_id: str,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_admin)
):
    """Get a secret (without value)"""
    result = await db.execute(select(Secret).where(Secret.id == secret_id))
    secret = result.scalar_one_or_none()
    if not secret:
        raise HTTPException(status_code=404, detail="Secret not found")
    return secret


@router.get("/{secret_id}/value")
async def get_secret_value(
    secret_id: str,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_admin)
):
    """Get secret value (should be restricted in production)"""
    result = await db.execute(select(Secret).where(Secret.id == secret_id))
    secret = result.scalar_one_or_none()
    if not secret:
        raise HTTPException(status_code=404, detail="Secret not found")

    return {
        "name": secret.name,
        "value": decrypt_value(secret.value_encrypted)
    }


@router.put("/{secret_id}", response_model=SecretSchema)
async def update_secret(
    secret_id: str,
    secret_update: SecretUpdate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_admin)
):
    """Update a secret"""
    result = await db.execute(select(Secret).where(Secret.id == secret_id))
    secret = result.scalar_one_or_none()
    if not secret:
        raise HTTPException(status_code=404, detail="Secret not found")

    if secret_update.name:
        secret.name = secret_update.name
    if secret_update.description:
        secret.description = secret_update.description
    if secret_update.value:
        secret.value_encrypted = encrypt_value(secret_update.value)
        secret.last_rotated_at = datetime.utcnow()

    await db.commit()
    await db.refresh(secret)
    return secret


@router.delete("/{secret_id}", status_code=204)
async def delete_secret(
    secret_id: str,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_admin)
):
    """Delete a secret"""
    result = await db.execute(select(Secret).where(Secret.id == secret_id))
    secret = result.scalar_one_or_none()
    if not secret:
        raise HTTPException(status_code=404, detail="Secret not found")

    secret.is_active = False
    await db.commit()
    return None
