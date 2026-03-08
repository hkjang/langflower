from datetime import datetime
from typing import Dict, List
import re
import secrets
import sqlite3

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.auth import hash_password
from app.core.database import get_db
from app.core.langflow_config import get_langflow_connection_config
from app.core.rbac import require_admin
from app.models.database import User
from app.schemas.schema import LangflowUser, LangflowUserSyncRequest, LangflowUserSyncResult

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


def _to_datetime(value) -> datetime | None:
    if value is None:
        return None
    if isinstance(value, datetime):
        return value
    text = str(value)
    try:
        return datetime.fromisoformat(text)
    except ValueError:
        try:
            return datetime.strptime(text, "%Y-%m-%d %H:%M:%S.%f")
        except ValueError:
            try:
                return datetime.strptime(text, "%Y-%m-%d %H:%M:%S")
            except ValueError:
                return None


def _is_email(value: str) -> bool:
    return bool(re.match(r"^[^@\s]+@[^@\s]+\.[^@\s]+$", value or ""))


def _mapped_email(username: str, langflow_user_id: str) -> str:
    username = (username or "").strip().lower()
    if _is_email(username):
        return username
    safe_name = re.sub(r"[^a-z0-9._-]+", "-", username).strip("-") or "user"
    return f"{safe_name}.{langflow_user_id[:8]}@langflow.local"


async def _read_langflow_users(db: AsyncSession, organization_id: str) -> List[Dict]:
    db_path = await _find_langflow_db_path(db, organization_id)
    try:
        conn = sqlite3.connect(db_path)
        conn.row_factory = sqlite3.Row
        cursor = conn.cursor()
        cursor.execute(
            """
            SELECT id, username, is_active, is_superuser, create_at, updated_at
            FROM user
            ORDER BY create_at ASC
            """
        )
        rows = cursor.fetchall()
        conn.close()
        return [dict(row) for row in rows]
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to read Langflow users: {str(e)}")


def _mapped_role(is_superuser: bool) -> str:
    return "admin" if is_superuser else "viewer"


@router.get("/", response_model=List[LangflowUser])
async def list_langflow_users(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_admin),
):
    external_users = await _read_langflow_users(db, current_user.organization_id)
    result = await db.execute(
        select(User).where(User.organization_id == current_user.organization_id)
    )
    internal_users = result.scalars().all()
    by_email = {u.email.lower(): u for u in internal_users}

    items: List[LangflowUser] = []
    for ext in external_users:
        mapped_email = _mapped_email(str(ext.get("username") or ""), str(ext["id"]))
        internal = by_email.get(mapped_email)
        items.append(
            LangflowUser(
                langflow_user_id=str(ext["id"]),
                username=str(ext.get("username") or ""),
                mapped_email=mapped_email,
                is_active=bool(ext.get("is_active")),
                is_superuser=bool(ext.get("is_superuser")),
                internal_user_id=internal.id if internal else None,
                sync_status="linked" if internal else "unlinked",
                created_at=_to_datetime(ext.get("create_at")),
                updated_at=_to_datetime(ext.get("updated_at")),
            )
        )
    return items


@router.post("/sync", response_model=LangflowUserSyncResult)
async def sync_langflow_users(
    payload: LangflowUserSyncRequest,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_admin),
):
    external_users = await _read_langflow_users(db, current_user.organization_id)
    mapped_emails = [
        _mapped_email(str(ext.get("username") or ""), str(ext["id"]))
        for ext in external_users
    ]

    existing_result = await db.execute(
        select(User).where(User.email.in_(mapped_emails))
    )
    existing_by_email = {u.email.lower(): u for u in existing_result.scalars().all()}

    created = 0
    updated = 0
    skipped = 0
    deactivated = 0
    items: List[dict] = []

    for ext in external_users:
        langflow_user_id = str(ext["id"])
        username = str(ext.get("username") or "")
        mapped_email = _mapped_email(username, langflow_user_id)
        is_active = bool(ext.get("is_active"))
        is_superuser = bool(ext.get("is_superuser"))
        existing = existing_by_email.get(mapped_email)

        if existing and existing.organization_id != current_user.organization_id:
            skipped += 1
            items.append(
                {
                    "langflow_user_id": langflow_user_id,
                    "mapped_email": mapped_email,
                    "status": "skipped_conflict",
                    "reason": "email belongs to another organization",
                }
            )
            continue

        if existing:
            changed_fields = []
            if existing.is_active != is_active:
                existing.is_active = is_active
                changed_fields.append("is_active")

            if not existing.full_name:
                existing.full_name = username
                changed_fields.append("full_name")

            target_role = _mapped_role(is_superuser)
            if existing.role != "owner":
                should_promote_admin = target_role == "admin" and existing.role != "admin"
                should_default_viewer = target_role == "viewer" and existing.role == ""
                if should_promote_admin or should_default_viewer:
                    existing.role = target_role
                    changed_fields.append("role")

            if changed_fields:
                existing.updated_at = datetime.utcnow()
                updated += 1
                items.append(
                    {
                        "langflow_user_id": langflow_user_id,
                        "mapped_email": mapped_email,
                        "status": "updated",
                        "changed_fields": changed_fields,
                        "internal_user_id": existing.id,
                    }
                )
            else:
                skipped += 1
                items.append(
                    {
                        "langflow_user_id": langflow_user_id,
                        "mapped_email": mapped_email,
                        "status": "unchanged",
                        "internal_user_id": existing.id,
                    }
                )
            continue

        new_user = User(
            id=secrets.token_hex(16),
            email=mapped_email,
            hashed_password=hash_password(secrets.token_urlsafe(24)),
            full_name=username or None,
            role=_mapped_role(is_superuser),
            organization_id=current_user.organization_id,
            is_active=is_active,
        )
        db.add(new_user)
        created += 1
        items.append(
            {
                "langflow_user_id": langflow_user_id,
                "mapped_email": mapped_email,
                "status": "created",
            }
        )

    if payload.deactivate_missing:
        result = await db.execute(
            select(User).where(
                User.organization_id == current_user.organization_id,
                User.email.like("%@langflow.local"),
                User.id != current_user.id,
                User.role != "owner",
                User.is_active == True,  # noqa: E712
            )
        )
        deactivation_targets = result.scalars().all()
        mapped_set = set(mapped_emails)
        for target in deactivation_targets:
            if target.email.lower() in mapped_set:
                continue
            target.is_active = False
            target.updated_at = datetime.utcnow()
            deactivated += 1
            items.append(
                {
                    "internal_user_id": target.id,
                    "mapped_email": target.email,
                    "status": "deactivated_missing_in_langflow",
                }
            )

    if payload.dry_run:
        await db.rollback()
    else:
        await db.commit()

    return LangflowUserSyncResult(
        ok=True,
        organization_id=current_user.organization_id,
        dry_run=payload.dry_run,
        processed=len(external_users),
        created=created,
        updated=updated,
        skipped=skipped,
        deactivated=deactivated,
        items=items,
    )
