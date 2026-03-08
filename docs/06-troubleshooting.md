# 트러블슈팅 가이드

자주 발생하는 문제를 증상별로 정리했습니다.

## 1. 프론트에서 로그인 후 다시 로그인 페이지로 이동

## 증상

- 로그인 성공 직후 `/login`으로 다시 리다이렉트

## 점검

1. 브라우저 `localStorage.access_token` 존재 확인
2. `NEXT_PUBLIC_API_URL` 값 확인
3. `/api/v1/auth/me` 호출이 401인지 확인

## 원인/조치

- 토큰 저장 실패: 브라우저 스토리지 정책 확인
- API URL 오설정: `frontend` 환경변수 수정
- 백엔드 `SECRET_KEY` 변경으로 기존 토큰 무효: 재로그인

## 2. CORS 에러 발생

## 증상

- 브라우저 콘솔에 CORS 차단 메시지

## 점검

- 요청 Origin이 `BACKEND_CORS_ORIGINS`에 포함되는지 확인

## 조치

- `backend/app/core/config.py` 또는 `.env`의 CORS 목록에 현재 프론트 Origin 추가
- 운영에서는 필요한 도메인만 허용

## 3. 백엔드 기동 시 DB 오류

## 증상

- `Database not available` 경고
- API 호출 시 DB 관련 예외

## 점검

1. `DATABASE_URL` 형식 확인
2. 해당 DB 프로세스(Postgres/SQLite 파일 접근) 확인
3. 컨테이너 사용 시 `docker compose ps`로 상태 확인

## 조치

- SQLite 사용 시 파일 권한/경로 확인
- Postgres 사용 시 계정/비밀번호/호스트/포트 확인
- DB 초기화 후 `seed.py` 재실행

## 4. Langflow 연동 실패

## 증상

- `/api/v1/system/health`의 `langflow_api`가 `unhealthy`
- Langflow 관련 페이지 데이터 미표시

## 점검

1. `LANGFLOW_API_URL` 접근 가능 여부
2. Langflow 프로세스 실행 상태
3. 조직 설정의 `langflow.config` 값 확인

## 조치

- Langflow 재기동 (`start_langflow.ps1` 또는 docker 서비스)
- URL/키 재설정
- 방화벽/네트워크 정책 확인

## 5. 포트 충돌

## 증상

- 서버 시작 시 `Address already in use`

## 점검

```powershell
netstat -ano | findstr :3000
netstat -ano | findstr :8003
netstat -ano | findstr :7860
```

## 조치

- 충돌 프로세스 종료 또는 다른 포트 사용
- 프론트 `NEXT_PUBLIC_API_URL`도 함께 변경

## 6. 빌드 실패 (Frontend)

## 증상

- `next build` 오류
- 타입/ESLint 오류

## 점검

```powershell
cd D:\project\langflower\frontend
npm install
npm run lint
npm run build
```

## 조치

- lockfile 불일치 시 `npm ci` 또는 재설치
- 캐시 이슈 시 `npm run dev:fresh`
- TypeScript 오류 우선 해결 후 재빌드

## 7. 테스트 계정 로그인이 안 됨

## 증상

- `admin@langflow.ai` 로그인 실패

## 점검

- DB에 계정이 존재하는지 확인
- seed 실행 로그 확인

## 조치

```powershell
cd D:\project\langflower\backend
py seed.py
```

이미 계정이 있으면 비밀번호 재설정 API/DB 수정이 필요할 수 있습니다.

## 8. Docker 환경에서 프론트가 API에 연결 못함

## 증상

- 브라우저에서 API 호출 실패

## 점검

- `docker-compose.yml`의 `NEXT_PUBLIC_API_URL`이 브라우저에서 접근 가능한 주소인지 확인

## 조치

- 브라우저 기준 주소(`localhost` 또는 도메인)로 설정
- 컨테이너 내부 DNS 이름(`backend`)은 브라우저에서 직접 접근 불가

## 9. 로그 수집 위치

- 루트: `langflow*.log`, `langflow*.out.log`, `langflow*.err.log`
- frontend: `frontend/devserver.log`, `frontend/devfresh.log`
- backend: 필요 시 터미널 출력 및 별도 리다이렉트 로그

문제 재현 시:

1. 발생 시각
2. 수행한 API/화면 액션
3. 관련 로그 30~100줄

을 함께 기록하면 원인 파악 속도가 빨라집니다.

