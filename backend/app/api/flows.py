# Flows API Router

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from typing import List
import uuid
from datetime import datetime
import json

from app.core.database import get_db
from app.core.langflow_config import get_langflow_connection_config
from app.core.rbac import require_viewer, require_editor, require_admin
from app.models.database import (
    Flow as FlowModel,
    Project as ProjectModel,
    User,
    FlowAccess as FlowAccessModel,
    FlowHandoff as FlowHandoffModel,
)
from app.schemas.schema import (
    FlowCreate,
    FlowUpdate,
    Flow,
    FlowValidationRequest,
    FlowValidationResponse,
    FlowDuplicateRequest,
    FlowAccess,
    FlowHandoffCreate,
    FlowHandoff,
    LangflowProjectFlowSyncRequest,
    LangflowProjectFlowSyncResult,
)
import sqlite3


router = APIRouter()
SAMPLE_FOLDER_NAMES = {"starter project", "starter projects"}


def _normalize_flow_kind(value: str | None) -> str:
    kind = (value or "real").strip().lower()
    return "sample" if kind == "sample" else "real"


def _detect_flow_kind(folder_name: str | None, tags: list[str] | None = None) -> str:
    if (folder_name or "").strip().lower() in SAMPLE_FOLDER_NAMES:
        return "sample"
    normalized_tags = {(tag or "").strip().lower() for tag in (tags or [])}
    if "sample" in normalized_tags or "starter" in normalized_tags:
        return "sample"
    return "real"


def _validate_access_level(value: str, default: str = "editor") -> str:
    level = (value or default).strip().lower()
    if level not in {"owner", "editor", "viewer"}:
        raise HTTPException(status_code=400, detail="access_level must be one of: owner, editor, viewer")
    return level


async def _resolve_org_user(db: AsyncSession, current_user: User, user_ref: str, field_name: str = "user") -> User:
    query = select(User).where(
        User.organization_id == current_user.organization_id,
        User.is_active == True,  # noqa: E712
    )

    if "@" in user_ref:
        query = query.where(User.email == user_ref.strip())
    else:
        query = query.where(User.id == user_ref.strip())

    result = await db.execute(query)
    user = result.scalar_one_or_none()
    if user is None:
        raise HTTPException(status_code=404, detail=f"{field_name} not found in organization")
    return user


async def _upsert_flow_access(
    db: AsyncSession,
    flow_id: str,
    user_id: str,
    access_level: str,
    granted_by: str,
    note: str = None,
):
    existing_result = await db.execute(
        select(FlowAccessModel).where(
            FlowAccessModel.flow_id == flow_id,
            FlowAccessModel.user_id == user_id,
        )
    )
    existing = existing_result.scalar_one_or_none()
    if existing is None:
        db.add(FlowAccessModel(
            id=str(uuid.uuid4()),
            flow_id=flow_id,
            user_id=user_id,
            access_level=access_level,
            granted_by=granted_by,
            note=note,
        ))
    else:
        existing.access_level = access_level
        existing.granted_by = granted_by
        existing.note = note
        existing.updated_at = datetime.utcnow()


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


async def _get_project_in_org(
    db: AsyncSession,
    organization_id: str,
    project_id: str,
) -> ProjectModel:
    project_result = await db.execute(
        select(ProjectModel).where(
            ProjectModel.id == project_id,
            ProjectModel.organization_id == organization_id,
            ProjectModel.is_deleted == False,  # noqa: E712
        )
    )
    project = project_result.scalar_one_or_none()
    if project is None:
        raise HTTPException(status_code=404, detail="Project not found in organization")
    return project


async def _get_flow_in_org(
    db: AsyncSession,
    organization_id: str,
    flow_id: str,
) -> FlowModel:
    result = await db.execute(
        select(FlowModel)
        .join(ProjectModel, ProjectModel.id == FlowModel.project_id)
        .where(
            FlowModel.id == flow_id,
            ProjectModel.organization_id == organization_id,
            ProjectModel.is_deleted == False,  # noqa: E712
        )
    )
    flow = result.scalar_one_or_none()
    if flow is None:
        raise HTTPException(status_code=404, detail="Flow not found")
    return flow


