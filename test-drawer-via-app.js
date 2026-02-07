/**
 * Skrypt do testowania otwierania szuflady przez aplikację Nexus POS
 * Wymaga uruchomionej aplikacji i otwartego połączenia z USB trigger
 * 
 * Użycie: node test-drawer-via-app.js
 * 
 * UWAGA: Ten skrypt wymaga, aby aplikacja Nexus POS była uruchomiona
 * i miała skonfigurowane połączenie z USB trigger na porcie COM11.
 */

console.log('='.repeat(60));
console.log('TEST OTWIERANIA SZUFŁADY PRZEZ APLIKACJĘ NEXUS POS');
console.log('='.repeat(60));
console.log('');
console.log('Ten skrypt wymaga:');
console.log('  1. Uruchomionej aplikacji Nexus POS');
console.log('  2. Skonfigurowanego połączenia z USB trigger (COM11)');
console.log('  3. Połączenia aktywnego w ustawieniach urządzeń');
console.log('');
console.log('Aby przetestować przez aplikację:');
console.log('  1. Otwórz aplikację Nexus POS');
console.log('  2. Przejdź do: Ustawienia → Urządzenia Dodatkowe');
console.log('  3. W sekcji "Szuflada Kasowa":');
console.log('     - Wybierz "Przez dodatkowe urządzenie USB trigger"');
console.log('     - Wybierz port COM11');
console.log('     - Kliknij "Połącz"');
console.log('     - Kliknij "Sprawdź" aby otworzyć szufladę');
console.log('');
console.log('LUB użyj konsoli DevTools w aplikacji:');
console.log('');
console.log('```javascript');
console.log('// Sprawdź status');
console.log('const status = await window.electronAPI.getCashDrawerTriggerStatus();');
console.log('console.log("Status:", status);');
console.log('');
console.log('// Otwórz szufladę');
console.log('if (status.isConnected) {');
console.log('    const result = await window.electronAPI.cashDrawerTriggerCheck();');
console.log('    console.log("Wynik:", result);');
console.log('}');
console.log('```');
console.log('');
console.log('='.repeat(60));
console.log('');
console.log('Alternatywnie, zamknij aplikację Nexus POS i użyj:');
console.log('  node test-drawer-com11.js');
console.log('');






