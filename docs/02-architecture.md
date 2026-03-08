# 아키텍처 가이드

이 문서는 Langflower의 시스템 구성, 데이터 흐름, 주요 컴포넌트 책임을 설명합니다.

## 1. 시스템 개요

Langflower는 다음 3계층으로 구성됩니다.

1. Frontend (Next.js, App Router)
2. Backend API (FastAPI + SQLAlchemy Async)
3. External/Infra (Langflow API, DB, Redis)

## 논리 구성

```text
[Browser]
   |
   v
[Next.js Frontend :3000]
   |
   v  (Bearer Token + REST)
[FastAPI Backend :8003 or :8000]
   |                |
   |                +--> [Langflow API :7860]
   |
   +--> [App DB (SQLite/PostgreSQL)]
   +--> [Redis (optional cache/session extension)]
```

## 2. 프론트엔드 구조

주요 경로: `frontend/src/app`

페이지 라우트(일부):

- `/` 대시보드
- `/projects`, `/flows`, `/deployments`
- `/tests`, `/sessions`, `/cost`, `/api-keys`
- `/langflow-control`, `/langflow-mcp`, `/langflow-activity`
- `/admin/users`, `/settings`, `/login`, `/register`

핵심 특징:

- `frontend/src/app/layout.tsx`에서 전역 레이아웃/역할 기반 네비게이션 처리
- `frontend/src/lib/api.ts`에서 axios 기반 API 클라이언트 및 인터셉터 처리
- `localStorage.access_token` 기반 인증 상태 유지

## 3. 백엔드 구조

주요 경로: `backend/app`

- `main.py`: FastAPI 앱 생성, CORS, 라우터 등록
- `core/config.py`: 환경 변수 및 기본 설정
- `core/database.py`: async engine/session, `init_db()` 초기화
- `core/rbac.py`: 인증/권한 의존성
- `api/*.py`: 도메인별 라우터
- `models/database.py`: SQLAlchemy ORM 모델
- `schemas/schema.py`: 요청/응답 스키마

## 라우터 등록 요약 (`main.py`)

- `/api/v1/auth`
- `/api/v1/projects`
- `/api/v1/flows` (버전/테스트 포함)
- `/api/v1/deployments` (승인 포함)
- `/api/v1/execute`
- `/api/v1/keys`
- `/api/v1/langflow/*`
- `/api/v1/sessions`
- `/api/v1/secrets`
- `/api/v1/organizations`
- `/api/v1/workspaces`
- `/api/v1/audit-logs`
- `/api/v1/usage`, `/api/v1/quotas`
- `/api/v1/users`
- `/api/v1/system`

## 4. 데이터 모델(도메인) 개요

핵심 엔티티:

- `Organization` → `Workspace` → `Project`
- `Project` → `Flow` → `FlowVersion` → `Deployment`
- `User`, `FlowAccess`, `FlowHandoff` (권한/소유 이전)
- `Session`, `ExecutionLog` (실행/추적)
- `APIKey`, `Secret` (보안)
- `AuditLog`, `UsageRecord`, `Quota` (감사/비용)

대표 관계:

- 한 Organization은 여러 User/Project를 가짐
- 한 Project는 여러 Flow/Deployment/Session/APIKey/Secret을 가짐
- 한 Flow는 여러 Version을 가지며, 배포는 특정 Version을 참조

## 5. 인증/인가

## 인증

- 로그인: `/api/v1/auth/login` (OAuth2 form)
- 토큰: JWT (`HS256`)
- 클라이언트는 `Authorization: Bearer <token>` 헤더 사용

## 권한

- 역할: `owner`, `admin`, `editor`, `viewer`, `support`, `auditor`
- UI 네비게이션은 역할 기반 필터링
- API는 라우터별 dependency를 통해 권한 제한

## 6. Langflow 연동

연동 지점:

- API URL: `LANGFLOW_API_URL`
- 조직별 설정 저장: `Organization.settings.langflow`
- 설정 조회/수정 API: `langflow/config` 관련 엔드포인트
- 헬스체크: `/api/v1/system/health`에서 Langflow API 검사

연동 방식:

- 외부 프로젝트/플로우 동기화
- 사용자 동기화
- MCP 관련 서버 관리 및 일괄 작업 지원

## 7. 실행 모드별 데이터베이스

## 로컬 간편 모드

- 기본값: SQLite (`sqlite+aiosqlite:///./langflow_mgmt.db`)
- 백엔드 독립 실행 시 즉시 기동 가능

## 컨테이너/운영 모드

- PostgreSQL URL 사용 권장
- `docker-compose.yml`에서 Postgres/Redis 동시 구성

## 8. 비기능 관점

## 관측성

- 헬스 API (`/health`, `/api/v1/system/health`)
- 실행 로그/감사 로그/사용량 데이터 축적

## 확장성

- 현재 구조는 모놀리식 API + SPA에 가까움
- 필요 시 라우터/서비스 단위로 분리 가능

## 보안

- JWT 기반 사용자 인증
- 비밀정보는 DB 및 환경변수로 관리
- 운영에서는 `SECRET_KEY`, API Key, CORS, DB 권한을 강제 관리

