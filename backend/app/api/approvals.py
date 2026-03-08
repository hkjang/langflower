# Approval Workflow API Router

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
import uuid
from datetime import datetime
from typing import List

from app.core.database import get_db
from app.core.rbac import require_viewer, require_editor, require_admin
from app.models.database import ApprovalRequest, User
from app.schemas.schema import ApprovalRequestCreate, ApprovalAction, ApprovalRequestResponse

router = APIRouter()


@router.get("/{deployment_id}/approvals", response_model=List[ApprovalRequestResponse])
async def list_approvals(
    deployment_id: str,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_viewer)
):
    """List all approval requests for a deployment"""
    result = await db.execute(
        select(ApprovalRequest)
        .where(ApprovalRequest.deployment_id == deployment_id)
        .order_by(ApprovalRequest.created_at.desc())
    )
    return result.scalars().all()


@router.post("/{deployment_id}/approvals", response_model=ApprovalRequestResponse)
async def create_approval_request(
    deployment_id: str,
    request_data: ApprovalRequestCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_editor)
):
    """Create an approval request for a deployment"""
    approval = ApprovalRequest(
        id=str(uuid.uuid4()),
        deployment_id=deployment_id,
        requested_by=current_user.id,
        notes=request_data.notes or "",
        status="pending",
    )
    db.add(approval)
    await db.commit()
    await db.refresh(approval)
    return approval


@router.post("/{deployment_id}/approvals/{approval_id}/approve", response_model=ApprovalRequestResponse)
async def approve_request(
    deployment_id: str,
    approval_id: str,
    action: ApprovalAction,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_admin)
):
    """Approve an approval request"""
    result = await db.execute(
        select(ApprovalRequest).where(
            ApprovalRequest.id == approval_id,
            ApprovalRequest.deployment_id == deployment_id
        )
    )
    approval = result.scalar_one_or_none()
    if not approval:
        raise HTTPException(status_code=404, detail="Approval request not found")

    approval.status = "approved"
    approval.approved_by = current_user.id
    approval.approval_notes = action.notes or ""
    approval.updated_at = datetime.utcnow()
    await db.commit()
    await db.refresh(approval)
    return approval


@router.post("/{deployment_id}/approvals/{approval_id}/reject", response_model=ApprovalRequestResponse)
async def reject_request(
    deployment_id: str,
    approval_id: str,
    action: ApprovalAction,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_admin)
):
    """Reject an approval request"""
    result = await db.execute(
        select(ApprovalRequest).where(
            ApprovalRequest.id == approval_id,
            ApprovalRequest.deployment_id == deployment_id
        )
    )
    approval = result.scalar_one_or_none()
    if not approval:
        raise HTTPException(status_code=404, detail="Approval request not found")

    approval.status = "rejected"
    approval.rejected_by = current_user.id
    approval.rejection_reason = action.reason or ""
    approval.updated_at = datetime.utcnow()
    await db.commit()
    await db.refresh(approval)
    return approval
