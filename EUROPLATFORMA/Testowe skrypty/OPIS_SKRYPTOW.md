# 📝 Opis Skryptów Testowych

**Data utworzenia:** 2026-01-27  
**Ostatnia aktualizacja:** 2026-01-27 (poprawione nazwy)

---

## 🔐 Rejestracja

### 01-rejestracja-podszywanie-sie-pod-pcpos-3.5.2.js ⭐
- **Źródło:** EuroPlatform_HACK_PACK
- **Funkcja:** Podszywanie się pod Insoft PC POS v3.5.2 podczas rejestracji
- **Status:** ✅ **DZIAŁA** - Przełomowy sukces! Udało się zarejestrować stanowisko jako "INSOFT PC POS 3.5.2"

### 02-rejestracja-urzadzenia-w-radserv.py
- **Źródło:** NEXUS_EUROPLATFORM
- **Funkcja:** Rejestracja urządzenia w RadServ przez API (kluczowe - bez rejestracji RadServ odrzuca wszystkie requesty)

### 03-rejestracja-nowego-urzadzenia.py
- **Źródło:** NEXUS_EUROPLATFORM
- **Funkcja:** Rejestracja nowego urządzenia w EuroPlatform (wersja alternatywna)

### 04-rejestracja-impersonate-fix.py
- **Źródło:** NEXUS_DIRECT_FIX
- **Funkcja:** Naprawa rejestracji z podszywaniem się pod PC POS

### 05-rejestracja-znajdz-aktywna-lokacje.py
- **Źródło:** NEXUS_EUROPLATFORM
- **Funkcja:** Znajdowanie aktywnej lokacji do rejestracji

### 06-rejestracja-pobierz-nowy-token.py
- **Źródło:** NEXUS_EUROPLATFORM
- **Funkcja:** Pobieranie nowego tokena autoryzacyjnego (przydatne do zapisu tokenów do folderów stanowisk)

### 07-rejestracja-odswiez-token.py
- **Źródło:** NEXUS_EUROPLATFORM
- **Funkcja:** Odświeżanie tokena autoryzacyjnego

---

## 🔑 Logowanie

### 08-logowanie-uzytkownika.py
- **Źródło:** NEXUS_DIRECT_FIX
- **Funkcja:** Logowanie użytkownika/kasjera do systemu

---

## 🖥️ Stanowiska

### 09-stanowiska-pobierz-zdarzenia.py
- **Źródło:** NEXUS_EUROPLATFORM
- **Funkcja:** Pobieranie zdarzeń dla stanowiska (endpoint `/v2/devices/get_events`)

---

## 🛒 Koszyk (Promocje)

*Brak dedykowanych skryptów - do zaimplementowania*

**Potrzebne:**
- Sprawdzanie promocji przed fiskalizacją (`/v2/pos/online/promo/calculate2`)
- **Uwaga:** Skrypt `18-transakcja-pelna-sekwencja-promocje-i-paragon.py` zawiera pełną sekwencję z promocjami

---

## 💰 Transakcja (Paragony)

### 10-transakcja-wyslij-paragon-do-edge-api.js
- **Źródło:** NEXUS_EUROPLATFORM
- **Funkcja:** Wysyłanie paragonu bezpośrednio do Edge API EuroPlatform (omija RadServ)

### 11-transakcja-wyslij-paragon-do-edge-api.py
- **Źródło:** NEXUS_EUROPLATFORM
- **Funkcja:** Wysyłanie paragonu bezpośrednio do Edge API (wersja Python)

### 12-transakcja-wyslij-paragon-naprawiony.py
- **Źródło:** NEXUS_EUROPLATFORM
- **Funkcja:** Wysyłanie paragonu - wersja naprawiona

### 13-transakcja-wyslij-paragon-finalna-wersja.py
- **Źródło:** NEXUS_EUROPLATFORM
- **Funkcja:** Finalna wersja wysyłania paragonu

### 14-transakcja-wyslij-paragon-przez-radserv.py
- **Źródło:** NEXUS_EUROPLATFORM
- **Funkcja:** Wysyłanie paragonu przez RadServ (wewnętrzne, zalecane)

### 15-transakcja-wyslij-10-paragonow-test.js
- **Źródło:** EuroPlatform_HACK_PACK
- **Funkcja:** Wysyłanie 10 paragonów testowych

### 16-transakcja-wyslij-5-paragonow-test.py
- **Źródło:** NEXUS_DIRECT_FIX
- **Funkcja:** Wysyłanie 5 paragonów testowych

### 17-transakcja-wyslij-paragon-hack.js
- **Źródło:** EuroPlatform_HACK_PACK
- **Funkcja:** Hack do wysyłania paragonów

### 18-transakcja-pelna-sekwencja-promocje-i-paragon.py ⭐
- **Źródło:** NEXUS_EUROPLATFORM
- **Funkcja:** **Pełna sekwencja:** sprawdzenie promocji (`/v2/pos/online/promo/calculate2`) + wysłanie zafiskalizowanego paragonu (`/v2/pos/online/promo/confirm`)
- **Status:** Najważniejszy skrypt dla celu 3 projektu!