async def _enrich_internal_flows(db: AsyncSession, flows: list[FlowModel]) -> list[FlowModel]:
    if not flows:
        return flows

    project_ids = {flow.project_id for flow in flows if flow.project_id}
    owner_ids = {flow.owner_user_id for flow in flows if flow.owner_user_id}
    flow_ids = [flow.id for flow in flows]

    access_result = await db.execute(
        select(FlowAccessModel).where(
            FlowAccessModel.flow_id.in_(flow_ids),
            FlowAccessModel.access_level == "owner",
        )
    )
    owner_accesses = access_result.scalars().all()
    owner_by_flow_id: dict[str, str] = {}
    for access in owner_accesses:
        owner_by_flow_id.setdefault(access.flow_id, access.user_id)

    for user_id in owner_by_flow_id.values():
        if user_id:
            owner_ids.add(user_id)

    project_name_by_id: dict[str, str] = {}
    if project_ids:
        project_result = await db.execute(select(ProjectModel).where(ProjectModel.id.in_(project_ids)))
        for project in project_result.scalars().all():
            project_name_by_id[project.id] = project.name

    user_by_id: dict[str, User] = {}
    if owner_ids:
        user_result = await db.execute(select(User).where(User.id.in_(owner_ids)))
        for user in user_result.scalars().all():
            user_by_id[user.id] = user

    for flow in flows:
        owner_user_id = flow.owner_user_id or owner_by_flow_id.get(flow.id)
        flow.project_name = project_name_by_id.get(flow.project_id)
        flow.owner_user_id = owner_user_id
        owner_user = user_by_id.get(owner_user_id) if owner_user_id else None
        flow.owner_email = owner_user.email if owner_user else None
        flow.owner_name = owner_user.full_name if owner_user else None

    return flows


@router.get("/external-flows")
@router.get("/external-flows/")
async def list_langflow_flows(
    project_id: str = None,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_viewer)
):
    """Fetch all flows from Langflow database directly"""
    db_path = await _find_langflow_db_path(db, current_user.organization_id)

    try:
        conn = sqlite3.connect(db_path)
        conn.row_factory = sqlite3.Row
        cursor = conn.cursor()
        if project_id:
            cursor.execute(
                """
                SELECT
                    f.id, f.name, f.description, f.updated_at, f.folder_id, f.user_id, f.data, f.tags,
                    fd.name AS folder_name
                FROM flow f
                LEFT JOIN folder fd ON fd.id = f.folder_id
                WHERE f.folder_id = ?
                ORDER BY f.name
                """,
                (project_id,)
            )
        else:
            cursor.execute(
                """
                SELECT
                    f.id, f.name, f.description, f.updated_at, f.folder_id, f.user_id, f.data, f.tags,
                    fd.name AS folder_name
                FROM flow f
                LEFT JOIN folder fd ON fd.id = f.folder_id
                ORDER BY f.name
                """
            )
        flows = []
        for row in cursor.fetchall():
            updated_at = row["updated_at"]
            if updated_at:
                if isinstance(updated_at, (int, float)):
                    updated_at = datetime.fromtimestamp(updated_at).isoformat()
            else:
                updated_at = datetime.utcnow().isoformat()

            raw_data = row["data"]
            parsed_data = {}
            if raw_data:
                if isinstance(raw_data, str):
                    try:
                        parsed_data = json.loads(raw_data)
                    except Exception:
                        parsed_data = {}
                elif isinstance(raw_data, dict):
                    parsed_data = raw_data

            raw_tags = row["tags"]
            parsed_tags = []
            if raw_tags:
                if isinstance(raw_tags, str):
                    try:
                        maybe_tags = json.loads(raw_tags)
                        if isinstance(maybe_tags, list):
                            parsed_tags = [str(tag) for tag in maybe_tags]
                    except Exception:
                        parsed_tags = []
                elif isinstance(raw_tags, list):
                    parsed_tags = [str(tag) for tag in raw_tags]

            flow_kind = _detect_flow_kind(row["folder_name"], parsed_tags)
            flows.append({
                "id": row["id"],
                "name": row["name"],
                "description": row["description"] or "",
                "project_id": row["folder_id"] or "",
                "project_name": row["folder_name"] or "",
                "langflow_id": row["id"],
                "langflow_data": parsed_data,
                "flow_kind": flow_kind,
                "is_valid": True,
                "tags": parsed_tags,
                "owner_user_id": row["user_id"] or None,
                "owner_email": None,
                "owner_name": None,
                "created_at": updated_at,
                "updated_at": updated_at
            })
        conn.close()
        return flows
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to read Langflow database: {str(e)}")


