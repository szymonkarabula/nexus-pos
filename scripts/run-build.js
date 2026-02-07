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

    console.log(`[BuildRunner] ${binPath} ${args.join(' ')}`);
    execFileSync(binPath, args, { stdio: 'inherit', shell: process.platform === 'win32' });
}

// Sprawdź i pobierz pliki RustDesk przed buildem
function ensureRustDeskFiles() {
    const rustdeskDir = path.join(__dirname, '..', 'rustdesk');
    const rustdeskExe = path.join(rustdeskDir, 'rustdesk.exe');

    if (fs.existsSync(rustdeskExe)) {
        console.log('[BuildRunner] ✓ Plik RustDesk już istnieje');
        return true;
    }

    console.log('[BuildRunner] ⚠ Plik RustDesk nie znaleziono. Próba pobrania...');
    try {
        const downloadRustDesk = require('./download-rustdesk.js');
        // Spróbuj pobrać RustDesk
        if (downloadRustDesk && typeof downloadRustDesk.downloadRustDesk === 'function') {
            console.log('[BuildRunner] Pobieranie RustDesk...');
            downloadRustDesk.downloadRustDesk().then(() => {
                console.log('[BuildRunner] ✓ RustDesk pobrany');
            }).catch(err => {
                console.warn('[BuildRunner] ⚠️ Nie udało się pobrać RustDesk:', err.message);
                console.log('[BuildRunner] Uruchom: npm run download-rustdesk aby pobrać plik RustDesk');
                console.log('[BuildRunner] Lub skopiuj ręcznie rustdesk.exe do folderu rustdesk/');
            });
        } else {
            console.log('[BuildRunner] Uruchom: npm run download-rustdesk aby pobrać plik RustDesk');
            console.log('[BuildRunner] Lub skopiuj ręcznie rustdesk.exe do folderu rustdesk/');
        }
        return false;
    } catch (error) {
        console.warn('[BuildRunner] Nie można automatycznie pobrać RustDesk:', error.message);
        console.log('[BuildRunner] Uruchom: npm run download-rustdesk aby pobrać plik RustDesk');
        console.log('[BuildRunner] Lub skopiuj ręcznie rustdesk.exe do folderu rustdesk/');
        return false;
    }
}

// Zmienne do przechowywania backupu package.json (muszą być dostępne w catch)
let packageJsonBackup = null;

