# Execution API Router

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import StreamingResponse
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
import uuid
import time
import asyncio
import httpx
import json
import sqlite3
from datetime import datetime
from typing import AsyncGenerator

from app.core.database import get_db
from app.core.config import settings
from app.core.langflow_config import get_langflow_connection_config
from app.core.rbac import require_viewer, require_editor
from app.models.database import Flow, Deployment, ExecutionLog, Session, User
from app.schemas.schema import ExecutionRequest, ExecutionResponse

router = APIRouter()


def _pick_output_text(langflow_response: dict) -> str:
    """Best-effort extraction for different Langflow response shapes."""
    if not isinstance(langflow_response, dict):
        return ""

    # Legacy/older shape
    try:
        text = (
            langflow_response.get("outputs", [{}])[0]
            .get("outputs", [{}])[0]
            .get("text", {})
            .get("text", "")
        )
        if isinstance(text, str) and text.strip():
            return text
    except Exception:
        pass

    # /run shape
    try:
        for outer in langflow_response.get("outputs", []):
            for inner in outer.get("outputs", []):
                results = inner.get("results", {})

                message = results.get("message")
                if isinstance(message, dict):
                    data = message.get("data", {})
                    text = data.get("text") or data.get("output") or data.get("message")
                    if isinstance(text, str) and text.strip():
                        return text
                elif isinstance(message, str) and message.strip():
                    return message

                for key in ("text", "output", "result"):
                    value = results.get(key)
                    if isinstance(value, str) and value.strip():
                        return value
    except Exception:
        pass

    # Generic fallback keys
    for key in ("output", "message", "result", "text"):
        value = langflow_response.get(key)
        if isinstance(value, str) and value.strip():
            return value

    # Last-resort preview
    try:
        return json.dumps(langflow_response, ensure_ascii=False)[:1000]
    except Exception:
        return ""


def _langflow_headers() -> dict:
    headers = {}
    if settings.LANGFLOW_API_KEY:
        headers["x-api-key"] = settings.LANGFLOW_API_KEY
        headers["Authorization"] = f"Bearer {settings.LANGFLOW_API_KEY}"
    return headers


def _normalize_problematic_unicode(text: str) -> str:
    replacements = {
        u"\u2014": "-",   # em dash
        u"\u2013": "-",   # en dash
        u"\u2018": "'",   # left single quote
        u"\u2019": "'",   # right single quote
        u"\u201c": "\"",  # left double quote
        u"\u201d": "\"",  # right double quote
        u"\u2026": "...", # ellipsis
        u"\xa0": " ",     # non-breaking space
    }
    out = text
    for src, dst in replacements.items():
        out = out.replace(src, dst)
    return out


def _sanitize_obj_strings(value):
    if isinstance(value, str):
        return _normalize_problematic_unicode(value)
    if isinstance(value, list):
        return [_sanitize_obj_strings(item) for item in value]
    if isinstance(value, dict):
        return {key: _sanitize_obj_strings(val) for key, val in value.items()}
    return value


def _sanitize_langflow_flow_text(flow_id: str, db_path: str) -> bool:
    """Patch common non-cp949 chars in Langflow SQLite flow row. Returns True if changed."""
    if not db_path:
        return False

    conn = sqlite3.connect(db_path)
    conn.row_factory = sqlite3.Row
    try:
        cur = conn.cursor()
        cur.execute("SELECT id, name, description, data FROM flow WHERE id = ?", (flow_id,))
        row = cur.fetchone()
        if not row:
            return False

        name = row["name"] or ""
        description = row["description"] or ""
        data_raw = row["data"] or ""

        new_name = _normalize_problematic_unicode(name)
        new_description = _normalize_problematic_unicode(description)

        # Parse JSON and sanitize every string field recursively.
        # If parsing fails, fallback to raw string sanitization.
        new_data = data_raw
        try:
            parsed = json.loads(data_raw) if isinstance(data_raw, str) and data_raw else data_raw
            sanitized = _sanitize_obj_strings(parsed)
            new_data = json.dumps(sanitized, ensure_ascii=False)
        except Exception:
            if isinstance(data_raw, str):
                new_data = _normalize_problematic_unicode(data_raw)

        changed = (new_name != name) or (new_description != description) or (new_data != data_raw)
        if changed:
            cur.execute(
                "UPDATE flow SET name = ?, description = ?, data = ? WHERE id = ?",
                (new_name, new_description, new_data, flow_id),
            )
            conn.commit()
        return changed
    finally:
        conn.close()


