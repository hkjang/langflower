# Deployments API Router

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from typing import List
import uuid
from datetime import datetime

from app.core.database import get_db
from app.core.rbac import require_viewer, require_editor, require_admin
from app.models.database import Deployment as DeploymentModel, FlowVersion, User
from app.schemas.schema import DeploymentCreate, DeploymentUpdate, Deployment

router = APIRouter()


@router.get("/", response_model=List[Deployment])
async def list_deployments(
    skip: int = 0, limit: int = 100,
    project_id: str = None, flow_id: str = None, environment: str = None,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_viewer)
):
    """List all deployments"""
    query = select(DeploymentModel)
    if project_id:
        query = query.where(DeploymentModel.project_id == project_id)
    if flow_id:
        query = query.where(DeploymentModel.flow_id == flow_id)
    if environment:
        query = query.where(DeploymentModel.environment == environment)
    query = query.offset(skip).limit(limit).order_by(DeploymentModel.created_at.desc())
    result = await db.execute(query)
    return result.scalars().all()


@router.post("/", response_model=Deployment, status_code=status.HTTP_201_CREATED)
async def create_deployment(
    deployment: DeploymentCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_editor)
):
    """Create a new deployment"""
    result = await db.execute(select(FlowVersion).where(FlowVersion.id == deployment.flow_version_id))
    flow_version = result.scalar_one_or_none()
    if not flow_version:
        raise HTTPException(status_code=404, detail="Flow version not found")

    db_deployment = DeploymentModel(
        id=str(uuid.uuid4()),
        flow_id=deployment.flow_id,
        flow_version_id=deployment.flow_version_id,
        project_id=deployment.project_id,
        environment=deployment.environment,
        environment_variables=deployment.environment_variables,
        status="deploying",
        deployed_by=current_user.id,
    )
    db.add(db_deployment)
    await db.commit()

    db_deployment.status = "active"
    db_deployment.is_active = True
    db_deployment.deployed_at = datetime.utcnow()
    await db.commit()
    await db.refresh(db_deployment)
    return db_deployment


@router.get("/{deployment_id}", response_model=Deployment)
async def get_deployment(
    deployment_id: str,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_viewer)
):
    """Get a deployment by ID"""
    result = await db.execute(select(DeploymentModel).where(DeploymentModel.id == deployment_id))
    deployment = result.scalar_one_or_none()
    if not deployment:
        raise HTTPException(status_code=404, detail="Deployment not found")
    return deployment


@router.put("/{deployment_id}", response_model=Deployment)
async def update_deployment(
    deployment_id: str,
    deployment_update: DeploymentUpdate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_editor)
):
    """Update a deployment"""
    result = await db.execute(select(DeploymentModel).where(DeploymentModel.id == deployment_id))
    deployment = result.scalar_one_or_none()
    if not deployment:
        raise HTTPException(status_code=404, detail="Deployment not found")

    update_data = deployment_update.model_dump(exclude_unset=True)
    for field, value in update_data.items():
        setattr(deployment, field, value)
    await db.commit()
    await db.refresh(deployment)
    return deployment


@router.post("/{deployment_id}/rollback", response_model=Deployment)
async def rollback_deployment(
    deployment_id: str,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_editor)
):
    """Rollback a deployment"""
    result = await db.execute(select(DeploymentModel).where(DeploymentModel.id == deployment_id))
    deployment = result.scalar_one_or_none()
    if not deployment:
        raise HTTPException(status_code=404, detail="Deployment not found")

    deployment.status = "rolled_back"
    deployment.is_active = False
    deployment.rolled_back_at = datetime.utcnow()

    result = await db.execute(
        select(DeploymentModel).where(
            DeploymentModel.flow_id == deployment.flow_id,
            DeploymentModel.environment == deployment.environment,
            DeploymentModel.id != deployment_id,
            DeploymentModel.status == "active"
        ).order_by(DeploymentModel.deployed_at.desc())
    )
    previous_deployment = result.scalars().first()
    if previous_deployment:
        previous_deployment.is_active = True

    await db.commit()
    await db.refresh(deployment)
    return deployment


@router.get("/environment/{environment}", response_model=List[Deployment])
async def get_deployments_by_environment(
    environment: str, flow_id: str = None,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_viewer)
):
    """Get active deployments by environment"""
    query = select(DeploymentModel).where(
        DeploymentModel.environment == environment,
        DeploymentModel.is_active == True
    )
    if flow_id:
        query = query.where(DeploymentModel.flow_id == flow_id)
    result = await db.execute(query)
    return result.scalars().all()
