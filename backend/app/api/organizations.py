# Organizations API Router

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from typing import List
import uuid
from datetime import datetime

from app.core.database import get_db
from app.core.rbac import get_current_user, require_viewer, require_admin, require_owner
from app.models.database import Organization, User
from app.schemas.schema import OrganizationCreate, OrganizationUpdate, Organization as OrganizationSchema

router = APIRouter()


@router.get("/", response_model=List[OrganizationSchema])
async def list_organizations(
    skip: int = 0,
    limit: int = 100,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_viewer)
):
    """List organizations (scoped to user's organization)"""
    result = await db.execute(
        select(Organization)
        .where(Organization.id == current_user.organization_id)
    )
    return result.scalars().all()


@router.post("/", response_model=OrganizationSchema, status_code=201)
async def create_organization(
    organization: OrganizationCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_owner)
):
    """Create a new organization"""
    db_organization = Organization(
        id=str(uuid.uuid4()),
        name=organization.name,
        settings=organization.settings,
    )
    db.add(db_organization)
    await db.commit()
    await db.refresh(db_organization)
    return db_organization


@router.get("/{organization_id}", response_model=OrganizationSchema)
async def get_organization(
    organization_id: str,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_viewer)
):
    """Get an organization by ID"""
    if organization_id != current_user.organization_id and current_user.role != "owner":
        raise HTTPException(status_code=403, detail="Access denied")
    result = await db.execute(
        select(Organization).where(Organization.id == organization_id)
    )
    organization = result.scalar_one_or_none()
    if not organization:
        raise HTTPException(status_code=404, detail="Organization not found")
    return organization


@router.put("/{organization_id}", response_model=OrganizationSchema)
async def update_organization(
    organization_id: str,
    organization_update: OrganizationUpdate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_admin)
):
    """Update an organization"""
    if organization_id != current_user.organization_id and current_user.role != "owner":
        raise HTTPException(status_code=403, detail="Access denied")
    result = await db.execute(
        select(Organization).where(Organization.id == organization_id)
    )
    organization = result.scalar_one_or_none()
    if not organization:
        raise HTTPException(status_code=404, detail="Organization not found")

    update_data = organization_update.model_dump(exclude_unset=True)
    for field, value in update_data.items():
        setattr(organization, field, value)

    organization.updated_at = datetime.utcnow()
    await db.commit()
    await db.refresh(organization)
    return organization


@router.delete("/{organization_id}", status_code=204)
async def delete_organization(
    organization_id: str,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_owner)
):
    """Delete an organization"""
    result = await db.execute(
        select(Organization).where(Organization.id == organization_id)
    )
    organization = result.scalar_one_or_none()
    if not organization:
        raise HTTPException(status_code=404, detail="Organization not found")

    await db.delete(organization)
    await db.commit()
    return None
