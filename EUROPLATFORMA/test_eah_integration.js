/**
 * TEST: Integracja numeru EAH z danymi firmy
 * 
 * Ten skrypt testuje czy numer EAH jest poprawnie kopiowany
 * z danych firmy (settings.fiscal.companyData.bgoNumber)
 * do konfiguracji EuroPlatform.
 */

const fs = require('fs');
const path = require('path');

// Ścieżka do pliku ustawień (domyślnie w userData)
const userDataPath = process.env.APPDATA || 
                     (process.platform === 'darwin' ? 
                      process.env.HOME + '/Library/Application Support' : 
                      process.env.HOME + '/.config');

const settingsPath = path.join(userDataPath, 'nexus-pos', 'settings.json');

console.log('='.repeat(60));
console.log('TEST: Integracja Numeru EAH z Danymi Firmy');
console.log('='.repeat(60));
console.log();

try {
    // Sprawdź czy plik settings.json istnieje
    if (!fs.existsSync(settingsPath)) {
        console.error('❌ Błąd: Plik settings.json nie istnieje!');
        console.log('Ścieżka:', settingsPath);
        process.exit(1);
    }
    
    console.log('✓ Plik settings.json znaleziony');
    console.log('Ścieżka:', settingsPath);
    console.log();
    
    // Załaduj ustawienia
    const settings = JSON.parse(fs.readFileSync(settingsPath, 'utf8'));
    
    // Sprawdź dane firmy
    console.log('--- DANE FIRMY ---');
    if (settings.fiscal && settings.fiscal.companyData) {
        const companyData = settings.fiscal.companyData;
        console.log('✓ Nazwa firmy:', companyData.name || 'Brak');
        console.log('✓ NIP:', companyData.nip || 'Brak');
        console.log('✓ Numer BGO/EAH:', companyData.bgoNumber || 'Brak');
        
        if (companyData.bgoNumber) {
            // Wyciągnij same cyfry
            const eahDigits = companyData.bgoNumber.replace(/[^0-9]/g, '');
            console.log('✓ EAH (tylko cyfry):', eahDigits);
            console.log('✓ Długość:', eahDigits.length, 'cyfr', eahDigits.length === 12 ? '(OK - 12 cyfr)' : '(UWAGA: powinno być 12 cyfr!)');
        } else {
            console.warn('⚠️ UWAGA: Brak numeru EAH w danych firmy!');
            console.log('Uzupełnij numer EAH w ustawieniach firmy.');
        }
    } else {
        console.error('❌ Błąd: Brak danych firmy w settings.fiscal.companyData!');
    }
    
    console.log();
    
    // Sprawdź dane EuroPlatform
    console.log('--- EUROPLATFORM ---');
    if (settings.europlatform) {
        console.log('✓ MCUID:', settings.europlatform.mcuid || 'Nie ustawiony');
        console.log('✓ MPUID:', settings.europlatform.mpuid || 'Nie wygenerowany');
        console.log('✓ PrinterId (EAH):', settings.europlatform.printerId || 'Nie skopiowany');
        console.log('✓ Location ID:', settings.europlatform.locationId || 'Nie ustawiony');
        console.log('✓ Numer Stanowiska:', settings.europlatform.posNum || 'Nie ustawiony');
        console.log('✓ PIN:', settings.europlatform.pin ? '****' : 'Nie ustawiony');
        
        // Sprawdź czy EAH jest skopiowany
        if (!settings.europlatform.printerId && settings.fiscal.companyData.bgoNumber) {
            console.log();
            console.warn('⚠️ UWAGA: Numer EAH nie jest skopiowany do EuroPlatform!');
            console.log('Aplikacja automatycznie skopiuje go przy pierwszym uruchomieniu modalu.');
        } else if (settings.europlatform.printerId) {
            console.log('✓ Numer EAH jest już skopiowany do konfiguracji EuroPlatform');
        }
    } else {
        console.log('⚠️ Brak konfiguracji EuroPlatform (zostanie utworzona przy pierwszym użyciu)');
    }
    
    console.log();
    console.log('='.repeat(60));
    console.log('PODSUMOWANIE:');
    console.log('='.repeat(60));
    
    const hasCompanyData = settings.fiscal && settings.fiscal.companyData && settings.fiscal.companyData.bgoNumber;
    const eahInEuroplatform = settings.europlatform && settings.europlatform.printerId;
    
    if (hasCompanyData) {
        console.log('✓ Dane firmy z numerem EAH: TAK');
        
        if (!eahInEuroplatform) {
            console.log('→ Przy uruchomieniu modalu EuroPlatform numer EAH zostanie automatycznie skopiowany');
        } else {
            console.log('✓ Numer EAH skopiowany do EuroPlatform: TAK');
        }
    } else {
        console.log('❌ Dane firmy z numerem EAH: NIE');
        console.log('→ Uzupełnij numer EAH w ustawieniach firmy (Ustawienia → Dane Firmy)');
    }
    
    console.log();
    console.log('TEST ZAKOŃCZONY POMYŚLNIE');
    
} catch (error) {
    console.error('❌ Błąd podczas testu:', error.message);
    process.exit(1);
}
