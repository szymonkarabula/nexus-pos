@echo off
chcp 65001 > nul
title RadServ Simple Monitor

echo.
echo ╔═══════════════════════════════════════════════════════════════╗
echo ║                                                               ║
echo ║   🔍 RADSRV SIMPLE MONITOR                                    ║
echo ║   Nie wymaga Pythona - tylko PowerShell!                      ║
echo ║                                                               ║
echo ╚═══════════════════════════════════════════════════════════════╝
echo.

cd /d "%~dp0"
powershell -ExecutionPolicy Bypass -File simple_monitor.ps1

pause
