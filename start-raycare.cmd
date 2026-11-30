@echo off
setlocal
cd /d "%~dp0RAYCare"
if not exist ".venv-windows\Scripts\python.exe" (
    echo Python environment is missing: RAYCare\.venv-windows
    echo See RAYCare\HUONG_DAN.txt for installation instructions.
    pause
    exit /b 1
)
".venv-windows\Scripts\python.exe" app.py
if errorlevel 1 (
    echo RAYCare could not start. See the error above.
    pause
    exit /b 1
)
