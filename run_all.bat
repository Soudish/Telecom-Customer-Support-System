@echo off
echo ========================================================
echo   Telecom Customer Support System
echo   Submitted by: Soudish Laha (Roll 13000124127)
echo ========================================================
echo.
echo 1. Starting Backend Server on http://127.0.0.1:8000 ...
start "Telecom Backend (FastAPI)" cmd /k "cd /d %~dp0backend && python main.py"

echo 2. Starting Frontend Dev Server on http://localhost:5173 ...
start "Telecom Frontend (Vite React)" cmd /k "cd /d %~dp0frontend && npm run dev"

echo.
echo Both servers are launching!
echo You can access the system at:
echo   - Frontend Dev:   http://localhost:5173
echo   - Unified Server: http://127.0.0.1:8000
echo   - Swagger Docs:   http://127.0.0.1:8000/docs
echo.
pause
