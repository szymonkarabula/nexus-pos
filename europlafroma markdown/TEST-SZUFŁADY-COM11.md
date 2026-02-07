# Instrukcja testowania otwierania szuflady przez COM11

## Problem
Port COM11 jest zajęty przez aplikację Nexus POS, więc nie można go otworzyć z zewnętrznego skryptu.

## Rozwiązanie 1: Test przez aplikację Nexus POS

1. **Otwórz aplikację Nexus POS**

2. **Przejdź do ustawień:**
   - Kliknij ikonę ustawień (⚙️)
   - Wybierz "Urządzenia Dodatkowe"

3. **Skonfiguruj szufladę kasową:**
   - W sekcji "Szuflada Kasowa" wybierz opcję: **"Przez dodatkowe urządzenie USB trigger for cash drawer"**
   - Wybierz port **COM11** z listy
   - Kliknij przycisk **"Połącz"** (zresetuje port i połączy się)
   - Sprawdź czy status pokazuje "✓ Połączono z COM11"

4. **Przetestuj otwieranie:**
   - Kliknij przycisk **"Sprawdź"** - to wymusi otwarcie szuflady
   - Szuflada powinna się otworzyć

## Rozwiązanie 2: Test przez skrypt (wymaga zamknięcia aplikacji)

Jeśli chcesz przetestować przez skrypt zewnętrzny:

1. **Zamknij aplikację Nexus POS całkowicie**
   - Sprawdź w Menedżerze zadań czy nie ma procesów `node.exe` lub `Nexus POS`

2. **Uruchom skrypt testowy:**
   ```bash
   node test-drawer-com11.js
   ```

3. **Lub użyj skryptu ze skanowaniem portów:**
   ```bash
   node test-drawer-scan.js COM11
   ```

## Rozwiązanie 3: Test przez funkcję IPC aplikacji (jeśli aplikacja jest uruchomiona)

Możesz użyć funkcji IPC aplikacji do otwarcia szuflady bez zamykania aplikacji.
Uruchom w konsoli przeglądarki (DevTools) aplikacji:

```javascript
// Sprawdź status połączenia
const status = await window.electronAPI.getCashDrawerTriggerStatus();
console.log('Status:', status);

// Jeśli połączone, otwórz szufladę
if (status.isConnected) {
    const result = await window.electronAPI.cashDrawerTriggerCheck();
    console.log('Wynik:', result);
} else {
    console.log('USB trigger nie jest połączony. Najpierw połącz się w ustawieniach.');
}
```

## Sprawdzanie czy port jest zajęty

Aby sprawdzić czy port COM11 jest zajęty:

1. Otwórz PowerShell jako administrator
2. Uruchom:
   ```powershell
   Get-NetTCPConnection | Where-Object {$_.LocalPort -eq 11}
   ```

Lub użyj Menedżera urządzeń Windows:
- Otwórz Menedżer urządzeń
- Rozwiń "Porty (COM i LPT)"
- Sprawdź status portu COM11

## Rozwiązywanie problemów

### Port jest zajęty
- Zamknij aplikację Nexus POS
- Sprawdź Menedżer zadań (procesy node.exe)
- Odłącz i podłącz urządzenie USB

### Port nie istnieje
- Sprawdź w Menedżerze urządzeń czy urządzenie jest podłączone
- Sprawdź czy port COM11 jest przypisany do urządzenia
- Spróbuj odłączyć i podłączyć urządzenie

### Błąd "Access denied"
- Uruchom skrypt jako administrator
- Sprawdź czy inna aplikacja nie używa portu
- Zamknij wszystkie aplikacje używające portów COM






