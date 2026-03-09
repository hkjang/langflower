# 아키텍처 가이드

이 문서는 Langflower의 전체 구조와 각 계층의 책임을 한국어 기준으로 정리한 문서입니다.

## 1. 전체 구성

Langflower는 크게 세 부분으로 구성됩니다.

1. `frontend`
2. `backend`
3. 외부 연동 및 인프라

## 2. 프론트엔드

위치:

- `frontend/src/app`
- `frontend/src/lib/api.ts`

핵심 역할:

- 사용자 화면 제공
- 로그인 상태 유지
- 역할별 메뉴/접근 제어
- 백엔드 API 호출

기술:

- Next.js App Router
- React
- TypeScript
- Axios

주요 화면:

- 대시보드
- 프로젝트/플로우/배포
- 테스트/세션/비용
- Langflow 제어/MCP 관리
- 사용자/설정

## 3. 백엔드

위치:

- `backend/app/main.py`
- `backend/app/api`
- `backend/app/core`
- `backend/app/models`

핵심 역할:

- 인증/인가 처리
- 프로젝트/플로우/배포 도메인 로직 처리
- Langflow API 및 설정 연동
- 감사 로그/비용/세션 데이터 제공

기술:

- FastAPI
- SQLAlchemy Async
- Pydantic
- JWT 인증

## 4. 데이터 계층

기본 엔티티:

- `Organization`
- `Workspace`
- `User`
- `Project`
- `Flow`
- `FlowVersion`
- `Deployment`
- `Session`
- `ExecutionLog`
- `AuditLog`
- `UsageRecord`
- `Quota`

핵심 관계:

- 조직은 여러 사용자/프로젝트를 가집니다.
- 프로젝트는 여러 플로우/배포/API Key/Secret/세션을 가집니다.
- 플로우는 여러 버전을 가지며, 배포는 특정 버전을 기준으로 수행됩니다.

## 5. 인증과 권한

인증 방식:

- `/api/v1/auth/login`에서 JWT 발급
- 프론트는 `localStorage.access_token`에 저장
- 이후 요청마다 `Authorization: Bearer <token>` 헤더 사용

권한 역할:

- `owner`
- `admin`
- `editor`
- `viewer`
- `support`
- `auditor`

## 6. Langflow 연동

연동 포인트:

- `LANGFLOW_API_URL`
- `LANGFLOW_API_KEY`
- 조직별 Langflow 설정

활용 기능:

- 외부 플로우 동기화
- 사용자 동기화
- Langflow 상태 확인
- MCP 서버 및 프로젝트 도구 관리

## 7. 실행 모드

### 로컬 개발 모드

- Backend: `8003`
- Frontend: `3000`
- DB: SQLite 기본값 사용 가능

### Docker 통합 모드

- Backend: `8000`
- Frontend: `3000`
- Postgres/Redis/Langflow 동시 실행

## 8. 운영 관점 핵심 포인트

1. `SECRET_KEY`는 운영에서 반드시 교체합니다.
2. Langflow 연결 URL과 조직별 설정이 일치해야 합니다.
3. 권한 모델과 감사 로그는 배포/승인 프로세스와 함께 관리해야 합니다.
4. 비용과 quota는 월간 점검 루틴에 포함하는 것이 좋습니다.

