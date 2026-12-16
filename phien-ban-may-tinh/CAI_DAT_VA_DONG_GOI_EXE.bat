@echo off
chcp 65001 >nul
title Dong goi Electron (.exe Portable & Bo cai dat NSIS)
cd /d "%~dp0electron"

where node >nul 2>nul
if %errorlevel% neq 0 (
    echo [LOI] Khong tim thay Node.js tren may. Hay dung file PhanMemTaoMaTran.exe co san o thu muc ngoai (khong can Node.js).
    pause
    exit /b 1
)

echo Dang cai dat Electron va electron-builder...
call npm install
if %errorlevel% neq 0 (
    echo [LOI] Khong the cai dat goi Electron.
    pause
    exit /b 1
)

echo Dang dong goi file .exe...
call npm run dist
echo.
echo Hoan tat! Kiem tra thu muc dist-electron.
pause
