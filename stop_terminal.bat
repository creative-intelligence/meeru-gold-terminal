@echo off
title Stop Meiraj Gold Terminal
echo Stopping Meiraj Terminal processes...
taskkill /f /im python.exe /fi "WINDOWTITLE eq M-IGOS*" 2>nul
taskkill /f /im node.exe /fi "WINDOWTITLE eq M-IGOS*" 2>nul
for /f "tokens=5" %%a in ('netstat -aon ^| findstr :8080 ^| findstr LISTENING') do taskkill /f /pid %%a 2>nul
for /f "tokens=5" %%a in ('netstat -aon ^| findstr :5173 ^| findstr LISTENING') do taskkill /f /pid %%a 2>nul
echo Meiraj Terminal stopped cleanly.
timeout /t 2 > nul
exit
