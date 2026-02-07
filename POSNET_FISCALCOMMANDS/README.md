# Integracja POSNET z Nexus POS

## ⚠️ WAŻNE: Problem z instalacją ffi-napi

**Instalacja `ffi-napi` na Windows z Node.js 22 często nie działa** (błąd kompilacji).

## ✅ Rozwiązanie: Użyj wersji Serial (ZALECANE)

System automatycznie użyje `receipt_module_serial.js` (komunikacja przez SerialPort) jeśli `ffi-napi` nie jest dostępne.

**Nie musisz instalować żadnych dodatkowych zależności** - używa tylko `serialport` (już masz w projekcie).

## 📋 Jeśli chcesz użyć wersji DLL

Jeśli POSNET **wymaga** biblioteki DLL (nie obsługuje bezpośredniej komunikacji szeregowej):

1. Zainstaluj Visual Studio Build Tools z komponentem "Desktop development with C++"
2. Zainstaluj Python 3.8-3.11
3. Spróbuj zainstalować:
   ```bash
   npm install ffi-napi ref-napi ref-struct-napi
   ```
4. Jeśli nie działa, użyj Node.js 18.x lub 20.x (nie 22.x)

## Struktura plików

```
POSNET_FISCALCOMMANDS/
├── dll_cmbth_lib_64bit/
│   ├── libposcmbth.dll    # Główna biblioteka POSNET
│   ├── Serial.dll         # Biblioteka komunikacji szeregowej
│   └── cmbth_pl.lng       # Plik językowy
└── receipt_module.js      # Moduł integracji z Nexus POS
```

## Dokumentacja DLL

Funkcje dostępne w `libposcmbth.dll`:
- `Open(const char* port)` - Otwiera połączenie z drukarką na porcie COM
- `Close()` - Zamyka połączenie
- `PrintFiscalReceipt(const char* data)` - Drukuje paragon fiskalny
- `GetStatus(char* buffer, int bufferSize)` - Pobiera status drukarki

**Uwaga:** Definicje funkcji w `receipt_module.js` są przykładowe i mogą wymagać dostosowania do rzeczywistej dokumentacji DLL od producenta POSNET.

## Konfiguracja

1. Wybierz sterownik "POSNET" w ustawieniach fiskalnych
2. Wybierz port COM, na którym jest podłączona drukarka POSNET
3. Kliknij "Połącz" aby nawiązać połączenie

## Rozwiązywanie problemów

Jeśli wystąpi błąd "Biblioteka POSNET nie jest dostępna":
1. Sprawdź, czy zainstalowano wszystkie zależności: `npm install ffi-napi ref-napi ref-struct-napi`
2. Uruchom `npm run rebuild` aby przebudować moduły natywne
3. Upewnij się, że pliki DLL są w folderze `POSNET_FISCALCOMMANDS/dll_cmbth_lib_64bit/`