@router.post("/sync-langflow", response_model=LangflowProjectFlowSyncResult)
async def sync_langflow_to_internal(
    payload: LangflowProjectFlowSyncRequest = LangflowProjectFlowSyncRequest(),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_editor)
):
    """
    Sync Langflow folders/flows into internal DB.
    - folder.id -> projects.id
    - flow.id -> flows.id
    """
    db_path = await _find_langflow_db_path(db, current_user.organization_id)

    try:
        conn = sqlite3.connect(db_path)
        conn.row_factory = sqlite3.Row
        cursor = conn.cursor()
        cursor.execute("SELECT id, name, description FROM folder")
        folders = cursor.fetchall()
        cursor.execute("SELECT id, name, description, folder_id, data, tags FROM flow")
        ext_flows = cursor.fetchall()
        conn.close()

        created_projects = 0
        updated_projects = 0
        created_flows = 0
        updated_flows = 0
        items = []

        folder_ids = set()
        for folder in folders:
            folder_id = str(folder["id"])
            folder_ids.add(folder_id)
            project_result = await db.execute(select(ProjectModel).where(ProjectModel.id == folder_id))
            project = project_result.scalar_one_or_none()

            if project is None:
                db.add(ProjectModel(
                    id=folder_id,
                    organization_id=current_user.organization_id,
                    name=folder["name"] or "Untitled Folder",
                    description=folder["description"] or "",
                    tags=["langflow", "synced"],
                    is_deleted=False,
                ))
                created_projects += 1
                items.append({
                    "resource": "project",
                    "id": folder_id,
                    "name": folder["name"] or "Untitled Folder",
                    "status": "created",
                })
            else:
                project.name = folder["name"] or project.name
                project.description = folder["description"] or ""
                project.is_deleted = False
                project.updated_at = datetime.utcnow()
                updated_projects += 1
                items.append({
                    "resource": "project",
                    "id": folder_id,
                    "name": project.name,
                    "status": "updated",
                })

        await db.flush()
        folder_name_by_id = {str(folder["id"]): folder["name"] or "" for folder in folders}

        for ext_flow in ext_flows:
            flow_id = str(ext_flow["id"])
            folder_id = str(ext_flow["folder_id"]) if ext_flow["folder_id"] else None
            if not folder_id or folder_id not in folder_ids:
                items.append({
                    "resource": "flow",
                    "id": flow_id,
                    "name": ext_flow["name"] or "Untitled Flow",
                    "status": "skipped_missing_folder",
                })
                continue

            raw_data = ext_flow["data"]
            parsed_data = {}
            if raw_data:
                if isinstance(raw_data, str):
                    try:
                        parsed_data = json.loads(raw_data)
                    except Exception:
                        parsed_data = {}
                elif isinstance(raw_data, dict):
                    parsed_data = raw_data

            raw_tags = ext_flow["tags"]
            parsed_tags = []
            if raw_tags:
                if isinstance(raw_tags, str):
                    try:
                        maybe_tags = json.loads(raw_tags)
                        if isinstance(maybe_tags, list):
                            parsed_tags = [str(tag) for tag in maybe_tags]
                    except Exception:
                        parsed_tags = []
                elif isinstance(raw_tags, list):
                    parsed_tags = [str(tag) for tag in raw_tags]
            flow_kind = _detect_flow_kind(folder_name_by_id.get(folder_id), parsed_tags)

            flow_result = await db.execute(select(FlowModel).where(FlowModel.id == flow_id))
            flow = flow_result.scalar_one_or_none()
            if flow is None:
                db.add(FlowModel(
                    id=flow_id,
                    project_id=folder_id,
                    owner_user_id=current_user.id,
                    name=ext_flow["name"] or "Untitled Flow",
                    description=ext_flow["description"] or "",
                    langflow_id=flow_id,
                    langflow_data=parsed_data,
                    flow_kind=flow_kind,
                    tags=parsed_tags,
                    is_valid=True,
                ))
                created_flows += 1
                await _upsert_flow_access(
                    db=db,
                    flow_id=flow_id,
                    user_id=current_user.id,
                    access_level="owner",
                    granted_by=current_user.id,
                    note="Synced from Langflow",
                )
                items.append({
                    "resource": "flow",
                    "id": flow_id,
                    "name": ext_flow["name"] or "Untitled Flow",
                    "status": "created",
                })
            else:
                flow.project_id = folder_id
                if not flow.owner_user_id:
                    flow.owner_user_id = current_user.id
                flow.name = ext_flow["name"] or flow.name
                flow.description = ext_flow["description"] or ""
                flow.langflow_id = flow_id
                flow.langflow_data = parsed_data
                flow.flow_kind = flow_kind
                flow.tags = parsed_tags
                flow.updated_at = datetime.utcnow()
                updated_flows += 1
                items.append({
                    "resource": "flow",
                    "id": flow_id,
                    "name": flow.name,
                    "status": "updated",
                })
        if payload.dry_run:
            await db.rollback()
        else:
            await db.commit()

        return LangflowProjectFlowSyncResult(
            ok=True,
            organization_id=current_user.organization_id,
            dry_run=payload.dry_run,
            projects={"created": created_projects, "updated": updated_projects},
            flows={"created": created_flows, "updated": updated_flows},
            items=items,
        )
    except HTTPException:
        raise
    except Exception as e:
        await db.rollback()
        raise HTTPException(status_code=500, detail=f"Failed to sync Langflow data: {str(e)}")


