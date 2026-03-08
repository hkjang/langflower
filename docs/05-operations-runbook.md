# 운영 런북

이 문서는 로컬/서버 환경에서 Langflower를 안정적으로 운영하기 위한 체크리스트입니다.

## 1. 운영 시작 전 점검

## 필수 설정

- `SECRET_KEY`가 기본값이 아닌지 확인
- `DATABASE_URL`이 운영 DB를 가리키는지 확인
- `NEXT_PUBLIC_API_URL`이 외부 접근 가능한 API 주소인지 확인
- `LANGFLOW_API_URL` 및 (필요 시) `LANGFLOW_API_KEY` 설정 확인
- CORS 허용 Origin 최소화

## 네트워크/포트

- Frontend: 3000
- Backend: 8000 또는 8003
- Langflow: 7860
- Postgres: 5432
- Redis: 6379

## 2. 기동 절차

## Docker Compose 기준

```powershell
cd D:\project\langflower
docker compose up -d --build
```

검증:

```powershell
docker compose ps
```

## 수동(로컬) 기준

1. Langflow 실행
2. Backend 실행
3. Frontend 실행

순서 이유:

- 백엔드 health check에서 Langflow API 접근을 시도하므로 선행 기동이 안정적입니다.

## 3. 헬스체크 절차

## 인프라

- Postgres 연결 확인
- Redis ping 확인

## 애플리케이션

- `GET /health`
- `GET /api/v1/system/health`
- `GET /api/v1/system/dashboard`

판단 기준:

- overall = `healthy`이면 정상
- `degraded`면 외부 의존성(Langflow API 등) 부분 확인
- `unhealthy`면 DB/시스템 오류 우선 조치

## 4. 데이터 운영

## 백업

- 운영 DB 정기 백업
- 롤백 가능한 스냅샷 보관

## 시드 데이터

- `seed.py`는 개발/테스트용으로만 사용
- 운영에서는 수동 계정 생성/권한 승인 절차 사용

## 5. 배포 운영

## 배포 기본 흐름

1. Flow 버전 생성
2. 버전 릴리즈
3. Deployment 생성(환경 지정)
4. 필요 시 Approval 요청/승인
5. 상태 모니터링 및 롤백 가능성 검토

## 롤백

- 배포 실패/장애 시 `POST /deployments/{id}/rollback`
- 롤백 이력과 원인 분석 결과를 감사 로그와 함께 보관

## 6. 보안 운영

## 계정/권한

- 최소 권한 원칙 적용
- 비활성 계정 주기 정리
- 관리자 계정 MFA(외부 SSO 연동 시) 적용 권장

## 시크릿/API Key

- API Key 주기적 교체
- Secret rotatation 일정 운영
- 만료 정책/폐기 절차 문서화

## 감사

- `audit_logs`를 정기 검토
- 고위험 액션(권한 변경, 키 발급/폐기, 배포 롤백) 추적

## 7. 모니터링 항목

## 애플리케이션 지표

- 응답 시간 (API latency)
- 오류율 (4xx/5xx)
- 배포 성공률
- 테스트 통과율

## 비즈니스/비용 지표

- `usage_summary.total_tokens`
- `usage_summary.total_requests`
- `usage_summary.total_cost`
- 프로젝트별 quota 사용량

## 8. 장애 대응 절차

1. 증상 식별 (UI, API, DB, Langflow 중 어디인지)
2. `/system/health`로 컴포넌트 상태 분리
3. 최근 배포/설정 변경 이력 확인
4. 임시 우회(롤백/기능 제한) 수행
5. 원인 분석 및 재발 방지 조치 기록

## 9. 점검 일정 예시

- 매일: 헬스 상태/오류 로그/배포 현황
- 매주: 감사 로그 샘플링, 비활성 계정 정리
- 매월: API Key/Secret 회전, quota 정책 점검, 백업 복원 테스트

