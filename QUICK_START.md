# ⚡ NEXUS POS - Quick Start

## 🚀 Szybki Start

### Development (x64)
```bash
npm start
```
✅ Używaj tego do normalnego developmentu!

---

### Testowanie x32 (Symulacja)
```bash
npm run start:32
```
⚠️ To jest SYMULACJA! Nie testuj natywnych modułów!

---

### Build x32 (Prawdziwy)
```bash
npm run build:32
```
✅ Tworzy instalator dla 32-bit Windows

---

## ⚠️ WAŻNE

**Electron 22 NIE WSPIERA ia32 lokalnie!**

- `npm start` = x64 Electron (działa wszędzie)
- `npm run start:32` = x64 Electron z flagą symulacji
- `npm run build:32` = Prawdziwy ia32 instalator

---

## 🔧 Problemy?

### Błąd: `is not a valid Win32 application`
```bash
npm start  # Przebuduje moduły dla x64
```

### Brak portów COM?
- W dev: Używa fallback PowerShell
- W production x32: SerialPort działa

### Brak kafelka drukarki?
1. Otwórz panel diagnostyczny (🔧)
2. Uruchom test "Kafelek Drukarki"
3. Kliknij "Fix Kafelek"

---

## 📖 Więcej Informacji

Czytaj: `INSTRUKCJA_START_X32_X64.md`
