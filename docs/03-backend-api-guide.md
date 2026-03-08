# 백엔드 API 가이드

이 문서는 FastAPI 백엔드의 엔드포인트 그룹, 인증 방식, 대표 요청 예시를 설명합니다.

기본 Prefix: `/api/v1`

## 1. 기본 정보

- Base URL (로컬 스크립트): `http://localhost:8003/api/v1`
- Swagger: `http://localhost:8003/docs`
- Redoc: `http://localhost:8003/redoc`

## 인증 헤더

```http
Authorization: Bearer <access_token>
```

## 토큰 발급

`POST /auth/login` (form-urlencoded)

필드:

- `username` (이메일)
- `password`

응답:

```json
{
  "access_token": "jwt-token",
  "token_type": "bearer"
}
```

## 2. 엔드포인트 그룹 맵

## 인증

- `POST /auth/register`
- `POST /auth/login`
- `GET /auth/me`

## 프로젝트

- `GET /projects`
- `POST /projects`
- `GET /projects/{id}`
- `PUT /projects/{id}`
- `DELETE /projects/{id}`
- `GET /projects/external-projects`

## 플로우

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

## 버전

- `GET /flows/{flow_id}/versions`
- `GET /flows/{flow_id}/versions/{version_id}`
- `POST /flows/{flow_id}/versions`
- `POST /flows/{flow_id}/versions/{version_id}/release`
- `POST /flows/{flow_id}/versions/{version_id}/rollback`

## 테스트

- `GET /flows/{flow_id}/tests`
- `POST /flows/{flow_id}/tests`
- `DELETE /flows/{flow_id}/tests/{test_id}`
- `POST /flows/{flow_id}/tests/run`
- `POST /flows/{flow_id}/tests/{test_id}/run`

## 배포/승인

- `GET /deployments`
- `POST /deployments`
- `GET /deployments/{id}`
- `POST /deployments/{id}/rollback`
- `GET /deployments/{id}/approvals`
- `POST /deployments/{id}/approvals`
- `POST /deployments/{id}/approvals/{approval_id}/approve`
- `POST /deployments/{id}/approvals/{approval_id}/reject`

## 실행

- `POST /execute/flows/{flow_id}`
- `POST /execute/flows/{flow_id}/stream`
- `GET /execute/logs`

## API Key / Secret / Session

- `GET/POST/DELETE /keys...`
- `GET/POST/PUT/DELETE /secrets...`
- `GET/POST/DELETE /sessions...`

## 조직/워크스페이스/유저

- `GET/POST/PUT/DELETE /organizations...`
- `GET/POST/PUT/DELETE /workspaces...`
- `GET/PUT/DELETE /users...`, `POST /users/invite`

## 감사/비용/쿼터/시스템

- `GET /audit-logs`, `GET /audit-logs/{id}`
- `GET /usage`, `POST /usage/record`
- `GET /quotas`, `POST /quotas/{project_id}`
- `GET /system/health`, `GET /system/dashboard`

## Langflow 연동

- `GET /langflow/operations`
- `GET /langflow/erd`
- `GET /langflow/activity`
- `GET /langflow/docs/status`
- `POST /langflow/docs/test`
- `GET /langflow/config`
- `PUT /langflow/config`
- `GET/POST/PATCH/DELETE /langflow/mcp/...`
- `POST /langflow/users/sync`
- `GET/POST/DELETE /langflow/keys...`

## 3. 인증 흐름 예시

1. `/auth/login`으로 JWT 획득
2. 브라우저 `localStorage.access_token`에 저장
3. 이후 요청에 `Authorization` 자동 첨부
4. 401 발생 시 토큰 제거 후 `/login` 이동

## cURL 예시

```bash
curl -X POST "http://localhost:8003/api/v1/auth/login" \
  -H "Content-Type: application/x-www-form-urlencoded" \
  -d "username=admin@langflow.ai&password=admin123"
```

## 4. 공통 응답 패턴

- 성공: 2xx + JSON body
- 인증 실패: 401
- 권한 부족: 403
- 유효성 실패: 422
- 리소스 없음: 404

## 5. 권장 테스트 순서

1. 로그인 (`/auth/login`)
2. 프로필 확인 (`/auth/me`)
3. 프로젝트 생성/조회
4. 플로우 생성/버전 생성
5. 배포 생성
6. 시스템 상태 확인 (`/system/health`, `/system/dashboard`)

## 6. 운영 환경 보안 권장사항

- `SECRET_KEY`를 강한 랜덤 값으로 교체
- `LANGFLOW_API_KEY`를 코드 기본값에 의존하지 않도록 설정
- CORS를 최소 도메인으로 제한
- DB 계정/네트워크 접근 제어 적용
- 감사 로그 보존 정책 명시

