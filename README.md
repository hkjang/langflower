# Langflower

Langflow 기반 운영을 위한 관리 콘솔 프로젝트입니다.  
`backend(FastAPI)`와 `frontend(Next.js)`로 구성되어 있으며, 프로젝트/플로우/배포/세션/권한/감사 로그를 통합 관리합니다.

## 문서 맵

- [빠른 시작](./docs/01-quickstart.md)
- [아키텍처 가이드](./docs/02-architecture.md)
- [백엔드 API 가이드](./docs/03-backend-api-guide.md)
- [프론트엔드 가이드](./docs/04-frontend-guide.md)
- [운영 런북](./docs/05-operations-runbook.md)
- [트러블슈팅](./docs/06-troubleshooting.md)

## 저장소 구조

```text
langflower/
├─ backend/                # FastAPI 서비스
│  ├─ app/
│  │  ├─ api/              # 라우터
│  │  ├─ core/             # 설정/DB/RBAC
│  │  ├─ models/           # SQLAlchemy 모델
│  │  └─ schemas/          # Pydantic 스키마
│  ├─ alembic/             # 마이그레이션 환경
│  ├─ requirements.txt
│  └─ seed.py              # 초기 계정 시드
├─ frontend/               # Next.js(App Router)
│  ├─ src/app/             # 페이지 라우트
│  └─ src/lib/api.ts       # API 클라이언트
├─ data/                   # 운영 데이터(환경별 사용)
├─ docker-compose.yml      # 로컬 통합 실행
└─ SPEC.md                 # 기능/요건 문서
```

## 핵심 기능

- 사용자/역할 기반 접근 (`owner`, `admin`, `editor`, `viewer`, `support`, `auditor`)
- 프로젝트/플로우/버전/배포 관리
- 테스트 실행, 승인 플로우, 세션/실행 로그
- API Key/Secret 관리
- 비용/쿼터/사용량 집계
- Langflow 연동 관리 (API 상태, MCP 관련 운영 UI 포함)

## 빠른 실행 (요약)

1. Docker 기반 실행
   - `docker compose up --build`
2. 또는 로컬 분리 실행
   - 백엔드: `cd backend && py -m uvicorn app.main:app --port 8003`
   - 프론트: `cd frontend && set NEXT_PUBLIC_API_URL=http://localhost:8003/api/v1 && npm run dev:fresh`
3. 초기 계정 생성(선택)
   - `cd backend && py seed.py`

상세 절차는 [빠른 시작](./docs/01-quickstart.md)을 참고하세요.

## 기본 접속 정보

- Frontend: `http://localhost:3000`
- Backend API: `http://localhost:8003` (로컬 스크립트 기준)
- Backend Docs (Swagger): `http://localhost:8003/docs`
- Langflow: `http://localhost:7860`

## 개발/운영 유의사항

- `backend/app/core/config.py`에 기본값 형태의 `LANGFLOW_API_KEY`가 정의되어 있습니다. 운영에서는 반드시 `.env`로 재정의하세요.
- `.env`, `*.db`, 로그 파일은 `.gitignore`에 포함되어 있으므로 로컬/운영 값은 저장소에 커밋하지 마세요.
- 운영 환경에서는 `SECRET_KEY`, DB URL, CORS Origin, Langflow 연결 정보를 별도 관리하세요.

