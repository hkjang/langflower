# Cost & Quota API Router

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func
import uuid
from datetime import datetime

from app.core.database import get_db
from app.core.rbac import get_current_user, require_viewer, require_admin, require_editor
from app.models.database import UsageRecord, Quota, User
from app.schemas.schema import UsageRecordCreate, QuotaCreate

router = APIRouter()


@router.get("/usage")
async def get_usage(
    project_id: str = None,
    flow_id: str = None,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_viewer)
):
    """Get usage statistics"""
    org_id = current_user.organization_id
    base_filter = UsageRecord.organization_id == org_id

    total_query = select(
        func.coalesce(func.sum(UsageRecord.tokens), 0).label("total_tokens"),
        func.count(UsageRecord.id).label("total_requests"),
        func.coalesce(func.sum(UsageRecord.cost), 0.0).label("total_cost")
    ).where(base_filter)

    if project_id:
        total_query = total_query.where(UsageRecord.project_id == project_id)
    if flow_id:
        total_query = total_query.where(UsageRecord.flow_id == flow_id)

    result = await db.execute(total_query)
    row = result.one()

    by_project_query = select(
        UsageRecord.project_id,
        func.coalesce(func.sum(UsageRecord.tokens), 0).label("tokens"),
        func.count(UsageRecord.id).label("requests"),
        func.coalesce(func.sum(UsageRecord.cost), 0.0).label("cost")
    ).where(base_filter, UsageRecord.project_id.isnot(None)).group_by(UsageRecord.project_id)
    by_project_result = await db.execute(by_project_query)
    by_project = {}
    for r in by_project_result.all():
        by_project[r[0]] = {"tokens": r[1], "requests": r[2], "cost": float(r[3])}

    by_flow_query = select(
        UsageRecord.flow_id,
        func.coalesce(func.sum(UsageRecord.tokens), 0).label("tokens"),
        func.count(UsageRecord.id).label("requests"),
        func.coalesce(func.sum(UsageRecord.cost), 0.0).label("cost")
    ).where(base_filter, UsageRecord.flow_id.isnot(None)).group_by(UsageRecord.flow_id)
    by_flow_result = await db.execute(by_flow_query)
    by_flow = {}
    for r in by_flow_result.all():
        by_flow[r[0]] = {"tokens": r[1], "requests": r[2], "cost": float(r[3])}

    return {
        "total_tokens": row.total_tokens,
        "total_requests": row.total_requests,
        "total_cost": float(row.total_cost),
        "by_project": by_project,
        "by_flow": by_flow
    }


@router.post("/usage/record")
async def record_usage(
    data: UsageRecordCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_editor)
):
    """Record usage for a flow execution"""
    record = UsageRecord(
        id=str(uuid.uuid4()),
        organization_id=current_user.organization_id,
        project_id=data.project_id,
        flow_id=data.flow_id,
        tokens=data.tokens,
        cost=data.cost,
    )
    db.add(record)
    await db.commit()
    return {"message": "Usage recorded"}


@router.get("/quotas")
async def get_quotas(
    project_id: str = None,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_viewer)
):
    """Get quota information"""
    org_id = current_user.organization_id

    if project_id:
        result = await db.execute(
            select(Quota).where(Quota.project_id == project_id, Quota.organization_id == org_id)
        )
        quota = result.scalar_one_or_none()
        if not quota:
            return {"monthly_tokens": 1000000, "monthly_requests": 10000, "used_tokens": 0, "used_requests": 0}

        usage_result = await db.execute(
            select(func.coalesce(func.sum(UsageRecord.tokens), 0), func.count(UsageRecord.id))
            .where(UsageRecord.project_id == project_id, UsageRecord.organization_id == org_id)
        )
        usage_row = usage_result.one()
        return {
            "monthly_tokens": quota.monthly_tokens, "monthly_requests": quota.monthly_requests,
            "used_tokens": usage_row[0], "used_requests": usage_row[1]
        }

    result = await db.execute(select(Quota).where(Quota.organization_id == org_id))
    quotas = {}
    for q in result.scalars().all():
        usage_result = await db.execute(
            select(func.coalesce(func.sum(UsageRecord.tokens), 0), func.count(UsageRecord.id))
            .where(UsageRecord.project_id == q.project_id, UsageRecord.organization_id == org_id)
        )
        usage_row = usage_result.one()
        quotas[q.project_id] = {
            "monthly_tokens": q.monthly_tokens, "monthly_requests": q.monthly_requests,
            "used_tokens": usage_row[0], "used_requests": usage_row[1]
        }
    return quotas


@router.post("/quotas/{project_id}")
async def set_quota(
    project_id: str,
    quota_data: QuotaCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_admin)
):
    """Set quota for a project"""
    org_id = current_user.organization_id
    result = await db.execute(
        select(Quota).where(Quota.project_id == project_id, Quota.organization_id == org_id)
    )
    quota = result.scalar_one_or_none()

    if quota:
        quota.monthly_tokens = quota_data.monthly_tokens
        quota.monthly_requests = quota_data.monthly_requests
        quota.updated_at = datetime.utcnow()
    else:
        quota = Quota(
            id=str(uuid.uuid4()), project_id=project_id, organization_id=org_id,
            monthly_tokens=quota_data.monthly_tokens, monthly_requests=quota_data.monthly_requests,
        )
        db.add(quota)

    await db.commit()

    usage_result = await db.execute(
        select(func.coalesce(func.sum(UsageRecord.tokens), 0), func.count(UsageRecord.id))
        .where(UsageRecord.project_id == project_id, UsageRecord.organization_id == org_id)
    )
    usage_row = usage_result.one()
    return {
        "monthly_tokens": quota.monthly_tokens, "monthly_requests": quota.monthly_requests,
        "used_tokens": usage_row[0], "used_requests": usage_row[1]
    }
