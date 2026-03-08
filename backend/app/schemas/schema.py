# Pydantic Schemas for API

from pydantic import BaseModel, EmailStr
from typing import Optional, List, Any
from datetime import datetime
from enum import Enum


# Enums
class Role(str, Enum):
    owner = "owner"
    admin = "admin"
    editor = "editor"
    viewer = "viewer"
    support = "support"
    auditor = "auditor"


class VersionType(str, Enum):
    draft = "draft"
    release = "release"


class DeploymentStatus(str, Enum):
    pending = "pending"
    deploying = "deploying"
    active = "active"
    rolled_back = "rolled_back"
    failed = "failed"


class Environment(str, Enum):
    dev = "dev"
    stage = "stage"
    prod = "prod"

class FlowKind(str, Enum):
    sample = "sample"
    real = "real"


# Organization
class OrganizationBase(BaseModel):
    name: str
    settings: Optional[dict] = {}


class OrganizationCreate(OrganizationBase):
    pass


class OrganizationUpdate(BaseModel):
    name: Optional[str] = None
    settings: Optional[dict] = None


class Organization(OrganizationBase):
    id: str
    created_at: datetime
    updated_at: datetime

    class Config:
        from_attributes = True


# Workspace
class WorkspaceBase(BaseModel):
    name: str


class WorkspaceCreate(WorkspaceBase):
    organization_id: str


class WorkspaceUpdate(BaseModel):
    name: Optional[str] = None


class Workspace(WorkspaceBase):
    id: str
    organization_id: str
    created_at: datetime

    class Config:
        from_attributes = True


# User
class UserBase(BaseModel):
    email: EmailStr
    full_name: Optional[str] = None
    role: Role = Role.viewer


class UserCreate(UserBase):
    password: str
    organization_id: str


class UserUpdate(BaseModel):
    email: Optional[EmailStr] = None
    full_name: Optional[str] = None
    role: Optional[Role] = None
    is_active: Optional[bool] = None


class User(UserBase):
    id: str
    organization_id: str
    is_active: bool
    created_at: datetime
    updated_at: datetime

    class Config:
        from_attributes = True


# Project
class ProjectBase(BaseModel):
    name: str
    description: Optional[str] = None
    tags: List[str] = []


class ProjectCreate(ProjectBase):
    organization_id: Optional[str] = None
    workspace_id: Optional[str] = None


class ProjectUpdate(BaseModel):
    name: Optional[str] = None
    description: Optional[str] = None
    tags: Optional[List[str]] = None


class Project(ProjectBase):
    id: str
    organization_id: str
    workspace_id: Optional[str] = None
    is_deleted: bool
    deleted_at: Optional[datetime]
    created_at: datetime
    updated_at: datetime

    class Config:
        from_attributes = True


# Flow
class FlowBase(BaseModel):
    name: str
    description: Optional[str] = None
    flow_kind: FlowKind = FlowKind.real
    tags: List[str] = []


class FlowCreate(FlowBase):
    project_id: str
    owner_user_id: Optional[str] = None
    langflow_id: Optional[str] = None
    langflow_data: Optional[dict] = {}


class FlowUpdate(BaseModel):
    name: Optional[str] = None
    description: Optional[str] = None
    flow_kind: Optional[FlowKind] = None
    tags: Optional[List[str]] = None
    owner_user_id: Optional[str] = None
    langflow_data: Optional[dict] = None


class Flow(FlowBase):
    id: str
    project_id: str
    project_name: Optional[str] = None
    owner_user_id: Optional[str] = None
    owner_email: Optional[str] = None
    owner_name: Optional[str] = None
    langflow_id: Optional[str] = None
    langflow_data: dict
    is_valid: bool
    validation_errors: List[dict]
    created_at: datetime
    updated_at: datetime

    class Config:
        from_attributes = True


# Flow Version
class FlowVersionBase(BaseModel):
    version_type: str = "draft"
    version_tag: Optional[str] = None
    flow_data: dict = {}
    release_notes: Optional[str] = None


class FlowVersionCreate(BaseModel):
    version_type: str = "draft"
    version_tag: Optional[str] = None
    flow_data: dict = {}
    release_notes: Optional[str] = None
    created_by: Optional[str] = None
    version_number: int = 1


class FlowVersionRelease(BaseModel):
    version_tag: Optional[str] = None
    release_notes: Optional[str] = None


class FlowVersion(FlowVersionBase):
    id: str
    flow_id: str
    version_number: int
    is_current: bool
    created_at: datetime
    created_by: Optional[str] = None

    class Config:
        from_attributes = True


