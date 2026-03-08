from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.langflow_config import (
    get_langflow_connection_config,
    update_langflow_connection_config,
)
from app.core.rbac import require_admin, require_viewer
from app.models.database import User
from app.schemas.schema import LangflowConfigResponse, LangflowConfigUpdate

router = APIRouter()


def _to_config_response(config: dict) -> LangflowConfigResponse:
    configured = config.get("configured", {})
    resolved = config.get("resolved", {})
    return LangflowConfigResponse(
        configured_db_path=str(configured.get("db_path") or ""),
        configured_api_url=str(configured.get("api_url") or ""),
        resolved_db_path=str(resolved.get("db_path") or ""),
        resolved_api_url=str(resolved.get("api_url") or ""),
        db_connected=bool(config.get("db_connected")),
    )


@router.get("/operations")
async def list_langflow_operations(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_viewer),
):
    config = await get_langflow_connection_config(db, current_user.organization_id)
    return {
        "langflow_db_connected": bool(config.get("db_connected")),
        "langflow_db_path": config.get("resolved", {}).get("db_path"),
        "config": _to_config_response(config).model_dump(),
        "resources": [
            {
                "resource": "projects",
                "live": {"supported": True, "endpoint": "/api/v1/projects/external-projects"},
                "sync": {"supported": True, "endpoint": "/api/v1/flows/sync-langflow", "note": "projects and flows are synced together"},
            },
            {
                "resource": "flows",
                "live": {"supported": True, "endpoint": "/api/v1/flows/external-flows"},
                "sync": {"supported": True, "endpoint": "/api/v1/flows/sync-langflow"},
            },
            {
                "resource": "users",
                "live": {"supported": True, "endpoint": "/api/v1/langflow/users"},
                "sync": {"supported": True, "endpoint": "/api/v1/langflow/users/sync", "supports_dry_run": True},
            },
            {
                "resource": "api_keys",
                "live": {"supported": True, "endpoint": "/api/v1/langflow/keys"},
                "sync": {"supported": False, "reason": "keys are managed directly in Langflow and not mirrored to internal DB"},
            },
        ],
    }


@router.get("/config", response_model=LangflowConfigResponse)
async def get_langflow_config(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_viewer),
):
    config = await get_langflow_connection_config(db, current_user.organization_id)
    return _to_config_response(config)


@router.put("/config", response_model=LangflowConfigResponse)
async def update_langflow_config(
    payload: LangflowConfigUpdate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_admin),
):
    try:
        config = await update_langflow_connection_config(
            db=db,
            organization_id=current_user.organization_id,
            db_path=payload.db_path,
            api_url=payload.api_url,
        )
        return _to_config_response(config)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc))
