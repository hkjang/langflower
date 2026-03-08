# 빠른 시작

## 1. 필수 준비물

- Python 3.11+
- Node.js 20+
- npm 10+
- (선택) Docker + Docker Compose

## 2. 로컬 수동 실행 (권장)

### 백엔드

```powershell
cd D:\project\langflower\backend
py -m pip install -r requirements.txt
py -m uvicorn app.main:app --port 8003
```

### 프론트엔드

```powershell
cd D:\project\langflower\frontend
npm install
$env:NEXT_PUBLIC_API_URL="http://localhost:8003/api/v1"
npm run dev:fresh
```

## 3. 초기 계정 시드 (개발용)

```powershell
cd D:\project\langflower\backend
py seed.py
```

생성 계정:

- `admin@langflow.ai` / `admin123`
- `editor@langflow.ai` / `editor123`
- `viewer@langflow.ai` / `viewer123`

## 4. Docker 일괄 실행

```powershell
cd D:\project\langflower
docker compose up --build
```

기본 포트:

- frontend: `3000`
- backend: `8000`
- langflow: `7860`
- postgres: `5432`
- redis: `6379`

## 5. 최초 확인 체크리스트

1. `http://localhost:8003/health` 응답 확인
2. `http://localhost:8003/docs` Swagger 접근 확인
3. `http://localhost:3000` 접속 및 로그인 확인
4. `/system/health`에서 database/langflow 상태 확인

## 6. 환경변수 최소 세트

### `backend/.env`

```env
SECRET_KEY=replace-me
DATABASE_URL=sqlite+aiosqlite:///./langflow_mgmt.db
LANGFLOW_API_URL=http://localhost:7860
REDIS_URL=redis://localhost:6379/0
```

### `frontend/.env.local`

```env
NEXT_PUBLIC_API_URL=http://localhost:8003/api/v1
```

