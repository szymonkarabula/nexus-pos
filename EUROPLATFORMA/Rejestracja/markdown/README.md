# 📝 Rejestracja - Dokumentacja i Odkrycia

Ten folder zawiera dokumentację i odkrycia związane z rejestracją urządzenia Nexus POS w systemie EuroPlatform.

## 📋 Pliki w tym folderze

- `README.md` - ten plik
- `odkrycia.md` - znalezione informacje o procesie rejestracji
- `przykłady.md` - przykłady requestów i odpowiedzi
- `problemy.md` - napotkane problemy i rozwiązania
- `proces-rejestracji.md` - szczegółowy opis procesu rejestracji

## 🔍 Co dokumentować

1. **Endpointy API:**
   - `POST /v2/auth/registration` - inicjacja rejestracji
   - `PATCH /v2/auth/confirm` - potwierdzenie rejestracji
   - `POST /v2/auth/mcuidcheck` - sprawdzenie mcuid

2. **Formaty danych:**
   - Struktura requestu rejestracji
   - Struktura odpowiedzi
   - Pola wymagane i opcjonalne

3. **Tokeny i klucze:**
   - Gdzie są przechowywane
   - Jak są generowane
   - Jak są używane

4. **Błędy:**
   - Typowe błędy rejestracji
   - Jak je rozwiązywać
   - Kody błędów

## 📚 Źródła informacji

- Analiza z `ANALIZA_PCPOS_RADSERV_EUROPLATFORM.md`
- Dokumentacja z `JAK_DZIALA_REJESTRACJA.md`
- Logi RadServ z `C:\rad\trace.log`
