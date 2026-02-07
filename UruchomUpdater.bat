@echo off
REM ==========================================
REM SKRYPT URUCHAMIAJĄCY NEXUS POS UPDATER
REM ==========================================

REM Sprawdź czy plik HTML istnieje
if exist "NexusUpdater.html" (
    REM Uruchom HTML w domyślnej przeglądarce
    start "" "%~dp0NexusUpdater.html"
) else (
    echo BŁĄD: Nie znaleziono pliku NexusUpdater.html!
    echo Upewnij się, że plik znajduje się w tym samym katalogu.
    pause
    exit /b 1
)

exit /b 0

