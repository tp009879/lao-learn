@echo off
rem Opens Lao Learn on this computer at http://localhost:8000
cd /d "%~dp0"
set PYTHONUTF8=1
where py >nul 2>nul
if errorlevel 1 (
  python tools\serve.py %*
) else (
  py -3 tools\serve.py %*
)
echo.
pause
