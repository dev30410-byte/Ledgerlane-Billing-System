@echo off
setlocal EnableExtensions
title Ledgerlane - Start Billing System
cd /d "%~dp0"

echo.
echo   Ledgerlane Billing System
echo   =========================
echo.

if not exist "compose.yml" goto missing_project
if not exist ".env" (
    if not exist ".env.example" goto missing_project
    copy ".env.example" ".env" >nul
    if errorlevel 1 goto env_failed
)

where docker >nul 2>&1
if not errorlevel 1 goto docker_found
if exist "%ProgramFiles%\Docker\Docker\resources\bin\docker.exe" set "PATH=%ProgramFiles%\Docker\Docker\resources\bin;%PATH%"
where docker >nul 2>&1
if errorlevel 1 goto no_docker

:docker_found
docker compose version >nul 2>&1
if errorlevel 1 goto no_compose
docker info >nul 2>&1
if not errorlevel 1 goto start_app

echo Starting Docker Desktop...
if exist "%ProgramFiles%\Docker\Docker\Docker Desktop.exe" start "" "%ProgramFiles%\Docker\Docker\Docker Desktop.exe"
echo Waiting for Docker to become ready.
set /a attempts=0
:wait_docker
docker info >nul 2>&1
if not errorlevel 1 goto start_app
set /a attempts+=1
if %attempts% GEQ 60 goto docker_timeout
powershell -NoProfile -Command "Start-Sleep -Seconds 3"
goto wait_docker

:start_app
echo Building and starting the application. The first launch may take several minutes.
docker compose -f compose.yml up --build -d
if errorlevel 1 goto start_failed

echo Waiting for the application to become ready...
set /a attempts=0
:wait_app
powershell -NoProfile -Command "try { $r = Invoke-RestMethod -Uri 'http://127.0.0.1:8080/api/health' -TimeoutSec 3; if ($r.status -eq 'ok') { exit 0 } } catch {}; exit 1" >nul 2>&1
if not errorlevel 1 goto open_app
set /a attempts+=1
if %attempts% GEQ 60 goto app_timeout
powershell -NoProfile -Command "Start-Sleep -Seconds 3"
goto wait_app

:open_app
echo Ledgerlane is ready. Opening your browser.
start "" "http://localhost:8080"
exit /b 0

:missing_project
echo Keep this launcher beside compose.yml and .env.example in the project folder.
goto failed

:env_failed
echo Could not create the local .env file. Check that this folder is writable.
goto failed

:no_docker
echo Docker Desktop was not found. Install Docker Desktop for Windows, then double-click this file again.
goto failed

:no_compose
echo Docker Compose is unavailable. Open or update Docker Desktop, then try again.
goto failed

:docker_timeout
echo Docker did not become ready. Open Docker Desktop, complete its startup, then double-click this file again.
goto failed

:start_failed
echo The application could not be started. Review the error above, then try again.
goto failed

:app_timeout
echo The application did not become ready in time. Check the Docker Desktop container logs and port 8080 availability.
goto failed

:failed
echo.
pause
exit /b 1
