@echo off
chcp 65001 >nul
title Dong goi ban cap nhat (.ZIP) de dang len GitHub Releases
cd /d "%~dp0.."

echo [1/3] Dang build phien ban moi (npm run build)...
call npm.cmd run build
if %errorlevel% neq 0 (
    echo [LOI] Build that bai! Vui long kiem tra lai ma nguon.
    pause
    exit /b 1
)

echo [2/3] Dong bo thu muc phien-ban-may-tinh\app\ va tao goi .ZIP...
powershell -NoProfile -ExecutionPolicy Bypass -Command ^
  "$ErrorActionPreference='Stop'; " ^
  "$verObj = Get-Content 'public\version.json' -Raw -Encoding UTF8 | ConvertFrom-Json; " ^
  "$ver = $verObj.version; " ^
  "if (-not $ver) { $ver = '1.0.0' }; " ^
  "$appDir = 'phien-ban-may-tinh\app'; " ^
  "if (Test-Path $appDir) { Remove-Item $appDir -Recurse -Force }; " ^
  "New-Item -ItemType Directory -Force -Path $appDir | Out-Null; " ^
  "Get-ChildItem 'dist' -Force | Where-Object { $_.Name -notin @('server.cjs','server.cjs.map') } | Copy-Item -Destination $appDir -Recurse -Force; " ^
  "$stageZip = 'phien-ban-may-tinh\_update_stage'; " ^
  "if (Test-Path $stageZip) { Remove-Item $stageZip -Recurse -Force }; " ^
  "New-Item -ItemType Directory -Force -Path $stageZip | Out-Null; " ^
  "Get-ChildItem 'dist' -Force | Where-Object { $_.Name -ne 'server.cjs.map' } | Copy-Item -Destination $stageZip -Recurse -Force; " ^
  "$outDir = 'phien-ban-may-tinh\bo-cai-dat'; " ^
  "New-Item -ItemType Directory -Force -Path $outDir | Out-Null; " ^
  "$zipFile = Join-Path (Resolve-Path $outDir).Path ('PhanMemTaoMaTran-Update-v' + $ver + '.zip'); " ^
  "if (Test-Path $zipFile) { Remove-Item $zipFile -Force }; " ^
  "Add-Type -AssemblyName System.IO.Compression.FileSystem; " ^
  "[System.IO.Compression.ZipFile]::CreateFromDirectory((Resolve-Path $stageZip).Path, $zipFile, [System.IO.Compression.CompressionLevel]::Optimal, $false); " ^
  "Remove-Item $stageZip -Recurse -Force; " ^
  "Write-Host ('[THANH CONG] Da tao goi cap nhat: ' + $zipFile + ' (' + [math]::Round((Get-Item $zipFile).Length / 1MB, 2) + ' MB)');"
if %errorlevel% neq 0 (
    echo [LOI] Khong the tao file .zip cap nhat.
    pause
    exit /b 1
)

echo.
echo [3/3] Huong dan dang len GitHub (https://github.com/khtntn01/MA_TRAN):
echo - Vao Releases -^> Draft a new release -^> Tag dang v1.x.x
echo - Keo file PhanMemTaoMaTran-Update-v*.zip vao muc Attach binaries
echo - Bam Publish release. Nguoi dung chi can bam "Cap nhat phan mem" trong ung dung!
pause
