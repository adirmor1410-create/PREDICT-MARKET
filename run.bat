@echo off
REM Build the frontend (if needed) and start the Darvas Box Scanner on :8000.
REM Usage:  run.bat            (live yfinance data)
REM         set DATA_PROVIDER=synthetic ^& run.bat   (offline demo data)
cd /d "%~dp0"

if not exist "frontend\dist" (
  echo Building frontend...
  pushd frontend
  call npm install || goto :error
  call npm run build || goto :error
  popd
)

if "%DATA_PROVIDER%"=="" set DATA_PROVIDER=yfinance
echo Starting server on http://localhost:8000  (DATA_PROVIDER=%DATA_PROVIDER%)
python -m uvicorn backend.app.main:app --host 0.0.0.0 --port 8000
goto :eof

:error
echo Build failed.
exit /b 1
