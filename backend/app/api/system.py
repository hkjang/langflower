# System API Router

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func, text
import httpx
import os

from app.core.database import get_db
from app.core.langflow_config import get_langflow_connection_config
from app.core.rbac import get_current_user, require_admin
from app.models.database import (
    User, Project, Flow, Deployment, AuditLog, UsageRecord
)

router = APIRouter()


@router.get("/health")
async def system_health(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_admin)
):
    """Check system health: DB, Langflow API, memory"""
    health = {
        "database": {"status": "unknown"},
        "langflow_api": {"status": "unknown"},
        "system": {"status": "unknown"},
    }

    # Check database
    try:
        await db.execute(text("SELECT 1"))
        health["database"] = {"status": "healthy"}
    except Exception as e:
        health["database"] = {"status": "unhealthy", "error": str(e)}

    config = await get_langflow_connection_config(db, current_user.organization_id)
    langflow_api_url = str(config.get("resolved", {}).get("api_url") or "").strip()

    # Check Langflow API
    try:
        async with httpx.AsyncClient(timeout=5.0) as client:
            response = await client.get(f"{langflow_api_url}/health")
            if response.status_code == 200:
                health["langflow_api"] = {"status": "healthy", "url": langflow_api_url}
            else:
                health["langflow_api"] = {"status": "degraded", "status_code": response.status_code}
    except Exception as e:
        health["langflow_api"] = {"status": "unhealthy", "error": str(e)}

    # System info
    health["system"] = {"status": "healthy", "pid": os.getpid()}

    # Overall status
    overall = "healthy"
    for component in health.values():
        if component.get("status") == "unhealthy":
            overall = "unhealthy"
            break
        if component.get("status") == "degraded":
            overall = "degraded"

    # Keep both field shapes for backward/forward compatibility.
    return {
        "status": overall,
        "overall": overall,
        "database": health["database"],
        "langflow_api": health["langflow_api"],
        "system": health["system"],
        "components": health,
    }


@router.get("/dashboard")
async def dashboard_stats(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """Get dashboard aggregate statistics for the current organization"""
    org_id = current_user.organization_id

    # Count users
    user_count = await db.execute(
        select(func.count(User.id)).where(
            User.organization_id == org_id, User.is_active == True
        )
    )

    # Count projects
    project_count = await db.execute(
        select(func.count(Project.id)).where(
            Project.organization_id == org_id, Project.is_deleted == False
        )
    )

    # Count flows
    flow_count = await db.execute(
        select(func.count(Flow.id))
        .join(Project, Flow.project_id == Project.id)
        .where(Project.organization_id == org_id)
    )

    # Count active deployments
    deployment_count = await db.execute(
        select(func.count(Deployment.id))
        .join(Project, Deployment.project_id == Project.id)
        .where(Project.organization_id == org_id, Deployment.is_active == True)
    )

    # Deployments by environment
    deployments_by_env_result = await db.execute(
        select(Deployment.environment, func.count(Deployment.id))
        .join(Project, Deployment.project_id == Project.id)
        .where(Project.organization_id == org_id, Deployment.is_active == True)
        .group_by(Deployment.environment)
    )
    deployments_by_env = {}
    for row in deployments_by_env_result.all():
        deployments_by_env[row[0]] = row[1]

    # Recent audit logs (last 10)
    recent_activity_result = await db.execute(
        select(AuditLog)
        .where(AuditLog.organization_id == org_id)
        .order_by(AuditLog.created_at.desc())
        .limit(10)
    )
    recent_logs = recent_activity_result.scalars().all()
    recent_activity = []
    for log in recent_logs:
        recent_activity.append({
            "id": log.id,
            "action": log.action,
            "resource_type": log.resource_type,
            "resource_id": log.resource_id,
            "user_id": log.user_id,
            "created_at": log.created_at.isoformat() if log.created_at else None,
            "changes": log.changes,
        })

    # Usage summary
    usage_result = await db.execute(
        select(
            func.coalesce(func.sum(UsageRecord.tokens), 0),
            func.coalesce(func.sum(UsageRecord.cost), 0.0),
            func.count(UsageRecord.id)
        ).where(UsageRecord.organization_id == org_id)
    )
    usage_row = usage_result.one()

    result = {
        "counts": {
            "users": user_count.scalar(),
            "projects": project_count.scalar(),
            "flows": flow_count.scalar(),
            "active_deployments": deployment_count.scalar(),
        },
        "deployments_by_environment": deployments_by_env,
        "recent_activity": recent_activity,
        "usage_summary": {
            "total_tokens": usage_row[0],
            "total_cost": float(usage_row[1]),
            "total_requests": usage_row[2],
        }
    }

    # Keep legacy key expected by older clients.
    result["deployments_by_env"] = deployments_by_env
    return result