@router.get("/", response_model=List[Flow])
async def list_flows(
    skip: int = 0,
    limit: int = 100,
    project_id: str = None,
    owner_user_id: str = None,
    flow_kind: str | None = None,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_viewer)
):
    """List all flows"""
    query = (
        select(FlowModel)
        .join(ProjectModel, ProjectModel.id == FlowModel.project_id)
        .where(
            ProjectModel.organization_id == current_user.organization_id,
            ProjectModel.is_deleted == False,  # noqa: E712
        )
    )

    if project_id:
        query = query.where(FlowModel.project_id == project_id)
    if owner_user_id:
        query = query.where(FlowModel.owner_user_id == owner_user_id)
    if flow_kind:
        query = query.where(FlowModel.flow_kind == _normalize_flow_kind(flow_kind))

    query = query.offset(skip).limit(limit).order_by(FlowModel.created_at.desc())
    result = await db.execute(query)
    flows = result.scalars().all()
    await _enrich_internal_flows(db, flows)
    return flows


@router.post("/", response_model=Flow, status_code=status.HTTP_201_CREATED)
async def create_flow(
    flow: FlowCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_editor)
):
    """Create a new flow"""
    await _get_project_in_org(db, current_user.organization_id, flow.project_id)
    owner_user_id = current_user.id
    if flow.owner_user_id:
        owner_user = await _resolve_org_user(db, current_user, flow.owner_user_id, "owner user")
        owner_user_id = owner_user.id
    db_flow = FlowModel(
        id=str(uuid.uuid4()),
        project_id=flow.project_id,
        owner_user_id=owner_user_id,
        name=flow.name,
        description=flow.description,
        langflow_id=flow.langflow_id,
        langflow_data=flow.langflow_data,
        flow_kind=_normalize_flow_kind(flow.flow_kind),
        tags=flow.tags,
    )
    db.add(db_flow)
    await _upsert_flow_access(
        db=db,
        flow_id=db_flow.id,
        user_id=owner_user_id,
        access_level="owner",
        granted_by=current_user.id,
        note="Created flow",
    )
    await db.commit()
    await db.refresh(db_flow)
    await _enrich_internal_flows(db, [db_flow])
    return db_flow


