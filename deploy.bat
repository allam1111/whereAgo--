@echo off
chcp 65001 >nul
echo ====================================================
echo   جاري رفع الموقع إلى Firebase Hosting...
echo ====================================================
set "PATH=D:\Program Files\nodejs;C:\Users\dell\AppData\Roaming\npm;%PATH%"
call "C:\Users\dell\AppData\Roaming\npm\firebase.cmd" deploy --only hosting
echo.
pause

