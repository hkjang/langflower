@echo off
cd /d D:\project\langflower\backend
start "Backend" cmd /k "py -m uvicorn app.main:app --port 8003"
cd /d D:\project\langflower\frontend
start "Frontend" cmd /k "set NEXT_PUBLIC_API_URL=http://localhost:8003/api/v1 && npm run dev:fresh"