@router.post("/flows/{flow_id}", response_model=ExecutionResponse)
async def execute_flow(
    flow_id: str,
    execution: ExecutionRequest,
    api_key: str = None,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_editor),
):
    """Execute a flow and return the response."""
    start_time = time.time()
    trace_id = str(uuid.uuid4())

    result = await db.execute(select(Flow).where(Flow.id == flow_id))
    flow = result.scalar_one_or_none()
    if not flow:
        raise HTTPException(status_code=404, detail="Flow not found")

    result = await db.execute(
        select(Deployment)
        .where(
            Deployment.flow_id == flow_id,
            Deployment.is_active == True,
            Deployment.status == "active",
        )
        .order_by(Deployment.deployed_at.desc())
    )
    deployment = result.scalars().first()

    session = None
    session_id = execution.session_id
    if session_id:
        result = await db.execute(select(Session).where(Session.id == session_id))
        session = result.scalar_one_or_none()

    langflow_request = {
        "input_value": execution.input_text,
        "output_type": "chat",
        "input_type": "chat",
    }

    langflow_response = None
    error_message = None
    output_text = ""
    input_tokens = 0
    output_tokens = 0
    estimated_cost = 0.0

    try:
        config = await get_langflow_connection_config(db, current_user.organization_id)
        langflow_api_url = str(config.get("resolved", {}).get("api_url") or "").strip()
        langflow_db_path = str(config.get("resolved", {}).get("db_path") or "").strip()

        if flow.langflow_id and langflow_api_url:
            # New endpoint in recent Langflow versions
            run_url = f"{langflow_api_url}/api/v1/run/{flow.langflow_id}"
            # Backward fallback
            predict_url = f"{langflow_api_url}/api/v1/predict/{flow.langflow_id}"

            headers = _langflow_headers()

            async with httpx.AsyncClient(timeout=60.0) as client:
                response = await client.post(run_url, json=langflow_request, headers=headers)

                # Some older setups may not expose /run
                if response.status_code == 404:
                    response = await client.post(predict_url, json=langflow_request, headers=headers)

                if response.status_code == 200:
                    langflow_response = response.json()
                    output_text = _pick_output_text(langflow_response)
                    if not output_text:
                        output_text = "Langflow response had no readable output text."
                else:
                    detail = None
                    try:
                        detail = response.json().get("detail")
                    except Exception:
                        detail = response.text[:300]

                    # Windows cp949 runtime issue workaround: sanitize text in flow and retry once.
                    detail_text = str(detail) if detail is not None else ""
                    if (
                        response.status_code == 500
                        and "cp949" in detail_text.lower()
                        and "codec can't encode character" in detail_text.lower()
                    ):
                        if _sanitize_langflow_flow_text(flow.langflow_id, langflow_db_path):
                            retry = await client.post(run_url, json=langflow_request, headers=headers)
                            if retry.status_code == 200:
                                langflow_response = retry.json()
                                output_text = _pick_output_text(langflow_response)
                                if not output_text:
                                    output_text = "Langflow response had no readable output text."
                                detail = None
                            else:
                                try:
                                    detail = retry.json().get("detail")
                                except Exception:
                                    detail = retry.text[:300]

                    if detail is None and output_text:
                        pass
                    else:
                        error_message = f"Langflow API error: {response.status_code} ({detail})"
                        output_text = f"실행 실패: {error_message}"
        else:
            output_text = f"Mock response for: {execution.input_text}"
            langflow_response = {"mock": True}
    except Exception as e:
        error_message = str(e)
        output_text = f"실행 실패: {error_message}"

    response_time_ms = int((time.time() - start_time) * 1000)

    execution_log = ExecutionLog(
        id=str(uuid.uuid4()),
        project_id=flow.project_id,
        session_id=session_id,
        flow_id=flow_id,
        deployment_id=deployment.id if deployment else None,
        trace_id=trace_id,
        request_method="POST",
        request_path=f"/execute/flows/{flow_id}",
        response_status=200 if not error_message else 500,
        response_time_ms=response_time_ms,
        langflow_request=langflow_request,
        langflow_response=langflow_response,
        input_tokens=input_tokens,
        output_tokens=output_tokens,
        estimated_cost=estimated_cost,
        error_message=error_message,
    )
    db.add(execution_log)

    if session:
        session.history = session.history + [
            {"role": "user", "content": execution.input_text},
            {"role": "assistant", "content": output_text},
        ]
        session.updated_at = datetime.utcnow()

    await db.commit()

    return ExecutionResponse(
        trace_id=trace_id,
        session_id=session_id,
        output_text=output_text,
        error_message=error_message,
        node_timings=[],
        input_tokens=input_tokens,
        output_tokens=output_tokens,
        estimated_cost=estimated_cost,
        response_time_ms=response_time_ms,
    )


@router.get("/logs", response_model=list)
async def get_execution_logs(
    flow_id: str = None,
    session_id: str = None,
    trace_id: str = None,
    skip: int = 0,
    limit: int = 100,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_viewer),
):
    """Get execution logs."""
    query = select(ExecutionLog)
    if flow_id:
        query = query.where(ExecutionLog.flow_id == flow_id)
    if session_id:
        query = query.where(ExecutionLog.session_id == session_id)
    if trace_id:
        query = query.where(ExecutionLog.trace_id == trace_id)

    query = query.offset(skip).limit(limit).order_by(ExecutionLog.created_at.desc())
    result = await db.execute(query)
    return result.scalars().all()


@router.post("/flows/{flow_id}/stream")
async def execute_flow_stream(
    flow_id: str,
    execution: ExecutionRequest,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_editor),
) -> StreamingResponse:
    """Execute a flow with a simple mock streaming response."""

    async def generate() -> AsyncGenerator[str, None]:
        trace_id = str(uuid.uuid4())
        result = await db.execute(select(Flow).where(Flow.id == flow_id))
        flow = result.scalar_one_or_none()
        if not flow:
            yield f"data: {json.dumps({'error': 'Flow not found'})}\\n\\n"
            return

        yield f"data: {json.dumps({'type': 'start', 'trace_id': trace_id})}\\n\\n"
        input_text = execution.input_text
        words = input_text.split()

        for word in words:
            await asyncio.sleep(0.1)
            yield f"data: {json.dumps({'type': 'token', 'token': word + ' '})}\\n\\n"

        output_text = f"Processed: {input_text}"
        yield f"data: {json.dumps({'type': 'done', 'output': output_text, 'trace_id': trace_id})}\\n\\n"

    return StreamingResponse(generate(), media_type="text/event-stream")
