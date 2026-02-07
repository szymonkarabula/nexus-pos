@echo off
echo [HACKER MODE] PELNE CZYSZCZENIE TOZSAMOSCI RADSERV...

:: 1. Zatrzymanie procesow
taskkill /F /IM radsrv32.exe /T 2>nul
taskkill /F /IM vrad.exe /T 2>nul
net stop radsrv 2>nul

echo [*] Usuwanie plikow konfiguracyjnych i tokenow...

:: Sciezka glowna
del /F /Q "C:\rad\config2.json" 2>nul
del /F /Q "C:\rad\config2.json.bak" 2>nul
del /F /Q "C:\rad\config2.json.backup" 2>nul
del /F /Q "C:\rad\remote_config.json" 2>nul
del /F /Q "C:\rad\remote_config.json.bak" 2>nul
del /F /Q "C:\rad\extended_diagnostics" 2>nul

:: Sciezka podrzedna (jesli istnieje)
del /F /Q "C:\rad\rad\config2.json" 2>nul
del /F /Q "C:\rad\rad\config2.json.bak" 2>nul
del /F /Q "C:\rad\rad\remote_config.json" 2>nul
del /F /Q "C:\rad\rad\extended_diagnostics" 2>nul

:: Usuwanie danych rejestracyjnych z folderow generic
del /F /Q "C:\rad\generic\*" 2>nul
del /F /Q "C:\rad\rad\generic\*" 2>nul

echo [*] Czyszczenie logbooka (kolejka paragonow)...
del /F /Q "C:\rad\logbook\receipts\*" 2>nul
del /F /Q "C:\rad\rad\logbook\receipts\*" 2>nul

echo [!] GOTOWE. Teraz uruchom START_RAD.bat i sprawdz diagnostyke.
pause
