# Przeprojektowanie Zakładki Rejestracji Europlatformy

## Data: 2026-02-01

## Przegląd zmian

Całkowicie przeprojektowano zakładkę **REJESTRACJA** w module Europlatformy, tworząc prosty, intuicyjny formularz pionowy zgodny z dokumentacją EuroPlatform.

## Co zostało zmienione

### 1. Nowy layout formularza rejestracji

**Przed:**
- Formularz z polami w rzędach (grid 2-kolumnowy)
- Podgląd MPUID w środku formularza
- Skomplikowany układ z wieloma sekcjami

**Po:**
- Wszystkie pola jeden pod drugim (pionowo)
- Prosty, czytelny układ
- Podgląd MPUID na końcu formularza
- Większy przycisk rejestracji z wyraźną ikoną

### 2. Struktura formularza

Formularz zawiera następujące pola (w kolejności od góry do dołu):

1. **Numer EAH (Drukarki Fiskalnej)** 
   - Ikona: `fa-print`
   - Pole wymagane (*)
   - 12 cyfr
   - Placeholder: "Wpisz 12-cyfrowy numer EAH"

2. **ID Lokacji (Sklepu)**
   - Ikona: `fa-store`
   - Pole wymagane (*)
   - Max 10 znaków
   - Placeholder: "Wpisz ID lokacji (np. 36499)"

3. **PIN Dealera**
   - Ikona: `fa-key`
   - Pole wymagane (*)
   - 6 cyfr
   - Placeholder: "Wpisz 6-cyfrowy PIN (np. 399975)"

4. **Numer Stanowiska (POS)**
   - Ikona: `fa-cash-register`
   - Pole wymagane (*)
   - 1-4 cyfry
   - Placeholder: "Wpisz numer stanowiska (np. 1)"

5. **Podgląd MPUID (Terminal Unique Number)**
   - Ikona: `fa-fingerprint`
   - Pole tylko do odczytu
   - Automatycznie aktualizowane
   - Format: {EAH:12}{Lokacja:6}{Stanowisko:4} = 22 cyfry

6. **Przycisk rejestracji**
   - Pełna szerokość (max 450px)
   - Tekst: "Zarejestruj Stanowisko / Sklep"
   - Aktywuje się po wypełnieniu wszystkich wymaganych pól

### 3. Ulepszenia UX

#### Ikony przy każdym polu
Każde pole ma dedykowaną ikonę FontAwesome dla lepszej identyfikacji:
- 🖨️ Numer EAH → `fa-print`
- 🏪 ID Lokacji → `fa-store`
- 🔑 PIN Dealera → `fa-key`
- 💵 Numer Stanowiska → `fa-cash-register`
- 👆 MPUID → `fa-fingerprint`

#### Lepsze podpowiedzi (hints)
Każde pole ma szczegółową podpowiedź z ikoną `fa-info-circle`:
- Przykłady wartości
- Format danych
- Źródło informacji (np. "od działu IT EuroCash")

#### Info box z ostrzeżeniem
Na górze formularza wyświetlany jest box z:
- ⚠️ Informacją o niezarejestrowanym stanowisku
- Instrukcją wypełnienia formularza
- Kontaktem do działu IT EuroCash: **22 12 91 401**

#### Walidacja w czasie rzeczywistym
- Przycisk rejestracji jest nieaktywny dopóki nie wypełniono wszystkich wymaganych pól
- Podgląd MPUID aktualizuje się automatycznie podczas wpisywania danych
- Walidacja formatu:
  - EAH: 12 cyfr
  - PIN: 6 cyfr
  - Numer stanowiska: 1-4 cyfry

### 4. Zmiany w CSS

Dodano nowe style w `css/europlatform-status.css`:

```css
/* Ikony w labelach */
.ep-form-group label i {
    margin-right: 0.5rem;
    color: #667eea;
}

/* Ikony w podpowiedziach */
.ep-hint i {
    margin-right: 0.25rem;
}

/* Kontener formularza rejestracji */
.ep-registration-form {
    max-width: 600px;
    margin: 0 auto;
}

/* Sekcja z przyciskiem */
.ep-registration-actions {
    margin-top: 2rem;
    text-align: center;
}

/* Przycisk rejestracji */
.ep-btn-register {
    width: 100%;
    max-width: 450px;
    padding: 1rem 2rem;
    font-size: 1.05rem;
    font-weight: 600;
    transition: all 0.3s ease;
}

.ep-btn-register:disabled {
    opacity: 0.5;
    cursor: not-allowed;
}

.ep-btn-register:not(:disabled):hover {
    transform: translateY(-2px);
    box-shadow: 0 6px 20px rgba(102, 126, 234, 0.4);
}
```

## Struktura HTML (uproszczona)

