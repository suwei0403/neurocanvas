@echo off
cd /d "%~dp0"
title 繪療 NeuroCanvas
echo.
echo   繪療 NeuroCanvas｜畫，也是話
echo   ============================
echo.
netstat -ano | findstr /r /c:":5190 .*LISTENING" > nul
if not errorlevel 1 (
  echo   程式已經在執行中，直接打開瀏覽器。
  start "" http://localhost:5190/
  exit /b 0
)
if not exist "node_modules\" (
  echo   第一次執行，正在安裝需要的套件，請稍候...
  call npm install
  if errorlevel 1 (
    echo   安裝失敗。請先安裝 Node.js：https://nodejs.org/
    pause
    exit /b 1
  )
)
echo   正在啟動...瀏覽器會自動打開。
echo   要關閉程式，直接關掉這個黑色視窗。
echo.
start "" /b cmd /c "ping -n 4 127.0.0.1 > nul & start "" http://localhost:5190/"
call npx vite --port 5190 --strictPort
pause
