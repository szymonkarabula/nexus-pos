# NEXUS POS Updater

## Instalacja Updatera

Updater jest automatycznie instalowany podczas instalacji głównej aplikacji NEXUS POS.

### Lokalizacja plików:

- **HTA**: `resources/NexusUpdater.hta` (w katalogu instalacji)
- **Skrót na pulpicie**: Automatycznie tworzony podczas instalacji
- **EXE wrapper**: `build/NexusUpdater.exe` (opcjonalnie, po uruchomieniu `npm run pack-updater`)

## Budowanie EXE wrappera

Aby stworzyć plik wykonywalny (.exe) dla updatera:

```bash
npm run pack-updater
```

Plik `NexusUpdater.exe` zostanie utworzony w katalogu `build/`.

## Funkcje

- ✅ Automatyczne sprawdzanie aktualizacji przy starcie
- ✅ Pobieranie najnowszej wersji z serwera
- ✅ Instalacja w trybie cichym
- ✅ Piękny interfejs graficzny
- ✅ Logi w czasie rzeczywistym
- ✅ Pasek postępu

## Użycie

1. Uruchom `NEXUS POS Updater.hta` z pulpitu lub `NexusUpdater.exe`
2. Aplikacja automatycznie sprawdzi dostępne aktualizacje
3. Kliknij "Pobierz i zainstaluj" jeśli dostępna jest nowa wersja

