@echo off
echo Uruchamianie skryptu wysylania paragonu do EuroPlatform...
cd /d "%~dp0"
node send_receipt_hack.js
pause
