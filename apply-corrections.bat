@echo off
rem Builds review\corrections.csv into the course. You can also drop a corrections.csv from the app onto this file
cd /d "%~dp0"
set PYTHONUTF8=1
where py >nul 2>nul
if errorlevel 1 (
  python tools\apply_corrections.py %*
) else (
  py -3 tools\apply_corrections.py %*
)
echo.
pause
