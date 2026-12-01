@echo off
chcp 65001 >nul
set PYTHONUTF8=1
set PYTHONDONTWRITEBYTECODE=1
cd /d "%~dp0"
echo 正在启动 TripStep，将自动检查运行中的版本与端口。
python -c "import sys; raise SystemExit(0 if sys.version_info >= (3,10) else 1)" >nul 2>&1
if not errorlevel 1 (
  python run.py --port 8765 %*
) else (
  py -3 run.py --port 8765 %*
)
if errorlevel 1 pause