# Deployment
class DeploymentBase(BaseModel):
    environment: Environment = Environment.prod
    environment_variables: dict = {}


class DeploymentCreate(DeploymentBase):
    flow_id: str
    flow_version_id: str
    project_id: str
    deployed_by: Optional[str] = None


class DeploymentUpdate(BaseModel):
    status: Optional[DeploymentStatus] = None
    environment_variables: Optional[dict] = None


class Deployment(DeploymentBase):
    id: str
    flow_id: str
    flow_version_id: str
    project_id: str
    status: str
    is_active: bool
    deployed_at: Optional[datetime]
    deployed_by: Optional[str] = None
    rolled_back_at: Optional[datetime]
    created_at: datetime

    class Config:
        from_attributes = True


# API Key
class APIKeyBase(BaseModel):
    name: Optional[str] = None
    permissions: dict = {"flows": ["*"], "environments": ["prod"]}
    rate_limit: int = 100
    ip_whitelist: List[str] = []
    expires_at: Optional[datetime] = None


class APIKeyCreate(APIKeyBase):
    project_id: str
    created_by: Optional[str] = None


class APIKey(APIKeyBase):
    id: str
    project_id: str
    key_prefix: str
    is_active: bool
    last_used_at: Optional[datetime]
    created_at: datetime
    created_by: Optional[str] = None

    class Config:
        from_attributes = True


class APIKeyWithSecret(APIKey):
    """API key with the actual secret (only shown once on creation)"""
    secret: str


# Langflow API Key
class LangflowAPIKeyBase(BaseModel):
    name: Optional[str] = None


class LangflowAPIKeyCreate(LangflowAPIKeyBase):
    user_id: Optional[str] = None


class LangflowAPIKey(LangflowAPIKeyBase):
    id: str
    user_id: str
    key_prefix: str
    is_active: bool
    total_uses: int
    last_used_at: Optional[datetime] = None
    created_at: datetime


class LangflowAPIKeyWithSecret(LangflowAPIKey):
    secret: str


class LangflowUser(BaseModel):
    langflow_user_id: str
    username: str
    mapped_email: str
    is_active: bool
    is_superuser: bool
    internal_user_id: Optional[str] = None
    sync_status: str
    created_at: Optional[datetime] = None
    updated_at: Optional[datetime] = None


class LangflowUserSyncRequest(BaseModel):
    dry_run: bool = False
    deactivate_missing: bool = False


class LangflowUserSyncResult(BaseModel):
    ok: bool
    organization_id: str
    dry_run: bool
    processed: int
    created: int
    updated: int
    skipped: int
    deactivated: int
    items: List[dict]


class LangflowProjectFlowSyncRequest(BaseModel):
    dry_run: bool = False


class LangflowProjectFlowSyncResult(BaseModel):
    ok: bool
    organization_id: str
    dry_run: bool
    projects: dict
    flows: dict
    items: List[dict]


class LangflowConfigUpdate(BaseModel):
    db_path: Optional[str] = None
    api_url: Optional[str] = None


class LangflowConfigResponse(BaseModel):
    configured_db_path: str
    configured_api_url: str
    resolved_db_path: str
    resolved_api_url: str
    db_connected: bool


# Session
class SessionBase(BaseModel):
    flow_id: str
    external_user_id: Optional[str] = None
    context: dict = {}
    ttl: int = 1800


class SessionCreate(SessionBase):
    project_id: str


class SessionUpdate(BaseModel):
    context: Optional[dict] = None
    history: Optional[List[dict]] = None


class Session(SessionBase):
    id: str
    project_id: str
    session_key: str
    history: List[dict]
    is_expired: bool
    created_at: datetime
    updated_at: datetime

    class Config:
        from_attributes = True


# Execution
class ExecutionRequest(BaseModel):
    input_text: str
    session_id: Optional[str] = None
    context: dict = {}
    callbacks: Optional[dict] = None


class ExecutionResponse(BaseModel):
    trace_id: str
    session_id: Optional[str]
    output_text: str
    error_message: Optional[str] = None
    node_timings: List[dict]
    input_tokens: int
    output_tokens: int
    estimated_cost: float
    response_time_ms: int


# Secret
class SecretBase(BaseModel):
    name: str
    description: Optional[str] = None
    scope: str = "project"
    environment: Optional[str] = None


class SecretCreate(SecretBase):
    project_id: str
    value: str


