from datetime import datetime, timezone
import json
import sqlite3
from typing import Optional
from urllib.parse import urljoin, urlparse

import httpx
from fastapi import APIRouter, Body, Depends, HTTPException, Query
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.config import settings
from app.core.langflow_config import (
    get_langflow_connection_config,
    update_langflow_connection_config,
)
from app.core.rbac import require_admin, require_viewer
from app.models.database import User
from app.schemas.schema import LangflowConfigResponse, LangflowConfigUpdate

router = APIRouter()

LANGFLOW_OPENAPI_CANDIDATES = [
    "/openapi.json",
    "/api/v1/openapi.json",
    "/swagger.json",
]

LANGFLOW_UI_CANDIDATES = [
    "/docs",
    "/redoc",
    "/swagger",
    "/api/v1/docs",
    "/api/v1/redoc",
]

LANGFLOW_FALLBACK_ENDPOINTS = [
    {"method": "GET", "path": "/health", "description": "Health check"},
    {"method": "GET", "path": "/api/v1/health", "description": "Health check (v1)"},
    {"method": "GET", "path": "/api/v1/version", "description": "Version info"},
    {"method": "GET", "path": "/api/v1/flows", "description": "List flows"},
    {"method": "POST", "path": "/api/v1/flows", "description": "Create flow"},
    {"method": "GET", "path": "/api/v1/flows/{flow_id}", "description": "Get flow by ID"},
    {"method": "PUT", "path": "/api/v1/flows/{flow_id}", "description": "Update flow"},
    {"method": "DELETE", "path": "/api/v1/flows/{flow_id}", "description": "Delete flow"},
    {"method": "POST", "path": "/api/v1/run/{flow_id}", "description": "Run flow"},
    {"method": "POST", "path": "/api/v1/build/{flow_id}", "description": "Build flow graph"},
    {"method": "GET", "path": "/api/v1/projects", "description": "List projects/folders"},
    {"method": "POST", "path": "/api/v1/projects", "description": "Create project/folder"},
    {"method": "GET", "path": "/api/v1/users", "description": "List users"},
    {"method": "GET", "path": "/api/v1/me", "description": "Current user profile"},
    {"method": "POST", "path": "/api/v1/login", "description": "Login"},
    {"method": "GET", "path": "/api/v1/api_key", "description": "List API keys"},
    {"method": "POST", "path": "/api/v1/api_key", "description": "Create API key"},
]


def _normalize_api_base_url(raw: str) -> str:
    parsed = urlparse(raw.strip())
    if parsed.scheme not in {"http", "https"} or not parsed.netloc:
        raise HTTPException(status_code=500, detail="Invalid Langflow API URL configuration")
    return raw.rstrip("/")


def _langflow_auth_headers() -> dict:
    api_key = (settings.LANGFLOW_API_KEY or "").strip()
    if not api_key:
        return {}
    return {
        "Authorization": f"Bearer {api_key}",
        "x-api-key": api_key,
    }


def _merge_headers(custom_headers: Optional[dict] = None) -> dict:
    headers = {
        "Accept": "application/json, text/html;q=0.9, */*;q=0.8",
    }
    headers.update(_langflow_auth_headers())
    if isinstance(custom_headers, dict):
        for key, value in custom_headers.items():
            if value is None:
                continue
            k = str(key).strip()
            if not k:
                continue
            headers[k] = str(value)
    return headers


async def _resolve_langflow_api_base_url(db: AsyncSession, organization_id: str) -> str:
    config = await get_langflow_connection_config(db, organization_id)
    resolved_api_url = str(config.get("resolved", {}).get("api_url") or "").strip()
    if not resolved_api_url:
        raise HTTPException(status_code=500, detail="Langflow API URL is not configured")
    return _normalize_api_base_url(resolved_api_url)


async def _request_langflow(
    base_url: str,
    method: str,
    path: str,
    body=None,
    headers: Optional[dict] = None,
    timeout: float = 15.0,
):
    safe_path = path if path.startswith("/") else f"/{path}"
    url = urljoin(base_url + "/", safe_path.lstrip("/"))
    merged_headers = _merge_headers(headers)
    async with httpx.AsyncClient(timeout=timeout, follow_redirects=True) as client:
        return await client.request(method=method.upper(), url=url, headers=merged_headers, json=body)


