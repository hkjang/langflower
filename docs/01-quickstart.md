# Quickstart

This guide covers the fastest way to run Langflower locally and in Docker.

## 1. Prerequisites

- Python 3.11+
- Node.js 20+
- npm 10+
- Optional: Docker + Docker Compose

## 2. Local Run (Recommended for Development)

### Backend

```powershell
cd D:\project\langflower\backend
py -m pip install -r requirements.txt
py -m uvicorn app.main:app --port 8003
```

### Frontend

```powershell
cd D:\project\langflower\frontend
npm install
$env:NEXT_PUBLIC_API_URL="http://localhost:8003/api/v1"
npm run dev:fresh
```

### Optional helper scripts

```powershell
cd D:\project\langflower
.\start_backend.bat
.\run_servers.bat
.\start_langflow.ps1
```

## 3. Seed Test Accounts (Dev only)

```powershell
cd D:\project\langflower\backend
py seed.py
```

Default users:

- `admin@langflow.ai` / `admin123`
- `editor@langflow.ai` / `editor123`
- `viewer@langflow.ai` / `viewer123`

## 4. Docker Run

```powershell
cd D:\project\langflower
docker compose up --build
```

Default ports:

- frontend: `3000`
- backend: `8000`
- langflow: `7860`
- postgres: `5432`
- redis: `6379`

## 5. Verify Startup

1. `http://localhost:8003/health`
2. `http://localhost:8003/docs`
3. `http://localhost:3000`
4. `http://localhost:7860/health`

## 6. Minimal Env Setup

### backend/.env

```env
SECRET_KEY=replace-with-a-strong-random-value
DATABASE_URL=sqlite+aiosqlite:///./langflow_mgmt.db
LANGFLOW_API_URL=http://localhost:7860
REDIS_URL=redis://localhost:6379/0
```

### frontend/.env.local

```env
NEXT_PUBLIC_API_URL=http://localhost:8003/api/v1
```

