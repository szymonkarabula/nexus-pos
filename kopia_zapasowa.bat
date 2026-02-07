@echo off
:: === KLUCZOWA POPRAWKA ZNAJDUJE SIE TUTAJ ===
:: Ta linia zmienia biezacy katalog na ten, w ktorym znajduje sie ten skrypt
cd /d %~dp0
:: =============================================

echo.
echo =======================================================
echo ==   Tworzenie kopii zapasowej kodu zrodlowego...    ==
echo =======================================================
echo.

:: Tworzenie unikalnej nazwy pliku z data i godzina
for /f "tokens=2 delims==" %%a in ('wmic OS Get localdatetime /value') do set "dt=%%a"
set "YYYY=%dt:~0,4%"
set "MM=%dt:~4,2%"
set "DD=%dt:~6,2%"
set "HH=%dt:~8,2%"
set "MIN=%dt:~10,2%"
set "SEC=%dt:~12,2%"

set "FILENAME=NEXUS-POS-SRC-Backup-%YYYY%-%MM%-%DD%_%HH%-%MIN%-%SEC%.zip"

echo Cel: %FILENAME%
echo.
echo Pakowanie plikow zrodlowych...
echo (To moze potrwac chwile)
echo.

:: Uzycie wbudowanego w Windows narzedzia TAR do spakowania plikow
:: Flaga -X wczytuje nasza liste ignorowanych plikow z .gitignore
tar -a -c -f "%FILENAME%" --exclude-from=.gitignore "."

echo.
echo =======================================================
echo ==    Kopia zapasowa zostala utworzona!            ==
echo =======================================================
echo.
echo Plik: %FILENAME%
echo.

:: Czyszczenie starych backupow
echo.
echo =======================================================
echo ==   Czyszczenie starych kopii zapasowych...      ==
echo =======================================================
echo.

powershell -NoProfile -ExecutionPolicy Bypass -Command ^
    $backupDir = Get-Location; ^
    $backupFiles = Get-ChildItem -Path $backupDir -Filter "NEXUS-POS-SRC-Backup-*.zip" | Sort-Object LastWriteTime -Descending; ^
    $minBackups = 5; ^
    $maxBackups = 10; ^
    $maxAgeDays = 90; ^
    $now = Get-Date; ^
    ^
    if ($backupFiles.Count -gt 0) { ^
        Write-Host "Znaleziono $($backupFiles.Count) kopii zapasowych"; ^
        ^
        # Zawsze zostaw minimum 5 najnowszych
        $filesToKeep = $backupFiles | Select-Object -First $minBackups; ^
        ^
        # Dodaj pozostałe pliki, które nie sa starsze niz 90 dni (maksymalnie 10)
        $additionalFiles = $backupFiles | Select-Object -Skip $minBackups | Where-Object { ^
            $age = ($now - $_.LastWriteTime).TotalDays; ^
            $age -le $maxAgeDays; ^
        } | Select-Object -First ($maxBackups - $minBackups); ^
        ^
        $allFilesToKeep = $filesToKeep + $additionalFiles; ^
        $filesToDelete = $backupFiles | Where-Object { $allFilesToKeep -notcontains $_ }; ^
        ^
        if ($filesToDelete.Count -gt 0) { ^
            Write-Host "Usuwanie $($filesToDelete.Count) starych kopii zapasowych..."; ^
            $filesToDelete | Remove-Item -Force; ^
            Write-Host "Usunieto $($filesToDelete.Count) starych kopii zapasowych"; ^
        } ^
        ^
        $remaining = (Get-ChildItem -Path $backupDir -Filter "NEXUS-POS-SRC-Backup-*.zip").Count; ^
        Write-Host "Zachowano $remaining kopii zapasowych (minimum $minBackups, maksymalnie $maxBackups, wazne przez $maxAgeDays dni)"; ^
    } else { ^
        Write-Host "Brak kopii zapasowych do czyszczenia"; ^
    }

echo.
echo Mozesz teraz bezpiecznie wyslac ten plik do chmury.
echo.
pause