@echo off
chcp 65001 >nul
title Tao File EXE Truc Tiep (.NET csc.exe)
cd /d "%~dp0"

set "CSC64=C:\Windows\Microsoft.NET\Framework64\v4.0.30319\csc.exe"
set "CSC32=C:\Windows\Microsoft.NET\Framework\v4.0.30319\csc.exe"
set "CSC_EXE="

if exist "%CSC64%" set "CSC_EXE=%CSC64%"
if not defined CSC_EXE if exist "%CSC32%" set "CSC_EXE=%CSC32%"

if not defined CSC_EXE (
    echo Khong tim thay trinh bien dich .NET Framework csc.exe tren may.
    pause
    exit /b 1
)

set "ICON_ARG="
if exist "app.ico" set "ICON_ARG=/win32icon:app.ico"

"%CSC_EXE%" /nologo /codepage:65001 /target:winexe %ICON_ARG% /out:"PhanMemTaoMaTran.exe" /r:System.Windows.Forms.dll /r:System.Drawing.dll "Launcher.cs"

if %errorlevel% equ 0 (
    echo.
    echo [THANH CONG] Da tao file PhanMemTaoMaTran.exe tai:
    echo %~dp0PhanMemTaoMaTran.exe
) else (
    echo [LOI] Khong the bien dich file EXE.
)
pause
