# 🎯 Cele Projektu EuroPlatform - Nexus POS

**Data utworzenia:** 2026-01-27

---

## 📋 Główne Cele

### 1. Rejestracja tokenów do pliku do folderów z numerem stanowiska
- **Cel:** Zapisanie tokenów autoryzacyjnych do plików w folderach przypisanych do konkretnych stanowisk
- **Struktura:** Każde stanowisko ma swój folder z własnym tokenem
- **Status:** Do zaimplementowania

### 2. Rejestracja stanowiska przez RadServ na stronie EuroPlatform jako Insoft PC POS 3.5.2
- **Cel:** Zarejestrowanie stanowiska Nexus POS w systemie EuroPlatform, podszywając się pod Insoft PC POS w wersji 3.5.2
- **Metoda:** Komunikacja przez lokalny RadServ (127.0.0.1:10443)
- **Status:** ✅ **SUKCES** - Udało się zarejestrować i nazwać stanowisko jako "INSOFT PC POS 3.5.2" - to przełom!

### 3. Próba wysłania przez RadServ paragonu do EuroPlatform

#### 3.1. Najpierw wysłanie towarów w koszyku aby sprawdzić czy są na nie promocje
- **Endpoint:** `POST /v2/pos/online/promo/calculate2`
- **Cel:** Przed fiskalizacją sprawdzenie dostępnych promocji dla produktów w koszyku
- **Status:** Do zaimplementowania

#### 3.2. Następnie wysłanie zafiskalizowanej transakcji
- **Endpoint:** `POST /v2/pos/online/promo/confirm`
- **Cel:** Wysłanie pełnych danych paragonu po fiskalizacji do EuroPlatform
- **Weryfikacja:** Paragony zostaną poprawnie przetworzone tylko wtedy, gdy na portalu EuroPlatform zobaczę te paragony
- **Status:** Do zaimplementowania

---

## ✅ Osiągnięcia

- ✅ Rejestracja stanowiska przez RadServ
- ✅ Nazwanie stanowiska jako "INSOFT PC POS 3.5.2"
- ✅ Komunikacja z RadServ działa

---

## 🔄 Następne kroki

1. Implementacja zapisu tokenów do folderów stanowisk
2. Implementacja sprawdzania promocji przed fiskalizacją
3. Implementacja wysyłania zafiskalizowanych paragonów
4. Weryfikacja na portalu EuroPlatform

---

**Uwaga:** Rejestracja i nazwanie stanowiska jako INSOFT PC POS 3.5.2 to przełomowy moment w projekcie!
