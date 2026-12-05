@echo off
cd /d "%~dp0"
chcp 65001 >nul
cls
title Egypt Places Bot Runner
set "PYTHON_EXE=C:\Users\dell\AppData\Local\Programs\Python\Python311\python.exe"
if not exist "%PYTHON_EXE%" set "PYTHON_EXE=python"
"%PYTHON_EXE%" bot_runner.py
pause
