# Database Models

from datetime import datetime
from typing import Optional, List
from sqlalchemy import Column, String, Text, DateTime, Boolean, Integer, ForeignKey, JSON, Enum as SQLEnum, Float
from sqlalchemy.orm import relationship
import enum

from app.core.database import Base


class Organization(Base):
    __tablename__ = "organizations"
    
    id = Column(String(36), primary_key=True)
    name = Column(String(255), nullable=False)
    settings = Column(JSON, default={})
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)
    
    # Relationships
    workspaces = relationship("Workspace", back_populates="organization")
    users = relationship("User", back_populates="organization")
    projects = relationship("Project", back_populates="organization")


class Workspace(Base):
    __tablename__ = "workspaces"
    
    id = Column(String(36), primary_key=True)
    organization_id = Column(String(36), ForeignKey("organizations.id"), nullable=False)
    name = Column(String(255), nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow)
    
    # Relationships
    organization = relationship("Organization", back_populates="workspaces")
    projects = relationship("Project", back_populates="workspace")


class User(Base):
    __tablename__ = "users"
    
    id = Column(String(36), primary_key=True)
    email = Column(String(255), unique=True, nullable=False)
    hashed_password = Column(String(255), nullable=False)
    full_name = Column(String(255))
    role = Column(String(50), default="viewer")  # owner, admin, editor, viewer, support, auditor
    organization_id = Column(String(36), ForeignKey("organizations.id"), nullable=False)
    is_active = Column(Boolean, default=True)
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)
    
    # Relationships
    organization = relationship("Organization", back_populates="users")


class Project(Base):
    __tablename__ = "projects"
    
    id = Column(String(36), primary_key=True)
    organization_id = Column(String(36), ForeignKey("organizations.id"), nullable=False)
    workspace_id = Column(String(36), ForeignKey("workspaces.id"), nullable=True)
    name = Column(String(255), nullable=False)
    description = Column(Text)
    tags = Column(JSON, default=[])
    is_deleted = Column(Boolean, default=False)
    deleted_at = Column(DateTime, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)
    
    # Relationships
    organization = relationship("Organization", back_populates="projects")
    workspace = relationship("Workspace", back_populates="projects")
    flows = relationship("Flow", back_populates="project")
    api_keys = relationship("APIKey", back_populates="project")
    deployments = relationship("Deployment", back_populates="project")
    sessions = relationship("Session", back_populates="project")
    secrets = relationship("Secret", back_populates="project")
    execution_logs = relationship("ExecutionLog", back_populates="project")


class Flow(Base):
    __tablename__ = "flows"
    
    id = Column(String(36), primary_key=True)
    project_id = Column(String(36), ForeignKey("projects.id"), nullable=False)
    owner_user_id = Column(String(36), ForeignKey("users.id"), nullable=True)
    name = Column(String(255), nullable=False)
    description = Column(Text)
    langflow_id = Column(String(255), nullable=True)  # ID in Langflow system
    langflow_data = Column(JSON, default={})  # Raw flow data from Langflow
    flow_kind = Column(String(20), default="real", nullable=False)  # sample, real
    tags = Column(JSON, default=[])
    is_valid = Column(Boolean, default=True)
    validation_errors = Column(JSON, default=[])
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)
    
    # Relationships
    project = relationship("Project", back_populates="flows")
    versions = relationship("FlowVersion", back_populates="flow", order_by="FlowVersion.created_at.desc()")
    deployments = relationship("Deployment", back_populates="flow")
    accesses = relationship("FlowAccess", back_populates="flow")
    handoffs = relationship("FlowHandoff", back_populates="flow")


