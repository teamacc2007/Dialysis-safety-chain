@echo off
setlocal EnableExtensions

cd /d "%~dp0"

echo ==================================================
echo   Dialysis Safety Chain - Local Development
echo ==================================================
echo.

REM Check if backend is already listening on port 5080
netstat -ano | findstr /R /C:":5080 .*LISTENING" >nul 2>&1
if %ERRORLEVEL%==0 (
    echo [Backend] Already running on http://127.0.0.1:5080
) else (
    echo [Backend] Starting ASP.NET Core API on http://127.0.0.1:5080 ...
    start "Dialysis Backend (5080)" cmd /k "cd /d "%~dp0" && set ASPNETCORE_ENVIRONMENT=Development && dotnet run --project backend\TsrmDialysisApi\TsrmDialysisApi.csproj"
)

REM Check if frontend is already listening on port 4200
netstat -ano | findstr /R /C:":4200 .*LISTENING" >nul 2>&1
if %ERRORLEVEL%==0 (
    echo [Frontend] Already running on http://localhost:4200
) else (
    echo [Frontend] Starting Angular dev server on http://localhost:4200 ...
    start "Dialysis Frontend (4200)" cmd /k "cd /d "%~dp0" && corepack pnpm start"
)

echo.
echo Application URLs:
echo   Frontend : http://localhost:4200
echo   Backend  : http://127.0.0.1:5080
echo   Health   : http://127.0.0.1:5080/api/health
echo.
echo To stop both servers, run stop-local.bat or close both terminal windows.
endlocal
