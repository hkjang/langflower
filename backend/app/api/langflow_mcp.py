from datetime import datetime, timezone
from typing import Optional
from urllib.parse import urljoin, urlparse

import httpx
from fastapi import APIRouter, Body, Depends, HTTPException, Path, Query
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.core.database import get_db
from app.core.langflow_config import get_langflow_connection_config
from app.core.rbac import require_admin, require_viewer
from app.models.database import User

router = APIRouter()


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
        "Accept": "application/json, text/plain;q=0.9, */*;q=0.8",
    }
    headers.update(_langflow_auth_headers())
    if isinstance(custom_headers, dict):
        for key, value in custom_headers.items():
            if value is None:
                continue
            normalized_key = str(key).strip()
            if not normalized_key:
                continue
            headers[normalized_key] = str(value)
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
    query: Optional[dict] = None,
    body=None,
):
    safe_path = path if path.startswith("/") else f"/{path}"
    url = urljoin(base_url + "/", safe_path.lstrip("/"))
    headers = _merge_headers()
    async with httpx.AsyncClient(timeout=20.0, follow_redirects=True) as client:
        return await client.request(
            method=method.upper(),
            url=url,
            headers=headers,
            params=query or None,
            json=body,
        )


def _parse_response(response: httpx.Response) -> dict:
    content_type = (response.headers.get("content-type") or "").lower()
    payload = None
    text = None
    if "application/json" in content_type:
        try:
            payload = response.json()
        except Exception:
            text = response.text[:5000]
    else:
        text = response.text[:5000]
    return {
        "status_code": response.status_code,
        "ok": 200 <= response.status_code < 300,
        "content_type": content_type,
        "json": payload,
        "text": text,
        "headers": dict(response.headers),
    }


async def _proxy(
    db: AsyncSession,
    current_user: User,
    method: str,
    path: str,
    query: Optional[dict] = None,
    body=None,
):
    base_url = await _resolve_langflow_api_base_url(db, current_user.organization_id)
    try:
        response = await _request_langflow(base_url=base_url, method=method, path=path, query=query, body=body)
    except httpx.RequestError as exc:
        raise HTTPException(status_code=502, detail=f"Failed to reach Langflow MCP API: {exc}")

    parsed = _parse_response(response)
    if not parsed["ok"]:
        detail = parsed["json"] if parsed["json"] is not None else parsed["text"] or "Langflow MCP request failed"
        raise HTTPException(status_code=response.status_code, detail=detail)
    return {
        "request": {
            "method": method.upper(),
            "path": path,
            "query": query or {},
            "body": body,
        },
        "response": parsed,
        "proxied_at": datetime.now(timezone.utc).isoformat(),
    }


@router.get("/mcp/servers")
async def list_mcp_servers(
    action_count: Optional[bool] = Query(default=None),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_viewer),
):
    query = {}
    if action_count is not None:
        query["action_count"] = action_count
    return await _proxy(
        db=db,
        current_user=current_user,
        method="GET",
        path="/api/v2/mcp/servers",
        query=query,
    )


@router.get("/mcp/servers/{server_name}")
async def get_mcp_server(
    server_name: str = Path(..., min_length=1),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_viewer),
):
    return await _proxy(
        db=db,
        current_user=current_user,
        method="GET",
        path=f"/api/v2/mcp/servers/{server_name}",
    )


@router.post("/mcp/servers/{server_name}")
async def add_mcp_server(
    server_name: str = Path(..., min_length=1),
    payload: dict = Body(...),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_admin),
):
    return await _proxy(
        db=db,
        current_user=current_user,
        method="POST",
        path=f"/api/v2/mcp/servers/{server_name}",
        body=payload,
    )


@router.patch("/mcp/servers/{server_name}")
async def update_mcp_server(
    server_name: str = Path(..., min_length=1),
    payload: dict = Body(...),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_admin),
):
    return await _proxy(
        db=db,
        current_user=current_user,
        method="PATCH",
        path=f"/api/v2/mcp/servers/{server_name}",
        body=payload,
    )


