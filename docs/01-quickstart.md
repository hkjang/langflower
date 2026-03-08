# 빠른 시작 가이드

이 문서는 로컬 개발 환경에서 Langflower를 실행하는 가장 빠른 방법과, 팀 개발 시 공통으로 맞춰야 할 기준을 정리합니다.

## 1. 사전 준비

## 필수 도구

- Python 3.11+
- Node.js 20+
- npm 10+
- (선택) Docker + Docker Compose

## 권장 OS/쉘

- Windows + PowerShell 기준 스크립트가 포함되어 있습니다.
- 저장소 루트 기준 경로: `D:\project\langflower`

## 2. 실행 방식 선택

## A안: Docker Compose로 전체 실행

프로젝트 루트에서:

```powershell
docker compose up --build
```

기본 서비스:

- PostgreSQL: `5432`
- Redis: `6379`
- Backend: `8000`
- Frontend: `3000`
- Langflow: `7860`

참고:

- `docker-compose.yml`의 backend는 `DATABASE_URL=postgresql+asyncpg://...`를 사용합니다.
- frontend는 `NEXT_PUBLIC_API_URL=http://localhost:8000/api/v1`로 연결됩니다.

## B안: 로컬 분리 실행 (권장 개발 흐름)

프로젝트에 포함된 스크립트 기준:

- 백엔드 포트: `8003`
- 프론트엔드 API 대상: `http://localhost:8003/api/v1`

### 1) 백엔드 실행

```powershell
cd D:\project\langflower\backend
py -m uvicorn app.main:app --port 8003
```

또는:

```powershell
cd D:\project\langflower
.\start_backend.bat
```

### 2) 프론트엔드 실행

```powershell
cd D:\project\langflower\frontend
$env:NEXT_PUBLIC_API_URL="http://localhost:8003/api/v1"
npm run dev:fresh
```

또는:

```powershell
cd D:\project\langflower
.\run_servers.bat
```

## 3. 초기 데이터(계정) 생성

백엔드 DB에 테스트 계정을 생성하려면:

```powershell
cd D:\project\langflower\backend
py seed.py
```

생성되는 계정:

- `admin@langflow.ai` / `admin123`
- `editor@langflow.ai` / `editor123`
- `viewer@langflow.ai` / `viewer123`

주의:

- seed는 DB가 비어 있거나 admin 계정이 없는 환경에서만 의미가 큽니다.
- 운영 DB에는 샘플 계정을 생성하지 마세요.

## 4. Langflow 실행(선택)

로컬 데스크톱 Langflow를 사용하는 경우:

```powershell
cd D:\project\langflower
.\start_langflow.ps1
```

또는:

```powershell
.\start_langflow.bat
```

## 5. 접속 확인 체크리스트

## 백엔드

- `http://localhost:8003/health`
- `http://localhost:8003/docs`

## 프론트엔드

- `http://localhost:3000`
- 로그인 후 대시보드 로드 확인

## Langflow

- `http://localhost:7860/health`

## 6. 환경 변수 설정

## backend/.env 예시

```env
APP_NAME=Langflow Management Service
DEBUG=true
API_V1_PREFIX=/api/v1

DATABASE_URL=sqlite+aiosqlite:///./langflow_mgmt.db
REDIS_URL=redis://localhost:6379/0

SECRET_KEY=replace-with-strong-random-secret
ALGORITHM=HS256
ACCESS_TOKEN_EXPIRE_MINUTES=1440

LANGFLOW_API_URL=http://localhost:7860
LANGFLOW_API_KEY=
```

## frontend/.env.local 예시

```env
NEXT_PUBLIC_API_URL=http://localhost:8003/api/v1
```

## 7. 개발 시 자주 쓰는 명령

## Frontend

```powershell
cd D:\project\langflower\frontend
npm install
npm run dev
npm run dev:fresh
npm run build
npm run lint
```

## Backend

```powershell
cd D:\project\langflower\backend
py -m pip install -r requirements.txt
py -m uvicorn app.main:app --reload --port 8003
```

## 8. 추천 온보딩 순서

1. 로컬 분리 실행(B안)으로 서비스 기동
2. `seed.py` 실행 후 로그인 확인
3. 프로젝트/플로우/배포 생성까지 수동 확인
4. Swagger에서 핵심 API 호출
5. Langflow 연결 설정(`설정` 또는 `/langflow-control`) 점검

