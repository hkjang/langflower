# Versions API Router

from fastapi import APIRouter, Depends, HTTPException, status, Request
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func
from typing import List
import uuid
from datetime import datetime
import logging

from app.core.database import get_db
from app.core.rbac import require_viewer, require_editor
from app.models.database import FlowVersion, Flow, User
from app.schemas.schema import FlowVersionCreate, FlowVersionRelease, FlowVersion

router = APIRouter()
logger = logging.getLogger(__name__)


@router.get("/{flow_id}/versions")
async def list_versions(
    flow_id: str,
    skip: int = 0,
    limit: int = 100,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_viewer)
):
    """List all versions of a flow"""
    try:
        from sqlalchemy import text
        query = text(
            "SELECT id, flow_id, version_type, version_number, version_tag, flow_data, release_notes, is_current, created_at, created_by "
            "FROM flow_versions WHERE flow_id = :flow_id ORDER BY created_at DESC"
        )
        result = await db.execute(query, {"flow_id": flow_id})
        rows = result.fetchall()

        versions = []
        for row in rows:
            versions.append({
                "id": row[0], "flow_id": row[1], "version_type": row[2],
                "version_number": row[3], "version_tag": row[4], "flow_data": row[5],
                "release_notes": row[6],
                "is_current": bool(row[7]) if row[7] is not None else False,
                "created_at": row[8], "created_by": row[9],
            })
        return versions
    except Exception as e:
        import traceback
        traceback.print_exc()
        raise HTTPException(status_code=500, detail=f"Error listing versions: {str(e)}")


@router.post("/{flow_id}/versions", status_code=status.HTTP_201_CREATED)
async def create_version(
    flow_id: str,
    request: Request,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_editor)
):
    """Create a new version (draft)"""
    body = await request.json()

    try:
        from sqlalchemy import text
        version_id = str(uuid.uuid4())
        await db.execute(text(
            "INSERT INTO flow_versions (id, flow_id, version_type, version_number, is_current, created_at, created_by) "
            "VALUES (:id, :flow_id, :version_type, :version_number, false, datetime('now'), :created_by)"
        ), {"id": version_id, "flow_id": flow_id, "version_type": "draft", "version_number": 1, "created_by": current_user.id})
        await db.commit()

        result = await db.execute(text(
            "SELECT id, flow_id, version_type, version_number, version_tag, flow_data, release_notes, is_current, created_at, created_by FROM flow_versions WHERE id = :id"
        ), {"id": version_id})
        row = result.fetchone()
        if row:
            return {
                "id": row[0], "flow_id": row[1], "version_type": row[2],
                "version_number": row[3], "version_tag": row[4], "flow_data": row[5],
                "release_notes": row[6], "is_current": row[7],
                "created_at": row[8], "created_by": row[9],
            }
        return {"status": "ok"}
    except Exception as e:
        import traceback
        traceback.print_exc()
        raise HTTPException(status_code=500, detail=f"Error creating version: {str(e)}")


@router.get("/{flow_id}/versions/{version_id}", response_model=FlowVersion)
async def get_version(
    flow_id: str, version_id: str,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_viewer)
):
    """Get a specific version"""
    result = await db.execute(
        select(FlowVersion).where(FlowVersion.id == version_id, FlowVersion.flow_id == flow_id)
    )
    version = result.scalar_one_or_none()
    if not version:
        raise HTTPException(status_code=404, detail="Version not found")
    return version


