# 📁 Testowe Skrypty

## Cel folderu

Ten folder służy do tworzenia i testowania skryptów przed ich przeniesieniem do odpowiednich modułów w projekcie EUROPLATFORMA.

## Proces pracy

1. **Tworzenie testowych skryptów** - W tym folderze tworzymy skrypty do testowania konkretnych funkcjonalności
2. **Testowanie** - Sprawdzamy czy skrypty działają poprawnie
3. **Przenoszenie** - Po pomyślnym przetestowaniu, skrypty są przenoszone do odpowiednich folderów:
   - `Rejestracja/` - skrypty do rejestracji urządzeń
   - `Logowanie/` - skrypty do logowania użytkowników
   - `Stanowiska/` - skrypty do zarządzania stanowiskami
   - `Koszyk/` - skrypty do obliczania promocji
   - `Transakcja/` - skrypty do wysyłania paragonów
   - `Konfiguracja Ogólna/` - skrypty do zarządzania konfiguracją

## Konwencje nazewnictwa

- **Pliki testowe:** `test-{nazwa-funkcjonalności}.js`
- **Pliki gotowe:** `{nazwa-funkcjonalności}.js`

## Przykłady

- `test-rejestracja-device.js` - test rejestracji urządzenia
- `test-calculate-promotions.js` - test obliczania promocji
- `test-send-receipt.js` - test wysyłania paragonu

## Uwagi

- Skrypty w tym folderze mogą być niekompletne lub zawierać błędy
- Po przeniesieniu do właściwego modułu, skrypty powinny być gotowe do użycia
- W folderach modułów znajdują się już szablony skryptów, które można uzupełniać

---

**Data utworzenia:** 2026-01-27