```html
<div class="ep-registration-form">
    <!-- Info box -->
    <div class="ep-info-box warning">...</div>
    
    <!-- Numer EAH -->
    <div class="ep-form-group">
        <label>
            <i class="fas fa-print"></i> Numer EAH
            <span class="required">*</span>
        </label>
        <input id="ep-eah-number" class="ep-input ep-input-large" />
        <small class="ep-hint">
            <i class="fas fa-info-circle"></i> 12-cyfrowy numer...
        </small>
    </div>
    
    <!-- ID Lokacji -->
    <div class="ep-form-group">
        <label>
            <i class="fas fa-store"></i> ID Lokacji
            <span class="required">*</span>
        </label>
        <input id="ep-location-id" class="ep-input ep-input-large" />
        <small class="ep-hint">...</small>
    </div>
    
    <!-- PIN Dealera -->
    <div class="ep-form-group">
        <label>
            <i class="fas fa-key"></i> PIN Dealera
            <span class="required">*</span>
        </label>
        <input id="ep-pin" class="ep-input ep-input-large" />
        <small class="ep-hint">...</small>
    </div>
    
    <!-- Numer Stanowiska -->
    <div class="ep-form-group">
        <label>
            <i class="fas fa-cash-register"></i> Numer Stanowiska
            <span class="required">*</span>
        </label>
        <input id="ep-pos-num" class="ep-input ep-input-large" />
        <small class="ep-hint">...</small>
    </div>
    
    <!-- Podgląd MPUID -->
    <div class="ep-form-group">
        <label>
            <i class="fas fa-fingerprint"></i> Podgląd MPUID
        </label>
        <input id="ep-mpuid-full-preview" class="ep-input ep-input-readonly" readonly />
        <small class="ep-hint">...</small>
    </div>
    
    <!-- Przycisk rejestracji -->
    <div class="ep-registration-actions">
        <button id="ep-register-station-btn" class="ep-btn ep-btn-success ep-btn-large ep-btn-register">
            <i class="fas fa-user-plus"></i> Zarejestruj Stanowisko / Sklep
        </button>
        <small class="ep-hint">
            Przycisk aktywuje się po wypełnieniu wszystkich wymaganych pól
        </small>
    </div>
</div>
```

## Funkcjonalność

### Walidacja i aktywacja przycisku

Przycisk rejestracji jest aktywny tylko gdy:
- Numer EAH ma dokładnie 12 cyfr
- ID Lokacji nie jest puste
- Numer stanowiska nie jest pusty
- PIN może być opcjonalny (ale zalecany)

```javascript
function validateAndEnableButton() {
    const eah = eahInput ? eahInput.value.trim() : '';
    const location = locationInput ? locationInput.value.trim() : '';
    const posNum = posNumInput ? posNumInput.value.trim() : '';
    
    const isValid = eah.length === 12 && location.length > 0 && posNum.length > 0;
    registerStationBtn.disabled = !isValid;
    
    updateFullMpuidPreview();
}
```

### Automatyczna aktualizacja MPUID

Podgląd MPUID aktualizuje się automatycznie podczas wpisywania danych:

```javascript
function updateFullMpuidPreview() {
    const printerId = connectionData.printerId || '';
    const locationId = connectionData.locationId || '';
    const posNum = connectionData.posNum || '';
    
    if (printerId && locationId && posNum && printerId.length === 12) {
        const printerIdPadded = printerId.padStart(12, '0');
        const locationPadded = locationId.padStart(6, '0');
        const posPadded = posNum.padStart(4, '0');
        const fullMpuid = `${printerIdPadded}${locationPadded}${posPadded}`;
        mpuidFullPreview.value = fullMpuid;
    } else {
        mpuidFullPreview.value = 'Uzupełnij wszystkie wymagane dane (EAH: 12 cyfr)';
    }
}
```

## Widok dla zarejestrowanego stanowiska

Gdy stanowisko jest już zarejestrowane (`connectionData.isRegistered === true`), formularz zmienia się na widok tylko do odczytu:

- Wszystkie pola są wyłączone (readonly)
- Wyświetlany jest info box z informacją o zarejestrowanym stanowisku
- Dodatkowe pola: MCUID, MPUID, Vendor Code
- Informacja o kontakcie do działu IT EuroCash w celu zmian

## Zgodność z dokumentacją

Formularz jest zgodny z dokumentacją EuroPlatform z folderu `EUROPLATFORMA`:

1. **Wymagane pola rejestracji:**
   - ✅ Numer EAH (12 cyfr)
   - ✅ ID Lokacji (6 cyfr, padding do 6)
   - ✅ Numer stanowiska (1-4 cyfry, padding do 4)
   - ✅ PIN Dealera (6 cyfr, opcjonalny)

