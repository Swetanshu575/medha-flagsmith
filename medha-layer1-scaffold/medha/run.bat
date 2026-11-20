@echo off
title Medha
cd /d "%~dp0"

rem --- Read PORT from .env (default 3000) ---
set "PORT=3000"
if exist ".env" (
  for /f "usebackq tokens=1,* delims==" %%A in (".env") do (
    if /i "%%A"=="PORT" set "PORT=%%B"
  )
)

rem --- Install packages if node_modules is missing ---
if not exist "node_modules" (
  echo Installing packages...
  call npm install
  if errorlevel 1 (
    echo npm install failed.
    pause
    exit /b 1
  )
)

rem --- Free the port if an old server is still running (fixes EADDRINUSE) ---
for /f "tokens=5" %%P in ('netstat -ano ^| findstr /r /c:":%PORT% .*LISTENING"') do (
  if not "%%P"=="0" (
    echo Port %PORT% is in use by PID %%P - stopping old instance...
    taskkill /PID %%P /F /T >nul 2>&1
  )
)
timeout /t 1 /nobreak >nul

rem --- Start the app ---
echo Starting Medha on http://localhost:%PORT%
call npm run dev

echo.
echo Server stopped.
pause
