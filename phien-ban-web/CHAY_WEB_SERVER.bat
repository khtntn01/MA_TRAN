@echo off
chcp 65001 >nul
title Khoi Dong Phien Ban Web - Phan Mem Tao Ma Tran & De Kiem Tra
cd /d "%~dp0.."

where node >nul 2>nul
if %errorlevel% neq 0 (
    echo [LOI] Khong tim thay Node.js de chay may chu Web cuc bo.
    echo Ban co the dua thu muc "phien-ban-web\static" len Vercel, Netlify, Cloudflare Pages
    echo hoac mo file "phien-ban-may-tinh\PhanMemTaoMaTran.exe" de dung truc tiep tren Windows.
    pause
    exit /b 1
)

if not exist "dist\server.cjs" (
    echo Dang build ban Web moi nhat...
    call npm.cmd run build
)

rem Tim cong trong bat dau tu 3890 (tranh trung cong 3000 cua phan mem khac)
for /f "usebackq delims=" %%P in (`node -e "const net=require('net');function findPort(p){const s=net.createServer();s.once('error',()=>findPort(p+1));s.listen(p,'127.0.0.1',()=>{const port=s.address().port;s.close(()=>console.log(port));});}findPort(Number(process.env.PORT)||3890);"`) do set "APP_PORT=%%P"

if "%APP_PORT%"=="" set "APP_PORT=3890"
set "PORT=%APP_PORT%"
set "NODE_ENV=production"

echo ======================================================================
echo   PHAN MEM TAO MA TRAN, BAN DAC TA VA DE KIEM TRA (PHIEN BAN WEB)
echo ======================================================================
echo   Dang khoi dong may chu tai: http://localhost:%APP_PORT%
echo   (Giu cua so nay mo khi dang su dung trinh duyet)
echo ======================================================================

if exist "dist\server.cjs" (
    start /b powershell -NoProfile -WindowStyle Hidden -Command "for($i=0;$i -lt 40;$i++){try{$r=Invoke-RestMethod 'http://127.0.0.1:%APP_PORT%/api/health' -TimeoutSec 1;if($r.status -eq 'ok'){Start-Process 'http://localhost:%APP_PORT%/'; exit 0}}catch{};Start-Sleep -Milliseconds 250}; Start-Process 'http://localhost:%APP_PORT%/'"
    node dist\server.cjs
) else (
    echo Khong thay dist\server.cjs, dang phuc vu ban Web tinh tu phien-ban-web\static...
    start "" "http://localhost:%APP_PORT%/"
    node -e "const http=require('http'),fs=require('fs'),path=require('path');const root=path.join(process.cwd(),'phien-ban-web','static');const m={'.html':'text/html; charset=utf-8','.js':'application/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json; charset=utf-8','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.ico':'image/x-icon'};http.createServer((req,res)=>{const u=(req.url||'/').split('?')[0];let f=path.join(root,u==='/'?'index.html':u.replace(/^\/+/,''));if(!f.startsWith(root)||!fs.existsSync(f)||fs.statSync(f).isDirectory())f=path.join(root,'index.html');res.writeHead(200,{'Content-Type':m[path.extname(f)]||'application/octet-stream','Cache-Control':'no-store'});fs.createReadStream(f).pipe(res);}).listen(%APP_PORT%,'127.0.0.1');"
)
pause
