# 🚀 Automatyczna Publikacja Aktualizacji

## ✅ Co zostało naprawione i skonfigurowane:

### 1. **Błąd naprawiony:**
   - ✅ Zainstalowano brakujący moduł `electron-updater`
   - ✅ Aplikacja powinna teraz uruchamiać się bez błędów

### 2. **Automatyzacja skonfigurowana:**
   - ✅ Dodano skrypt `scripts/deploy-update.js`
   - ✅ Dodano hook `postbuild` w `package.json`
   - ✅ Teraz wystarczy uruchomić `npm run build` - reszta dzieje się automatycznie!

## 📋 Jak to działa:

Gdy uruchomisz `npm run build`, automatycznie:

1. **prebuild** - Zwiększa wersję w `package.json`
2. **build** - Buduje aplikację (electron-builder)
3. **postbuild** - Automatycznie:
   - Kopiuje `latest.yml` do serwera aktualizacji
   - Kopiuje pliki `.nupkg` do serwera aktualizacji
   - Wdraża wszystko na Firebase Hosting
   - Klienci automatycznie otrzymają powiadomienie!

## 🎯 Użycie:

### Publikowanie nowej wersji:

```bash
npm run build
```

To wszystko! Skrypt automatycznie:
- ✅ Zwiększy wersję
- ✅ Zbuduje aplikację
- ✅ Skopiuje pliki aktualizacji
- ✅ Wdroży na Firebase
- ✅ Klienci dostaną aktualizację!

## 📁 Pliki które są automatycznie kopiowane:

- `release/latest.yml` → `C:\projekty\nexus-pos-updates\public\latest.yml`
- `release/*.nupkg` → `C:\projekty\nexus-pos-updates\public\*.nupkg`

## ⚙️ Konfiguracja:

Wszystko jest już skonfigurowane:
- ✅ URL serwera: `https://nexus-pos-updates.web.app`
- ✅ Projekt Firebase: `nexus-pos-updates`
- ✅ Automatyczne wdrażanie po build

## 🔧 Rozwiązywanie problemów:

### Problem: "BŁĄD: Katalog release nie istnieje!"
**Rozwiązanie:** Upewnij się, że build zakończył się sukcesem przed uruchomieniem postbuild.

### Problem: "BŁĄD podczas wdrażania na Firebase!"
**Rozwiązanie:**
1. Sprawdź czy jesteś zalogowany: `firebase login`
2. Sprawdź czy projekt jest aktywny: `firebase use nexus-pos-updates`
3. Sprawdź czy katalog `C:\projekty\nexus-pos-updates` istnieje

### Problem: "Nie znaleziono plików .nupkg!"
**Rozwiązanie:** Upewnij się, że electron-builder wygenerował pliki aktualizacji. Sprawdź konfigurację w `package.json` sekcja `build.publish`.

## 📝 Ręczne wdrażanie (jeśli potrzebne):

Jeśli chcesz wdrożyć ręcznie bez budowania:

```bash
cd C:\projekty\nexus-pos-updates
.\deploy-update.ps1
```

Lub użyj skryptu Node.js:

```bash
node scripts/deploy-update.js
```

## ✨ Gotowe!

Teraz wystarczy uruchomić `npm run build` i wszystko dzieje się automatycznie! 🎉