class FlowAccess(Base):
    __tablename__ = "flow_accesses"

    id = Column(String(36), primary_key=True)
    flow_id = Column(String(36), ForeignKey("flows.id"), nullable=False)
    user_id = Column(String(36), ForeignKey("users.id"), nullable=False)
    access_level = Column(String(20), default="owner")  # owner, editor, viewer
    granted_by = Column(String(36), ForeignKey("users.id"), nullable=True)
    note = Column(Text, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    flow = relationship("Flow", back_populates="accesses")


class FlowHandoff(Base):
    __tablename__ = "flow_handoffs"

    id = Column(String(36), primary_key=True)
    flow_id = Column(String(36), ForeignKey("flows.id"), nullable=False)
    from_user_id = Column(String(36), ForeignKey("users.id"), nullable=False)
    to_user_id = Column(String(36), ForeignKey("users.id"), nullable=False)
    message = Column(Text, nullable=True)
    access_level = Column(String(20), default="editor")  # owner, editor, viewer
    status = Column(String(20), default="delivered")  # delivered, accepted, rejected
    created_at = Column(DateTime, default=datetime.utcnow)
    completed_at = Column(DateTime, nullable=True)

    flow = relationship("Flow", back_populates="handoffs")


class FlowVersion(Base):
    __tablename__ = "flow_versions"
    
    id = Column(String(36), primary_key=True)
    flow_id = Column(String(36), ForeignKey("flows.id"), nullable=False)
    version_type = Column(String(50), nullable=False)  # draft, release
    version_number = Column(Integer, default=1)
    version_tag = Column(String(100))
    flow_data = Column(JSON, default={})
    release_notes = Column(Text)
    is_current = Column(Boolean, default=False)
    created_at = Column(DateTime, default=datetime.utcnow)
    created_by = Column(String(36), ForeignKey("users.id"), nullable=True)
    
    # Relationships
    flow = relationship("Flow", back_populates="versions")
    deployments = relationship("Deployment", back_populates="flow_version")


class Deployment(Base):
    __tablename__ = "deployments"
    
    id = Column(String(36), primary_key=True)
    flow_id = Column(String(36), ForeignKey("flows.id"), nullable=False)
    flow_version_id = Column(String(36), ForeignKey("flow_versions.id"), nullable=False)
    project_id = Column(String(36), ForeignKey("projects.id"), nullable=False)
    environment = Column(String(50), default="prod")  # dev, stage, prod
    status = Column(String(50), default="pending")  # pending, deploying, active, rolled_back, failed
    environment_variables = Column(JSON, default={})
    is_active = Column(Boolean, default=True)
    deployed_at = Column(DateTime)
    deployed_by = Column(String(36), ForeignKey("users.id"), nullable=True)
    rolled_back_at = Column(DateTime, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)
    
    # Relationships
    flow = relationship("Flow", back_populates="deployments")
    flow_version = relationship("FlowVersion", back_populates="deployments")
    project = relationship("Project", back_populates="deployments")


class APIKey(Base):
    __tablename__ = "api_keys"
    
    id = Column(String(36), primary_key=True)
    project_id = Column(String(36), ForeignKey("projects.id"), nullable=False)
    key_hash = Column(String(255), nullable=False)
    key_prefix = Column(String(10), nullable=False)  # For display (e.g., "lf_live_...")
    name = Column(String(255))
    permissions = Column(JSON, default={"flows": ["*"], "environments": ["prod"]})
    rate_limit = Column(Integer, default=100)  # requests per minute
    ip_whitelist = Column(JSON, default=[])
    expires_at = Column(DateTime, nullable=True)
    last_used_at = Column(DateTime, nullable=True)
    is_active = Column(Boolean, default=True)
    created_at = Column(DateTime, default=datetime.utcnow)
    created_by = Column(String(36), ForeignKey("users.id"), nullable=True)
    
    # Relationships
    project = relationship("Project", back_populates="api_keys")


class Session(Base):
    __tablename__ = "sessions"
    
    id = Column(String(36), primary_key=True)
    project_id = Column(String(36), ForeignKey("projects.id"), nullable=False)
    flow_id = Column(String(36), ForeignKey("flows.id"), nullable=False)
    session_key = Column(String(255), unique=True, nullable=False)
    external_user_id = Column(String(255), nullable=True)
    context = Column(JSON, default={})
    history = Column(JSON, default=[])  # Conversation history
    ttl = Column(Integer, default=1800)  # 30 minutes in seconds
    is_expired = Column(Boolean, default=False)
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)
    
    # Relationships
    project = relationship("Project", back_populates="sessions")
    execution_logs = relationship("ExecutionLog", back_populates="session")


