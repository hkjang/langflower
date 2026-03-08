# Projects API Router

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from typing import List
import uuid
from datetime import datetime
import sqlite3

from app.core.database import get_db
from app.core.langflow_config import get_langflow_connection_config
from app.core.rbac import require_viewer, require_editor, require_admin
from app.models.database import Project as ProjectModel, Organization, User
from app.schemas.schema import ProjectCreate, ProjectUpdate, Project

router = APIRouter()


@router.get("/external-projects")
@router.get("/external-projects/")
async def list_langflow_projects(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_viewer)
):
    """List projects (folders) directly from Langflow database."""
    config = await get_langflow_connection_config(db, current_user.organization_id)
    db_path = str(config.get("resolved", {}).get("db_path") or "").strip()
    if not db_path:
        configured_db_path = str(config.get("configured", {}).get("db_path") or "").strip()
        if configured_db_path:
            raise HTTPException(
                status_code=500,
                detail=f"Langflow database not found at configured path: {configured_db_path}",
            )
        raise HTTPException(status_code=500, detail="Langflow database not found")

    try:
        conn = sqlite3.connect(db_path)
        conn.row_factory = sqlite3.Row
        cursor = conn.cursor()
        cursor.execute("SELECT id, name, description FROM folder ORDER BY name")
        folders = cursor.fetchall()

        cursor.execute("SELECT folder_id, COUNT(*) as flow_count FROM flow GROUP BY folder_id")
        flow_count_rows = cursor.fetchall()
        flow_count_map = {row["folder_id"]: row["flow_count"] for row in flow_count_rows}

        projects = []
        now = datetime.utcnow().isoformat()
        for folder in folders:
            projects.append({
                "id": folder["id"],
                "name": folder["name"],
                "description": folder["description"] or "",
                "tags": [],
                "created_at": now,
                "updated_at": now,
                "is_external": True,
                "flow_count": flow_count_map.get(folder["id"], 0),
            })

        conn.close()
        return projects
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to read Langflow projects: {str(e)}")


@router.get("/", response_model=List[Project])
async def list_projects(
    skip: int = 0,
    limit: int = 100,
    organization_id: str = None,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_viewer)
):
    """List all projects"""
    try:
        query = select(ProjectModel).where(
            ProjectModel.is_deleted == False,
            ProjectModel.organization_id == current_user.organization_id
        )

        query = query.offset(skip).limit(limit).order_by(ProjectModel.created_at.desc())
        result = await db.execute(query)
        return result.scalars().all()
    except Exception as e:
        import traceback
        traceback.print_exc()
        raise HTTPException(status_code=500, detail=f"Error: {str(e)}")


@router.post("/", response_model=Project, status_code=status.HTTP_201_CREATED)
async def create_project(
    project: ProjectCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_editor)
):
    """Create a new project"""
    org_id = current_user.organization_id

    db_project = ProjectModel(
        id=str(uuid.uuid4()),
        organization_id=org_id,
        workspace_id=project.workspace_id,
        name=project.name,
        description=project.description,
        tags=project.tags,
    )
    db.add(db_project)
    await db.commit()
    await db.refresh(db_project)
    return db_project


@router.get("/{project_id}", response_model=Project)
async def get_project(
    project_id: str,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_viewer)
):
    """Get a project by ID"""
    result = await db.execute(
        select(ProjectModel).where(
            ProjectModel.id == project_id,
            ProjectModel.is_deleted == False,
            ProjectModel.organization_id == current_user.organization_id
        )
    )
    project = result.scalar_one_or_none()
    if not project:
        raise HTTPException(status_code=404, detail="Project not found")
    return project


@router.put("/{project_id}", response_model=Project)
async def update_project(
    project_id: str,
    project_update: ProjectUpdate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_editor)
):
    """Update a project"""
    result = await db.execute(
        select(ProjectModel).where(
            ProjectModel.id == project_id,
            ProjectModel.is_deleted == False,
            ProjectModel.organization_id == current_user.organization_id
        )
    )
    project = result.scalar_one_or_none()
    if not project:
        raise HTTPException(status_code=404, detail="Project not found")

    update_data = project_update.model_dump(exclude_unset=True)
    for field, value in update_data.items():
        setattr(project, field, value)

    project.updated_at = datetime.utcnow()
    await db.commit()
    await db.refresh(project)
    return project


@router.delete("/{project_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_project(
    project_id: str,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_admin)
):
    """Soft delete a project"""
    result = await db.execute(
        select(ProjectModel).where(
            ProjectModel.id == project_id,
            ProjectModel.is_deleted == False,
            ProjectModel.organization_id == current_user.organization_id
        )
    )
    project = result.scalar_one_or_none()
    if not project:
        raise HTTPException(status_code=404, detail="Project not found")

    project.is_deleted = True
    project.deleted_at = datetime.utcnow()
    await db.commit()
    return None
