# Langflower

Langflow 운영/관리 업무를 위한 관리 콘솔 프로젝트입니다.  
`backend(FastAPI)` + `frontend(Next.js)` 구조로, 사용자/권한/프로젝트/플로우/배포/감사/비용을 통합 관리합니다.

## 문서 시작점

- [문서 인덱스](./docs/README.md)
- [빠른 시작](./docs/01-quickstart.md)
- [사용자 유형과 권한](./docs/02-user-personas.md)
- [상황별 운영 시나리오](./docs/03-scenario-playbooks.md)
- [역할별 SOP](./docs/04-role-based-sop.md)
- [장애 대응/지원 런북](./docs/05-support-runbook.md)
- [FAQ](./docs/06-faq.md)

## 저장소 구조

```text
langflower/
├─ backend/                 # FastAPI
│  ├─ app/
│  │  ├─ api/               # 도메인 라우터
│  │  ├─ core/              # 설정, DB, RBAC
│  │  ├─ models/            # SQLAlchemy 모델
│  │  └─ schemas/           # Pydantic 스키마
│  ├─ alembic/
│  ├─ requirements.txt
│  └─ seed.py               # 테스트 계정 시드
├─ frontend/                # Next.js (App Router)
│  ├─ src/app/              # 페이지 라우트
│  └─ src/lib/api.ts        # API 클라이언트
├─ data/
├─ docker-compose.yml
└─ SPEC.md
```

## 빠른 실행

### 로컬 분리 실행

```powershell
cd D:\project\langflower\backend
py -m uvicorn app.main:app --port 8003
```

```powershell
cd D:\project\langflower\frontend
$env:NEXT_PUBLIC_API_URL="http://localhost:8003/api/v1"
npm run dev:fresh
```

### Docker 실행

```powershell
cd D:\project\langflower
docker compose up --build
```

## 기본 접속 주소

- Frontend: `http://localhost:3000`
- Backend: `http://localhost:8003` (수동 실행 기준)
- API 문서: `http://localhost:8003/docs`
- Langflow: `http://localhost:7860`

