# Users API Router

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, or_
from typing import List
import uuid
import secrets as secret_lib
from datetime import datetime

from app.core.database import get_db
from app.core.rbac import require_admin
from app.models.database import User
from app.schemas.schema import UserResponse, UserUpdate, UserInviteCreate
from app.api.auth import hash_password

router = APIRouter()


@router.get("/", response_model=List[UserResponse])
async def list_users(
    search: str = None,
    role: str = None,
    is_active: bool = None,
    skip: int = 0,
    limit: int = 50,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_admin)
):
    """List all users in the current user's organization"""
    query = select(User).where(
        User.organization_id == current_user.organization_id
    )
    if search:
        query = query.where(
            or_(
                User.email.ilike(f"%{search}%"),
                User.full_name.ilike(f"%{search}%")
            )
        )
    if role:
        query = query.where(User.role == role)
    if is_active is not None:
        query = query.where(User.is_active == is_active)

    query = query.offset(skip).limit(limit).order_by(User.created_at.desc())
    result = await db.execute(query)
    return result.scalars().all()


@router.get("/{user_id}", response_model=UserResponse)
async def get_user(
    user_id: str,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_admin)
):
    """Get a user by ID"""
    result = await db.execute(
        select(User).where(
            User.id == user_id,
            User.organization_id == current_user.organization_id
        )
    )
    user = result.scalar_one_or_none()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    return user


@router.put("/{user_id}", response_model=UserResponse)
async def update_user(
    user_id: str,
    user_update: UserUpdate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_admin)
):
    """Update user role or active status"""
    result = await db.execute(
        select(User).where(
            User.id == user_id,
            User.organization_id == current_user.organization_id
        )
    )
    user = result.scalar_one_or_none()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")

    # Prevent non-owners from assigning owner role
    if user_update.role and user_update.role.value == "owner" and current_user.role != "owner":
        raise HTTPException(status_code=403, detail="Only owners can assign the owner role")

    # Prevent changing own role
    if user_id == current_user.id and user_update.role:
        raise HTTPException(status_code=400, detail="Cannot change your own role")

    update_data = user_update.model_dump(exclude_unset=True)
    for field, value in update_data.items():
        if field == "role" and value:
            setattr(user, field, value.value if hasattr(value, 'value') else value)
        else:
            setattr(user, field, value)

    user.updated_at = datetime.utcnow()
    await db.commit()
    await db.refresh(user)
    return user


@router.delete("/{user_id}", status_code=status.HTTP_204_NO_CONTENT)
async def deactivate_user(
    user_id: str,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_admin)
):
    """Deactivate a user (soft delete)"""
    if user_id == current_user.id:
        raise HTTPException(status_code=400, detail="Cannot deactivate yourself")

    result = await db.execute(
        select(User).where(
            User.id == user_id,
            User.organization_id == current_user.organization_id
        )
    )
    user = result.scalar_one_or_none()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")

    # Prevent deactivating owners unless you're an owner
    if user.role == "owner" and current_user.role != "owner":
        raise HTTPException(status_code=403, detail="Cannot deactivate an owner")

    user.is_active = False
    user.updated_at = datetime.utcnow()
    await db.commit()
    return None


@router.post("/invite", response_model=UserResponse, status_code=status.HTTP_201_CREATED)
async def invite_user(
    invite: UserInviteCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_admin)
):
    """Invite a new user to the organization with a temporary password"""
    # Check if email already exists
    result = await db.execute(select(User).where(User.email == invite.email))
    if result.scalar_one_or_none():
        raise HTTPException(status_code=400, detail="Email already registered")

    # Prevent non-owners from inviting owners
    if invite.role.value == "owner" and current_user.role != "owner":
        raise HTTPException(status_code=403, detail="Only owners can invite owners")

    temp_password = secret_lib.token_urlsafe(12)

    new_user = User(
        id=str(uuid.uuid4()),
        email=invite.email,
        hashed_password=hash_password(temp_password),
        full_name=invite.full_name,
        role=invite.role.value,
        organization_id=current_user.organization_id,
    )
    db.add(new_user)
    await db.commit()
    await db.refresh(new_user)

    # Return user with temp password info
    return new_user
