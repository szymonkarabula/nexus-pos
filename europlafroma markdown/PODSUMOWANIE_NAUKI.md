# Podsumowanie nauki - Środowisko Testowe EuroPlatform

## ✅ Co się nauczyłem:

### 1. **Poprawne pola dla rejestracji w Edge API:**
```json
{
  "mp_vendor_code": "NEXUS",  // lub "INSFT", "CCI"
  "mpuid": "737883797084000{location_id}{pos_num}",  // 24 cyfry
  "location_id": "10002",  // ID lokacji (string)
  "source": "rad3"  // Wymagane
  // "pin": "123456"  // Opcjonalne
}
```

**WAŻNE:** Edge API NIE akceptuje pola `pos_num`! Numer stanowiska jest już w MPUID (ostatnie 4 cyfry).

### 2. **Błędy i ich znaczenie:**
- **492**: Location nieaktywny lub MPUID już zarejestrowany
- **493**: REGISTER_NO_FREE_SLOTS - location istnieje ale wszystkie sloty zajęte
- **494**: MPUID ALREADY REGISTERED - urządzenie już zarejestrowane
- **500**: Błąd serwera (może być problem z danymi lub serwerem)
- **199**: Unrecognized field - pole nie jest rozpoznawane przez API

### 3. **Środowisko testowe:**
- **Host:** `edge-api-test.europlatform.pl:443`
- **Konfiguracja RadServ:** `C:\rad\config2.json`
- **Przełączenie:** Zmień `"environment": "EP/TEST"` i zrestartuj RadServ

### 4. **Token w proxy:**
- Token jest zapisywany w `C:\rad\remote_config.json` (zaszyfrowany)
- RadServ używa tego tokenu do komunikacji z Edge API
- Token z rejestracji jest przekazywany przez RadServ do `remote_config.json`

### 5. **Różnica między RadServ a Edge API:**
- **RadServ** akceptuje `pos_num` w requestach (dodaje go do MPUID)
- **Edge API** NIE akceptuje `pos_num` - MPUID musi być kompletny

## 📝 Następne kroki:

1. Znaleźć aktywne location_id w środowisku testowym
2. Zarejestrować urządzenie i otrzymać token
3. Sprawdzić jak RadServ zapisuje token do `remote_config.json`
4. Przetestować wysyłanie paragonów z tokenem
