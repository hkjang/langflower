# Main FastAPI Application

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.core.config import settings
from app.core.database import init_db
from app.api import projects, flows, versions, deployments, execution, api_keys, langflow_api_keys, langflow_users, langflow_ops, langflow_mcp, sessions, secrets, auth, organizations, workspaces, audit_logs, tests, approvals, cost, users, system

app = FastAPI(
    title=settings.APP_NAME,
    description="Langflow Management Service API",
    version="1.0.0",
    docs_url="/docs",
    redoc_url="/redoc",
)

# CORS
dev_origins = [
    "http://localhost:3000",
    "http://localhost:3001",
    "http://localhost:3002",
    "http://localhost:3010",
    "http://localhost:3011",
]
allow_origins = list(dict.fromkeys([*settings.BACKEND_CORS_ORIGINS, *dev_origins]))

app.add_middleware(
    CORSMiddleware,
    allow_origins=allow_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


import logging

logger = logging.getLogger(__name__)


@app.on_event("startup")
async def startup_event():
    try:
        await init_db()
    except Exception as e:
        logger.warning(f"Database not available: {e}. Running without database.")


@app.get("/")
async def root():
    return {
        "name": settings.APP_NAME,
        "version": "1.0.0",
        "docs": "/docs"
    }


@app.get("/health")
async def health_check():
    return {"status": "healthy"}


# Include routers
app.include_router(auth.router, prefix=settings.API_V1_PREFIX + "/auth", tags=["auth"])
app.include_router(projects.router, prefix=settings.API_V1_PREFIX + "/projects", tags=["projects"])
app.include_router(flows.router, prefix=settings.API_V1_PREFIX + "/flows", tags=["flows"])
app.include_router(versions.router, prefix=settings.API_V1_PREFIX + "/flows", tags=["versions"])
app.include_router(deployments.router, prefix=settings.API_V1_PREFIX + "/deployments", tags=["deployments"])
app.include_router(execution.router, prefix=settings.API_V1_PREFIX + "/execute", tags=["execution"])
app.include_router(api_keys.router, prefix=settings.API_V1_PREFIX + "/keys", tags=["api-keys"])
app.include_router(langflow_api_keys.router, prefix=settings.API_V1_PREFIX + "/langflow/keys", tags=["langflow-api-keys"])
app.include_router(langflow_users.router, prefix=settings.API_V1_PREFIX + "/langflow/users", tags=["langflow-users"])
app.include_router(langflow_ops.router, prefix=settings.API_V1_PREFIX + "/langflow", tags=["langflow-ops"])
app.include_router(langflow_mcp.router, prefix=settings.API_V1_PREFIX + "/langflow", tags=["langflow-mcp"])
app.include_router(sessions.router, prefix=settings.API_V1_PREFIX + "/sessions", tags=["sessions"])
app.include_router(secrets.router, prefix=settings.API_V1_PREFIX + "/secrets", tags=["secrets"])
app.include_router(organizations.router, prefix=settings.API_V1_PREFIX + "/organizations", tags=["organizations"])
app.include_router(workspaces.router, prefix=settings.API_V1_PREFIX + "/workspaces", tags=["workspaces"])
app.include_router(audit_logs.router, prefix=settings.API_V1_PREFIX + "/audit-logs", tags=["audit-logs"])
app.include_router(tests.router, prefix=settings.API_V1_PREFIX + "/flows", tags=["tests"])
app.include_router(approvals.router, prefix=settings.API_V1_PREFIX + "/deployments", tags=["approvals"])
app.include_router(cost.router, prefix=settings.API_V1_PREFIX, tags=["cost"])
app.include_router(users.router, prefix=settings.API_V1_PREFIX + "/users", tags=["users"])
app.include_router(system.router, prefix=settings.API_V1_PREFIX + "/system", tags=["system"])