async def _probe_openapi(base_url: str) -> dict:
    for path in LANGFLOW_OPENAPI_CANDIDATES:
        try:
            res = await _request_langflow(base_url, "GET", path, timeout=10.0)
            if res.status_code == 200:
                try:
                    data = res.json()
                except Exception:
                    continue
                if isinstance(data, dict) and ("openapi" in data or "swagger" in data):
                    paths = data.get("paths")
                    tags = data.get("tags")
                    return {
                        "available": True,
                        "openapi_url": path,
                        "spec": data,
                        "summary": {
                            "title": ((data.get("info") or {}).get("title") if isinstance(data.get("info"), dict) else None) or "Langflow API",
                            "version": ((data.get("info") or {}).get("version") if isinstance(data.get("info"), dict) else None) or "unknown",
                            "paths_count": len(paths) if isinstance(paths, dict) else 0,
                            "tags_count": len(tags) if isinstance(tags, list) else 0,
                        },
                    }
        except Exception:
            continue
    return {"available": False}


async def _probe_docs_ui(base_url: str) -> dict:
    found = []
    for path in LANGFLOW_UI_CANDIDATES:
        try:
            res = await _request_langflow(base_url, "GET", path, timeout=8.0)
            if res.status_code == 200 and "text/html" in (res.headers.get("content-type") or "").lower():
                found.append(path)
        except Exception:
            continue
    return {"available": len(found) > 0, "urls": found}


async def _probe_fallback_endpoints(base_url: str) -> list[dict]:
    discovered = []
    for item in LANGFLOW_FALLBACK_ENDPOINTS:
        path = item["path"]
        if "{" in path:
            discovered.append({**item, "detected": "template", "status_code": None})
            continue
        detected = None
        status_code = None
        try:
            res = await _request_langflow(base_url, "OPTIONS", path, timeout=6.0)
            status_code = res.status_code
            if res.status_code != 404:
                detected = "options"
        except Exception:
            detected = None
        if detected is None:
            try:
                res = await _request_langflow(base_url, item["method"], path, body={} if item["method"] in {"POST", "PUT"} else None, timeout=6.0)
                status_code = res.status_code
                if res.status_code != 404:
                    detected = "method"
            except Exception:
                detected = None
        if detected:
            discovered.append({**item, "detected": detected, "status_code": status_code})
    return discovered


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


def _normalize_langflow_id(value: Optional[str]) -> Optional[str]:
    if value is None:
        return None
    normalized = str(value).strip().replace("-", "")
    return normalized or None


def _parse_json_if_possible(value):
    if value is None:
        return None
    if isinstance(value, (dict, list)):
        return value
    if isinstance(value, (bytes, bytearray)):
        value = value.decode("utf-8", errors="replace")
    if isinstance(value, str):
        stripped = value.strip()
        if not stripped:
            return stripped
        if (stripped.startswith("{") and stripped.endswith("}")) or (
            stripped.startswith("[") and stripped.endswith("]")
        ):
            try:
                return json.loads(stripped)
            except json.JSONDecodeError:
                return value
    return value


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


