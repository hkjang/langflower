Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd D:\project\langflower\backend; py -m uvicorn app.main:app --port 8003"
Start-Process powershell -ArgumentList "-NoExit", "-Command", "cd D:\project\langflower\frontend; `$env:NEXT_PUBLIC_API_URL='http://localhost:8003/api/v1'; npm run dev:fresh"
