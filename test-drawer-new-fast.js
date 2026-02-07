/**
 * Skrypt testowy dla nowej ultra-szybkiej implementacji otwierania szuflady
 * Sprawdza działanie modułu backend/open_drawer_fast.js
 */

const path = require('path');

// Mock app.getPath dla electron (potrzebne przez moduł)
if (!global.app) {
    global.app = {
        getPath: (type) => {
            if (type === 'userData') {
                return path.join(process.cwd(), 'temp_test_data');
            }
            return process.cwd();
        }
    };
}

async function testDrawerFast() {
    console.log('='.repeat(80));
    console.log('TEST NOWEJ ULTRA-SZYBKIEJ IMPLEMENTACJI OTWIERANIA SZUFLADY');
    console.log('='.repeat(80));
    console.log('');

    // Sprawdź czy podano nazwę drukarki jako argument
    let printerName = process.argv[2];
    
    if (!printerName) {
        console.log('❌ BŁĄD: Nie podano nazwy drukarki!');
        console.log('');
        console.log('Użycie:');
        console.log('  node test-drawer-new-fast.js "Nazwa Drukarki"');
        console.log('');
        console.log('Przykład:');
        console.log('  node test-drawer-new-fast.js "XP-80C"');
        console.log('  node test-drawer-new-fast.js "POS-80"');
        console.log('');
        process.exit(1);
    }

    console.log(`📍 Nazwa drukarki: ${printerName}`);
    console.log(`⚙️  Architektura: ${process.arch === 'ia32' ? 'x32' : 'x64'}`);
    console.log('');

    try {
        // Załaduj nowy moduł
        const drawerFastModule = require('./backend/open_drawer_fast.js');
        
        console.log('🚀 Uruchamiam test otwierania szuflady...');
        console.log('');
        
        const startTime = Date.now();
        const result = await drawerFastModule.openDrawerFast(printerName);
        const totalDuration = Date.now() - startTime;
        
        console.log('');
        console.log('='.repeat(80));
        console.log('WYNIK TESTU');
        console.log('='.repeat(80));
        
        if (result.success) {
            console.log('✅ STATUS: SUKCES');
        } else {
            console.log('❌ STATUS: BŁĄD');
        }
        
        console.log('');
        console.log('📊 SZCZEGÓŁY:');
        console.log(`   Metoda użyta: ${result.method || 'nieznana'}`);
        console.log(`   Czas trwania (wewnętrzny): ${result.duration || 'N/A'}ms`);
        console.log(`   Czas trwania (całkowity): ${totalDuration}ms`);
        
        if (!result.success) {
            console.log(`   Błąd: ${result.error || 'Nieznany błąd'}`);
        }
        
        console.log('');
        console.log('='.repeat(80));
        
        // Analiza wydajności
        console.log('');
        console.log('📈 ANALIZA WYDAJNOŚCI:');
        const duration = result.duration || totalDuration;
        
        if (duration < 200) {
            console.log('   ⚡ DOSKONAŁE! (<200ms) - Ultra-szybka metoda działa poprawnie!');
        } else if (duration < 500) {
            console.log('   ✅ DOBRE! (200-500ms) - Szybka metoda działa poprawnie');
        } else if (duration < 1000) {
            console.log('   ⚠️  ŚREDNIE (500-1000ms) - Możliwe że użyto fallback');
        } else if (duration < 2000) {
            console.log('   ⚠️  WOLNE (1-2s) - Prawdopodobnie użyto C++ fallback');
        } else {
            console.log('   ❌ BARDZO WOLNE (>2s) - Coś poszło nie tak!');
        }
        
        console.log('');
        
        if (result.method && result.method.includes('DirectCopy')) {
            console.log('✅ Używana jest NOWA ultra-szybka metoda DirectCopy!');
        } else if (result.method && result.method.includes('C++')) {
            console.log('ℹ️  Używany jest fallback C++ - to normalne jeśli DirectCopy nie działa');
        } else {
            console.log('⚠️  Metoda nieznana - sprawdź logi powyżej');
        }
        
        console.log('');
        console.log('='.repeat(80));
        
        // Exit code
        process.exit(result.success ? 0 : 1);
        
    } catch (error) {
        console.error('');
        console.error('='.repeat(80));
        console.error('❌ BŁĄD KRYTYCZNY');
        console.error('='.repeat(80));
        console.error('');
        console.error('Szczegóły błędu:');
        console.error(error);
        console.error('');
        console.error('Stack trace:');
        console.error(error.stack);
        console.error('');
        console.error('='.repeat(80));
        process.exit(1);
    }
}

// Uruchom test
testDrawerFast().catch(error => {
    console.error('Nieobsłużony błąd:', error);
    process.exit(1);
});
