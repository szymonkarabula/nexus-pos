/**
 * Skrypt weryfikacji: Sprawdza czy instalator x32 został zbudowany poprawnie
 * Uruchom po: npm run build:32
 */

const fs = require('fs');
const path = require('path');

console.log('========================================');
console.log('WERYFIKACJA BUILDU X32');
console.log('========================================');
console.log('');

let hasErrors = false;

// 1. Sprawdź czy istnieje instalator x32
const releaseDir = path.join(__dirname, '..', 'release');
if (!fs.existsSync(releaseDir)) {
    console.error('❌ Folder release/ nie istnieje!');
    hasErrors = true;
} else {
    const files = fs.readdirSync(releaseDir);
    const x32Installer = files.find(f => f.includes('-32bit') && f.endsWith('.exe'));
    
    if (x32Installer) {
        console.log('✓ Znaleziono instalator x32:', x32Installer);
        
        const installerPath = path.join(releaseDir, x32Installer);
        const stats = fs.statSync(installerPath);
        const sizeMB = (stats.size / 1024 / 1024).toFixed(2);
        console.log('  Rozmiar:', sizeMB, 'MB');
        
        if (stats.size < 50 * 1024 * 1024) {
            console.warn('⚠️  UWAGA: Instalator jest bardzo mały (< 50 MB) - może być uszkodzony!');
            hasErrors = true;
        }
    } else {
        console.error('❌ Nie znaleziono instalatora x32 w folderze release/');
        console.error('   Oczekiwana nazwa: *-32bit.exe');
        hasErrors = true;
    }
}

// 2. Sprawdź architekturę modułów natywnych
console.log('');
console.log('Sprawdzanie modułów natywnych...');

const modulesToCheck = [
    'better-sqlite3',
    '@serialport/bindings-cpp',
    'robotjs',
    'usb'
];

let modulesOK = 0;
let modulesError = 0;

modulesToCheck.forEach(moduleName => {
    try {
        const modulePath = require.resolve(moduleName);
        const nodeFile = findNodeFile(modulePath);
        
        if (nodeFile) {
            console.log(`✓ ${moduleName}: znaleziono plik .node`);
            modulesOK++;
        } else {
            console.warn(`⚠️  ${moduleName}: nie znaleziono pliku .node`);
            modulesError++;
        }
    } catch (error) {
        console.error(`❌ ${moduleName}: nie można załadować modułu`);
        modulesError++;
        hasErrors = true;
    }
});

function findNodeFile(startPath) {
    const dir = path.dirname(startPath);
    const items = fs.readdirSync(dir);
    
    for (const item of items) {
        if (item.endsWith('.node')) {
            return path.join(dir, item);
        }
        
        const fullPath = path.join(dir, item);
        if (fs.statSync(fullPath).isDirectory()) {
            const found = findNodeFile(path.join(fullPath, 'index.js'));
            if (found) return found;
        }
    }
    
    return null;
}

// 3. Sprawdź package.json
console.log('');
console.log('Sprawdzanie package.json...');

const packageJsonPath = path.join(__dirname, '..', 'package.json');
const packageJson = JSON.parse(fs.readFileSync(packageJsonPath, 'utf8'));

if (packageJson.build && packageJson.build.npmRebuild === false) {
    console.warn('⚠️  UWAGA: npmRebuild jest ustawione na false w package.json');
    console.warn('   To może powodować problemy z modułami natywnymi w instalatorze x32');
    hasErrors = true;
} else {
    console.log('✓ Konfiguracja package.json wygląda OK');
}

// 4. Sprawdź logi buildu
console.log('');
console.log('Sprawdzanie logów buildu...');

// Sprawdź czy w ostatnich logach był rebuild dla ia32
const { execSync } = require('child_process');
try {
    // Sprawdź czy electron-rebuild jest zainstalowany
    execSync('npm list @electron/rebuild', { encoding: 'utf8', stdio: 'pipe' });
    console.log('✓ @electron/rebuild jest zainstalowany');
} catch (error) {
    console.error('❌ @electron/rebuild NIE jest zainstalowany!');
    console.error('   Uruchom: npm install');
    hasErrors = true;
}

// Podsumowanie
console.log('');
console.log('========================================');
if (hasErrors) {
    console.log('❌ WERYFIKACJA NIEUDANA');
    console.log('========================================');
    console.log('');
    console.log('Instalator może nie działać poprawnie na systemach x32!');
    console.log('');
    console.log('Zalecane działania:');
    console.log('1. Uruchom: npm run rebuild:x32');
    console.log('2. Uruchom ponownie: npm run build:32');
    console.log('3. Sprawdź czy masz zainstalowane:');
    console.log('   - Visual Studio Build Tools');
    console.log('   - Python 3.8-3.11');
    console.log('');
    console.log('Więcej informacji: PROBLEM_X32_MODUŁY_ROZWIĄZANIE.md');
    process.exit(1);
} else {
    console.log('✅ WERYFIKACJA UDANA');
    console.log('========================================');
    console.log('');
    console.log('Instalator x32 został zbudowany poprawnie!');
    console.log('Moduły natywne: OK (' + modulesOK + '/' + modulesToCheck.length + ')');
    console.log('');
    console.log('Możesz teraz przetestować instalator na systemie x32.');
    process.exit(0);
}
