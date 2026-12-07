@echo off
REM Start the job application dashboard on Windows.
REM Opens http://127.0.0.1:8420/dashboard.html once the server is healthy.
REM The server binds to 127.0.0.1 only. Before starting anything, this
REM script checks the health endpoint with node check-health.js and
REM compares the directory fingerprint: SHA-256 of the real path of
REM the dashboard directory, hex, first 16 characters (see
REM dashboard/check-health.js and server.js dataDirFingerprint).
REM The same directory reuses a running server; a different dashboard
REM on port 8420 is an error, never opened.
cd /d "%~dp0dashboard"
node check-health.js "%~dp0dashboard"
if %errorlevel% equ 0 goto reuse
if %errorlevel% equ 2 goto conflict
start "" /min node server.js
set /a TRIES=0
:wait
set /a TRIES+=1
if %TRIES% gtr 20 (
  echo Dashboard did not become healthy within 20 seconds on port 8420.
  echo Another service may already be using port 8420. Stop it, or check that no other dashboard is running, then try again.
  exit /b 1
)
node check-health.js "%~dp0dashboard" >nul 2>&1
if %errorlevel% equ 0 goto open
timeout /t 1 /nobreak >nul
goto wait
:reuse
echo Dashboard is already running for this directory.
goto open
:conflict
echo Port 8420 is already in use by a different dashboard. Stop that dashboard first, or start this one on a different port. This dashboard was not opened.
exit /b 1
:open
start "" http://127.0.0.1:8420/dashboard.html
