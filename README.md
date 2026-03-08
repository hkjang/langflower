# Langflower

Langflower is an operations console for Langflow-based environments.  
It combines a `FastAPI` backend and a `Next.js` frontend to manage users, roles, projects, flows, deployments, sessions, audit logs, and cost tracking.

## Docs

- [Docs Index](./docs/README.md)
- [한국어 문서](./docs/ko/README.md)
- [Quickstart](./docs/01-quickstart.md)
- [Architecture](./docs/02-architecture.md)
- [Backend API Guide](./docs/03-backend-api-guide.md)
- [Frontend Guide](./docs/04-frontend-guide.md)
- [Operations Runbook](./docs/05-operations-runbook.md)
- [Troubleshooting](./docs/06-troubleshooting.md)
- [User Personas and Roles](./docs/02-user-personas.md)
- [Scenario Playbooks](./docs/03-scenario-playbooks.md)
- [Role-based SOP](./docs/04-role-based-sop.md)
- [Support Runbook](./docs/05-support-runbook.md)
- [FAQ](./docs/06-faq.md)

## Repository Structure

```text
langflower/
├─ backend/                 # FastAPI service
│  ├─ app/
│  │  ├─ api/               # API routers
│  │  ├─ core/              # config, DB, RBAC
│  │  ├─ models/            # SQLAlchemy models
│  │  └─ schemas/           # Pydantic schemas
│  ├─ alembic/
│  ├─ requirements.txt
│  └─ seed.py               # seed test accounts
├─ frontend/                # Next.js app
│  ├─ src/app/              # routes/pages
│  └─ src/lib/api.ts        # API client
├─ data/
├─ docker-compose.yml
└─ SPEC.md
```

## Quick Start

### Local split run

```powershell
cd D:\project\langflower\backend
py -m uvicorn app.main:app --port 8003
```

```powershell
cd D:\project\langflower\frontend
$env:NEXT_PUBLIC_API_URL="http://localhost:8003/api/v1"
npm run dev:fresh
```

### Docker

```powershell
cd D:\project\langflower
docker compose up --build
```

## Default Endpoints

- Frontend: `http://localhost:3000`
- Backend API: `http://localhost:8003` (local scripts)
- Swagger: `http://localhost:8003/docs`
- Langflow: `http://localhost:7860`
