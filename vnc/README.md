# TightVNC - Zdalny Dostęp

Ten folder zawiera pliki TightVNC Server i Viewer potrzebne do funkcji zdalnego dostępu w aplikacji NEXUS POS.

## Automatyczne pobieranie

Aby automatycznie pobrać i przygotować pliki TightVNC, uruchom:

```bash
npm run download-vnc
```

Lub bezpośrednio:

```bash
node scripts/download-vnc.js
```

Skrypt automatycznie:
1. Pobierze instalator TightVNC (MSI)
2. Wyodrębni potrzebne pliki .exe
3. Umieści je w tym folderze

## Wymagane pliki

Po zakończeniu procesu, w folderze `vnc/` powinny znajdować się:

- `tvnserver.exe` - TightVNC Server (do uruchamiania serwera VNC)
- `tvnviewer.exe` - TightVNC Viewer (do łączenia się z innymi komputerami)

## Ręczna instalacja (jeśli automatyczna nie działa)

Jeśli automatyczne pobieranie nie działa, możesz:

1. **Pobierz TightVNC ręcznie:**
   - Odwiedź: https://www.tightvnc.com/download.php
   - Pobierz TightVNC Server dla Windows (64-bit)

2. **Zainstaluj TightVNC:**
   - Uruchom pobrany instalator MSI
   - Zainstaluj TightVNC w domyślnej lokalizacji

3. **Skopiuj pliki:**
   - Skopiuj z: `C:\Program Files\TightVNC\`
   - Do: `vnc/` (w katalogu głównym projektu)
   - Potrzebne pliki:
     - `tvnserver.exe`
     - `tvnviewer.exe`

## Uwagi

- Pliki VNC są automatycznie dołączane do builda aplikacji
- Są rozpakowywane z archiwum ASAR podczas instalacji
- Są dostępne w folderze `resources/vnc/` w zainstalowanej aplikacji

## Wersja

Aktualnie używana wersja: TightVNC 2.8.85

## Licencja

TightVNC jest oprogramowaniem open-source na licencji GPL.
Więcej informacji: https://www.tightvnc.com/

