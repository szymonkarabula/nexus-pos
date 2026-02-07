const { execSync } = require('child_process');
const path = require('path');
const fs = require('fs');

console.log('[Start x64] ========================================');
console.log('[Start x64] Uruchamianie NEXUS POS (64-bit)');
console.log('[Start x64] ========================================');

// Sprawdź czy moduły są dla x64 (tylko info, bez rebuildu)
const archFile = path.join(__dirname, '..', 'node_modules', '.arch-x64');
const ia32File = path.join(__dirname, '..', 'node_modules', '.arch-ia32');

if (fs.existsSync(archFile)) {
    console.log('[Start x64] ✅ Moduły natywne dla x64 (OK)');
} else if (fs.existsSync(ia32File)) {
    console.log('[Start x64] ⚠️  UWAGA: Moduły są dla x32!');
    console.log('[Start x64] ⚠️  Jeśli wystąpią błędy, uruchom: npm run rebuild:x64');
} else {
    console.log('[Start x64] ℹ️  Moduły niezweryfikowane');
    console.log('[Start x64] ℹ️  Jeśli wystąpią błędy, uruchom: npm run rebuild:x64');
}

// Uruchom aplikację
console.log('[Start x64] Uruchamianie Electron...');
try {
    execSync('electron .', {
        stdio: 'inherit',
        cwd: path.join(__dirname, '..')
    });
} catch (error) {
    console.error('[Start x64] ❌ Błąd uruchomienia:', error.message);
    process.exit(1);
}
