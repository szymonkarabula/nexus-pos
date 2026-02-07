const { execSync } = require('child_process');
const path = require('path');

console.log('[Start x32] ========================================');
console.log('[Start x32] SYMULACJA NEXUS POS (32-bit)');
console.log('[Start x32] ========================================');
console.log('[Start x32] ⚠️  UWAGA: To jest tryb symulacji!');
console.log('[Start x32] ⚠️  Electron 22 NIE WSPIERA ia32 lokalnie!');
console.log('[Start x32] ⚠️  Używam x64 Electron z fallbackami dla x32');
console.log('[Start x32] ========================================');
console.log('');
console.log('[Start x32] ℹ️  Aby przetestować PRAWDZIWĄ wersję x32:');
console.log('[Start x32] ℹ️  1. Uruchom: npm run build:32');
console.log('[Start x32] ℹ️  2. Zainstaluj: release/NEXUS POS SETUP [wersja]-32bit.exe');
console.log('[Start x32] ℹ️  3. Testuj na prawdziwej maszynie 32-bit');
console.log('');
console.log('[Start x32] ========================================');

// Uruchom aplikację używając x64 Electron (symulacja)
console.log('[Start x32] Uruchamianie Electron x64 (z fallbackami x32)...');
try {
    execSync('electron .', {
        stdio: 'inherit',
        cwd: path.join(__dirname, '..'),
        env: { 
            ...process.env, 
            NEXUS_SIMULATE_X32: 'true',  // Flaga dla aplikacji
            NODE_ENV: 'development'
        }
    });
} catch (error) {
    console.error('[Start x32] ❌ Błąd uruchomienia:', error.message);
    process.exit(1);
}