@router.get("/activity")
async def get_langflow_activity(
    limit: int = Query(default=50, ge=1, le=200),
    flow_id: Optional[str] = Query(default=None),
    session_id: Optional[str] = Query(default=None),
    transaction_status: Optional[str] = Query(default=None),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_viewer),
):
    config = await get_langflow_connection_config(db, current_user.organization_id)
    db_path = str(config.get("resolved", {}).get("db_path") or "").strip()
    if not db_path:
        raise HTTPException(status_code=500, detail="Langflow database is not configured")

    normalized_flow_id = _normalize_langflow_id(flow_id)
    normalized_session_id = str(session_id or "").strip() or None
    normalized_status = str(transaction_status or "").strip() or None

    try:
        conn = sqlite3.connect(db_path)
        conn.row_factory = sqlite3.Row
        cursor = conn.cursor()

        cursor.execute(
            """
            SELECT name
            FROM sqlite_master
            WHERE type = 'table'
              AND name NOT LIKE 'sqlite_%'
            """
        )
        existing_tables = {str(row["name"]) for row in cursor.fetchall()}

        messages: list[dict] = []
        transactions: list[dict] = []

        if "message" in existing_tables:
            message_sql = """
                SELECT
                    id,
                    timestamp,
                    sender,
                    sender_name,
                    session_id,
                    flow_id,
                    text,
                    error,
                    category,
                    properties,
                    content_blocks
                FROM message
                WHERE 1=1
            """
            message_args: list = []
            if normalized_flow_id:
                message_sql += " AND REPLACE(COALESCE(flow_id, ''), '-', '') = ?"
                message_args.append(normalized_flow_id)
            if normalized_session_id:
                message_sql += " AND session_id = ?"
                message_args.append(normalized_session_id)
            message_sql += " ORDER BY timestamp DESC LIMIT ?"
            message_args.append(limit)
            cursor.execute(message_sql, message_args)
            message_rows = cursor.fetchall()
            for row in message_rows:
                item = dict(row)
                item["properties"] = _parse_json_if_possible(item.get("properties"))
                item["content_blocks"] = _parse_json_if_possible(item.get("content_blocks"))
                messages.append(item)

        if "transaction" in existing_tables:
            transaction_sql = """
                SELECT
                    id,
                    timestamp,
                    vertex_id,
                    target_id,
                    flow_id,
                    status,
                    error,
                    inputs,
                    outputs
                FROM "transaction"
                WHERE 1=1
            """
            transaction_args: list = []
            if normalized_flow_id:
                transaction_sql += " AND REPLACE(COALESCE(flow_id, ''), '-', '') = ?"
                transaction_args.append(normalized_flow_id)
            if normalized_status:
                transaction_sql += " AND status = ?"
                transaction_args.append(normalized_status)
            transaction_sql += " ORDER BY timestamp DESC LIMIT ?"
            transaction_args.append(limit)
            cursor.execute(transaction_sql, transaction_args)
            transaction_rows = cursor.fetchall()
            for row in transaction_rows:
                item = dict(row)
                item["inputs"] = _parse_json_if_possible(item.get("inputs"))
                item["outputs"] = _parse_json_if_possible(item.get("outputs"))
                transactions.append(item)

        conn.close()

        return {
            "db_path": db_path,
            "limit": limit,
            "filters": {
                "flow_id": normalized_flow_id,
                "session_id": normalized_session_id,
                "transaction_status": normalized_status,
            },
            "messages_count": len(messages),
            "transactions_count": len(transactions),
            "messages": messages,
            "transactions": transactions,
            "fetched_at": datetime.now(timezone.utc).isoformat(),
        }
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Failed to read Langflow activity: {exc}")


@router.get("/docs/status")
async def get_langflow_docs_status(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_viewer),
):
    base_url = await _resolve_langflow_api_base_url(db, current_user.organization_id)
    openapi_info = await _probe_openapi(base_url)
    ui_info = await _probe_docs_ui(base_url)
    fallback_docs = await _probe_fallback_endpoints(base_url)

    return {
        "api_base_url": base_url,
        "swagger_available": bool(openapi_info.get("available")),
        "openapi_url": openapi_info.get("openapi_url"),
        "openapi_summary": openapi_info.get("summary"),
        "openapi_spec": openapi_info.get("spec") if openapi_info.get("available") else None,
        "docs_ui_available": bool(ui_info.get("available")),
        "docs_ui_urls": ui_info.get("urls", []),
        "fallback_endpoints": fallback_docs,
        "checked_at": datetime.now(timezone.utc).isoformat(),
    }


@router.post("/docs/test")
async def test_langflow_endpoint(
    payload: dict = Body(default={}),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_viewer),
):
    base_url = await _resolve_langflow_api_base_url(db, current_user.organization_id)

    method = str(payload.get("method") or "GET").upper().strip()
    path = str(payload.get("path") or "/").strip()
    body = payload.get("body")
    headers = payload.get("headers")

    allowed_methods = {"GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS", "HEAD"}
    if method not in allowed_methods:
        raise HTTPException(status_code=400, detail=f"Unsupported method: {method}")
    if not path.startswith("/"):
        raise HTTPException(status_code=400, detail="path must start with '/'")

    try:
        response = await _request_langflow(
            base_url=base_url,
            method=method,
            path=path,
            body=body,
            headers=headers if isinstance(headers, dict) else None,
            timeout=20.0,
        )
    except httpx.RequestError as exc:
        raise HTTPException(status_code=502, detail=f"Failed to reach Langflow API: {exc}")

    content_type = (response.headers.get("content-type") or "").lower()
    parsed_body = None
    text_body = None
    if "application/json" in content_type:
        try:
            parsed_body = response.json()
        except Exception:
            text_body = response.text[:5000]
    else:
        text_body = response.text[:5000]

    return {
        "request": {
            "method": method,
            "path": path,
            "body": body,
        },
        "response": {
            "status_code": response.status_code,
            "ok": 200 <= response.status_code < 300,
            "content_type": content_type,
            "headers": dict(response.headers),
            "json": parsed_body,
            "text": text_body,
        },
        "tested_at": datetime.now(timezone.utc).isoformat(),
    }
