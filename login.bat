@echo off
chcp 65001 >nul
echo ====================================================
echo   تسجيل الدخول إلى Firebase
echo ====================================================
set "PATH=D:\Program Files\nodejs;C:\Users\dell\AppData\Roaming\npm;%PATH%"
call "C:\Users\dell\AppData\Roaming\npm\firebase.cmd" login
echo.
pause

