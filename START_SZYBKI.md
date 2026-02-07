# 🚀 Szybki Start NEXUS POS - BEZ REBUILDU

## ✅ CO ZOSTAŁO ZMIENIONE

`npm start` **NIGDY NIE PRZEBUDOWUJE** modułów - tylko uruchamia aplikację x64.

---

## 📋 Dostępne Komendy Startowe

### 1. **Start x64 (domyślny)**
```bash
npm start
# lub
npm run start:admin
# lub
npm run start:dev
```

**Co robi:**
- ✅ Sprawdza stan modułów (tylko info)
- ✅ Uruchamia Nexus x64
- ❌ **NIE przebudowuje** modułów automatycznie

**Jeśli wystąpią błędy modułów:**
```bash
npm run rebuild:x64
npm start
```

---

### 2. **Start x32 (symulacja)**
```bash
npm run start:32
```

**Co robi:**
- ✅ Uruchamia Electron x64 z flagą symulacji x32
- ⚠️  To tylko symulacja - prawdziwy test x32 tylko na prawdziwej maszynie 32-bit

**Aby przetestować prawdziwą wersję x32:**
1. `npm run build:32`
2. Zainstaluj `release/NEXUS POS SETUP [wersja]-32bit.exe`
3. Testuj na maszynie 32-bit

---

## 🔧 Rebuild Modułów (gdy potrzeba)

### Kiedy robić rebuild?
- Po `npm install` nowych zależności z modułami natywnymi
- Po zmianie architektury (z x32 na x64 lub odwrotnie)
- Przy błędach typu "Module did not self-register"

### Jak zrobić rebuild?
```bash
# x64
npm run rebuild:x64

# x32
npm run rebuild:x32
```

---

## ⚡ Zalety Nowego Systemu

| Przed | Teraz |
|-------|-------|
| `npm start` → rebuild 2-3 min | `npm start` → start 5 sec |
| Za każdym razem rebuild | Rebuild tylko gdy potrzeba |
| Trudno szybko przetestować | Natychmiastowy start |

---

## 📊 Workflow Deweloperski

### Normalny dzień pracy:
```bash
# Rano - raz
npm run rebuild:x64

# Potem cały dzień
npm start  # ← szybki start, bez rebuildu
npm start  # ← znowu
npm start  # ← i znowu...
```

### Po dodaniu nowej zależności:
```bash
npm install some-native-module
npm run rebuild:x64
npm start
```

### Przed buildem produkcyjnym:
```bash
# x64
npm run build:64  # ← automatyczny rebuild wbudowany

# x32  
npm run build:32  # ← automatyczny rebuild wbudowany
```

---

## 🐛 Troubleshooting

### Problem: "Module did not self-register"
```bash
npm run rebuild:x64
npm start
```

### Problem: "The specified module could not be found"
```bash
npm install
npm run rebuild:x64
npm start
```

### Problem: Aplikacja się nie uruchamia
```bash
# Sprawdź czy Nexus nie jest już uruchomiony
taskkill /F /IM "NEXUS POS.exe"
npm start
```

---

## 📝 Notatki Techniczne

### Co robi `start-x64.js` (nowa wersja):
1. Sprawdza czy istnieje znacznik `.arch-x64` (tylko info)
2. Pokazuje ostrzeżenie jeśli moduły są dla x32
3. Uruchamia `electron .`
4. **NIE ROBI REBUILDU**

### Co robi `start-x64.js` (stara wersja):
1. Sprawdzała czy minął dzień od ostatniego rebuildu
2. Jeśli tak - robił `electron-rebuild` (2-3 min)
3. Dopiero potem uruchamiał aplikację
4. **DENERWUJĄCO WOLNO** 😤

---

## ✅ Podsumowanie

**Teraz:**
- `npm start` = **SZYBKI START** (5 sekund)
- `npm run rebuild:x64` = rebuild gdy potrzeba
- `npm run build:64` / `build:32` = automatyczny rebuild w buildzie

**Zero kombinowania, maksimum szybkości!** 🚀

---

**Ostatnia aktualizacja:** 2026-01-31  
**Wersja:** 6.1.191