class ExecutionLog(Base):
    __tablename__ = "execution_logs"
    
    id = Column(String(36), primary_key=True)
    project_id = Column(String(36), ForeignKey("projects.id"), nullable=False)
    session_id = Column(String(36), ForeignKey("sessions.id"), nullable=True)
    flow_id = Column(String(36), ForeignKey("flows.id"), nullable=False)
    deployment_id = Column(String(36), ForeignKey("deployments.id"), nullable=True)
    trace_id = Column(String(36), unique=True, nullable=False)
    api_key_id = Column(String(36), ForeignKey("api_keys.id"), nullable=True)
    
    # Request
    request_method = Column(String(10))
    request_path = Column(Text)
    request_headers = Column(JSON)
    request_body = Column(Text)
    
    # Response
    response_status = Column(Integer)
    response_body = Column(Text)
    response_time_ms = Column(Integer)
    
    # Langflow specific
    langflow_request = Column(JSON)
    langflow_response = Column(JSON)
    node_timings = Column(JSON, default=[])
    
    # Tokens & Cost
    input_tokens = Column(Integer, default=0)
    output_tokens = Column(Integer, default=0)
    estimated_cost = Column(Float, default=0.0)
    
    # Error
    error_message = Column(Text)
    error_stack = Column(Text)
    
    created_at = Column(DateTime, default=datetime.utcnow)
    
    # Relationships
    project = relationship("Project", back_populates="execution_logs")
    session = relationship("Session", back_populates="execution_logs")


class Secret(Base):
    __tablename__ = "secrets"
    
    id = Column(String(36), primary_key=True)
    project_id = Column(String(36), ForeignKey("projects.id"), nullable=False)
    name = Column(String(255), nullable=False)
    value_encrypted = Column(Text, nullable=False)  # Encrypted value
    description = Column(Text)
    scope = Column(String(50), default="project")  # project, environment
    environment = Column(String(50), nullable=True)  # dev, stage, prod
    is_active = Column(Boolean, default=True)
    last_rotated_at = Column(DateTime, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)
    
    # Relationships
    project = relationship("Project", back_populates="secrets")


class AuditLog(Base):
    __tablename__ = "audit_logs"

    id = Column(String(36), primary_key=True)
    organization_id = Column(String(36), ForeignKey("organizations.id"), nullable=False)
    user_id = Column(String(36), ForeignKey("users.id"), nullable=True)
    action = Column(String(100), nullable=False)  # create, update, delete, etc.
    resource_type = Column(String(50), nullable=False)  # project, flow, etc.
    resource_id = Column(String(36), nullable=False)
    changes = Column(JSON, default={})
    ip_address = Column(String(45))
    user_agent = Column(Text)
    created_at = Column(DateTime, default=datetime.utcnow)


class ApprovalRequest(Base):
    __tablename__ = "approval_requests"

    id = Column(String(36), primary_key=True)
    deployment_id = Column(String(36), ForeignKey("deployments.id"), nullable=False)
    requested_by = Column(String(36), ForeignKey("users.id"), nullable=True)
    notes = Column(Text, default="")
    status = Column(String(50), default="pending")  # pending, approved, rejected
    approved_by = Column(String(36), ForeignKey("users.id"), nullable=True)
    approval_notes = Column(Text, default="")
    rejected_by = Column(String(36), ForeignKey("users.id"), nullable=True)
    rejection_reason = Column(Text, default="")
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)


class UsageRecord(Base):
    __tablename__ = "usage_records"

    id = Column(String(36), primary_key=True)
    organization_id = Column(String(36), ForeignKey("organizations.id"), nullable=False)
    project_id = Column(String(36), ForeignKey("projects.id"), nullable=True)
    flow_id = Column(String(36), ForeignKey("flows.id"), nullable=True)
    tokens = Column(Integer, default=0)
    requests_count = Column(Integer, default=1)
    cost = Column(Float, default=0.0)
    recorded_at = Column(DateTime, default=datetime.utcnow)


class Quota(Base):
    __tablename__ = "quotas"

    id = Column(String(36), primary_key=True)
    project_id = Column(String(36), ForeignKey("projects.id"), nullable=False, unique=True)
    organization_id = Column(String(36), ForeignKey("organizations.id"), nullable=False)
    monthly_tokens = Column(Integer, default=1000000)
    monthly_requests = Column(Integer, default=10000)
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)
