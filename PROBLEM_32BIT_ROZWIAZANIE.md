# Rozwiązanie Problemu Uruchomienia NEXUS POS 32-bit

## Problem

Aplikacja NEXUS POS 32-bit instaluje się poprawnie, ale nie uruchamia się. Prawdopodobne przyczyny:

### 1. **Pliki EXE Backend są 64-bitowe**

Pliki C++ w folderze `backend/` mogą być skompilowane tylko dla 64-bit:
- `paragon_niefiskalny_cpp.exe`
- `raporty_cpp.exe`
- `open_drawer_cpp.exe`
- `ceidg_fetch_cpp.exe`

**Rozwiązanie:** Musisz przekompilować te pliki dla 32-bit (x86).

### 2. **Brak Visual C++ Redistributable 32-bit**

System 32-bitowy wymaga 32-bitowej wersji Visual C++ Redistributable.

**Rozwiązanie:** Zainstaluj:
- https://aka.ms/vs/17/release/vc_redist.x86.exe

### 3. **Brak .NET Framework 4.8**

Sterowniki drukarek fiskalnych mogą wymagać .NET Framework.

**Rozwiązanie:** Zainstaluj:
- https://dotnet.microsoft.com/download/dotnet-framework/net48

---

## Szybka Diagnostyka

### Użyj skryptów diagnostycznych:

1. **`NEXUS_START_DEBUG_32BIT.bat`**
   - Uruchamia aplikację z pełnym logowaniem błędów
   - Zapisuje logi do pliku
   - Automatycznie znajduje instalację NEXUS POS

2. **`NEXUS_DIAGNOSTYKA_32BIT.bat`**
   - Generuje pełny raport diagnostyczny
   - Sprawdza wszystkie zależności systemowe
   - Zapisuje raport na pulpicie

### Ręczne uruchomienie z diagnostyką:

```cmd
cd "%LOCALAPPDATA%\Programs\NEXUS POS"
"NEXUS POS.exe" > C:\nexus_log.txt 2>&1
```

---

## Kompilacja Backend dla 32-bit

Jeśli masz kod źródłowy backend C++, musisz go przekompilować dla architektury x86.

### Dla MSVC (Visual Studio):

```cmd
cl /EHsc /O2 /arch:IA32 /Fe:program.exe program.cpp
```

### Dla MinGW:

```cmd
g++ -m32 -o program.exe program.cpp
```

### Dla CMake:

```cmake
cmake -G "Visual Studio 17 2022" -A Win32 ..
cmake --build . --config Release
```

---

## Tymczasowe Rozwiązanie (Fallback)

Jeśli backend 32-bit nie jest dostępny, aplikacja może działać **bez funkcji backend**:

### Wyłącz funkcje backend w kodzie:

W pliku `main.js` dodaj sprawdzenie architektury:

```javascript
const is32Bit = process.arch === 'ia32';

if (is32Bit) {
    console.warn('[32-bit] Backend C++ wyłączony - używam Node.js fallback');
    // Używaj implementacji JavaScript zamiast C++ EXE
}
```

### Co będzie działać bez backend C++:

✅ **Działa (JavaScript):**
- Sprzedaż i koszyk
- Zarządzanie produktami
- Raporty (wolniejsze)
- Baza danych SQLite
- Interfejs użytkownika
- Drukarki fiskalne (przez SerialPort)
- Synchronizacja z chmurą

❌ **Nie działa (wymaga C++):**
- Szybkie przetwarzanie raportów
- Niektóre optymalizacje wydajności
- Funkcje zależne od C++ EXE

---

## Sprawdzenie Architektury Plików

### PowerShell:

```powershell
# Sprawdź architekturę EXE
[System.Reflection.AssemblyName]::GetAssemblyName("plik.exe").ProcessorArchitecture
```

### CMD z PEiD lub dumpbin:

```cmd
dumpbin /headers program.exe | findstr "machine"
```

Wynik:
- `machine (x86)` = 32-bit
- `machine (x64)` = 64-bit

---

## Kompletny Checklist

### Przed uruchomieniem NEXUS POS 32-bit:

- [ ] System to Windows 32-bit (nie 64-bit)
- [ ] Zainstalowany Visual C++ Redistributable 2015-2022 **x86**
- [ ] Zainstalowany .NET Framework 4.8
- [ ] Wszystkie pliki backend/*.exe są 32-bitowe (x86)
- [ ] Wszystkie pliki drivers/*.exe są 32-bitowe (x86)
- [ ] Uprawnienia administratora

### Jeśli nie działa:

1. Uruchom `NEXUS_START_DEBUG_32BIT.bat`
2. Sprawdź logi w `%TEMP%\nexus_debug.log`
3. Uruchom `NEXUS_DIAGNOSTYKA_32BIT.bat`
4. Wyślij raport do supportu

---

## Modyfikacja Buildu dla 32-bit

### Przebudowanie backend dla 32-bit:

W `scripts/build-32bit.js` dodaj kompilację backend:

```javascript
// === Kompilacja backend dla 32-bit ===
console.log('[Build32Bit] Kompilowanie backend dla 32-bit...');
const backendSrc = path.join(__dirname, '..', 'backend-src');

if (fs.existsSync(backendSrc)) {
    const backendFiles = [
        'paragon_niefiskalny.cpp',
        'raporty.cpp',
        'open_drawer.cpp',
        'ceidg_fetch.cpp'
    ];

    for (const file of backendFiles) {
        const srcFile = path.join(backendSrc, file);
        const outFile = path.join(__dirname, '..', 'backend', file.replace('.cpp', '_cpp.exe'));
        
        try {
            execSync(`cl /EHsc /O2 /arch:IA32 /Fe:"${outFile}" "${srcFile}"`, {
                stdio: 'inherit'
            });
            console.log(`[Build32Bit] ✓ Skompilowano: ${file}`);
        } catch (error) {
            console.warn(`[Build32Bit] ⚠️ Nie udało się skompilować: ${file}`);
        }
    }
}
```

---

## Kontakt z Supportem

Jeśli problem nadal występuje, wyślij:

1. **Raport diagnostyczny** (z `NEXUS_DIAGNOSTYKA_32BIT.bat`)
2. **Logi błędów** (z `%TEMP%\nexus_debug.log`)
3. **Screenshot błędu**
4. **Informacje o systemie:**
   ```cmd
   systeminfo > system_info.txt
   ```

---

**Data utworzenia:** 2026-01-31  
**Wersja:** 1.0  
**Dla:** NEXUS POS 6.1.191 (32-bit)
