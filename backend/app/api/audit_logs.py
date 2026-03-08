# Audit Logs API Router

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from typing import List, Optional
from datetime import datetime

from app.core.database import get_db
from app.core.rbac import require_auditor
from app.models.database import AuditLog, User
from app.schemas.schema import AuditLog as AuditLogSchema

router = APIRouter()


@router.get("/", response_model=List[AuditLogSchema])
async def list_audit_logs(
    organization_id: str = None,
    user_id: str = None,
    action: str = None,
    resource_type: str = None,
    resource_id: str = None,
    skip: int = 0,
    limit: int = 100,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_auditor)
):
    """List audit logs with filters"""
    query = select(AuditLog).where(
        AuditLog.organization_id == current_user.organization_id
    )

    if user_id:
        query = query.where(AuditLog.user_id == user_id)
    if action:
        query = query.where(AuditLog.action == action)
    if resource_type:
        query = query.where(AuditLog.resource_type == resource_type)
    if resource_id:
        query = query.where(AuditLog.resource_id == resource_id)

    query = query.offset(skip).limit(limit).order_by(AuditLog.created_at.desc())
    result = await db.execute(query)
    return result.scalars().all()


@router.get("/{log_id}", response_model=AuditLogSchema)
async def get_audit_log(
    log_id: str,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_auditor)
):
    """Get a specific audit log"""
    result = await db.execute(
        select(AuditLog).where(
            AuditLog.id == log_id,
            AuditLog.organization_id == current_user.organization_id
        )
    )
    log = result.scalar_one_or_none()
    if not log:
        raise HTTPException(status_code=404, detail="Audit log not found")
    return log


# Helper function to create audit logs
async def create_audit_log(
    db: AsyncSession,
    organization_id: str,
    user_id: Optional[str],
    action: str,
    resource_type: str,
    resource_id: str,
    changes: dict = None,
    ip_address: str = None,
    user_agent: str = None
):
    """Helper function to create audit log entries"""
    import uuid
    audit_log = AuditLog(
        id=str(uuid.uuid4()),
        organization_id=organization_id,
        user_id=user_id,
        action=action,
        resource_type=resource_type,
        resource_id=resource_id,
        changes=changes or {},
        ip_address=ip_address,
        user_agent=user_agent,
    )
    db.add(audit_log)
    await db.commit()
    return audit_log