@router.post("/{flow_id}/versions/{version_id}/release")
async def release_version(
    flow_id: str, version_id: str, request: Request,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_editor)
):
    """Release a version (make it current)"""
    try:
        body = await request.json()
        version_tag = body.get("version_tag")
        release_notes = body.get("release_notes")

        from sqlalchemy import text
        result = await db.execute(text(
            "SELECT id, flow_id, version_type, version_number, version_tag, flow_data, release_notes, is_current, created_at, created_by "
            "FROM flow_versions WHERE id = :version_id AND flow_id = :flow_id"
        ), {"version_id": version_id, "flow_id": flow_id})
        row = result.fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Version not found")

        await db.execute(text("UPDATE flow_versions SET is_current = 0 WHERE flow_id = :flow_id"), {"flow_id": flow_id})
        current_version_tag = version_tag if version_tag else row[4]
        current_release_notes = release_notes if release_notes else row[6]
        await db.execute(text(
            "UPDATE flow_versions SET version_type = 'release', is_current = 1, version_tag = :version_tag, release_notes = :release_notes WHERE id = :version_id"
        ), {"version_id": version_id, "version_tag": current_version_tag, "release_notes": current_release_notes})
        await db.commit()

        result = await db.execute(text(
            "SELECT id, flow_id, version_type, version_number, version_tag, flow_data, release_notes, is_current, created_at, created_by FROM flow_versions WHERE id = :version_id"
        ), {"version_id": version_id})
        row = result.fetchone()
        return {
            "id": row[0], "flow_id": row[1], "version_type": row[2],
            "version_number": row[3], "version_tag": row[4], "flow_data": row[5],
            "release_notes": row[6],
            "is_current": bool(row[7]) if row[7] is not None else False,
            "created_at": row[8], "created_by": row[9],
        }
    except HTTPException:
        raise
    except Exception as e:
        import traceback
        traceback.print_exc()
        raise HTTPException(status_code=500, detail=f"Error releasing version: {str(e)}")


@router.post("/{flow_id}/versions/{version_id}/rollback")
async def rollback_version(
    flow_id: str, version_id: str,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_editor)
):
    """Rollback to a previous version"""
    try:
        from sqlalchemy import text
        result = await db.execute(text(
            "SELECT id, flow_id, version_type, version_number, version_tag, flow_data, release_notes, is_current, created_at, created_by "
            "FROM flow_versions WHERE id = :version_id AND flow_id = :flow_id"
        ), {"version_id": version_id, "flow_id": flow_id})
        row = result.fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Version not found")

        target_version_number = row[3]
        target_flow_data = row[5]

        result = await db.execute(text(
            "SELECT MAX(version_number) FROM flow_versions WHERE flow_id = :flow_id AND version_type = 'release'"
        ), {"flow_id": flow_id})
        max_release_version = result.scalar() or 0

        await db.execute(text("UPDATE flow_versions SET is_current = 0 WHERE flow_id = :flow_id"), {"flow_id": flow_id})

        rollback_id = str(uuid.uuid4())
        new_version_number = max_release_version + 1
        await db.execute(text(
            "INSERT INTO flow_versions (id, flow_id, version_type, version_number, version_tag, flow_data, release_notes, is_current, created_at, created_by) "
            "VALUES (:id, :flow_id, 'release', :version_number, :version_tag, :flow_data, :release_notes, 1, datetime('now'), :created_by)"
        ), {
            "id": rollback_id, "flow_id": flow_id, "version_number": new_version_number,
            "version_tag": f"rollback_from_{target_version_number}",
            "flow_data": target_flow_data,
            "release_notes": f"Rolled back to version {target_version_number}",
            "created_by": current_user.id
        })
        await db.commit()

        result = await db.execute(text(
            "SELECT id, flow_id, version_type, version_number, version_tag, flow_data, release_notes, is_current, created_at, created_by FROM flow_versions WHERE id = :id"
        ), {"id": rollback_id})
        row = result.fetchone()
        return {
            "id": row[0], "flow_id": row[1], "version_type": row[2],
            "version_number": row[3], "version_tag": row[4], "flow_data": row[5],
            "release_notes": row[6],
            "is_current": bool(row[7]) if row[7] is not None else False,
            "created_at": row[8], "created_by": row[9],
        }
    except HTTPException:
        raise
    except Exception as e:
        import traceback
        traceback.print_exc()
        raise HTTPException(status_code=500, detail=f"Error rolling back version: {str(e)}")
