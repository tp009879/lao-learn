@echo off
rem Makes the sound clips with Azure. Reads the key from .env
cd /d "%~dp0"
set PYTHONUTF8=1
where py >nul 2>nul
if errorlevel 1 (
  python tools\make_audio.py %*
) else (
  py -3 tools\make_audio.py %*
)
echo.
pause
