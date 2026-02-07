# 💳 Transakcja - Dokumentacja i Odkrycia

Ten folder zawiera dokumentację i odkrycia związane z finalizacją transakcji i wysyłaniem paragonów do EuroPlatform.

## 📋 Pliki w tym folderze

- `README.md` - ten plik
- `odkrycia.md` - znalezione informacje o transakcjach
- `przykłady.md` - przykłady requestów paragonów
- `problemy.md` - napotkane problemy i rozwiązania
- `format-paragonu.md` - format danych paragonu

## 🔍 Co dokumentować

1. **Wysyłanie paragonu:**
   - Endpoint `/v2/pos/online/receipts/send_receipt`
   - Format requestu
   - Format odpowiedzi
   - Kolejkowanie

2. **Dane paragonu:**
   - Struktura `receipt`
   - Struktura `receiptDetails`
   - Pola fiskalne (printerId, printoutNumber, dailyReportNumber)

3. **Obsługa błędów:**
   - Błąd 499 (token not found)
   - Inne błędy
   - Retry logic

## 📚 Źródła informacji

- Analiza z `ANALIZA_PCPOS_RADSERV_EUROPLATFORM.md`
- Dokumentacja z `RAPORT_BADANIE_PCPOS_RADSRV.md`
- Przykłady z logów RadServ