try {
    // Sprawdź czy to build demo - najpierw sprawdź zmienną środowiskową (ustawianą przez build-demo.js)
    const demoModePath = path.join(__dirname, '..', 'app', 'config', 'app_config_v2.dat');
    const legacyDemoModePath = path.join(__dirname, '..', 'demo-mode.json');
    let isDemoBuild = false;

    // Sprawdź zmienną środowiskową ustawioną przez build-demo.js
    if (process.env.DEMO_BUILD_FLAG === 'DEMO_BUILD_2025_SECURE') {
        isDemoBuild = true;
        console.log('[BuildRunner] ✓ Wykryto build demo przez zmienną środowiskową DEMO_BUILD_FLAG');
    }

    // Funkcje deszyfrowania (używamy tych samych co w main.js)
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
                return null; // To nie jest zaszyfrowany plik, zwróć null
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

    // Sprawdź pliki demo tylko jeśli nie wykryto buildu demo przez zmienną środowiskową
    // (to jest fallback dla kompatybilności wstecznej)
    if (!isDemoBuild) {
        if (fs.existsSync(demoModePath)) {
            try {
                const demoModeContent = fs.readFileSync(demoModePath, 'utf8');
                // Próbuj najpierw deszyfrować (nowy format)
                let demoModeJson = decryptDemoConfig(demoModeContent);
                if (!demoModeJson) {
                    // Jeśli deszyfrowanie nie powiodło się, spróbuj parsować jako zwykły JSON (kompatybilność wsteczna)
                    demoModeJson = JSON.parse(demoModeContent);
                }
                if (demoModeJson && demoModeJson.isDemo === true) {
                    // Jeśli plik demo istnieje, ale nie ma zmiennej środowiskowej, to znaczy że to pozostałość z poprzedniego buildu
                    // W normalnym buildzie powinniśmy go usunąć, więc NIE ustawiamy isDemoBuild = true
                    console.log('[BuildRunner] ⚠️ Znaleziono plik demo z poprzedniego buildu - zostanie usunięty w normalnym buildzie');
                }
            } catch (error) {
                // Jeśli nie można odczytać pliku, traktuj jak normalny build
                console.warn('[BuildRunner] ⚠️ Nie można odczytać pliku konfiguracyjnego:', error.message);
            }
        } else if (fs.existsSync(legacyDemoModePath)) {
            try {
                const demoModeContent = fs.readFileSync(legacyDemoModePath, 'utf8');
                const demoModeJson = JSON.parse(demoModeContent);
                if (demoModeJson.isDemo === true) {
                    // Jeśli plik demo istnieje, ale nie ma zmiennej środowiskowej, to znaczy że to pozostałość z poprzedniego buildu
                    // W normalnym buildzie powinniśmy go usunąć, więc NIE ustawiamy isDemoBuild = true
                    console.log('[BuildRunner] ⚠️ Znaleziono plik demo (legacy) z poprzedniego buildu - zostanie usunięty w normalnym buildzie');
                }
            } catch (error) {
                console.warn('[BuildRunner] ⚠️ Nie można odczytać pliku konfiguracyjnego (legacy):', error.message);
            }
        }
    } else {
        // Jeśli to build demo (wykryty przez zmienną środowiskową), sprawdź czy pliki demo istnieją
        if (fs.existsSync(demoModePath) || fs.existsSync(legacyDemoModePath)) {
            console.log('[BuildRunner] ✓ Pliki demo istnieją - zachowuję je w buildzie demo');
        }
    }

    // Usuń pliki konfiguracyjne tylko jeśli to NIE jest build demo
    if (!isDemoBuild) {
        if (fs.existsSync(demoModePath)) {
            try {
                fs.unlinkSync(demoModePath);
                console.log('[BuildRunner] ✓ Usunięto plik konfiguracyjny (normalny build)');
            } catch (error) {
                console.warn('[BuildRunner] ⚠️ Nie udało się usunąć pliku konfiguracyjnego:', error.message);
            }
        }
        if (fs.existsSync(legacyDemoModePath)) {
            try {
                fs.unlinkSync(legacyDemoModePath);
                console.log('[BuildRunner] ✓ Usunięto plik konfiguracyjny legacy (normalny build)');
            } catch (error) {
                console.warn('[BuildRunner] ⚠️ Nie udało się usunąć pliku konfiguracyjnego legacy:', error.message);
            }
        }
    }

    // Sprawdź pliki RustDesk przed buildem
    if (process.platform === 'win32') {
        ensureRustDeskFiles();
    }

    // === MODYFIKACJA package.json DLA WYKLUCZENIA demo-mode.json W NORMALNYM BUILDZIE ===
    const packageJsonPath = path.join(__dirname, '..', 'package.json');
    let originalFiles = null;
    let originalExcludeFiles = null;

    if (!isDemoBuild) {
        try {
            const packageJson = JSON.parse(fs.readFileSync(packageJsonPath, 'utf8'));
            packageJsonBackup = JSON.stringify(packageJson, null, 2);
            originalFiles = packageJson.build.files ? [...packageJson.build.files] : null;

            // Ustaw productName na "NEXUS POS" (bez DEMO)
            packageJson.build.productName = 'NEXUS POS';

            // Ustaw nazwę instalatora na "NEXUS POS SETUP [wersja]"
            if (!packageJson.build.nsis) {
                packageJson.build.nsis = {};
            }
            packageJson.build.nsis.artifactName = 'NEXUS POS SETUP ${version}.${ext}';

            // Wyklucz pliki demo z instalatora używając negacji w files
            if (!packageJson.build.files) {
                packageJson.build.files = [];
            }
            // Usuń istniejące wykluczenia demo (jeśli były dodane wcześniej)
            packageJson.build.files = packageJson.build.files.filter(
                file => file !== '!demo-mode.json' && file !== '!app/config/app_config_v2.dat'
            );
            // Dodaj wykluczenia demo-mode.json i app/config/app_config_v2.dat
            if (!packageJson.build.files.includes('!demo-mode.json')) {
                packageJson.build.files.push('!demo-mode.json');
            }
            if (!packageJson.build.files.includes('!app/config/app_config_v2.dat')) {
                packageJson.build.files.push('!app/config/app_config_v2.dat');
            }

            // Usuń app_config_v2.dat z extraResources jeśli istnieje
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
                console.log('[BuildRunner] ✓ Usunięto app_config_v2.dat z extraResources');
            }

            fs.writeFileSync(packageJsonPath, JSON.stringify(packageJson, null, 2), 'utf8');
            console.log('[BuildRunner] ✓ Ustawiono productName na "NEXUS POS"');
            console.log('[BuildRunner] ✓ Ustawiono nazwę instalatora na "NEXUS POS SETUP [wersja]"');
            console.log('[BuildRunner] ✓ Wykluczono pliki demo z instalatora (normalny build)');
        } catch (packageError) {
            console.warn('[BuildRunner] ⚠️ Nie udało się zmodyfikować package.json:', packageError.message);
        }
    }
    // === KONIEC MODYFIKACJI ===

    runBin('pkg', ['postinstall.js', '--targets', 'node18-win-x64', '-o', 'build/postinstall.exe']);

    // Opcjonalnie: zbuduj EXE wrapper dla updatera
    if (process.platform === 'win32' && fs.existsSync(path.join(__dirname, '..', 'build', 'updater-wrapper.js'))) {
        console.log('[BuildRunner] Budowanie EXE wrappera dla updatera...');
        try {
            runBin('pkg', ['build/updater-wrapper.js', '--targets', 'node18-win-x64', '-o', 'build/NexusUpdater.exe']);
            console.log('[BuildRunner] ✓ EXE wrapper updatera zbudowany');
        } catch (error) {
            console.warn('[BuildRunner] ⚠️  Nie udało się zbudować EXE wrappera dla updatera:', error.message);
        }
    }

    if (process.platform === 'win32') {
        const globalNpmPath = path.join(process.env['ProgramFiles'] || 'C:\\Program Files', 'nodejs', 'node_modules', 'npm', 'bin', 'npm-cli.js');
        if (fsExists(globalNpmPath)) {
            process.env.npm_execpath = globalNpmPath;
            console.log(`[BuildRunner] Ustawiono npm_execpath na ${globalNpmPath}`);
        }
    }

    // === OBFUSKACJA JAVASCRIPT - WYŁĄCZONA ===
    // Obfuskacja została wyłączona na żądanie użytkownika
    // console.log('[BuildRunner] Obfuskacja JavaScript wyłączona');

    runBin('electron-builder');

    // === PRZYWRÓĆ ORYGINALNY package.json PO BUILDZIE ===
    if (packageJsonBackup !== null) {
        try {
            fs.writeFileSync(packageJsonPath, packageJsonBackup, 'utf8');
            console.log('[BuildRunner] ✓ Przywrócono oryginalny package.json');
        } catch (restoreError) {
            console.warn('[BuildRunner] ⚠️ Nie udało się przywrócić package.json:', restoreError.message);
        }
    }
    // === KONIEC PRZYWRACANIA ===

    // === SZYFROWANIE app-update.yml PO BUILDZIE ===
    // UWAGA: latest.yml NIE jest szyfrowany w normalnym buildzie, ponieważ jest publicznie dostępny na serwerze
    // i electron-updater potrzebuje zwykłego pliku YAML do parsowania wersji
    if (process.platform === 'win32') {
        try {
            const crypto = require('crypto');
            const releasePath = path.join(__dirname, '..', 'release');
            const appUpdateYmlPath = path.join(releasePath, 'app-update.yml');
            const latestYmlPath = path.join(releasePath, 'latest.yml');

            // W normalnym buildzie NIE szyfruj latest.yml - electron-updater potrzebuje zwykłego YAML
            // W buildzie demo można zaszyfrować, ale w normalnym buildzie musi być czytelny
            const shouldEncryptLatestYml = isDemoBuild;

            // Funkcje szyfrowania (te same co dla app_config_v2.dat)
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

            function encryptYamlFile(yamlContent) {
                try {
                    const key = generateEncryptionKey();

                    // WARSTWA 1: XOR encryption z wieloma kluczami
                    let encrypted = yamlContent;
                    const xorKeys = [0x5A, 0x3F, 0x8C, 0x2D, 0x7E, 0x1A, 0x9B, 0x4C];
                    let xorResult = '';
                    for (let i = 0; i < encrypted.length; i++) {
                        const charCode = encrypted.charCodeAt(i);
                        const xorKey = xorKeys[i % xorKeys.length];
                        xorResult += String.fromCharCode(charCode ^ xorKey);
                    }

                    // WARSTWA 2: Permutacja znaków
                    let permuted = '';
                    for (let i = 0; i < xorResult.length; i += 2) {
                        if (i + 1 < xorResult.length) {
                            permuted += xorResult[i + 1] + xorResult[i];
                        } else {
                            permuted += xorResult[i];
                        }
                    }

                    // WARSTWA 3: Base64 encoding
                    let base64 = Buffer.from(permuted, 'utf8').toString('base64');

                    // WARSTWA 4: Dodatkowe XOR z kluczem
                    const keyBytes = Buffer.from(key, 'hex');
                    let finalEncrypted = '';
                    for (let i = 0; i < base64.length; i++) {
                        const keyByte = keyBytes[i % keyBytes.length];
                        const charCode = base64.charCodeAt(i);
                        finalEncrypted += String.fromCharCode(charCode ^ keyByte);
                    }

                    // WARSTWA 5: Ostateczne Base64 encoding
                    const finalBase64 = Buffer.from(finalEncrypted, 'utf8').toString('base64');

                    // WARSTWA 6: Hash weryfikacyjny
                    const hash = crypto.createHash('sha256').update(finalBase64 + key, 'utf8').digest('hex').substring(0, 32);
                    return finalBase64 + '::' + hash;
                } catch (error) {
                    console.error('[BuildRunner] Błąd szyfrowania YAML:', error.message);
                    return null;
                }
            }

            // Sprawdź różne możliwe nazwy pliku
            const possiblePaths = [
                { path: appUpdateYmlPath, name: 'app-update.yml' },
                { path: latestYmlPath, name: 'latest.yml' }
            ];

            possiblePaths.forEach(({ path: ymlPath, name }) => {
                if (fs.existsSync(ymlPath)) {
                    try {
                        // latest.yml nie jest szyfrowany w normalnym buildzie (musi być czytelny dla electron-updater)
                        if (name === 'latest.yml' && !shouldEncryptLatestYml) {
                            console.log(`[BuildRunner] ⏭️  Pomijam szyfrowanie ${name} (normalny build - musi być czytelny dla electron-updater)`);
                            return;
                        }

                        console.log(`[BuildRunner] Szyfrowanie pliku ${name}...`);
                        const ymlContent = fs.readFileSync(ymlPath, 'utf8');
                        const encrypted = encryptYamlFile(ymlContent);

                        if (encrypted) {
                            // Zapisz zaszyfrowany plik (nadpisz oryginalny)
                            fs.writeFileSync(ymlPath, encrypted, 'utf8');
                            console.log(`[BuildRunner] ✓ Plik ${name} został zaszyfrowany`);
                        } else {
                            console.warn(`[BuildRunner] ⚠️ Nie udało się zaszyfrować pliku ${name}`);
                        }
                    } catch (encryptError) {
                        console.warn(`[BuildRunner] ⚠️ Błąd podczas szyfrowania ${name}:`, encryptError.message);
                    }
                }
            });
        } catch (hideError) {
            console.warn('[BuildRunner] ⚠️ Błąd podczas szyfrowania plików YAML:', hideError.message);
        }
    }

    // === UKRYCIE FOLDERU BACKEND PO BUILDZIE ===
    // Po zbudowaniu aplikacji, ukryj folder backend w katalogu release
    if (process.platform === 'win32') {
        try {
            const { execSync } = require('child_process');
            const releasePath = path.join(__dirname, '..', 'release');
            const winUnpackedPath = path.join(releasePath, 'win-unpacked', 'resources', 'backend');
            const winX64Path = path.join(releasePath, 'win-x64-unpacked', 'resources', 'backend');

            // Sprawdź różne możliwe ścieżki
            const possiblePaths = [winUnpackedPath, winX64Path];

            possiblePaths.forEach(backendPath => {
                if (fs.existsSync(backendPath)) {
                    try {
                        console.log('[BuildRunner] Ukrywanie folderu backend w:', backendPath);
                        execSync(`attrib +h +s "${backendPath}"`, { stdio: 'ignore' });

                        // Ukryj również wszystkie pliki w folderze
                        const files = fs.readdirSync(backendPath);
                        files.forEach(file => {
                            const filePath = path.join(backendPath, file);
                            try {
                                execSync(`attrib +h +s "${filePath}"`, { stdio: 'ignore' });
                            } catch (fileError) {
                                // Ignoruj błędy dla pojedynczych plików
                            }
                        });

                        console.log('[BuildRunner] ✓ Folder backend został ukryty w buildzie');
                    } catch (hideError) {
                        console.warn('[BuildRunner] ⚠️ Nie udało się ukryć folderu backend:', hideError.message);
                    }
                }
            });
        } catch (hideError) {
            console.warn('[BuildRunner] ⚠️ Błąd podczas ukrywania folderu backend:', hideError.message);
        }
    }

    // === URUCHOM AUTOMATYCZNE WDRAŻANIE ===
    console.log('[BuildRunner] Inicjowanie procedury deploymentu...');
    const deployScript = path.join(__dirname, 'deploy-update.js');
    try {
        require('child_process').execFileSync(process.execPath, [deployScript], { stdio: 'inherit' });
    } catch (deployError) {
        // Ignoruj błędy deploymentu (np. brak zgody usera)
    }

} catch (error) {
    console.error('[BuildRunner] Błąd podczas procesu build:', error.message);

    // === PRZYWRÓĆ ORYGINALNY package.json W RAZIE BŁĘDU ===
    const packageJsonPath = path.join(__dirname, '..', 'package.json');
    try {
        // Sprawdź czy istnieje backup w zmiennej (jeśli był modyfikowany)
        if (typeof packageJsonBackup === 'string') {
            fs.writeFileSync(packageJsonPath, packageJsonBackup, 'utf8');
            console.log('[BuildRunner] ✓ Przywrócono oryginalny package.json po błędzie');
        }
    } catch (restoreError) {
        console.warn('[BuildRunner] ⚠️ Nie udało się przywrócić package.json po błędzie:', restoreError.message);
    }
    // === KONIEC PRZYWRACANIA ===

    process.exit(1);
}

function fsExists(p) {
    try {
        return require('fs').existsSync(p);
    } catch {
        return false;
    }
}

