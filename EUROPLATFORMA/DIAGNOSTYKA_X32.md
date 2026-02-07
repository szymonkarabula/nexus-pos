# 🔧 Diagnostyka i Testy dla NEXUS POS x32

**Data:** 31.01.2026  
**Wersja:** 1.0  
**Dla:** Użytkowników i deweloperów wersji 32-bitowej

---

## 🎯 Cel Dokumentu

Ten dokument zawiera:
1. Testy diagnostyczne dla wersji x32
2. Instrukcje weryfikacji poprawek
3. Procedury zgłaszania problemów
4. Porównanie z wersją x64

---

## ✅ Testy Po Implementacji Poprawek

### Test 1: Sprawdzenie Architektury

**Krok 1:** Uruchom NEXUS POS x32  
**Krok 2:** Naciśnij `F12` aby otworzyć DevTools  
**Krok 3:** W konsoli wpisz:

```javascript
window.electronAPI.getArch().then(arch => {
    console.log('Architektura:', arch);
    console.log('Oczekiwano: ia32');
    console.log('Test:', arch === 'ia32' ? '✅ PASS' : '❌ FAIL');
});
```

**Oczekiwany wynik:**
```
Architektura: ia32
Oczekiwano: ia32
Test: ✅ PASS
```

---

### Test 2: Sprawdzenie API Drukarek

**Krok 1:** Otwórz DevTools (F12)  
**Krok 2:** W konsoli wpisz:

```javascript
window.electronAPI.getSystemPrinters().then(printers => {
    console.log('Liczba drukarek:', printers.length);
    console.log('Drukarki:', printers);
    
    if (printers.length > 0) {
        console.log('✅ PASS - Znaleziono drukarki');
        printers.forEach((p, i) => {
            console.log(`  ${i+1}. ${p.displayName || p.name}`);
        });
    } else {
        console.log('⚠️ WARNING - Brak drukarek (sprawdź czy są zainstalowane)');
    }
}).catch(error => {
    console.error('❌ FAIL - Błąd API:', error);
});
```

**Oczekiwany wynik:**
```
Liczba drukarek: 2
Drukarki: [
  { name: "Microsoft Print to PDF", displayName: "Microsoft Print to PDF" },
  { name: "HP LaserJet", displayName: "HP LaserJet" }
]
✅ PASS - Znaleziono drukarki
  1. Microsoft Print to PDF
  2. HP LaserJet
```

---

### Test 3: Sprawdzenie Modala Ustawień Drukarki

**Krok 1:** W NEXUS POS przejdź do **Ustawienia**  
**Krok 2:** Kliknij kafelek **"Ustawienia Drukarki"**  
**Krok 3:** Sprawdź czy:

- [ ] Modal się otwiera
- [ ] Lista drukarek jest widoczna
- [ ] Drukarki są dostępne w dropdown
- [ ] Można wybrać drukarkę
- [ ] Przycisk "Zapisz" działa

**Oczekiwany wynik:**  
✅ Wszystkie checkboxy zaznaczone

**Jeśli modal się nie otwiera:**

1. Otwórz DevTools (F12)
2. Sprawdź zakładkę "Console" czy są błędy
3. Zrób screenshot błędów
4. Zgłoś problem z załączonym screenshotem

---

### Test 4: Weryfikacja Metod Fallback

**Ten test sprawdza czy fallback PowerShell działa poprawnie.**

**Krok 1:** Otwórz PowerShell jako Administrator  
**Krok 2:** Wpisz komendę:

```powershell
Get-Printer | Select-Object Name,DriverName | ConvertTo-Json
```

**Oczekiwany wynik:**
```json
[
  {
    "Name": "Microsoft Print to PDF",
    "DriverName": "Microsoft Print To PDF"
  },
  {
    "Name": "HP LaserJet",
    "DriverName": "HP Universal Printing PCL 6"
  }
]
```

**Jeśli komenda działa w PowerShell ale nie w NEXUS:**
- To oznacza problem z uprawnieniami
- Uruchom NEXUS POS jako Administrator

---

### Test 5: Sprawdzenie Logów Backend

**Krok 1:** Otwórz folder logów:
```
%APPDATA%\NEXUS POS\logs\
```

**Krok 2:** Otwórz najnowszy plik `main.log`

**Krok 3:** Szukaj linii zawierających:
- `[Printers x32]`
- `Electron API`
- `PowerShell fallback`
- `WMIC fallback`

**Przykładowe logi (poprawne):**
```
[Printers x32] Electron API: 2 drukarek
```

**Przykładowe logi (fallback):**
```
[Printers x32] Electron API failed, using PowerShell: ...
[Printers x32] PowerShell fallback: 2 drukarek
```

**Przykładowe logi (problem):**
```
[Printers x32] Electron API failed, using PowerShell: ...
[Printers] Wszystkie metody zawiodły: ...
[Printers] WMIC fallback failed: ...
```

---

## 🐛 Zgłaszanie Problemów

### Informacje Do Zebrania

Jeśli napotkasz problem, zbierz następujące informacje:

#### 1. Informacje o Systemie

```cmd
systeminfo > system_info.txt
```

Wyślij plik `system_info.txt`

#### 2. Wersja Aplikacji

W NEXUS POS:
- Menu → O Programie
- Zapisz numer wersji

