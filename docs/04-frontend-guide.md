# 프론트엔드 가이드

이 문서는 Next.js 프론트엔드 구조, 페이지 라우트, API 연동 규칙을 설명합니다.

## 1. 기술 스택

- Next.js 14 (App Router)
- React 18
- TypeScript
- Tailwind CSS
- React Query
- Axios

## 2. 폴더 구조

```text
frontend/
├─ src/
│  ├─ app/                 # 라우트 페이지
│  │  ├─ layout.tsx        # 전역 레이아웃 + 메뉴/권한
│  │  ├─ page.tsx          # 대시보드
│  │  ├─ login/register
│  │  ├─ projects/flows/...
│  │  └─ langflow-*
│  └─ lib/
│     └─ api.ts            # 백엔드 API 클라이언트
├─ package.json
└─ tsconfig.json
```

## 3. 실행/빌드

```powershell
cd D:\project\langflower\frontend
npm install
$env:NEXT_PUBLIC_API_URL="http://localhost:8003/api/v1"
npm run dev
```

캐시 초기화 실행:

```powershell
npm run dev:fresh
```

프로덕션 빌드:

```powershell
npm run build
npm run start
```

## 4. 환경 변수

필수:

- `NEXT_PUBLIC_API_URL`

예시:

```env
NEXT_PUBLIC_API_URL=http://localhost:8003/api/v1
```

주의:

- 값 끝의 슬래시는 자동 정규화됩니다.
- 값이 없으면 `http://localhost:8003/api/v1`로 fallback됩니다.

## 5. 인증/세션 처리

구현 파일: `src/lib/api.ts`, `src/app/layout.tsx`

동작:

1. 로그인 성공 후 JWT를 `localStorage.access_token`에 저장
2. axios 요청 인터셉터가 토큰을 Authorization 헤더에 주입
3. 401 응답 시 토큰 삭제 후 `/login`으로 이동
4. `layout.tsx`에서 `authApi.me()`로 사용자 정보 확인

## 6. 메뉴/권한 모델

권한 역할:

- `owner`, `admin`, `editor`, `viewer`, `support`, `auditor`

메뉴 그룹:

- Overview
- Workspace
- Operations
- Langflow
- Admin

각 메뉴 항목은 역할 목록을 가지며, 로그인 사용자 역할에 따라 렌더링됩니다.

## 7. 페이지 라우트 개요

주요 페이지:

- `/` 대시보드
- `/projects`, `/projects/[id]`
- `/flows`, `/flows/[id]`, `/flows/[id]/builder`, `/flows/[id]/viewer`
- `/deployments`, `/tests`, `/sessions`, `/cost`, `/api-keys`, `/audit-logs`
- `/langflow-control`, `/langflow-mcp`, `/langflow-mcp-bulk`, `/langflow-mcp-lab`, `/langflow-mcp-insights`, `/langflow-erd`, `/langflow-activity`, `/langflow-api-docs`
- `/admin/users`, `/settings`
- `/login`, `/register`

## 8. API 모듈 구성

`src/lib/api.ts`에 도메인별 API 객체가 정의되어 있습니다.

- `authApi`
- `projectsApi`
- `flowsApi`
- `versionsApi`
- `testsApi`
- `deploymentsApi`
- `approvalsApi`
- `executionApi`
- `sessionsApi`
- `secretsApi`
- `apiKeysApi`
- `langflowApiKeysApi`
- `langflowUsersApi`
- `langflowOpsApi`
- `langflowMcpApi`
- `organizationsApi`
- `usersApi`
- `auditLogsApi`
- `systemApi`

## 9. 컴포넌트/상태 설계 가이드

권장 원칙:

- API 호출 로직은 `lib/api.ts` 또는 별도 hook으로 집중
- 페이지 컴포넌트는 화면 상태와 사용자 액션 처리에 집중
- 대시보드/목록형 화면은 로딩/빈 상태/오류 상태를 분리 렌더링
- 권한 체크는 UI와 API 양쪽에서 동시 적용

## 10. 신규 페이지 추가 체크리스트

1. `src/app/<route>/page.tsx` 추가
2. 필요한 API 메서드 `src/lib/api.ts`에 추가
3. 권한별 메뉴 노출 여부를 `layout.tsx` `NAV_GROUPS`에 반영
4. 인증 필요 페이지인지 확인 (public route 예외 처리)
5. 기본 로딩/오류/빈 상태 UI 추가

