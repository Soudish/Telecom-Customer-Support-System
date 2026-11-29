@echo off
echo Starting Telecom Customer Support System Backend (FastAPI)...
echo Running on http://127.0.0.1:8000
echo Serving API Docs on http://127.0.0.1:8000/docs
echo Serving Integrated Frontend on http://127.0.0.1:8000/
cd /d "%~dp0backend"
python main.py
pause
