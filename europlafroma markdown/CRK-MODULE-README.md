# Moduł Centralne Repozytorium Kas (CRK)

## 📋 Opis

Moduł CRK to kompletny system przeglądania i zarządzania transakcjami fiskalnymi i niefiskalnymi w systemie Nexus POS.

## 📁 Pliki Modułu

- **crk-module.js** - Logika modułu (funkcje, filtry, wyświetlanie)
- **crk-module.css** - Style interfejsu użytkownika
- **Integracja z Nexus-Pos.html** - Moduł załadowany w głównej aplikacji

## ✨ Funkcjonalności

### 1. Podsumowanie Transakcji
- Liczba transakcji fiskalnych
- Liczba transakcji niefiskalnych
- Łączna wartość wszystkich transakcji
- Aktualizacja na żywo przy zmianie filtrów

### 2. Filtry

#### Typ Transakcji:
- **Wszystkie** - Wyświetla wszystkie transakcje
- **Fiskalne** - Tylko transakcje fiskalne
- **Niefiskalne** - Tylko transakcje niefiskalne

#### Okres:
- **Dziś** - Transakcje z bieżącego dnia
- **Bieżąca zmiana** - Transakcje z aktualnej zmiany kasowej
- **Tydzień** - Ostatnie 7 dni
- **Miesiąc** - Ostatnie 30 dni
- **Zakres** - Dowolny zakres dat (od-do)

#### Płatność:
- **Wszystkie** - Wszystkie metody płatności
- **Gotówka** - Tylko płatności gotówką
- **Karta** - Tylko płatności kartą

### 3. Wyszukiwanie
- Wyszukiwanie po numerze paragonu
- Wyszukiwanie po imieniu kasjera
- Wyszukiwanie po kwocie
- Wyszukiwanie po NIP

### 4. Lista Transakcji
- Wyświetlanie w formie listy
- Kod kolorystyczny (fiskalne/niefiskalne)
- Informacje o kasjera, dacie, godzinie i kwocie
- Oznaczenie metody płatności
- Możliwość kliknięcia na transakcję dla szczegółów

### 5. Szczegóły Transakcji
- Pełne informacje o transakcji
- Lista pozycji paragonu
- Podsumowanie VAT (netto, VAT, brutto dla każdej stawki)
- Suma całkowita
- Przycisk drukowania

## 🎨 Interfejs

### Design
- Nowoczesny, responsywny interfejs
- Kod kolorystyczny dla różnych typów transakcji:
  - **Fiskalne**: Fioletowy gradient (#667eea → #764ba2)
  - **Niefiskalne**: Różowy gradient (#f093fb → #f5576c)
- Gładkie animacje i przejścia
- Intuicyjne ikony Font Awesome

### Responsywność
- Siatka automatycznie dostosowująca się do rozmiaru ekranu
- Widok dwukolumnowy na dużych ekranach
- Widok jednokolumnowy na urządzeniach mobilnych

## 🔧 Integracja

### Pliki do załadowania (w Nexus-Pos.html):

```html
<!-- W sekcji <head> -->
<link rel="stylesheet" href="crk-module.css">

<!-- Przed głównym blokiem <script> -->
<script src="crk-module.js"></script>
```

### Inicjalizacja:

```javascript
// W funkcji navigateTo dla 'reports-view-archive'
CRKModule.init(targetView);
```

## 📊 API

### Moduł eksportuje następujące funkcje:

#### `CRKModule.init(container)`
Inicjalizuje moduł w podanym kontenerze DOM.

**Parametry:**
- `container` - Element DOM, w którym zostanie wyrenderowany moduł

**Przykład:**
```javascript
const targetView = document.getElementById('reports-view-archive');
CRKModule.init(targetView);
```

#### `CRKModule.printReceipt(txId)`
Drukuje paragon dla podanej transakcji.

**Parametry:**
- `txId` - ID transakcji do wydrukowania

**Przykład:**
```javascript
CRKModule.printReceipt('transaction-123');
```

## 🔌 Zależności

Moduł wymaga następujących globalnych obiektów:

- **window.electronAPI.getTransactionsByFilters()** - Funkcja do pobierania transakcji
- **NotificationModule** - Do wyświetlania powiadomień
- Opcjonalnie: **window.PrintModule.printReceipt()** - Do drukowania paragonów

## 📝 Struktura Danych

### Obiekt Transakcji
```javascript
{
    id: "transaction-id",
    timestamp: "2025-11-23T10:30:00",
    cashierId: "cashier-id",
    cashierName: "Jan Kowalski",
    totalAmount: 125.50,
    isFiscal: true,
    nip: "1234567890",
    paymentDetails: {
        method: "cash", // lub "card"
        fiscalReceiptNumber: "FV/2025/001"
    },
    items: [
        {
            product: {
                Nazwa: "Produkt 1",
                Cena_Brutto_Calculated: 10.50,
                Stawka_VAT: "23%"
            },
            quantity: 2
        }
    ]
}
```

## 🎯 Użycie

1. **Otwórz moduł Raporty i Analizy** w aplikacji Nexus POS
2. **Kliknij kafelek "Centralne Repozytorium Kas (CRK)"**
3. **Wybierz filtry** zgodnie z potrzebami
4. **Kliknij na transakcję** aby zobaczyć szczegóły
5. **Użyj przycisku "Drukuj"** aby wydrukować kopię paragonu

## 🚀 Korzyści

- **Przejrzystość**: Wszystkie transakcje w jednym miejscu
- **Kontrola**: Łatwe śledzenie fiskalnych i niefiskalnych transakcji
- **Zgodność**: Pomaga zachować zgodność z przepisami dot. CRK
- **Wygoda**: Intuicyjny interfejs z zaawansowanymi filtrami
- **Szybkość**: Wydajne wyszukiwanie i filtrowanie

## 📞 Wsparcie

W przypadku pytań lub problemów:
1. Sprawdź konsolę przeglądarki pod kątem błędów
2. Upewnij się, że wszystkie pliki są prawidłowo załadowane
3. Sprawdź czy funkcja `window.electronAPI.getTransactionsByFilters()` jest dostępna

## 📅 Historia Zmian

### v1.0.0 (2025-11-23)
- Pierwsza wersja modułu CRK
- Pełna funkcjonalność przeglądania transakcji
- Zaawansowane filtry i wyszukiwanie
- Szczegółowy widok transakcji
- Podsumowanie VAT
- Możliwość drukowania paragonów

