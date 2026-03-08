# Sessions Router

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from typing import List
import uuid
import secrets as secret_lib

from app.core.database import get_db
from app.core.rbac import require_viewer, require_editor, require_admin
from app.models.database import Session, User
from app.schemas.schema import SessionCreate, SessionUpdate, Session as SessionSchema

router = APIRouter()


def generate_session_key() -> str:
    """Generate a unique session key"""
    return f"sess_{secret_lib.token_urlsafe(32)}"


@router.get("/", response_model=List[SessionSchema])
async def list_sessions(
    project_id: str = None,
    flow_id: str = None,
    skip: int = 0,
    limit: int = 100,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_viewer)
):
    """List all sessions"""
    query = select(Session)

    if project_id:
        query = query.where(Session.project_id == project_id)
    if flow_id:
        query = query.where(Session.flow_id == flow_id)

    query = query.offset(skip).limit(limit).order_by(Session.created_at.desc())
    result = await db.execute(query)
    return result.scalars().all()


@router.post("/", response_model=SessionSchema, status_code=201)
async def create_session(
    session: SessionCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_editor)
):
    """Create a new session"""
    session_key = generate_session_key()

    db_session = Session(
        id=str(uuid.uuid4()),
        project_id=session.project_id,
        flow_id=session.flow_id,
        session_key=session_key,
        external_user_id=session.external_user_id,
        context=session.context,
        ttl=session.ttl,
    )
    db.add(db_session)
    await db.commit()
    await db.refresh(db_session)
    return db_session


@router.get("/{session_id}", response_model=SessionSchema)
async def get_session(
    session_id: str,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_viewer)
):
    """Get a session by ID"""
    result = await db.execute(select(Session).where(Session.id == session_id))
    session = result.scalar_one_or_none()
    if not session:
        raise HTTPException(status_code=404, detail="Session not found")
    return session


@router.get("/{session_id}/history")
async def get_session_history(
    session_id: str,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_viewer)
):
    """Get session conversation history"""
    result = await db.execute(select(Session).where(Session.id == session_id))
    session = result.scalar_one_or_none()
    if not session:
        raise HTTPException(status_code=404, detail="Session not found")

    return {
        "session_id": session.id,
        "history": session.history,
        "created_at": session.created_at,
        "updated_at": session.updated_at,
    }


@router.put("/{session_id}", response_model=SessionSchema)
async def update_session(
    session_id: str,
    session_update: SessionUpdate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_editor)
):
    """Update a session"""
    result = await db.execute(select(Session).where(Session.id == session_id))
    session = result.scalar_one_or_none()
    if not session:
        raise HTTPException(status_code=404, detail="Session not found")

    if session_update.context:
        session.context = session_update.context
    if session_update.history:
        session.history = session_update.history

    await db.commit()
    await db.refresh(session)
    return session


@router.delete("/{session_id}", status_code=204)
async def delete_session(
    session_id: str,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_admin)
):
    """Delete/expire a session"""
    result = await db.execute(select(Session).where(Session.id == session_id))
    session = result.scalar_one_or_none()
    if not session:
        raise HTTPException(status_code=404, detail="Session not found")

    session.is_expired = True
    await db.commit()
    return None
