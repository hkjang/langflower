# 빠른 시작

## 사전 준비

- Python 3.11+
- Node.js 20+
- npm 10+
- (선택) Docker + Docker Compose

## 로컬 실행 (권장)

### 백엔드

```powershell
cd D:\project\langflower\backend
py -m pip install -r requirements.txt
py -m uvicorn app.main:app --port 8003
```

### 프론트엔드

```powershell
cd D:\project\langflower\frontend
npm install
$env:NEXT_PUBLIC_API_URL="http://localhost:8003/api/v1"
npm run dev:fresh
```

## 개발용 계정 시드

```powershell
cd D:\project\langflower\backend
py seed.py
```

- `admin@langflow.ai` / `admin123`
- `editor@langflow.ai` / `editor123`
- `viewer@langflow.ai` / `viewer123`

## Docker 실행

```powershell
cd D:\project\langflower
docker compose up --build
```

## 확인 주소

- 프론트엔드: `http://localhost:3000`
- 백엔드: `http://localhost:8003`
- Swagger: `http://localhost:8003/docs`
- Langflow: `http://localhost:7860`

