@echo off
echo [HACKER MODE] Zatrzymywanie uslugi RADSRV...
net stop radsrv
if %errorlevel% neq 0 (
    echo [!] Blad zatrzymywania uslugi. Sprobuje wymusic...
    taskkill /F /IM radsrv32.exe /T
    taskkill /F /IM vrad.exe /T
)
echo [*] Usluga zatrzymana.
pause
