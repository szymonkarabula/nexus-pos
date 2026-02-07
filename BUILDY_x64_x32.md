# 🏗️ System Buildów NEXUS POS - x64 i x32

## ✅ GOTOWE DO UŻYCIA - ZERO KOMBINOWANIA!

Każdy build **automatycznie zarządza swoimi zależnościami** (moduły natywne dla odpowiedniej architektury).

---

## 📦 Dostępne Buildy

### 1. **Build x64** (64-bit)
```bash
npm run build:64
```

**Co robi:**
- ✅ Automatycznie czyści cache node-gyp
- ✅ Automatycznie rebuil duje moduły dla **x64**: `@serialport`, `better-sqlite3`, `robotjs`, `usb`
- ✅ Konfiguruje package.json dla x64
- ✅ Buduje instalator przez electron-builder z **podwójnym rebuild** (przed i podczas pakowania)
- ✅ Przywraca oryginalny package.json

**Wyjście:**
```
release/NEXUS POS SETUP 6.1.191-64bit.exe
```

---

### 2. **Build x32** (32-bit)
```bash
npm run build:32
```

**Co robi:**
- ✅ Automatycznie czyści cache node-gyp
- ✅ Automatycznie rebuild modułów dla **ia32**: `@serialport`, `better-sqlite3`, `robotjs`, `usb`
- ✅ Konfiguruje package.json dla ia32
- ✅ Buduje instalator przez electron-builder z **podwójnym rebuild** (przed i podczas pakowania)
- ✅ Przywraca oryginalny package.json

**Wyjście:**
```
release/NEXUS POS SETUP 6.1.191-32bit.exe
```

---

## 🎯 Najważniejsze Cechy

### ✨ **Zero Kombinowania**
- Nie musisz ręcznie rebuild modułów przed buildem
- Nie musisz się martwić o architekturę
- Nie musisz czyścić cache
- **Wszystko dzieje się automatycznie!**

### 🔄 **Podwójny Rebuild**
Każdy build wykonuje **2 rebuildy modułów**:
1. **Przed buildem** - `electron-rebuild` dla odpowiedniej architektury
2. **Podczas pakowania** - `electron-builder` z `npmRebuild: true`

To gwarantuje że **wszystkie moduły natywne są poprawnie skompilowane**.

### 🔒 **Bezpieczne**
- Backup i restore `package.json` (nawet przy błędzie)
- Każdy build izolowany - nie wpływa na drugi
- Automatyczne czyszczenie cache przed buildem

---

## 📊 Rozmiary Instalatorów

| Architektura | Plik | Rozmiar |
|--------------|------|---------|
| **x64** | `NEXUS POS SETUP 6.1.191-64bit.exe` | ~144 MB |
| **x32** | `NEXUS POS SETUP 6.1.191-32bit.exe` | ~140 MB |

---

## 🛠️ Skrypty Pomocnicze

### Tylko Rebuild (bez builda)
```bash
# x64
npm run rebuild:x64

# x32
npm run rebuild:x32
```

### Tylko Pakowanie (bez rebuildu)
```bash
# x64
npm run dist:64

# x32
npm run dist:32
```

---

## 🐛 Troubleshooting

### Problem: "EPERM: operation not permitted"
**Przyczyna:** Nexus jest uruchomiony i blokuje pliki modułów natywnych.

**Rozwiązanie:**
1. Zamknij Nexus POS
2. Uruchom build ponownie

### Problem: "Module did not self-register"
**Przyczyna:** Moduły natywne nie zostały przebudowane dla odpowiedniej architektury.

**Rozwiązanie:**
- To nie powinno się zdarzyć - buildy automatycznie rebuild modułów!
- Jeśli jednak wystąpi, uruchom ręcznie:
  ```bash
  npm run rebuild:x64  # lub rebuild:x32
  npm run build:64     # lub build:32
  ```

### Problem: Build się przerywa
**Rozwiązanie:**
1. Sprawdź logi - build się przerywa z konkretną przyczyną
2. Zamknij wszystkie procesyNexus/Electron/Node
3. Usuń foldery:
   ```bash
   rmdir /s /q node_modules\.bin
   rmdir /s /q release
   npm install
   npm run build:64  # lub build:32
   ```

---

## 📋 Changelog

### v6.1.191 (2026-01-31)
- ✅ **NAPRAWA KAUCJI** - FiscalBridge poprawnie oblicza sumę z kaucjami
- ✅ Kafelek drukarki widoczny dla wszystkich użytkowników
- ✅ Klawiatura QWERTY w module dodawania produktów
- ✅ Pełny wizard Europlatformy
- ✅ Dedykowane skrypty `build:64` i `build:32` z automatycznym zarządzaniem zależnościami

---

## 🎓 Dla Deweloperów

### Struktura
```
scripts/
├── build-64bit.js    # Build x64 z auto-rebuild
├── build-32bit.js    # Build x32 z auto-rebuild
└── run-build.js      # Ogólny builder (legacy)
```

### Jak to działa?
1. **Czyszczenie cache** - usuwa `~/.electron-gyp`
2. **Pre-rebuild** - `electron-rebuild -f -w modules --arch=x64/ia32`
3. **Konfiguracja** - modyfikuje `package.json` (backup)
4. **Build** - `electron-builder` z `npmRebuild: true`
5. **Restore** - przywraca oryginalny `package.json`

### Dodawanie nowego modułu natywnego
Jeśli dodajesz nowy moduł natywny (np. `sharp`):

1. Dodaj do rebuild w obu skryptach:
```javascript
runBin('electron-rebuild', ['-f', '-w', '@serialport/bindings-cpp,better-sqlite3,robotjs,usb,sharp', '--arch=x64']);
```

2. Dodaj do `package.json`:
```json
"rebuild:x64": "electron-rebuild -f -w @serialport/bindings-cpp,better-sqlite3,robotjs,usb,sharp --arch=x64",
"rebuild:x32": "electron-rebuild -f -w @serialport/bindings-cpp,better-sqlite3,robotjs,usb,sharp --arch=ia32"
```

---

## ✅ Podsumowanie

**Przed:**
- Ręczny rebuild modułów
- Kombinowanie z architekturami
- Błędy "Module did not self-register"
- File locking issues

**Teraz:**
- `npm run build:64` → gotowy instalator x64
- `npm run build:32` → gotowy instalator x32
- **ZERO KOMBINOWANIA** 🎉

---

**Ostatnia aktualizacja:** 2026-01-31  
**Wersja:** 6.1.191
