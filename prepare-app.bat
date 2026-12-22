@echo off
rem Run after changing any file by hand, for example after adding your own icons
cd /d "%~dp0"
set PYTHONUTF8=1
where py >nul 2>nul
if errorlevel 1 (
  python tools\build.py %*
) else (
  py -3 tools\build.py %*
)
echo.
pause
