@echo off
title Meiraj Institutional Gold Terminal (M-IGOS v2.0)
echo ========================================================
echo   MEIRAJ INSTITUTIONAL GOLD TERMINAL (M-IGOS v2.0)
echo   100%% Autonomous Operation • Zero Blind Trades
echo ========================================================
echo.

cd /d "%~dp0"

echo [1/3] Starting Backend Engine (Port 8080)...
start "M-IGOS Backend" /min cmd /c "cd /d "%~dp0backend" && ..\..\smcscope\backend\.venv\Scripts\python.exe -m uvicorn app.main:app --host 0.0.0.0 --port 8080"

timeout /t 2 /nobreak > nul

echo [2/3] Starting Frontend Terminal (Port 5173)...
start "M-IGOS Frontend" /min cmd /c "cd /d "%~dp0frontend" && npm.cmd run dev -- --host 0.0.0.0 --port 5173"

timeout /t 3 /nobreak > nul

echo [3/3] Launching Terminal in Browser...
start http://localhost:5173

echo.
echo ========================================================
echo   TERMINAL IS LIVE!
echo   Web App: http://localhost:5173
echo   API Doc: http://localhost:8080/docs
echo ========================================================
echo.
exit