@router.get("/{flow_id}", response_model=Flow)
async def get_flow(
    flow_id: str,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_viewer)
):
    """Get a flow by ID"""
    flow = await _get_flow_in_org(db, current_user.organization_id, flow_id)
    await _enrich_internal_flows(db, [flow])
    return flow


@router.post("/{flow_id}/duplicate", response_model=Flow, status_code=status.HTTP_201_CREATED)
async def duplicate_flow(
    flow_id: str,
    duplicate_request: FlowDuplicateRequest,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_editor)
):
    """Duplicate a flow in Langflow DB and mirror it into internal DB."""
    try:
        await _get_flow_in_org(db, current_user.organization_id, flow_id)
    except HTTPException:
        # If not found internally, keep legacy behavior (duplicate directly from Langflow DB).
        pass

    db_path = await _find_langflow_db_path(db, current_user.organization_id)

    try:
        conn = sqlite3.connect(db_path)
        conn.row_factory = sqlite3.Row
        cursor = conn.cursor()

        cursor.execute("SELECT * FROM flow WHERE id = ?", (flow_id,))
        source_flow = cursor.fetchone()
        if source_flow is None:
            conn.close()
            raise HTTPException(status_code=404, detail="Flow not found")

        new_flow_id = uuid.uuid4().hex
        new_name = (duplicate_request.name or "").strip() or f"{source_flow['name']} (Copy)"
        target_project_id = duplicate_request.project_id or source_flow["folder_id"]
        target_user = None
        if duplicate_request.target_user_id:
            target_user = await _resolve_org_user(db, current_user, duplicate_request.target_user_id, "target user")

        if not target_project_id:
            conn.close()
            raise HTTPException(status_code=400, detail="Target project is required to duplicate flow")

        cursor.execute("SELECT name FROM folder WHERE id = ?", (target_project_id,))
        target_folder = cursor.fetchone()
        target_folder_name = target_folder["name"] if target_folder else None
        flow_kind = _detect_flow_kind(target_folder_name)
        now = datetime.utcnow().strftime("%Y-%m-%d %H:%M:%S.%f")

        cursor.execute(
            """
            INSERT INTO flow (
                name, description, icon_bg_color, gradient, is_component, updated_at, webhook,
                endpoint_name, data, mcp_enabled, action_name, action_description, access_type,
                id, user_id, icon, tags, locked, folder_id, fs_path
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                new_name,
                source_flow["description"],
                source_flow["icon_bg_color"],
                source_flow["gradient"],
                source_flow["is_component"],
                now,
                source_flow["webhook"],
                source_flow["endpoint_name"],
                source_flow["data"],
                source_flow["mcp_enabled"],
                source_flow["action_name"],
                source_flow["action_description"],
                source_flow["access_type"],
                new_flow_id,
                target_user.id if target_user else source_flow["user_id"],
                source_flow["icon"],
                source_flow["tags"],
                source_flow["locked"],
                target_project_id,
                source_flow["fs_path"],
            )
        )
        conn.commit()
        conn.close()

        parsed_data = {}
        if source_flow["data"]:
            try:
                parsed_data = json.loads(source_flow["data"]) if isinstance(source_flow["data"], str) else source_flow["data"]
            except Exception:
                parsed_data = {}

        parsed_tags = []
        if source_flow["tags"]:
            try:
                maybe_tags = json.loads(source_flow["tags"]) if isinstance(source_flow["tags"], str) else source_flow["tags"]
                if isinstance(maybe_tags, list):
                    parsed_tags = [str(tag) for tag in maybe_tags]
            except Exception:
                parsed_tags = []

        project_result = await db.execute(select(ProjectModel).where(ProjectModel.id == target_project_id))
        project = project_result.scalar_one_or_none()
        if project is None:
            db.add(ProjectModel(
                id=target_project_id,
                organization_id=current_user.organization_id,
                name="Imported Folder",
                description="Created automatically from Langflow flow duplication",
                tags=["langflow", "auto-created"],
                is_deleted=False,
            ))
            await db.flush()

        owner_user_id = target_user.id if target_user else current_user.id
        db_flow = FlowModel(
            id=new_flow_id,
            project_id=target_project_id,
            owner_user_id=owner_user_id,
            name=new_name,
            description=source_flow["description"] or "",
            langflow_id=new_flow_id,
            langflow_data=parsed_data,
            flow_kind=flow_kind,
            tags=parsed_tags,
            is_valid=True,
        )
        db.add(db_flow)
        await _upsert_flow_access(
            db=db,
            flow_id=new_flow_id,
            user_id=owner_user_id,
            access_level="owner",
            granted_by=current_user.id,
            note="Created by duplication",
        )

        if duplicate_request.handoff_to_user_id:
            handoff_user = await _resolve_org_user(db, current_user, duplicate_request.handoff_to_user_id, "handoff user")
            handoff_level = _validate_access_level(duplicate_request.handoff_access_level, "editor")
            await _upsert_flow_access(
                db=db,
                flow_id=new_flow_id,
                user_id=handoff_user.id,
                access_level=handoff_level,
                granted_by=current_user.id,
                note=duplicate_request.handoff_message,
            )
            db.add(FlowHandoffModel(
                id=str(uuid.uuid4()),
                flow_id=new_flow_id,
                from_user_id=current_user.id,
                to_user_id=handoff_user.id,
                message=duplicate_request.handoff_message,
                access_level=handoff_level,
                status="delivered",
                completed_at=datetime.utcnow(),
            ))

        await db.commit()
        await db.refresh(db_flow)
        await _enrich_internal_flows(db, [db_flow])
        return db_flow
    except HTTPException:
        raise
    except Exception as e:
        await db.rollback()
        raise HTTPException(status_code=500, detail=f"Failed to duplicate flow: {str(e)}")


@router.get("/{flow_id}/accesses", response_model=List[FlowAccess])
async def list_flow_accesses(
    flow_id: str,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_viewer)
):
    """List users who can access this flow."""
    await _get_flow_in_org(db, current_user.organization_id, flow_id)

    result = await db.execute(
        select(FlowAccessModel)
        .where(FlowAccessModel.flow_id == flow_id)
        .order_by(FlowAccessModel.created_at.desc())
    )
    return result.scalars().all()


@router.get("/{flow_id}/handoffs", response_model=List[FlowHandoff])
async def list_flow_handoffs(
    flow_id: str,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_viewer)
):
    """List handoff records for this flow."""
    await _get_flow_in_org(db, current_user.organization_id, flow_id)

    result = await db.execute(
        select(FlowHandoffModel)
        .where(FlowHandoffModel.flow_id == flow_id)
        .order_by(FlowHandoffModel.created_at.desc())
    )
    return result.scalars().all()


@router.post("/{flow_id}/handoff", response_model=FlowHandoff, status_code=status.HTTP_201_CREATED)
async def handoff_flow(
    flow_id: str,
    handoff_request: FlowHandoffCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_editor)
):
    """Deliver a flow to another user and grant access."""
    flow = await _get_flow_in_org(db, current_user.organization_id, flow_id)

    to_user = await _resolve_org_user(db, current_user, handoff_request.to_user_id, "to user")
    access_level = _validate_access_level(handoff_request.access_level, "editor")

    await _upsert_flow_access(
        db=db,
        flow_id=flow_id,
        user_id=to_user.id,
        access_level=access_level,
        granted_by=current_user.id,
        note=handoff_request.message,
    )

    handoff = FlowHandoffModel(
        id=str(uuid.uuid4()),
        flow_id=flow_id,
        from_user_id=current_user.id,
        to_user_id=to_user.id,
        message=handoff_request.message,
        access_level=access_level,
        status="delivered",
        completed_at=datetime.utcnow(),
    )
    db.add(handoff)
    if access_level == "owner":
        flow.owner_user_id = to_user.id
        flow.updated_at = datetime.utcnow()
    await db.commit()
    await db.refresh(handoff)
    return handoff


@router.put("/{flow_id}", response_model=Flow)
async def update_flow(
    flow_id: str,
    flow_update: FlowUpdate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_editor)
):
    """Update a flow"""
    flow = await _get_flow_in_org(db, current_user.organization_id, flow_id)

    update_data = flow_update.model_dump(exclude_unset=True)
    owner_ref = update_data.get("owner_user_id")
    if owner_ref:
        owner_user = await _resolve_org_user(db, current_user, owner_ref, "owner user")
        update_data["owner_user_id"] = owner_user.id
        await _upsert_flow_access(
            db=db,
            flow_id=flow_id,
            user_id=owner_user.id,
            access_level="owner",
            granted_by=current_user.id,
            note="Owner reassigned",
        )

    for field, value in update_data.items():
        setattr(flow, field, value)

    flow.updated_at = datetime.utcnow()
    await db.commit()
    await db.refresh(flow)
    await _enrich_internal_flows(db, [flow])
    return flow


@router.delete("/{flow_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_flow(
    flow_id: str,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_admin)
):
    """Delete a flow"""
    flow = await _get_flow_in_org(db, current_user.organization_id, flow_id)

    await db.delete(flow)
    await db.commit()
    return None


@router.post("/{flow_id}/validate", response_model=FlowValidationResponse)
async def validate_flow(
    flow_id: str,
    validation_request: FlowValidationRequest,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_editor)
):
    """Validate a flow"""
    flow = await _get_flow_in_org(db, current_user.organization_id, flow_id)

    errors = []
    warnings = []
    flow_data = validation_request.flow_data

    if not flow_data:
        errors.append({"type": "missing_data", "message": "Flow data is required"})

    if "nodes" in flow_data and not flow_data["nodes"]:
        warnings.append({"type": "empty_nodes", "message": "Flow has no nodes"})

    is_valid = len(errors) == 0

    flow.is_valid = is_valid
    flow.validation_errors = errors + warnings
    await db.commit()

    return FlowValidationResponse(is_valid=is_valid, errors=errors, warnings=warnings)


@router.post("/{flow_id}/export")
async def export_flow(
    flow_id: str,
    version_id: str = None,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_viewer)
):
    """Export a flow as JSON"""
    flow = await _get_flow_in_org(db, current_user.organization_id, flow_id)

    return {
        "flow": flow,
        "langflow_data": flow.langflow_data,
        "exported_at": datetime.utcnow().isoformat()
    }


@router.post("/import", response_model=Flow)
async def import_flow(
    project_id: str,
    flow_data: dict,
    name: str,
    description: str = None,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_editor)
):
    """Import a flow from JSON"""
    await _get_project_in_org(db, current_user.organization_id, project_id)
    db_flow = FlowModel(
        id=str(uuid.uuid4()),
        project_id=project_id,
        owner_user_id=current_user.id,
        name=name,
        description=description,
        langflow_data=flow_data,
        flow_kind="real",
    )
    db.add(db_flow)
    await _upsert_flow_access(
        db=db,
        flow_id=db_flow.id,
        user_id=current_user.id,
        access_level="owner",
        granted_by=current_user.id,
        note="Imported flow",
    )
    await db.commit()
    await db.refresh(db_flow)
    await _enrich_internal_flows(db, [db_flow])
    return db_flow
