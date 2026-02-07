# Raport Stanu Integracji EuroPlatform (2026-01-23)

## 1. Obecny Status
- **PC POS (Insoft):** Działa poprawnie. MPUID końcówka `...0001`. Widoczny w dashboardzie, paragony zliczane.
- **Nexus POS (CCI):**
  - Zarejestrowano nowe stanowisko: MPUID `...0022`.
  - Rejestracja przez API RadServ (`/v2/auth/registration`) -> SUKCES.
  - Potwierdzenie (`/v2/auth/confirm`) -> SUKCES.
  - Wysyłka paragonów przez RadServ (Calculate -> Confirm) -> SUKCES (RadServ zwraca 200 OK).
  - **PROBLEM:** Paragony NIE są widoczne w dashboardzie EuroPlatformy (licznik "-"). Status połączenia jest zielony, ale status paragonów/promocji czerwony/pusty.

## 2. Ustalenia Techniczne
- **RadServ (Lokalny):** Działa na porcie 10443. Po poprawnym zarejestrowaniu i potwierdzeniu (wymagany restart usługi) przyjmuje żądania.
- **Protokół:**
  - `POST /v2/pos/online/promo/calculate2` - obliczanie promocji (wymagane przed potwierdzeniem).
  - `POST /v2/pos/online/promo/confirm` - finalizacja paragonu.
  - Wymaga `onlineRequestId` zwróconego z `calculate2` (lub sekwencyjnego).
  - Payload musi być zaszyfrowany (AES-256-CBC, Zero IV) kluczem otrzymanym przy rejestracji.
  - Content-Type: `application/text` dla zaszyfrowanych danych.

## 3. Różnice PC POS vs Nexus (CCI)
| Cecha | PC POS | Nexus (Obecnie) |
|-------|--------|-----------------|
| Vendor Code | `INSFT` | `CCI` |
| Wersja w Dashboard | `Insoft PC POS 3.5.2` | `CCI RAD3 3.5.1` |
| MPUID Prefix | `737883...` | `676773...` |
| Printer ID | `EBT2101695501` | `NEXUS-POS-22` |

## 4. Hipotezy braku paragonów w dashboardzie
1. **Odrzucenie asynchroniczne:** RadServ przyjmuje paragon (200 OK), ale chmura go odrzuca przy próbie wysyłki w tle (np. błąd walidacji danych fiskalnych).
2. **Filtracja po Vendorze:** Dashboard może ignorować paragony od vendora `CCI` jeśli nie jest on w pełni "zaufany" lub skonfigurowany po stronie EuroCash.
3. **Błędy w logach RadServ:** Musimy sprawdzić `trace.log`, aby zobaczyć co dzieje się z paragonem po przyjęciu przez API.

## 5. Następne kroki
- Analiza `C:\rad\trace.log` w poszukiwaniu błędów wysyłki (upload).
- Próba pełnego podszycia się pod parametry PC POS (Vendor INSFT, Wersja) w diagnostyce wysyłanej przez RadServ.
