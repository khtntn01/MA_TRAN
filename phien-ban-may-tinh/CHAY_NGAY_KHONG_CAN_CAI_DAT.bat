@echo off
chcp 65001 >nul
title Khoi Chay Phan Mem Tao Ma Tran & De Kiem Tra
cd /d "%~dp0"

if exist "PhanMemTaoMaTran.exe" (
    start "" "%~dp0PhanMemTaoMaTran.exe"
    exit /b 0
)

echo Khong tim thay PhanMemTaoMaTran.exe, dang khoi tao bang TAO_FILE_EXE_TRUC_TIEP.bat...
call "%~dp0TAO_FILE_EXE_TRUC_TIEP.bat"
if exist "PhanMemTaoMaTran.exe" (
    start "" "%~dp0PhanMemTaoMaTran.exe"
)
