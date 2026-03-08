@echo off
set LANGFLOW_SKIP_AUTH_AUTO_LOGIN=true
"C:\Users\gagag\AppData\Local\com.LangflowDesktop\.langflow-venv\Scripts\langflow.exe" run --host 0.0.0.0 --port 7860 --no-open-browser --backend-only
