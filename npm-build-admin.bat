@echo off
:: Sprawdź czy skrypt jest uruchomiony jako administrator
net session >nul 2>&1
if %errorLevel% == 0 (
    :: Jest uruchomiony jako administrator - wykonaj npm run build
    cd /d "C:\Users\szymo\Desktop\nexus_pos"
    npm run build
    pause
) else (
    :: Nie jest uruchomiony jako administrator - uruchom ponownie z uprawnieniami
    powershell -Command "Start-Process cmd -ArgumentList '/k cd /d \"C:\Users\szymo\Desktop\nexus_pos\" && npm run build' -Verb RunAs"
)