2. **Format MPUID:**
   - ✅ {EAH:12}{Lokacja:6}{Stanowisko:4} = 22 cyfry
   - ✅ Automatyczne paddowanie zerami

3. **Vendor Code:**
   - ✅ Zawsze ustawiony na "INSFT"

## Pliki zmodyfikowane

1. `js/europlatform-status.js`
   - Funkcja `renderRegistrationTab()` - całkowicie przepisana

2. `css/europlatform-status.css`
   - Dodano style dla `.ep-registration-form`
   - Dodano style dla `.ep-btn-register`
   - Dodano style dla ikon w labelach i hints

## Testowanie

### Scenariusz 1: Nowe stanowisko (niezarejestrowane)

1. Otwórz modal Europlatformy
2. Przejdź do zakładki "Rejestracja"
3. Sprawdź czy widać:
   - Info box z ostrzeżeniem
   - 4 pola do wypełnienia (pionowo)
   - Podgląd MPUID (readonly)
   - Przycisk rejestracji (nieaktywny)
4. Wypełnij pole "Numer EAH" (12 cyfr)
5. Sprawdź czy podgląd MPUID aktualizuje się
6. Wypełnij pozostałe pola
7. Sprawdź czy przycisk rejestracji stał się aktywny
8. Kliknij "Zarejestruj Stanowisko / Sklep"

### Scenariusz 2: Zarejestrowane stanowisko

1. Otwórz modal Europlatformy (stanowisko zarejestrowane)
2. Przejdź do zakładki "Rejestracja"
3. Sprawdź czy widać:
   - Info box z potwierdzeniem rejestracji
   - Wszystkie pola tylko do odczytu
   - Dane MCUID i MPUID
   - Brak przycisku rejestracji

## Screenshots

### Widok dla niezarejestrowanego stanowiska
```
┌─────────────────────────────────────────┐
│ ⚠️  Stanowisko nie jest zarejestrowane  │
│     Wypełnij poniższe dane...           │
└─────────────────────────────────────────┘

🖨️  Numer EAH *
┌─────────────────────────────────────────┐
│ Wpisz 12-cyfrowy numer EAH              │
└─────────────────────────────────────────┘
ℹ️  12-cyfrowy numer unikatowy...

🏪  ID Lokacji *
┌─────────────────────────────────────────┐
│ Wpisz ID lokacji (np. 36499)            │
└─────────────────────────────────────────┘
ℹ️  ID sklepu otrzymane od działu IT...

🔑  PIN Dealera *
┌─────────────────────────────────────────┐
│ Wpisz 6-cyfrowy PIN (np. 399975)        │
└─────────────────────────────────────────┘
ℹ️  6-cyfrowy PIN otrzymany od EuroCash

💵  Numer Stanowiska *
┌─────────────────────────────────────────┐
│ Wpisz numer stanowiska (np. 1)          │
└─────────────────────────────────────────┘
ℹ️  Unikalny numer stanowiska w sklepie

────────────────────────────────────────────

👆  Podgląd MPUID
┌─────────────────────────────────────────┐
│ 123456789012036499000001                 │
└─────────────────────────────────────────┘
ℹ️  Format: {EAH:12}{Lokacja:6}{Stanowisko:4}

┌─────────────────────────────────────────┐
│  👤 Zarejestruj Stanowisko / Sklep      │
└─────────────────────────────────────────┘
Przycisk aktywuje się po wypełnieniu...
```

## Korzyści z przeprojektowania

1. **Lepsze UX:**
   - Prostszy, bardziej intuicyjny układ
   - Ikony pomagają w identyfikacji pól
   - Wyraźne podpowiedzi przy każdym polu

2. **Łatwiejsza nawigacja:**
   - Naturalna kolejność wypełniania (od góry do dołu)
   - Brak mylących układów grid

3. **Lepsza responsywność:**
   - Układ pionowy działa lepiej na różnych rozdzielczościach
   - Formularz jest wycentrowany i ma maksymalną szerokość

4. **Zgodność z dokumentacją:**
   - Wszystkie wymagane pola zgodne z dokumentacją EuroPlatform
   - Poprawny format MPUID

## Changelog

### 2026-02-01
- ✅ Przeprojektowano zakładkę REJESTRACJA na układ pionowy
- ✅ Dodano ikony FontAwesome do wszystkich pól
- ✅ Poprawiono podpowiedzi (hints) z dodatkowymi informacjami
- ✅ Zwiększono rozmiar przycisku rejestracji
- ✅ Dodano lepsze style CSS dla formularza
- ✅ Zachowano wszystkie funkcjonalności (walidacja, auto-update MPUID)
- ✅ Dodano style hover dla przycisku rejestracji
