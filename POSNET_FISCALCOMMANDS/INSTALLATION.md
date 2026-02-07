# Instalacja sterownika POSNET

## Problem z ffi-napi

Jeśli instalacja `ffi-napi` nie działa (błąd kompilacji na Windows), masz dwie opcje:

### Opcja 1: Użyj komunikacji szeregowej (ZALECANE)

Jeśli POSNET obsługuje bezpośrednią komunikację przez port COM (podobnie jak NOVITUS):

1. **Zmień import w `main.js` i `printServer.js`:**
   ```javascript
   // Zamiast:
   receiptModule = require('./POSNET_FISCALCOMMANDS/receipt_module.js');
   
   // Użyj:
   receiptModule = require('./POSNET_FISCALCOMMANDS/receipt_module_serial.js');
   ```

2. **Nie potrzebujesz ffi-napi** - używa tylko `serialport` (już masz w zależnościach)

### Opcja 2: Napraw instalację ffi-napi

Jeśli musisz użyć DLL (bo POSNET wymaga biblioteki DLL):

1. **Zainstaluj Visual Studio Build Tools:**
   - Pobierz z: https://visualstudio.microsoft.com/downloads/
   - Wybierz "Build Tools for Visual Studio"
   - Zaznacz "Desktop development with C++"

2. **Zainstaluj Python 3.8-3.11:**
   - Pobierz z: https://www.python.org/downloads/
   - Podczas instalacji zaznacz "Add Python to PATH"

3. **Spróbuj zainstalować z prebuilt binaries:**
   ```bash
   npm install --build-from-source=false ffi-napi ref-napi ref-struct-napi
   ```

4. **Lub użyj starszej wersji Node.js:**
   - Node.js 18.x lub 20.x (nie 22.x)
   - Użyj nvm-windows do zarządzania wersjami

### Opcja 3: Użyj edge-js (alternatywa dla ffi-napi)

```bash
npm install edge-js
```

Następnie zmodyfikuj `receipt_module.js` aby używał `edge-js` zamiast `ffi-napi`.

## Sprawdzenie dokumentacji POSNET

**WAŻNE:** Sprawdź dokumentację `libposcmbth.dll` od producenta POSNET, aby:
- Upewnić się, czy POSNET wymaga DLL czy może używać bezpośredniej komunikacji szeregowej
- Poznać dokładne nazwy funkcji w DLL
- Poznać format komend paragonu (może być inny niż P0/P1/P5)

