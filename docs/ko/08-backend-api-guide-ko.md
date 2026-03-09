# 백엔드 API 가이드

이 문서는 한국어 기준으로 주요 API 그룹과 호출 흐름을 정리한 문서입니다.

기본 Prefix:

- `/api/v1`

로컬 기본 주소:

- `http://localhost:8003/api/v1`

## 1. 인증 API

### 로그인

- `POST /auth/login`

요청 형식:

- `application/x-www-form-urlencoded`
- `username`
- `password`

응답:

- `access_token`
- `token_type`

### 회원가입

- `POST /auth/register`

### 내 정보 조회

- `GET /auth/me`

## 2. 프로젝트 API

- `GET /projects`
- `POST /projects`
- `GET /projects/{id}`
- `PUT /projects/{id}`
- `DELETE /projects/{id}`
- `GET /projects/external-projects`

대표 사용 예:

1. 프로젝트 목록 조회
2. 신규 프로젝트 생성
3. 외부 Langflow 프로젝트와 비교

## 3. 플로우 API

- `GET /flows`
- `POST /flows`
- `GET /flows/{id}`
- `PUT /flows/{id}`
- `DELETE /flows/{id}`
- `POST /flows/{id}/duplicate`
- `POST /flows/{id}/handoff`
- `GET /flows/{id}/accesses`
- `GET /flows/{id}/handoffs`
- `POST /flows/{id}/validate`
- `GET /flows/{id}/export`
- `GET /flows/external-flows/`
- `POST /flows/sync-langflow`

실무 사용 예:

1. 샘플 플로우와 실제 플로우를 구분 조회
2. 담당자 변경 시 handoff 생성
3. Langflow에서 플로우를 가져와 내부 데이터와 동기화

## 4. 버전과 테스트 API

버전:

- `GET /flows/{flow_id}/versions`
- `POST /flows/{flow_id}/versions`
- `POST /flows/{flow_id}/versions/{version_id}/release`
- `POST /flows/{flow_id}/versions/{version_id}/rollback`

테스트:

- `GET /flows/{flow_id}/tests`
- `POST /flows/{flow_id}/tests`
- `POST /flows/{flow_id}/tests/run`
- `POST /flows/{flow_id}/tests/{test_id}/run`
- `DELETE /flows/{flow_id}/tests/{test_id}`

권장 흐름:

1. 플로우 수정
2. 테스트 케이스 검증
3. 버전 생성
4. 릴리즈/배포 진행

## 5. 배포와 승인 API

배포:

- `GET /deployments`
- `POST /deployments`
- `GET /deployments/{id}`
- `POST /deployments/{id}/rollback`

승인:

- `GET /deployments/{deployment_id}/approvals`
- `POST /deployments/{deployment_id}/approvals`
- `POST /deployments/{deployment_id}/approvals/{approval_id}/approve`
- `POST /deployments/{deployment_id}/approvals/{approval_id}/reject`

실제 사용 예:

1. Editor가 배포 요청
2. Admin 또는 Owner가 승인
3. 배포 후 실패 시 롤백

## 6. 세션/실행/감사/비용 API

세션:

- `GET /sessions`
- `POST /sessions`
- `GET /sessions/{id}`
- `GET /sessions/{id}/history`
- `DELETE /sessions/{id}`

실행:

- `POST /execute/flows/{flow_id}`
- `POST /execute/flows/{flow_id}/stream`
- `GET /execute/logs`

감사:

- `GET /audit-logs`
- `GET /audit-logs/{id}`

비용:

- `GET /usage`
- `POST /usage/record`
- `GET /quotas`
- `POST /quotas/{project_id}`

## 7. Langflow 연동 API

- `GET /langflow/operations`
- `GET /langflow/erd`
- `GET /langflow/activity`
- `GET /langflow/docs/status`
- `POST /langflow/docs/test`
- `GET /langflow/config`
- `PUT /langflow/config`
- `GET /langflow/users`
- `POST /langflow/users/sync`
- `GET /langflow/keys`
- `POST /langflow/keys`
- `DELETE /langflow/keys/{id}`

MCP 관련:

- `GET /langflow/mcp/servers`
- `GET /langflow/mcp/servers/{server_name}`
- `POST /langflow/mcp/servers/{server_name}`
- `PATCH /langflow/mcp/servers/{server_name}`
- `DELETE /langflow/mcp/servers/{server_name}`

## 8. 장애 시 우선 확인 API

1. `GET /health`
2. `GET /api/v1/system/health`
3. `GET /api/v1/system/dashboard`
4. `GET /api/v1/audit-logs`
5. `GET /api/v1/execute/logs`