---

## ⚙️ Konfiguracja Ogólna

### 19-konfiguracja-napraw-europlatform.js
- **Źródło:** EuroPlatform_HACK_PACK
- **Funkcja:** Naprawa konfiguracji EuroPlatform

### 20-konfiguracja-nexus-direct-fix.py
- **Źródło:** NEXUS_DIRECT_FIX
- **Funkcja:** Bezpośrednia naprawa konfiguracji Nexus

### 21-konfiguracja-sprawdz-status-radserv.py
- **Źródło:** NEXUS_EUROPLATFORM
- **Funkcja:** Sprawdzanie statusu RadServ (endpoint `/v2/mp/status`)

---

## 🔒 Szyfrowanie

### 22-szyfrowanie-radserv-aes-cbc.py
- **Źródło:** PLIKI z PC POS/sniffer
- **Funkcja:** Funkcje szyfrowania/deszyfrowania dla RadServ (AES-256-CBC-PKCS5Padding)

### 23-szyfrowanie-test-aes-cbc.py
- **Źródło:** PLIKI z PC POS/sniffer
- **Funkcja:** Testy szyfrowania AES/CBC/PKCS5Padding

### 24-szyfrowanie-test-round-trip.py
- **Źródło:** PLIKI z PC POS/sniffer
- **Funkcja:** Testy szyfrowania - weryfikacja round-trip (zaszyfruj → odszyfruj)

---

## 🔍 Diagnostyka

### 25-diagnostyka-sniffer-edge-api.py
- **Źródło:** PLIKI z PC POS/sniffer
- **Funkcja:** Sniffer komunikacji z Edge API EuroPlatform

### 26-diagnostyka-proxy-sniffer.py
- **Źródło:** PLIKI z PC POS/sniffer
- **Funkcja:** Proxy sniffer do przechwytywania ruchu sieciowego

### 27-diagnostyka-nexus-hacker.py
- **Źródło:** NEXUS_DIRECT_FIX
- **Funkcja:** Narzędzia diagnostyczne i hacking

---

## 📡 Protokół

### 28-protokol-pcpos-implementacja.js
- **Źródło:** NEXUS_EUROPLATFORM
- **Funkcja:** Implementacja protokołu komunikacji PC POS z RadServ

### 29-protokol-pcpos-test.js
- **Źródło:** NEXUS_EUROPLATFORM
- **Funkcja:** Testy protokołu PC POS

---

## 📊 Statystyki

- **Łącznie skryptów:** 29
- **JavaScript:** 7
- **Python:** 22
- **Rejestracja:** 7 skryptów
- **Transakcja:** 9 skryptów
- **Konfiguracja:** 3 skrypty
- **Szyfrowanie:** 3 skrypty
- **Diagnostyka:** 3 skrypty
- **Protokół:** 2 skrypty
- **Logowanie:** 1 skrypt
- **Stanowiska:** 1 skrypt

---

## 🎯 Priorytety według celów projektu

### 1. Rejestracja tokenów do pliku do folderów z numerem stanowiska
- **Status:** Do zaimplementowania
- **Skrypty pomocne:** 
  - `06-rejestracja-pobierz-nowy-token.py`
  - `07-rejestracja-odswiez-token.py`

### 2. Rejestracja stanowiska przez RadServ jako Insoft PC POS 3.5.2
- **Status:** ✅ **SUKCES** - Działa!
- **Skrypt:** `01-rejestracja-podszywanie-sie-pod-pcpos-3.5.2.js` ⭐

### 3. Wysłanie paragonu przez RadServ do EuroPlatform

#### 3.1. Najpierw wysłanie towarów w koszyku aby sprawdzić czy są na nie promocje
- **Status:** Do zaimplementowania
- **Skrypt pomocny:** `18-transakcja-pelna-sekwencja-promocje-i-paragon.py` (zawiera sprawdzanie promocji)

#### 3.2. Następnie wysłanie zafiskalizowanej transakcji
- **Status:** Do zaimplementowania
- **Skrypty pomocne:** 
  - `18-transakcja-pelna-sekwencja-promocje-i-paragon.py` ⭐ (pełna sekwencja)
  - `14-transakcja-wyslij-paragon-przez-radserv.py` (przez RadServ - zalecane)
  - `13-transakcja-wyslij-paragon-finalna-wersja.py`

---

## 📋 Konwencja nazewnictwa

Wszystkie skrypty mają teraz czytelne nazwy w formacie:
```
{numer}-{kategoria}-{funkcja}.{rozszerzenie}
```

Przykłady:
- `01-rejestracja-podszywanie-sie-pod-pcpos-3.5.2.js`
- `18-transakcja-pelna-sekwencja-promocje-i-paragon.py`
- `21-konfiguracja-sprawdz-status-radserv.py`

---

**Uwaga:** Wszystkie skrypty są w wersji testowej. Po pomyślnym przetestowaniu należy je przenieść do odpowiednich modułów w projekcie EUROPLATFORMA.

**Status:** ✅ Wszystkie nazwy zostały poprawione i są teraz czytelne!