@router.delete("/mcp/servers/{server_name}")
async def delete_mcp_server(
    server_name: str = Path(..., min_length=1),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_admin),
):
    return await _proxy(
        db=db,
        current_user=current_user,
        method="DELETE",
        path=f"/api/v2/mcp/servers/{server_name}",
    )


@router.get("/mcp/projects/{project_id}/tools")
async def list_project_mcp_tools(
    project_id: str = Path(..., min_length=1),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_viewer),
):
    return await _proxy(
        db=db,
        current_user=current_user,
        method="GET",
        path=f"/api/v1/mcp/project/{project_id}",
    )


@router.get("/mcp/projects/{project_id}/composer-url")
async def get_project_mcp_composer_url(
    project_id: str = Path(..., min_length=1),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_viewer),
):
    return await _proxy(
        db=db,
        current_user=current_user,
        method="GET",
        path=f"/api/v1/mcp/project/{project_id}/composer-url",
    )


@router.get("/mcp/projects/{project_id}/installed")
async def get_project_mcp_installed_servers(
    project_id: str = Path(..., min_length=1),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_viewer),
):
    return await _proxy(
        db=db,
        current_user=current_user,
        method="GET",
        path=f"/api/v1/mcp/project/{project_id}/installed",
    )


@router.post("/mcp/projects/{project_id}/install")
async def install_project_mcp_server(
    project_id: str = Path(..., min_length=1),
    payload: dict = Body(...),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_admin),
):
    return await _proxy(
        db=db,
        current_user=current_user,
        method="POST",
        path=f"/api/v1/mcp/project/{project_id}/install",
        body=payload,
    )


@router.patch("/mcp/projects/{project_id}/settings")
async def update_project_mcp_settings(
    project_id: str = Path(..., min_length=1),
    payload: dict = Body(...),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_admin),
):
    return await _proxy(
        db=db,
        current_user=current_user,
        method="PATCH",
        path=f"/api/v1/mcp/project/{project_id}",
        body=payload,
    )


@router.post("/mcp/projects/bulk-install")
async def bulk_install_project_mcp_server(
    payload: dict = Body(...),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_admin),
):
    project_ids = payload.get("project_ids")
    client = str(payload.get("client") or "").strip()
    transport = payload.get("transport")

    if not isinstance(project_ids, list) or len(project_ids) == 0:
        raise HTTPException(status_code=400, detail="project_ids must be a non-empty array")
    if not client:
        raise HTTPException(status_code=400, detail="client is required")
    if transport is not None and transport not in {"sse", "streamablehttp"}:
        raise HTTPException(status_code=400, detail="transport must be one of: sse, streamablehttp")

    results = []
    succeeded = 0
    failed = 0
    base_url = await _resolve_langflow_api_base_url(db, current_user.organization_id)

    for pid_raw in project_ids:
        project_id = str(pid_raw or "").strip()
        if not project_id:
            failed += 1
            results.append({"project_id": pid_raw, "ok": False, "status_code": 400, "error": "invalid project_id"})
            continue

        try:
            response = await _request_langflow(
                base_url=base_url,
                method="POST",
                path=f"/api/v1/mcp/project/{project_id}/install",
                body={"client": client, "transport": transport} if transport else {"client": client},
            )
            parsed = _parse_response(response)
            if parsed["ok"]:
                succeeded += 1
            else:
                failed += 1
            results.append(
                {
                    "project_id": project_id,
                    "ok": parsed["ok"],
                    "status_code": parsed["status_code"],
                    "response": parsed["json"] if parsed["json"] is not None else parsed["text"],
                }
            )
        except Exception as exc:
            failed += 1
            results.append({"project_id": project_id, "ok": False, "status_code": 502, "error": str(exc)})

    return {
        "request": {
            "project_ids": project_ids,
            "client": client,
            "transport": transport,
        },
        "summary": {
            "total": len(project_ids),
            "succeeded": succeeded,
            "failed": failed,
        },
        "results": results,
        "processed_at": datetime.now(timezone.utc).isoformat(),
    }


