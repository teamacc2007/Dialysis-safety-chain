@echo off
setlocal EnableExtensions

echo Stopping Dialysis Safety Chain local servers...

for %%P in (4200 5080) do (
    for /f "tokens=5" %%A in ('netstat -ano ^| findstr /R /C:":%%P .*LISTENING"') do (
        echo Stopping PID %%A on port %%P...
        taskkill /PID %%A /T /F >nul 2>&1
    )
)

echo Done.
endlocal