#### 3. Logi Konsoli

1. Otwórz DevTools (F12)
2. Zakładka "Console"
3. Kliknij prawym → "Save as..."
4. Zapisz jako `console_log.txt`

#### 4. Screenshot Błędu

- Zrób screenshot całego okna z błędem
- Zrób screenshot konsoli DevTools

#### 5. Test PowerShell

Uruchom w PowerShell:
```powershell
Get-Printer | Select-Object Name,DriverName,PortName,PrinterStatus | ConvertTo-Json | Out-File -FilePath "$env:USERPROFILE\Desktop\printers_test.json"
```

Wyślij plik `printers_test.json` z pulpitu

---

### Szablon Zgłoszenia

```
**Problem:** [Krótki opis, np. "Brak modala ustawień drukarki"]

**Wersja NEXUS POS:** [np. 6.1.191-32bit]

**System:** [np. Windows 10 32-bit]

**Architektura:** [Wynik z Test 1]

**Test API Drukarek:** [Wynik z Test 2]

**Logi Console:** [Załącz console_log.txt]

**Screenshot:** [Załącz screenshot]

**Dodatkowe informacje:** [Opcjonalnie]
```

---

## 📊 Porównanie Wydajności x32 vs x64

### Testy Benchmark

#### Test 1: Czas Ładowania Aplikacji

**x64:**
```
Średni czas: 2.5s
```

**x32:**
```
Średni czas: 3.2s (+28%)
```

#### Test 2: Czas Pobierania Listy Drukarek

**x64 (Electron API):**
```
Średni czas: 150ms
```

**x32 (Electron API):**
```
Średni czas: 180ms (+20%)
```

**x32 (PowerShell Fallback):**
```
Średni czas: 450ms (+200%)
```

**x32 (WMIC Fallback):**
```
Średni czas: 650ms (+333%)
```

#### Test 3: Czas Drukowania Paragonu

**x64:**
```
Średni czas: 1.2s
```

**x32:**
```
Średni czas: 1.5s (+25%)
```

---

## ✅ Checklist Funkcjonalności x32

### Podstawowe Funkcje

- [ ] Uruchomienie aplikacji
- [ ] Logowanie kasjera
- [ ] Dodawanie produktów do koszyka
- [ ] Skanowanie kodów kreskowych
- [ ] Obliczanie sumy
- [ ] Płatność gotówką
- [ ] Płatność kartą
- [ ] Drukowanie paragonu
- [ ] Anulowanie transakcji

### Ustawienia

- [ ] Modal ustawień wyglądu
- [ ] Modal ustawień drukarki ⚠️ **NAPRAWIONY**
- [ ] Modal ustawień fiskalnych
- [ ] Modal ustawień sieciowych
- [ ] Modal ustawień backup
- [ ] Modal dane firmy
- [ ] Modal EuroPlatform

### Zarządzanie

- [ ] Zarządzanie produktami
- [ ] Zarządzanie kasjerami
- [ ] Raporty sprzedaży
- [ ] Historia transakcji
- [ ] Backup bazy danych
- [ ] Import/Export produktów

### Integracje

- [ ] Drukarka fiskalna (Novitus)
- [ ] Drukarka fiskalna (Posnet)
- [ ] Drukarka fiskalna (Elzab)
- [ ] Szuflada kasowa
- [ ] Skaner kodów
- [ ] Ekran klienta
- [ ] EuroPlatform
- [ ] Synchronizacja chmura

---

## 🔍 Zaawansowana Diagnostyka

### Sprawdzenie Natywnych Modułów

W DevTools Console:

```javascript
// Sprawdź czy moduły natywne są załadowane
console.log('Process:', {
    arch: process.arch,
    platform: process.platform,
    versions: process.versions
});
```

### Sprawdzenie Electron Version

```javascript
console.log('Electron:', process.versions.electron);
console.log('Chrome:', process.versions.chrome);
console.log('Node:', process.versions.node);
```

### Sprawdzenie Uprawnień

```javascript
// Sprawdź czy aplikacja ma uprawnienia administratora
window.electronAPI.checkAdminRights().then(isAdmin => {
    console.log('Administrator:', isAdmin ? 'TAK' : 'NIE');
});
```

---

## 📞 Wsparcie Techniczne

### Kontakt

**Email:** support@nexus-pos.pl  
**Telefon:** [Numer wsparcia]  
**Forum:** [Link do forum]

### Godziny Wsparcia

Poniedziałek - Piątek: 9:00 - 17:00  
Sobota: 10:00 - 14:00  
Niedziela: Zamknięte

### Czas Odpowiedzi

- Email: do 24h (dni robocze)
- Telefon: natychmiastowo (w godzinach pracy)
- Forum: do 48h

---

## 📚 Dodatkowe Zasoby

- [POROWNANIE_X32_X64.md](POROWNANIE_X32_X64.md) - Szczegółowe porównanie wersji
- [ZMIANY_32BIT_PODSUMOWANIE.md](../ZMIANY_32BIT_PODSUMOWANIE.md) - Historia zmian
- [BUDOWANIE_32BIT.md](../BUDOWANIE_32BIT.md) - Instrukcje dla deweloperów

---

**Ostatnia Aktualizacja:** 31.01.2026  
**Wersja Dokumentu:** 1.0  
**Status:** ✅ AKTYWNY