@router.post("/mcp/projects/bulk-settings")
async def bulk_update_project_mcp_settings(
    payload: dict = Body(...),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_admin),
):
    project_ids = payload.get("project_ids")
    settings = payload.get("settings")
    auth_settings = payload.get("auth_settings")

    if not isinstance(project_ids, list) or len(project_ids) == 0:
        raise HTTPException(status_code=400, detail="project_ids must be a non-empty array")
    if not isinstance(settings, list):
        raise HTTPException(status_code=400, detail="settings must be an array")

    request_body = {"settings": settings}
    if auth_settings is not None:
        request_body["auth_settings"] = auth_settings

    results = []
    succeeded = 0
    failed = 0
    base_url = await _resolve_langflow_api_base_url(db, current_user.organization_id)

    for pid_raw in project_ids:
        project_id = str(pid_raw or "").strip()
        if not project_id:
            failed += 1
            results.append({"project_id": pid_raw, "ok": False, "status_code": 400, "error": "invalid project_id"})
            continue

        try:
            response = await _request_langflow(
                base_url=base_url,
                method="PATCH",
                path=f"/api/v1/mcp/project/{project_id}",
                body=request_body,
            )
            parsed = _parse_response(response)
            if parsed["ok"]:
                succeeded += 1
            else:
                failed += 1
            results.append(
                {
                    "project_id": project_id,
                    "ok": parsed["ok"],
                    "status_code": parsed["status_code"],
                    "response": parsed["json"] if parsed["json"] is not None else parsed["text"],
                }
            )
        except Exception as exc:
            failed += 1
            results.append({"project_id": project_id, "ok": False, "status_code": 502, "error": str(exc)})

    return {
        "request": {
            "project_ids": project_ids,
            "settings_count": len(settings),
            "has_auth_settings": auth_settings is not None,
        },
        "summary": {
            "total": len(project_ids),
            "succeeded": succeeded,
            "failed": failed,
        },
        "results": results,
        "processed_at": datetime.now(timezone.utc).isoformat(),
    }


@router.post("/mcp/servers/bulk-delete")
async def bulk_delete_mcp_servers(
    payload: dict = Body(...),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_admin),
):
    server_names = payload.get("server_names")
    if not isinstance(server_names, list) or len(server_names) == 0:
        raise HTTPException(status_code=400, detail="server_names must be a non-empty array")

    results = []
    succeeded = 0
    failed = 0
    base_url = await _resolve_langflow_api_base_url(db, current_user.organization_id)

    for name_raw in server_names:
        server_name = str(name_raw or "").strip()
        if not server_name:
            failed += 1
            results.append({"server_name": name_raw, "ok": False, "status_code": 400, "error": "invalid server_name"})
            continue
        try:
            response = await _request_langflow(
                base_url=base_url,
                method="DELETE",
                path=f"/api/v2/mcp/servers/{server_name}",
            )
            parsed = _parse_response(response)
            if parsed["ok"]:
                succeeded += 1
            else:
                failed += 1
            results.append(
                {
                    "server_name": server_name,
                    "ok": parsed["ok"],
                    "status_code": parsed["status_code"],
                    "response": parsed["json"] if parsed["json"] is not None else parsed["text"],
                }
            )
        except Exception as exc:
            failed += 1
            results.append({"server_name": server_name, "ok": False, "status_code": 502, "error": str(exc)})

    return {
        "request": {"server_names": server_names},
        "summary": {
            "total": len(server_names),
            "succeeded": succeeded,
            "failed": failed,
        },
        "results": results,
        "processed_at": datetime.now(timezone.utc).isoformat(),
    }
