@echo off
chcp 65001 >nul
title Dong goi File Cai Dat Windows BHT MATRIX (Setup .EXE)
cd /d "%~dp0.."

echo [1/4] Build phien ban moi (npm run build)...
call npm.cmd run build
if %errorlevel% neq 0 (
    echo [LOI] Build that bai!
    pause
    exit /b 1
)

echo [2/4] Bien dich BHT_MATRIX.exe va Uninstall.exe...
set "CSC64=C:\Windows\Microsoft.NET\Framework64\v4.0.30319\csc.exe"
set "FX64=C:\Windows\Microsoft.NET\Framework64\v4.0.30319"
if not exist "%CSC64%" (
    echo [LOI] Khong tim thay csc.exe (.NET 4.0+).
    pause
    exit /b 1
)

"%CSC64%" /nologo /codepage:65001 /target:winexe /win32icon:"phien-ban-may-tinh\app.ico" /out:"phien-ban-may-tinh\BHT_MATRIX.exe" /r:System.Windows.Forms.dll /r:System.Drawing.dll "phien-ban-may-tinh\Launcher.cs"
if %errorlevel% neq 0 exit /b 1

"%CSC64%" /nologo /codepage:65001 /target:winexe /win32icon:"phien-ban-may-tinh\app.ico" /out:"phien-ban-may-tinh\Uninstall.exe" /r:System.Windows.Forms.dll /r:System.Drawing.dll "phien-ban-may-tinh\Uninstall.cs"
if %errorlevel% neq 0 exit /b 1

echo [3/4] Chuan bi goi ung dung doc lap va nen payload.zip...
powershell -NoProfile -ExecutionPolicy Bypass -Command ^
  "$ErrorActionPreference='Stop'; " ^
  "$root = (Get-Location).Path; " ^
  "$stage = Join-Path $root 'phien-ban-may-tinh\installer-stage'; " ^
  "if (Test-Path $stage) { Remove-Item $stage -Recurse -Force }; " ^
  "New-Item -ItemType Directory -Force -Path (Join-Path $stage 'app') | Out-Null; " ^
  "Copy-Item 'dist\*' (Join-Path $stage 'app') -Recurse -Force -Exclude 'server.cjs','server.cjs.map'; " ^
  "Copy-Item 'dist\server.cjs' (Join-Path $stage 'server.cjs') -Force; " ^
  "Copy-Item 'phien-ban-may-tinh\BHT_MATRIX.exe' $stage -Force; " ^
  "Copy-Item 'phien-ban-may-tinh\Uninstall.exe' $stage -Force; " ^
  "Copy-Item 'phien-ban-may-tinh\app.ico' $stage -Force; " ^
  "Copy-Item 'phien-ban-may-tinh\HUONG_DAN_SU_DUNG.txt' $stage -Force; " ^
  "$nodeExe = (Get-Command node).Source; " ^
  "New-Item -ItemType Directory -Force -Path (Join-Path $stage 'node') | Out-Null; " ^
  "Copy-Item $nodeExe (Join-Path $stage 'node\node.exe') -Force; " ^
  "node -e \"const fs=require('fs'),p=require('path'),r=process.cwd(),m=p.join(r,'node_modules'),s=p.join(r,'phien-ban-may-tinh','installer-stage','node_modules'),v=new Set();function w(n){if(v.has(n))return;const j=p.join(m,n,'package.json');if(!fs.existsSync(j))return;v.add(n);const d=JSON.parse(fs.readFileSync(j,'utf8'));Object.keys({...d.dependencies,...d.optionalDependencies}).forEach(w);}['@google/genai','dotenv','express','mammoth','pdf-parse','xlsx'].forEach(w);function cp(a,b){fs.mkdirSync(b,{recursive:true});for(const e of fs.readdirSync(a,{withFileTypes:true})){const x=p.join(a,e.name),y=p.join(b,e.name);e.isDirectory()?cp(x,y):fs.copyFileSync(x,y);}}v.forEach(n=>cp(p.join(m,n),p.join(s,n)));\"; " ^
  "Add-Type -AssemblyName System.IO.Compression.FileSystem; " ^
  "$zip = Join-Path $root 'phien-ban-may-tinh\payload.zip'; " ^
  "if (Test-Path $zip) { Remove-Item $zip -Force }; " ^
  "[System.IO.Compression.ZipFile]::CreateFromDirectory($stage, $zip, [System.IO.Compression.CompressionLevel]::Optimal, $false);"
if %errorlevel% neq 0 exit /b 1

echo [4/4] Bien dich file cai dat CaiDat_BHT_MATRIX.exe...
if not exist "phien-ban-may-tinh\bo-cai-dat" mkdir "phien-ban-may-tinh\bo-cai-dat"
powershell -NoProfile -ExecutionPolicy Bypass -Command ^
  "$ErrorActionPreference='Stop'; " ^
  "$verObj = Get-Content 'public\version.json' -Raw -Encoding UTF8 | ConvertFrom-Json; " ^
  "$ver = $verObj.version; if (-not $ver) { $ver = '1.2.2' }; " ^
  "$csc = 'C:\Windows\Microsoft.NET\Framework64\v4.0.30319\csc.exe'; " ^
  "$fx = 'C:\Windows\Microsoft.NET\Framework64\v4.0.30319'; " ^
  "$out = 'phien-ban-may-tinh\bo-cai-dat\CaiDat_BHT_MATRIX_v' + $ver + '.exe'; " ^
  "& $csc /nologo /codepage:65001 /target:winexe /win32icon:'phien-ban-may-tinh\app.ico' /out:$out /r:System.Windows.Forms.dll /r:System.Drawing.dll /r:\"$fx\System.IO.Compression.dll\" /r:\"$fx\System.IO.Compression.FileSystem.dll\" /resource:'phien-ban-may-tinh\payload.zip,PhanMemTaoMaTran.payload.zip' 'phien-ban-may-tinh\Installer.cs'; " ^
  "if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }; " ^
  "Write-Host ('[HOAN TAT] File cai dat da san sang tai: ' + $out);"
if %errorlevel% neq 0 exit /b 1

rmdir /s /q "phien-ban-may-tinh\installer-stage" 2>nul
del /f /q "phien-ban-may-tinh\payload.zip" 2>nul
pause
