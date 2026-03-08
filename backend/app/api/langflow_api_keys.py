from datetime import datetime
from typing import List, Optional
import sqlite3
import secrets
import uuid

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.langflow_config import get_langflow_connection_config
from app.core.rbac import require_admin, require_editor, require_viewer
from app.models.database import User
from app.schemas.schema import (
    LangflowAPIKey,
    LangflowAPIKeyCreate,
    LangflowAPIKeyWithSecret,
)

router = APIRouter()


async def _find_langflow_db_path(db: AsyncSession, organization_id: str) -> str:
    config = await get_langflow_connection_config(db, organization_id)
    db_path = str(config.get("resolved", {}).get("db_path") or "").strip()
    if db_path:
        return db_path

    configured_db_path = str(config.get("configured", {}).get("db_path") or "").strip()
    if configured_db_path:
        raise HTTPException(
            status_code=500,
            detail=f"Langflow database not found at configured path: {configured_db_path}",
        )
    raise HTTPException(status_code=500, detail="Langflow database not found")


def _to_iso_datetime(value: Optional[object]) -> datetime:
    if value is None:
        return datetime.utcnow()
    if isinstance(value, datetime):
        return value
    text = str(value)
    try:
        return datetime.fromisoformat(text)
    except ValueError:
        try:
            # sqlite defaults can be "YYYY-MM-DD HH:MM:SS(.ffffff)"
            return datetime.strptime(text, "%Y-%m-%d %H:%M:%S.%f")
        except ValueError:
            return datetime.strptime(text, "%Y-%m-%d %H:%M:%S")


def _key_prefix(api_key: str) -> str:
    return api_key[:12]


def _resolve_langflow_user_id(conn: sqlite3.Connection, requested_user_id: Optional[str]) -> str:
    cursor = conn.cursor()

    if requested_user_id:
        cursor.execute(
            "SELECT id FROM user WHERE id = ? AND is_active = 1 LIMIT 1",
            (requested_user_id,),
        )
        row = cursor.fetchone()
        if not row:
            raise HTTPException(status_code=400, detail="Invalid Langflow user_id")
        return str(row[0])

    cursor.execute(
        "SELECT id FROM user WHERE is_superuser = 1 AND is_active = 1 ORDER BY create_at ASC LIMIT 1"
    )
    row = cursor.fetchone()
    if row:
        return str(row[0])

    cursor.execute("SELECT id FROM user WHERE is_active = 1 ORDER BY create_at ASC LIMIT 1")
    row = cursor.fetchone()
    if row:
        return str(row[0])

    raise HTTPException(status_code=500, detail="No active Langflow user found")


@router.get("/", response_model=List[LangflowAPIKey])
async def list_langflow_api_keys(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_viewer),
):
    db_path = await _find_langflow_db_path(db, current_user.organization_id)
    try:
        conn = sqlite3.connect(db_path)
        conn.row_factory = sqlite3.Row
        cursor = conn.cursor()
        cursor.execute(
            """
            SELECT id, user_id, name, api_key, is_active, total_uses, last_used_at, created_at
            FROM apikey
            ORDER BY created_at DESC
            """
        )
        rows = cursor.fetchall()
        conn.close()
    except Exception as e:
        raise HTTPException(status_code=500, detail="Failed to read Langflow API keys: %s" % str(e))

    return [
        LangflowAPIKey(
            id=str(row["id"]),
            user_id=str(row["user_id"]),
            name=row["name"],
            key_prefix=_key_prefix(str(row["api_key"])),
            is_active=bool(row["is_active"]),
            total_uses=int(row["total_uses"] or 0),
            last_used_at=_to_iso_datetime(row["last_used_at"]) if row["last_used_at"] else None,
            created_at=_to_iso_datetime(row["created_at"]),
        )
        for row in rows
    ]


@router.post("/", response_model=LangflowAPIKeyWithSecret, status_code=status.HTTP_201_CREATED)
async def create_langflow_api_key(
    payload: LangflowAPIKeyCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_editor),
):
    db_path = await _find_langflow_db_path(db, current_user.organization_id)
    try:
        conn = sqlite3.connect(db_path)
        cursor = conn.cursor()
        key_id = uuid.uuid4().hex
        api_key = "sk-" + secrets.token_urlsafe(30)
        user_id = _resolve_langflow_user_id(conn, payload.user_id)
        now = datetime.utcnow()

        cursor.execute(
            """
            INSERT INTO apikey (name, last_used_at, total_uses, is_active, id, created_at, api_key, user_id)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (payload.name, None, 0, 1, key_id, now.isoformat(sep=" "), api_key, user_id),
        )
        conn.commit()
        conn.close()
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail="Failed to create Langflow API key: %s" % str(e))

    return LangflowAPIKeyWithSecret(
        id=key_id,
        user_id=user_id,
        name=payload.name,
        key_prefix=_key_prefix(api_key),
        is_active=True,
        total_uses=0,
        last_used_at=None,
        created_at=now,
        secret=api_key,
    )


@router.delete("/{api_key_id}", status_code=status.HTTP_204_NO_CONTENT)
async def revoke_langflow_api_key(
    api_key_id: str,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_admin),
):
    db_path = await _find_langflow_db_path(db, current_user.organization_id)
    try:
        conn = sqlite3.connect(db_path)
        cursor = conn.cursor()
        cursor.execute("SELECT id FROM apikey WHERE id = ? LIMIT 1", (api_key_id,))
        row = cursor.fetchone()
        if not row:
            conn.close()
            raise HTTPException(status_code=404, detail="Langflow API key not found")

        cursor.execute("UPDATE apikey SET is_active = 0 WHERE id = ?", (api_key_id,))
        conn.commit()
        conn.close()
        return None
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail="Failed to revoke Langflow API key: %s" % str(e))
