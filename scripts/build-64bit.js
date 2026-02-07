const path = require('path');
const fs = require('fs');
const { execFileSync } = require('child_process');

function runBin(binName, args = []) {
    const binPath = path.resolve(
        __dirname,
        '..',
        'node_modules',
        '.bin',
        process.platform === 'win32' ? `${binName}.cmd` : binName
    );

    console.log(`[Build64Bit] ${binPath} ${args.join(' ')}`);
    execFileSync(binPath, args, { stdio: 'inherit', shell: process.platform === 'win32' });
}

// Sprawdź i pobierz pliki RustDesk przed buildem
function ensureRustDeskFiles() {
    const rustdeskDir = path.join(__dirname, '..', 'rustdesk');
    const rustdeskExe = path.join(rustdeskDir, 'rustdesk.exe');

    if (fs.existsSync(rustdeskExe)) {
        console.log('[Build64Bit] ✓ Plik RustDesk już istnieje');
        return true;
    }

    console.log('[Build64Bit] ⚠ Plik RustDesk nie znaleziono.');
    console.log('[Build64Bit] Uruchom: npm run download-rustdesk aby pobrać plik RustDesk');
    return false;
}

let packageJsonBackup = null;

try {
    console.log('[Build64Bit] ========================================');
    console.log('[Build64Bit] BUDOWANIE WERSJI 64-BITOWEJ NEXUS POS');
    console.log('[Build64Bit] ========================================');

    // Sprawdź czy to build demo
    const demoModePath = path.join(__dirname, '..', 'app', 'config', 'app_config_v2.dat');
    let isDemoBuild = false;

    if (process.env.DEMO_BUILD_FLAG === 'DEMO_BUILD_2025_SECURE') {
        isDemoBuild = true;
        console.log('[Build64Bit] ✓ Wykryto build demo');
    }

    // Usuń pliki demo w normalnym buildzie
    if (!isDemoBuild && fs.existsSync(demoModePath)) {
        try {
            fs.unlinkSync(demoModePath);
            console.log('[Build64Bit] ✓ Usunięto plik konfiguracyjny demo');
        } catch (error) {
            console.warn('[Build64Bit] ⚠️ Nie udało się usunąć pliku konfiguracyjnego:', error.message);
        }
    }

    // Sprawdź pliki RustDesk
    if (process.platform === 'win32') {
        ensureRustDeskFiles();
    }

    // === CZYSZCZENIE CACHE MODUŁÓW ===
    console.log('[Build64Bit] ========================================');
    console.log('[Build64Bit] Czyszczenie cache modułów natywnych...');
    console.log('[Build64Bit] ========================================');
    
    // Usuń cache node-gyp
    const nodeGypCachePath = path.join(require('os').homedir(), '.electron-gyp');
    if (fs.existsSync(nodeGypCachePath)) {
        try {
            fs.rmSync(nodeGypCachePath, { recursive: true, force: true });
            console.log('[Build64Bit] ✓ Usunięto cache node-gyp');
        } catch (err) {
            console.warn('[Build64Bit] ⚠️ Nie można usunąć cache:', err.message);
        }
    }

    // === REBUILD MODUŁÓW DLA X64 ===
    console.log('[Build64Bit] ========================================');
    console.log('[Build64Bit] Przebudowa modułów natywnych dla x64...');
    console.log('[Build64Bit] ========================================');
    
    try {
        runBin('electron-rebuild', ['-f', '-w', '@serialport/bindings-cpp,better-sqlite3,robotjs,usb', '--arch=x64']);
        console.log('[Build64Bit] ✓ Moduły natywne przebudowane dla x64');
    } catch (err) {
        console.error('[Build64Bit] ❌ Błąd przebudowy modułów:', err.message);
        process.exit(1);
    }
    
    console.log('[Build64Bit] Moduły natywne zostaną dodatkowo przebudowane przez electron-builder');
    console.log('[Build64Bit] podczas pakowania aplikacji dla x64');

    // === MODYFIKACJA package.json DLA 64-BIT ===
    const packageJsonPath = path.join(__dirname, '..', 'package.json');

    try {
        const packageJson = JSON.parse(fs.readFileSync(packageJsonPath, 'utf8'));
        packageJsonBackup = JSON.stringify(packageJson, null, 2);

        // Ustaw nazwę produktu
        if (isDemoBuild) {
            packageJson.build.productName = 'NEXUS POS DEMO';
        } else {
            packageJson.build.productName = 'NEXUS POS';
        }

        // WŁĄCZAM npmRebuild - electron-builder spróbuje przebudować podczas pakowania
        packageJson.build.npmRebuild = true;
        console.log('[Build64Bit] ✓ npmRebuild włączone - electron-builder przebuduje moduły podczas pakowania');
        
        // Ustaw architekturę na 64-bit (x64)
        packageJson.build.win = {
            icon: 'nexus.ico',
            target: [
                {
                    target: 'nsis',
                    arch: ['x64']
                }
            ],
            requestedExecutionLevel: 'requireAdministrator'
        };

        // Ustaw nazwę instalatora z oznaczeniem 64-bit
        if (!packageJson.build.nsis) {
            packageJson.build.nsis = {};
        }
        
        if (isDemoBuild) {
            packageJson.build.nsis.artifactName = 'NEXUS POS DEMO SETUP ${version}-64bit.${ext}';
        } else {
            packageJson.build.nsis.artifactName = 'NEXUS POS SETUP ${version}-64bit.${ext}';
        }
        
        console.log('[Build64Bit] ✓ Skonfigurowano package.json dla wersji 64-bit');
        console.log('[Build64Bit] ✓ Nazwa instalatora:', packageJson.build.nsis.artifactName.replace('${version}', packageJson.version).replace('${ext}', 'exe'));

        // Sprawdź czy postinstall.exe istnieje
        const postinstallExePath = path.join(__dirname, '..', 'build', 'postinstall.exe');
        if (!fs.existsSync(postinstallExePath)) {
            console.log('[Build64Bit] ⚠️ Brak postinstall.exe - buduję...');
            try {
                runBin('pkg', ['postinstall.js', '--targets', 'node18-win-x64', '-o', 'build/postinstall.exe']);
                console.log('[Build64Bit] ✓ Zbudowano postinstall.exe');
            } catch (err) {
                console.warn('[Build64Bit] ⚠️ Nie można zbudować postinstall.exe:', err.message);
                console.warn('[Build64Bit] Instalator będzie działać, ale bez postinstall.exe');
            }
        } else {
            console.log('[Build64Bit] ✓ Plik postinstall.exe już istnieje (używam istniejący)');
        }

        // Zapisz zmodyfikowany package.json
        fs.writeFileSync(packageJsonPath, JSON.stringify(packageJson, null, 2), 'utf8');

    } catch (err) {
        console.error('[Build64Bit] Błąd modyfikacji package.json:', err);
        throw err;
    }

    // === BUDOWANIE APLIKACJI ===
    console.log('[Build64Bit] Budowanie aplikacji Electron dla 64-bit...');
    runBin('electron-builder', ['--x64']);

    console.log('[Build64Bit] ✓ Przywrócono oryginalny package.json');
    console.log('[Build64Bit] ========================================');
    console.log('[Build64Bit] ✅ BUDOWANIE 64-BIT ZAKOŃCZONE SUKCESEM');
    console.log('[Build64Bit] ========================================');
    console.log('[Build64Bit] Instalator znajduje się w folderze: release/');

} catch (error) {
    console.error('[Build64Bit] ❌ BŁĄD PODCZAS BUDOWANIA:', error.message);
    process.exit(1);
} finally {
    // Przywróć oryginalny package.json nawet w przypadku błędu
    if (packageJsonBackup) {
        const packageJsonPath = path.join(__dirname, '..', 'package.json');
        try {
            fs.writeFileSync(packageJsonPath, packageJsonBackup, 'utf8');
        } catch (err) {
            console.error('[Build64Bit] ⚠️ Nie można przywrócić package.json:', err.message);
        }
    }
}
