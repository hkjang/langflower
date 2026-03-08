from datetime import datetime, timezone
import sqlite3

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


def _quote_sqlite_identifier(name: str) -> str:
    return '"' + str(name).replace('"', '""') + '"'


def _build_langflow_erd(db_path: str) -> dict:
    conn = sqlite3.connect(db_path)
    conn.row_factory = sqlite3.Row
    cursor = conn.cursor()

    cursor.execute(
        """
        SELECT name
        FROM sqlite_master
        WHERE type = 'table'
          AND name NOT LIKE 'sqlite_%'
        ORDER BY name ASC
        """
    )
    table_names = [str(row["name"]) for row in cursor.fetchall()]

    tables: list[dict] = []
    relationships: list[dict] = []

    for table_name in table_names:
        quoted_name = _quote_sqlite_identifier(table_name)

        cursor.execute(f"PRAGMA table_info({quoted_name})")
        column_rows = cursor.fetchall()
        columns = [
            {
                "name": str(col["name"]),
                "type": str(col["type"] or ""),
                "not_null": bool(col["notnull"]),
                "default_value": col["dflt_value"],
                "is_primary_key": bool(col["pk"]),
            }
            for col in column_rows
        ]

        cursor.execute(f"PRAGMA foreign_key_list({quoted_name})")
        fk_rows = cursor.fetchall()
        foreign_keys = []
        for fk in fk_rows:
            relation = {
                "id": int(fk["id"]),
                "source_table": table_name,
                "source_column": str(fk["from"]),
                "target_table": str(fk["table"]),
                "target_column": str(fk["to"]),
                "on_update": str(fk["on_update"]),
                "on_delete": str(fk["on_delete"]),
            }
            foreign_keys.append(relation)
            relationships.append(relation)

        tables.append(
            {
                "name": table_name,
                "columns": columns,
                "foreign_keys": foreign_keys,
            }
        )

    conn.close()

    return {
        "db_path": db_path,
        "tables_count": len(tables),
        "relations_count": len(relationships),
        "tables": tables,
        "relationships": relationships,
        "generated_at": datetime.now(timezone.utc).isoformat(),
    }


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


@router.get("/erd")
async def get_langflow_erd(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_viewer),
):
    config = await get_langflow_connection_config(db, current_user.organization_id)
    db_path = str(config.get("resolved", {}).get("db_path") or "").strip()

    if not db_path:
        configured_db_path = str(config.get("configured", {}).get("db_path") or "").strip()
        if configured_db_path:
            raise HTTPException(
                status_code=500,
                detail=f"Langflow database not found at configured path: {configured_db_path}",
            )
        raise HTTPException(status_code=500, detail="Langflow database is not configured")

    try:
        return _build_langflow_erd(db_path)
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Failed to build Langflow ERD: {exc}")
