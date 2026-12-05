@echo off
cd /d "%~dp0"
chcp 65001 >nul
cls
title Egypt Places Web App
set "PYTHON_EXE=C:\Users\dell\AppData\Local\Programs\Python\Python311\python.exe"
if not exist "%PYTHON_EXE%" set "PYTHON_EXE=python"
echo Starting Egypt Places Web App...
for /f "tokens=5" %%a in ('netstat -aon ^| findstr ":8585" ^| findstr "LISTENING"') do taskkill /F /PID %%a >nul 2>&1
echo Opening Web Dashboard: http://127.0.0.1:8585/maps
start "" cmd /c "timeout /t 2 /nobreak >nul & start "" http://127.0.0.1:8585/maps"
"%PYTHON_EXE%" -m uvicorn main:app --host 127.0.0.1 --port 8585
pause
