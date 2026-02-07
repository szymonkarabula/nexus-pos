# Ukryte Pliki Trybu Demo - Dokumentacja

## Zmiany w Lokalizacji i Nazwach Plików

Aby zwiększyć bezpieczeństwo i utrudnić znalezienie plików związanych z trybem demo, zostały one przeniesione do ukrytych lokalizacji z nieoczywistymi nazwami.

## Nowe Lokalizacje

### 1. Plik Konfiguracyjny Demo Mode

**Stara lokalizacja:**
- `resources/demo-mode.json`

**Nowa lokalizacja:**
- `resources/app/config/app_config_v2.dat`

**Zmiany:**
- Plik został przeniesiony do głębokiej struktury katalogów (`app/config/`)
- Nazwa zmieniona z `demo-mode.json` na `app_config_v2.dat` (wygląda jak zwykły plik konfiguracyjny)
- Rozszerzenie `.dat` zamiast `.json` utrudnia identyfikację

### 2. Plik Updatera

**Stara lokalizacja:**
- `resources/NexusUpdater.html`
- Skrót na pulpicie: `NEXUS POS Updater.html`

**Nowa lokalizacja:**
- `resources/sys/sys_maintenance.html`
- Skrót na pulpicie: `System Maintenance.html`

**Zmiany:**
- Plik został przeniesiony do katalogu `sys/`
- Nazwa zmieniona z `NexusUpdater.html` na `sys_maintenance.html`
- Skrót na pulpicie ma nieoczywistą nazwę "System Maintenance" zamiast "NEXUS POS Updater"

## Kompatybilność

Aplikacja sprawdza obie lokalizacje (nową i starą) dla zapewnienia kompatybilności:
- Najpierw sprawdza nową lokalizację (`app/config/app_config_v2.dat`)
- Jeśli nie znajdzie, sprawdza starą lokalizację (`demo-mode.json`)
- To zapewnia działanie zarówno dla nowych, jak i starych instalacji

## Zaktualizowane Pliki

Następujące pliki zostały zaktualizowane, aby używać nowych lokalizacji:

1. **main.js** - główna logika weryfikacji demo mode
2. **scripts/install-updater.js** - instalacja updatera
3. **scripts/postinstall.js** - post-install skrypty
4. **scripts/build-demo.js** - build skrypt dla wersji demo
5. **scripts/run-build.js** - główny build skrypt
6. **package.json** - konfiguracja electron-builder
7. **NexusUpdater.html** - plik updatera (sprawdza nową lokalizację)
8. **backend/paragon_escpos.js** - backend moduły
9. **backend/escpos_runner.js** - backend moduły
10. **backend/paragon_niefiskalny.js** - backend moduły
11. **backend/raporty_escpos_runner.js** - backend moduły
12. **printServer.js** - serwer druku

## Struktura Katalogów w Buildzie

Po zbudowaniu aplikacji, struktura katalogów wygląda następująco:

```
resources/
├── app/
│   └── config/
│       └── app_config_v2.dat    # Plik konfiguracyjny demo (ukryty)
├── sys/
│   └── sys_maintenance.html     # Updater (ukryty)
└── ... (inne pliki)
```

## Korzyści

1. **Trudniejsze do znalezienia:** Pliki są w głębokiej strukturze katalogów
2. **Nieoczywiste nazwy:** Nazwy nie wskazują na funkcję plików
3. **Bezpieczeństwo przez ukrycie:** Security through obscurity - dodatkowa warstwa ochrony
4. **Kompatybilność wsteczna:** Stare lokalizacje są nadal sprawdzane

## Uwagi

- W trybie deweloperskim (`dev mode`) aplikacja nadal używa `demo-mode.json` w głównym katalogu dla łatwości debugowania
- W trybie packaged (`production`) aplikacja używa nowych ukrytych lokalizacji
- Wszystkie skrypty instalacyjne zostały zaktualizowane, aby używać nowych lokalizacji






