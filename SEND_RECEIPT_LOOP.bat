@echo off
echo ========================================
echo [HACKER MODE] WYSYLANIE PARAGONU DO EUROPLATFORMY
echo ========================================

set LOCATION=36499
set POS=77

echo.
echo [1/2] Pobieram token dla stanowiska %POS%...
node get_token_and_send.js

pause
