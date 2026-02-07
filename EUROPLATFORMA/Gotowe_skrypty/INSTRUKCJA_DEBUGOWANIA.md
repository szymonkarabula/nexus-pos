# 🔍 Instrukcja Debugowania Promocji Princessa

## Problem
4 takie same Princessa nie otrzymują rabatu w Nexusie, ale 4 różne działają.

## Wyniki testów
Testy bezpośrednie do EuroPlatformy pokazały, że **API działa prawidłowo**:
- 1 pozycja z quantity=4: ✅ 4.56 PLN (rabat 4.60 PLN)
- 4 pozycje z quantity=1: ✅ 4.56 PLN (rabat 4.60 PLN)

**Problem leży po stronie Nexusa, nie EuroPlatformy.**

## Jak debugować

### 1. Otwórz konsolę DevTools w Nexusie
- Naciśnij **F12** lub **Ctrl+Shift+I**
- Przejdź do zakładki **Console**

### 2. Zeskanuj kartę lojalnościową PRZED dodaniem produktów
- Karta: `9989005870768` (pełne rabaty)
- Powinieneś zobaczyć log: `[LoyaltyCards] Aktywowano kartę lojalnościową`

### 3. Dodaj 4 takie same Princessa (EAN: 7613036090650)
- Obserwuj logi z prefixem `[EuroPlatform]`

### 4. Szukaj tych logów:
```
[EuroPlatform] 📤 Wysyłam koszyk do EuroPlatform:
  items: [...]
  loyaltyCard: ***0768
```

```
[EuroPlatform] 📥 Otrzymałem odpowiedź z EuroPlatform:
  hasReceiptDetails: true
  itemsCount: 1
  fullResponse: {...}
```

### 5. Kluczowe pytania:
1. **Czy widzisz log "📤 Wysyłam koszyk"?**
   - Jeśli NIE → promocje nie są obliczane (może brak karty?)
   
2. **Czy `loyaltyCard` pokazuje numer karty?**
   - Jeśli `null` → promocje nie zadziałają

3. **Czy w odpowiedzi jest `discount > 0`?**
   - Jeśli TAK ale cena się nie zmienia → problem z aplikowaniem rabatu

4. **Czy widzisz "✅ Zastosowano promocję"?**
   - Jeśli NIE → problem z mapowaniem pozycji

## Naprawione problemy

### Bug w loyalty-cards.js
Naprawiono przekazywanie karty lojalnościowej (obiekt zamiast stringa).

## Uruchom testy bezpośrednie

```bash
cd C:\Users\szymo\Desktop\nexus_pos\EUROPLATFORMA\Gotowe_skrypty
node TEST_PRINCESSA_DIAGNOSTIC.js
```

## Jeśli problem nadal występuje

Skopiuj pełne logi z konsoli (F12) i wyślij je do analizy.
Szukamy logów zaczynających się od:
- `[EuroPlatform]`
- `[LoyaltyCards]`
- `[RadSrvClient]`
