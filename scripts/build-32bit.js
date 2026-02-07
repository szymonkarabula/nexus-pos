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

    console.log(`[Build32Bit] ${binPath} ${args.join(' ')}`);
    execFileSync(binPath, args, { stdio: 'inherit', shell: process.platform === 'win32' });
}

// Sprawdź i pobierz pliki RustDesk przed buildem
function ensureRustDeskFiles() {
    const rustdeskDir = path.join(__dirname, '..', 'rustdesk');
    const rustdeskExe = path.join(rustdeskDir, 'rustdesk.exe');

    if (fs.existsSync(rustdeskExe)) {
        console.log('[Build32Bit] ✓ Plik RustDesk już istnieje');
        return true;
    }

    console.log('[Build32Bit] ⚠ Plik RustDesk nie znaleziono.');
    console.log('[Build32Bit] Uruchom: npm run download-rustdesk aby pobrać plik RustDesk');
    return false;
}

let packageJsonBackup = null;

try {
    console.log('[Build32Bit] ========================================');
    console.log('[Build32Bit] BUDOWANIE WERSJI 32-BITOWEJ NEXUS POS');
    console.log('[Build32Bit] ========================================');

    // Sprawdź czy to build demo
    const demoModePath = path.join(__dirname, '..', 'app', 'config', 'app_config_v2.dat');
    let isDemoBuild = false;

    if (process.env.DEMO_BUILD_FLAG === 'DEMO_BUILD_2025_SECURE') {
        isDemoBuild = true;
        console.log('[Build32Bit] ✓ Wykryto build demo');
    }

    // Funkcje deszyfrowania (kopiowane z run-build.js)
    const crypto = require('crypto');
    function generateEncryptionKey() {
        const keyParts = [
            'NEXUS_DEMO_2025_SECURE_KEY',
            process.platform || 'unknown',
            process.arch || 'unknown',
            'DEMO_BUILD_2025_SECURE',
            'a1b2c3d4e5f6789012345678901234567890abcdef1234567890abcdef123456',
            'SECURE_ENCRYPTION_LAYER_V2'
        ];
        const combined = keyParts.join('|');
        return crypto.createHash('sha256').update(combined, 'utf8').digest('hex');
    }

    function decryptDemoConfig(encryptedData) {
        try {
            const parts = encryptedData.split('::');
            if (parts.length !== 2) {
                return null;
            }
            const [encrypted, hash] = parts;
            const key = generateEncryptionKey();
            const expectedHash = crypto.createHash('sha256').update(encrypted + key, 'utf8').digest('hex').substring(0, 32);
            if (hash !== expectedHash) {
                return null;
            }

            let decrypted = Buffer.from(encrypted, 'base64').toString('utf8');
            const keyBytes = Buffer.from(key, 'hex');
            let afterXor = '';
            for (let i = 0; i < decrypted.length; i++) {
                const keyByte = keyBytes[i % keyBytes.length];
                const charCode = decrypted.charCodeAt(i);
                afterXor += String.fromCharCode(charCode ^ keyByte);
            }

            let afterBase64 = Buffer.from(afterXor, 'base64').toString('utf8');
            let afterPermute = '';
            for (let i = 0; i < afterBase64.length; i += 2) {
                if (i + 1 < afterBase64.length) {
                    afterPermute += afterBase64[i + 1] + afterBase64[i];
                } else {
                    afterPermute += afterBase64[i];
                }
            }

            const xorKeys = [0x5A, 0x3F, 0x8C, 0x2D, 0x7E, 0x1A, 0x9B, 0x4C];
            let final = '';
            for (let i = 0; i < afterPermute.length; i++) {
                const xorKey = xorKeys[i % xorKeys.length];
                const charCode = afterPermute.charCodeAt(i);
                final += String.fromCharCode(charCode ^ xorKey);
            }

            return JSON.parse(final);
        } catch (error) {
            return null;
        }
    }

    // Sprawdź pliki demo
    if (!isDemoBuild) {
        if (fs.existsSync(demoModePath)) {
            try {
                const demoModeContent = fs.readFileSync(demoModePath, 'utf8');
                let demoModeJson = decryptDemoConfig(demoModeContent);
                if (!demoModeJson) {
                    demoModeJson = JSON.parse(demoModeContent);
                }
                if (demoModeJson && demoModeJson.isDemo === true) {
                    console.log('[Build32Bit] ⚠️ Znaleziono plik demo z poprzedniego buildu');
                }
            } catch (error) {
                console.warn('[Build32Bit] ⚠️ Nie można odczytać pliku konfiguracyjnego:', error.message);
            }
        }
    }

    // Usuń pliki demo w normalnym buildzie
    if (!isDemoBuild && fs.existsSync(demoModePath)) {
        try {
            fs.unlinkSync(demoModePath);
            console.log('[Build32Bit] ✓ Usunięto plik konfiguracyjny');
        } catch (error) {
            console.warn('[Build32Bit] ⚠️ Nie udało się usunąć pliku konfiguracyjnego:', error.message);
        }
    }

    // Sprawdź pliki RustDesk
    if (process.platform === 'win32') {
        ensureRustDeskFiles();
    }

    // === CZYSZCZENIE CACHE MODUŁÓW ===
    console.log('[Build32Bit] ========================================');
    console.log('[Build32Bit] Czyszczenie cache modułów natywnych...');
    console.log('[Build32Bit] ========================================');
    
    // Usuń cache node-gyp
    const nodeGypCachePath = path.join(require('os').homedir(), '.electron-gyp');
    if (fs.existsSync(nodeGypCachePath)) {
        try {
            fs.rmSync(nodeGypCachePath, { recursive: true, force: true });
            console.log('[Build32Bit] ✓ Usunięto cache node-gyp');
        } catch (err) {
            console.warn('[Build32Bit] ⚠️ Nie można usunąć cache:', err.message);
        }
    }

    // === CZYSZCZENIE STARYCH BUILDÓW MODUŁÓW NATYWNYCH ===
    console.log('[Build32Bit] ========================================');
    console.log('[Build32Bit] Czyszczenie starych buildów modułów...');
    console.log('[Build32Bit] ========================================');
    
    const nativeModulesToClean = [
        '@serialport/bindings-cpp',
        'better-sqlite3',
        'robotjs',
        'usb'
    ];
    
    for (const moduleName of nativeModulesToClean) {
        const buildPath = path.join(__dirname, '..', 'node_modules', moduleName, 'build');
        const prebuildsPath = path.join(__dirname, '..', 'node_modules', moduleName, 'prebuilds');
        
        if (fs.existsSync(buildPath)) {
            try {
                fs.rmSync(buildPath, { recursive: true, force: true });
                console.log(`[Build32Bit] ✓ Usunięto build: ${moduleName}/build`);
            } catch (err) {
                console.warn(`[Build32Bit] ⚠️ Nie można usunąć ${moduleName}/build:`, err.message);
            }
        }
        
        // Nie usuwaj prebuilds - mogą zawierać binaria dla ia32
    }
    
    // Specjalnie dla serialport - usuń też w podmodułach
    const serialportBindingsPath = path.join(__dirname, '..', 'node_modules', '@serialport', 'bindings-cpp', 'build');
    if (fs.existsSync(serialportBindingsPath)) {
        try {
            fs.rmSync(serialportBindingsPath, { recursive: true, force: true });
            console.log('[Build32Bit] ✓ Usunięto @serialport/bindings-cpp/build');
        } catch (err) {
            console.warn('[Build32Bit] ⚠️ Nie można usunąć @serialport/bindings-cpp/build:', err.message);
        }
    }

    // === REBUILD MODUŁÓW DLA X32 ===
    console.log('[Build32Bit] ========================================');
    console.log('[Build32Bit] Przebudowa modułów natywnych dla x32...');
    console.log('[Build32Bit] ========================================');
    
    try {
        // Użyj pełnej ścieżki do electron i ustaw zmienne środowiskowe
        process.env.npm_config_arch = 'ia32';
        process.env.npm_config_target_arch = 'ia32';
        
        runBin('electron-rebuild', [
            '-f',                                    // Force rebuild
            '-w', '@serialport/bindings-cpp',        // Rebuild serialport bindings
            '-w', 'better-sqlite3',                  // Rebuild SQLite
            '-w', 'robotjs',                         // Rebuild robotjs
            '-w', 'usb',                             // Rebuild USB
            '--arch=ia32',                           // Architektura 32-bit
            '--module-dir=.'                         // Katalog modułów
        ]);
        console.log('[Build32Bit] ✓ Moduły natywne przebudowane dla ia32');
    } catch (err) {
        console.error('[Build32Bit] ❌ Błąd przebudowy modułów:', err.message);
        console.error('[Build32Bit] ⚠️ Próbuję kontynuować - moduły mogą nie działać poprawnie!');
        // Nie wychodź - pozwól electron-builder spróbować przebudować
    }
    
    // === WERYFIKACJA MODUŁÓW ===
    console.log('[Build32Bit] ========================================');
    console.log('[Build32Bit] Weryfikacja modułów natywnych...');
    console.log('[Build32Bit] ========================================');
    
    const criticalModules = ['@serialport/bindings-cpp', 'better-sqlite3'];
    let modulesOk = true;
    
    for (const moduleName of criticalModules) {
        const buildPath = path.join(__dirname, '..', 'node_modules', moduleName, 'build', 'Release');
        const prebuildsPath = path.join(__dirname, '..', 'node_modules', moduleName, 'prebuilds', 'win32-ia32');
        
        const hasBuild = fs.existsSync(buildPath);
        const hasPrebuilds = fs.existsSync(prebuildsPath);
        
        if (hasBuild) {
            console.log(`[Build32Bit] ✓ ${moduleName}: build/Release istnieje`);
        } else if (hasPrebuilds) {
            console.log(`[Build32Bit] ✓ ${moduleName}: prebuilds/win32-ia32 istnieje`);
        } else {
            console.warn(`[Build32Bit] ⚠️ ${moduleName}: BRAK binarnych dla ia32!`);
            modulesOk = false;
        }
    }
    
    if (!modulesOk) {
        console.warn('[Build32Bit] ⚠️ Niektóre moduły natywne mogą nie działać na x32!');
        console.warn('[Build32Bit] ⚠️ Aplikacja będzie miała ograniczoną funkcjonalność portów COM.');
    }
    
    console.log('[Build32Bit] Moduły natywne zostaną dodatkowo przebudowane przez electron-builder');
    console.log('[Build32Bit] podczas pakowania aplikacji dla ia32');

    // === MODYFIKACJA package.json DLA 32-BIT ===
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
        // Jeśli się nie uda, build się nie powiedzie - co jest lepsze niż zbudowanie niedziałającego instalatora
        packageJson.build.npmRebuild = true;
        console.log('[Build32Bit] ✓ npmRebuild włączone - electron-builder przebuduje moduły podczas pakowania');
        
        // Ustaw architekturę na 32-bit (ia32)
        packageJson.build.win = {
            icon: 'nexus.ico',
            target: [
                {
                    target: 'nsis',
                    arch: ['ia32']
                }
            ],
            requestedExecutionLevel: 'requireAdministrator'
        };

        // Ustaw nazwę instalatora z oznaczeniem 32-bit
        if (!packageJson.build.nsis) {
            packageJson.build.nsis = {};
        }
        
        if (isDemoBuild) {
            packageJson.build.nsis.artifactName = 'NEXUS POS DEMO SETUP ${version}-32bit.${ext}';
        } else {
            packageJson.build.nsis.artifactName = 'NEXUS POS SETUP ${version}-32bit.${ext}';
        }

        // Zachowaj pozostałe ustawienia NSIS
        packageJson.build.nsis.oneClick = false;
        packageJson.build.nsis.allowToChangeInstallationDirectory = true;
        packageJson.build.nsis.createDesktopShortcut = true;
        packageJson.build.nsis.installerIcon = 'nexus.ico';
        packageJson.build.nsis.uninstallerIcon = 'nexus.ico';
        packageJson.build.nsis.runAfterFinish = true;
        packageJson.build.nsis.menuCategory = 'false';
        packageJson.build.nsis.allowElevation = true;
        packageJson.build.nsis.createStartMenuShortcut = true;
        packageJson.build.nsis.installerHeaderIcon = 'nexus.ico';
        packageJson.build.nsis.installerLanguages = ['Polish'];
        packageJson.build.nsis.multiLanguageInstaller = false;
        packageJson.build.nsis.displayLanguageSelector = false;

        // Wyklucz pliki demo w normalnym buildzie
        if (!isDemoBuild) {
            if (!packageJson.build.files) {
                packageJson.build.files = [];
            }
            packageJson.build.files = packageJson.build.files.filter(
                file => file !== '!demo-mode.json' && file !== '!app/config/app_config_v2.dat'
            );
            if (!packageJson.build.files.includes('!demo-mode.json')) {
                packageJson.build.files.push('!demo-mode.json');
            }
            if (!packageJson.build.files.includes('!app/config/app_config_v2.dat')) {
                packageJson.build.files.push('!app/config/app_config_v2.dat');
            }

            // Usuń app_config_v2.dat z extraResources
            if (packageJson.build.extraResources && Array.isArray(packageJson.build.extraResources)) {
                packageJson.build.extraResources = packageJson.build.extraResources.filter(
                    resource => {
                        if (typeof resource === 'string') {
                            return resource !== 'app/config/app_config_v2.dat';
                        } else if (resource && typeof resource === 'object') {
                            return resource.from !== 'app/config/app_config_v2.dat';
                        }
                        return true;
                    }
                );
            }
        }

        fs.writeFileSync(packageJsonPath, JSON.stringify(packageJson, null, 2), 'utf8');
        console.log('[Build32Bit] ✓ Skonfigurowano package.json dla wersji 32-bit');
        console.log('[Build32Bit] ✓ Nazwa instalatora: NEXUS POS SETUP [wersja]-32bit.exe');

    } catch (packageError) {
        console.error('[Build32Bit] ❌ Błąd modyfikacji package.json:', packageError.message);
        throw packageError;
    }

    // === Sprawdź czy istnieje postinstall.exe ===
    const postinstallPath = path.join(__dirname, '..', 'build', 'postinstall.exe');
    if (!fs.existsSync(postinstallPath)) {
        console.log('[Build32Bit] Budowanie postinstall.exe...');
        console.log('[Build32Bit] UWAGA: Używamy wersji 64-bit (działa na obu architekturach)');
        try {
            runBin('pkg', ['postinstall.js', '--targets', 'node18-win-x64', '-o', 'build/postinstall.exe']);
        } catch (error) {
            console.warn('[Build32Bit] ⚠️ Nie udało się zbudować postinstall.exe:', error.message);
            console.warn('[Build32Bit] ⚠️ Budowanie kontynuowane bez postinstall.exe');
        }
    } else {
        console.log('[Build32Bit] ✓ Plik postinstall.exe już istnieje (używam istniejący)');
    }

    // === Budowanie aplikacji ===
    console.log('[Build32Bit] Budowanie aplikacji Electron dla 32-bit...');
    runBin('electron-builder', ['--ia32']);

    // === PRZYWRÓĆ ORYGINALNY package.json ===
    if (packageJsonBackup !== null) {
        try {
            fs.writeFileSync(packageJsonPath, packageJsonBackup, 'utf8');
            console.log('[Build32Bit] ✓ Przywrócono oryginalny package.json');
        } catch (restoreError) {
            console.warn('[Build32Bit] ⚠️ Nie udało się przywrócić package.json:', restoreError.message);
        }
    }

    console.log('[Build32Bit] ========================================');
    console.log('[Build32Bit] ✅ BUDOWANIE 32-BIT ZAKOŃCZONE SUKCESEM');
    console.log('[Build32Bit] ========================================');
    console.log('[Build32Bit] Instalator znajduje się w folderze: release/');

} catch (error) {
    console.error('[Build32Bit] ❌ Błąd podczas procesu build:', error.message);

    // Przywróć oryginalny package.json w razie błędu
    const packageJsonPath = path.join(__dirname, '..', 'package.json');
    if (packageJsonBackup !== null) {
        try {
            fs.writeFileSync(packageJsonPath, packageJsonBackup, 'utf8');
            console.log('[Build32Bit] ✓ Przywrócono oryginalny package.json po błędzie');
        } catch (restoreError) {
            console.warn('[Build32Bit] ⚠️ Nie udało się przywrócić package.json:', restoreError.message);
        }
    }

    process.exit(1);
}