class SecretUpdate(BaseModel):
    name: Optional[str] = None
    description: Optional[str] = None
    value: Optional[str] = None


class Secret(SecretBase):
    id: str
    project_id: str
    is_active: bool
    last_rotated_at: Optional[datetime]
    created_at: datetime
    updated_at: datetime

    class Config:
        from_attributes = True


# Execution Log
class ExecutionLogBase(BaseModel):
    pass


class ExecutionLog(ExecutionLogBase):
    id: str
    project_id: str
    session_id: Optional[str] = None
    flow_id: str
    deployment_id: Optional[str] = None
    trace_id: str
    request_method: Optional[str]
    request_path: Optional[str]
    response_status: Optional[int]
    response_time_ms: Optional[int]
    input_tokens: int
    output_tokens: int
    estimated_cost: float
    error_message: Optional[str]
    created_at: datetime

    class Config:
        from_attributes = True


# Audit Log
class AuditLog(BaseModel):
    id: str
    organization_id: str
    user_id: Optional[str] = None
    action: str
    resource_type: str
    resource_id: str
    changes: dict
    ip_address: Optional[str]
    user_agent: Optional[str]
    created_at: datetime

    class Config:
        from_attributes = True


# Flow Validation
class FlowValidationRequest(BaseModel):
    flow_data: dict


class FlowValidationResponse(BaseModel):
    is_valid: bool
    errors: List[dict]
    warnings: List[dict]


class FlowDuplicateRequest(BaseModel):
    name: Optional[str] = None
    project_id: Optional[str] = None
    target_user_id: Optional[str] = None  # user UUID or email
    handoff_to_user_id: Optional[str] = None  # user UUID or email
    handoff_message: Optional[str] = None
    handoff_access_level: str = "editor"


class FlowAccess(BaseModel):
    id: str
    flow_id: str
    user_id: str
    access_level: str
    granted_by: Optional[str] = None
    note: Optional[str] = None
    created_at: datetime
    updated_at: datetime

    class Config:
        from_attributes = True


class FlowHandoffCreate(BaseModel):
    to_user_id: str  # user UUID or email
    message: Optional[str] = None
    access_level: str = "editor"


class FlowHandoff(BaseModel):
    id: str
    flow_id: str
    from_user_id: str
    to_user_id: str
    message: Optional[str] = None
    access_level: str
    status: str
    created_at: datetime
    completed_at: Optional[datetime] = None

    class Config:
        from_attributes = True


# Flow Import/Export
class FlowExport(BaseModel):
    flow: Flow
    version: FlowVersion
    flow_data: dict


# Token
class Token(BaseModel):
    access_token: str
    token_type: str


class TokenData(BaseModel):
    user_id: Optional[str] = None


# User Management
class UserInviteCreate(BaseModel):
    email: EmailStr
    full_name: Optional[str] = None
    role: Role = Role.viewer


class UserResponse(BaseModel):
    id: str
    email: str
    full_name: Optional[str] = None
    role: str
    organization_id: str
    is_active: bool
    created_at: datetime
    updated_at: datetime

    class Config:
        from_attributes = True


# Approval Request
class ApprovalStatus(str, Enum):
    pending = "pending"
    approved = "approved"
    rejected = "rejected"


class ApprovalRequestCreate(BaseModel):
    requested_by: Optional[str] = None
    notes: Optional[str] = ""


class ApprovalAction(BaseModel):
    approved_by: Optional[str] = None
    notes: Optional[str] = ""
    reason: Optional[str] = ""


class ApprovalRequestResponse(BaseModel):
    id: str
    deployment_id: str
    requested_by: Optional[str] = None
    notes: Optional[str] = ""
    status: str
    approved_by: Optional[str] = None
    approval_notes: Optional[str] = None
    rejected_by: Optional[str] = None
    rejection_reason: Optional[str] = None
    created_at: datetime
    updated_at: datetime

    class Config:
        from_attributes = True


# Usage
class UsageRecordCreate(BaseModel):
    project_id: Optional[str] = None
    flow_id: Optional[str] = None
    tokens: int = 0
    cost: float = 0.0


class UsageSummary(BaseModel):
    total_tokens: int
    total_requests: int
    total_cost: float
    by_project: dict
    by_flow: dict


# Quota
class QuotaCreate(BaseModel):
    monthly_tokens: int = 1000000
    monthly_requests: int = 10000


class QuotaResponse(BaseModel):
    project_id: str
    monthly_tokens: int
    monthly_requests: int
    used_tokens: int
    used_requests: int
