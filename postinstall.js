const { execSync, execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const os = require('os');
const crypto = require('crypto');

// Sprawdź czy jesteśmy w trybie packaged
const isPackaged = process.env.APP_RESOURCES_PATH || (process.resourcesPath && fs.existsSync(process.resourcesPath));

console.log('[PostInstall] Uruchamianie instalacji updatera...');
console.log('[PostInstall] isPackaged:', isPackaged);
console.log('[PostInstall] process.resourcesPath:', process.resourcesPath);
console.log('[PostInstall] __dirname:', __dirname);

// Zapisz wersję aplikacji do pliku version.txt w resources (dla updatera)
try {
    const resourcesPath = process.resourcesPath || path.join(__dirname, '..', 'resources');
    const appPackageJsonPath = path.join(resourcesPath, 'app', 'package.json');
    const versionFilePath = path.join(resourcesPath, 'version.txt');

    // Spróbuj odczytać wersję z package.json
    if (fs.existsSync(appPackageJsonPath)) {
        const packageJson = JSON.parse(fs.readFileSync(appPackageJsonPath, 'utf8'));
        if (packageJson.version) {
            // Zapisz wersję do pliku version.txt
            fs.writeFileSync(versionFilePath, `version=${packageJson.version}`, 'utf8');
            console.log('[PostInstall] ✓ Zapisano wersję do version.txt:', packageJson.version);
        }
    } else {
        // Spróbuj odczytać z głównego package.json (dev mode)
        const mainPackageJsonPath = path.join(__dirname, '..', 'package.json');
        if (fs.existsSync(mainPackageJsonPath)) {
            const packageJson = JSON.parse(fs.readFileSync(mainPackageJsonPath, 'utf8'));
            if (packageJson.version) {
                fs.writeFileSync(versionFilePath, `version=${packageJson.version}`, 'utf8');
                console.log('[PostInstall] ✓ Zapisano wersję do version.txt (dev mode):', packageJson.version);
            }
        }
    }
} catch (versionError) {
    console.warn('[PostInstall] ⚠️ Nie udało się zapisać wersji do version.txt:', versionError.message);
}

// Sprawdź czy jesteśmy w trybie demo - jeśli tak, nie instaluj updatera
try {
    const resourcesPath = process.resourcesPath || path.join(__dirname, '..', 'resources');
    // Sprawdź w ukrytej lokalizacji
    const demoModePath = path.join(resourcesPath, 'app', 'config', 'app_config_v2.dat');
    const legacyDemoModePath = path.join(resourcesPath, 'demo-mode.json');

    // Sprawdź obie lokalizacje (nowa i legacy)
    const isDemo = fs.existsSync(demoModePath) || fs.existsSync(legacyDemoModePath);
    if (isDemo) {
        console.log('[PostInstall] Tryb demo wykryty - pomijam instalację updatera');
        // Przejdź do instalacji RustDesk (która jest poza blokiem try-catch updatera)
    } else {
        // W trybie packaged, skrypt install-updater.js powinien być w resources
        // W trybie dev, jest w scripts/
        let installUpdaterScript;

        if (isPackaged && process.resourcesPath) {
            // W trybie packaged - szukaj w resources
            installUpdaterScript = path.join(process.resourcesPath, 'scripts', 'install-updater.js');
            if (!fs.existsSync(installUpdaterScript)) {
                // Spróbuj bezpośrednio w resources
                installUpdaterScript = path.join(process.resourcesPath, 'install-updater.js');
            }
        } else {
            // W trybie dev
            installUpdaterScript = path.join(__dirname, 'scripts', 'install-updater.js');
        }

        console.log('[PostInstall] Szukam skryptu w:', installUpdaterScript);

        if (false && fs.existsSync(installUpdaterScript)) {
            console.log('[PostInstall] ✓ Znaleziono skrypt instalacji updatera');
            // Uruchom bezpośrednio przez node (jeśli dostępny) lub przez execFile
            try {
                if (isPackaged) {
                    // W trybie packaged, node może nie być dostępny, więc uruchom bezpośrednio
                    execFileSync(installUpdaterScript, [], { stdio: 'inherit', shell: true });
                } else {
                    execSync(`node "${installUpdaterScript}"`, { stdio: 'inherit' });
                }
            } catch (error) {
                console.error('[PostInstall] Błąd podczas uruchamiania skryptu:', error.message);
                // Spróbuj alternatywnie - uruchom bezpośrednio logikę instalacji
                installUpdaterDirectly();
            }
        } else {
            console.warn('[PostInstall] ⚠️  Skrypt instalacji updatera nie znaleziony');
            console.warn('[PostInstall] Próbuję bezpośredniej instalacji...');
            installUpdaterDirectly();
        }
    }
} catch (error) {
    // Sprawdź czy to nie jest tryb demo - jeśli tak, to jest OK
    const resourcesPath = process.resourcesPath || path.join(__dirname, '..', 'resources');
    const demoModePath = path.join(resourcesPath, 'app', 'config', 'app_config_v2.dat');
    const legacyDemoModePath = path.join(resourcesPath, 'demo-mode.json');

    if (!fs.existsSync(demoModePath) && !fs.existsSync(legacyDemoModePath)) {
        console.error('[PostInstall] Błąd podczas instalacji updatera:', error.message);
        // Spróbuj bezpośredniej instalacji jako fallback (tylko jeśli nie jest demo)
        try {
            installUpdaterDirectly();
        } catch (e) {
            console.error('[PostInstall] Błąd bezpośredniej instalacji:', e.message);
        }
    } else {
        console.log('[PostInstall] Tryb demo - pomijam instalację updatera');
    }
}

function installUpdaterDirectly() {
    console.log('[PostInstall] Instalacja updatera na pulpicie została wyłączona przez użytkownika.');
}

// Instalacja RustDesk Server (opcjonalna, nie blokuje instalacji jeśli się nie powiedzie)
try {
    console.log('[PostInstall] Sprawdzam dostępność RustDesk...');
    let installRustDeskScript;

    if (isPackaged && process.resourcesPath) {
        installRustDeskScript = path.join(process.resourcesPath, 'scripts', 'install-rustdesk-service.js');
        if (!fs.existsSync(installRustDeskScript)) {
            installRustDeskScript = path.join(process.resourcesPath, 'install-rustdesk-service.js');
        }
    } else {
        installRustDeskScript = path.join(__dirname, 'scripts', 'install-rustdesk-service.js');
    }

    if (fs.existsSync(installRustDeskScript)) {
        console.log('[PostInstall] ✅ Znaleziono skrypt instalacji RustDesk');
        console.log('[PostInstall] Uruchamianie instalacji RustDesk Server...');
        try {
            if (isPackaged) {
                // W trybie packaged, uruchom przez node jeśli dostępny
                try {
                    execSync(`node "${installRustDeskScript}"`, { stdio: 'inherit', timeout: 60000 });
                } catch (nodeError) {
                    // Jeśli node nie jest dostępny, spróbuj bezpośrednio
                    console.log('[PostInstall] Node nie dostępny, próbuję bezpośrednio...');
                    execFileSync(installRustDeskScript, [], { stdio: 'inherit', shell: true, timeout: 60000 });
                }
            } else {
                execSync(`node "${installRustDeskScript}"`, { stdio: 'inherit', timeout: 60000 });
            }
            console.log('[PostInstall] ✅ Instalacja RustDesk zakończona pomyślnie');
        } catch (rustdeskError) {
            console.warn('[PostInstall] ⚠️ Instalacja RustDesk nie powiodła się (nie blokuje instalacji):', rustdeskError.message);
            if (rustdeskError.stdout) console.warn('[PostInstall] stdout:', rustdeskError.stdout);
            if (rustdeskError.stderr) console.warn('[PostInstall] stderr:', rustdeskError.stderr);
        }
    } else {
        console.log('[PostInstall] ⚠️ Skrypt instalacji RustDesk nie znaleziony w:', installRustDeskScript);
        console.log('[PostInstall] 💡 Usługa RustDesk zostanie zainstalowana przy pierwszym uruchomieniu aplikacji');
    }
} catch (rustdeskError) {
    console.warn('[PostInstall] ⚠️ Błąd podczas próby instalacji RustDesk (nie blokuje instalacji):', rustdeskError.message);
}

// === INSTALACJA RADSERV (EuroPlatform Integration) ===
// Instalacja RadServ dla integracji z EuroPlatform
function installRADSRV() {
    try {
        console.log('[PostInstall] ========================================');
        console.log('[PostInstall] INSTALACJA RADSERV (EuroPlatform)');
        console.log('[PostInstall] ========================================');
        console.log('[PostInstall] Sprawdzam dostępność RADSERV...');
        console.log('[PostInstall] isPackaged:', isPackaged);
        console.log('[PostInstall] process.resourcesPath:', process.resourcesPath);
        
        // Sprawdź czy usługa RADSRV już istnieje
        try {
            const serviceStatus = execSync('sc query RADSRV', { encoding: 'utf8', windowsHide: true });
            console.log('[PostInstall] Status usługi RADSRV:', serviceStatus.substring(0, 200));
            if (serviceStatus.includes('RUNNING') || serviceStatus.includes('STOPPED')) {
                console.log('[PostInstall] ✅ RADSRV jest już zainstalowany - pomijam instalację');
                
                // Jeśli usługa jest zatrzymana, spróbuj ją uruchomić
                if (serviceStatus.includes('STOPPED')) {
                    console.log('[PostInstall] Usługa RADSRV jest zatrzymana - próbuję uruchomić...');
                    try {
                        execSync('net start RADSRV', { stdio: 'ignore', windowsHide: true, timeout: 30000 });
                        console.log('[PostInstall] ✅ Usługa RADSRV została uruchomiona');
                    } catch (startError) {
                        console.warn('[PostInstall] ⚠️ Nie udało się uruchomić usługi RADSRV:', startError.message);
                    }
                }
                return;
            }
        } catch (checkError) {
            // Usługa nie istnieje, kontynuuj instalację
            console.log('[PostInstall] RADSRV nie jest zainstalowany (sc query zwrócił błąd)');
            console.log('[PostInstall] Przystępuję do instalacji...');
        }

        // Znajdź instalator RADSRV - sprawdź wszystkie możliwe lokalizacje
        const possiblePaths = [];
        
        if (process.resourcesPath) {
            possiblePaths.push(path.join(process.resourcesPath, 'RAD_SERV_3.5.1_INSTALLER.exe'));
            possiblePaths.push(path.join(process.resourcesPath, 'app', 'RAD_SERV_3.5.1_INSTALLER.exe'));
            possiblePaths.push(path.join(process.resourcesPath, 'app.asar.unpacked', 'RAD_SERV_3.5.1_INSTALLER.exe'));
        }
        possiblePaths.push(path.join(__dirname, 'RAD_SERV_3.5.1_INSTALLER.exe'));
        possiblePaths.push(path.join(__dirname, '..', 'RAD_SERV_3.5.1_INSTALLER.exe'));
        
        let radsrvInstaller = null;
        for (const p of possiblePaths) {
            console.log('[PostInstall] Sprawdzam ścieżkę:', p);
            if (fs.existsSync(p)) {
                radsrvInstaller = p;
                console.log('[PostInstall] ✅ Znaleziono instalator w:', p);
                break;
            }
        }

        if (!radsrvInstaller) {
            console.log('[PostInstall] ⚠️ Instalator RADSRV nie znaleziony w żadnej lokalizacji!');
            console.log('[PostInstall] Sprawdzone ścieżki:', possiblePaths);
            console.log('[PostInstall] 💡 RADSRV można zainstalować ręcznie z ustawień EuroPlatform');
            return;
        }

        console.log('[PostInstall] Uruchamianie instalacji RADSRV...');
        console.log('[PostInstall] Ścieżka instalatora:', radsrvInstaller);
        
        // Uruchom instalator - próbuj różne metody
        let installSuccess = false;
        
        // Metoda 1: Cicha instalacja z /S
        try {
            console.log('[PostInstall] Próba 1: Cicha instalacja (/S)...');
            execSync(`"${radsrvInstaller}" /S`, { 
                stdio: 'pipe',
                timeout: 180000, // 3 minuty timeout
                windowsHide: true
            });
            console.log('[PostInstall] Cicha instalacja zakończona');
            installSuccess = true;
        } catch (silentError) {
            console.warn('[PostInstall] Cicha instalacja nie powiodła się:', silentError.message);
            
            // Metoda 2: Cicha instalacja z /SILENT (dla różnych wersji NSIS)
            try {
                console.log('[PostInstall] Próba 2: Cicha instalacja (/SILENT)...');
                execSync(`"${radsrvInstaller}" /SILENT`, { 
                    stdio: 'pipe',
                    timeout: 180000,
                    windowsHide: true
                });
                console.log('[PostInstall] Cicha instalacja (/SILENT) zakończona');
                installSuccess = true;
            } catch (silent2Error) {
                console.warn('[PostInstall] Cicha instalacja (/SILENT) nie powiodła się:', silent2Error.message);
                
                // Metoda 3: Uruchom instalator normalnie (z GUI) - użytkownik musi kliknąć
                try {
                    console.log('[PostInstall] Próba 3: Uruchomienie instalatora z GUI...');
                    // Uruchom asynchronicznie - nie czekaj na zakończenie
                    const { spawn } = require('child_process');
                    const installer = spawn(radsrvInstaller, [], {
                        detached: true,
                        stdio: 'ignore',
                        windowsHide: false
                    });
                    installer.unref();
                    console.log('[PostInstall] Instalator uruchomiony - użytkownik musi dokończyć instalację');
                    installSuccess = true; // Uznajemy jako sukces bo instalator się uruchomił
                } catch (guiError) {
                    console.error('[PostInstall] Wszystkie metody instalacji zawiodły:', guiError.message);
                }
            }
        }
        
        if (installSuccess) {
            console.log('[PostInstall] ✅ Proces instalacji RADSRV zainicjowany');
            
            // Poczekaj chwilę i sprawdź czy usługa została zainstalowana
            setTimeout(() => {
                try {
                    const serviceStatus = execSync('sc query RADSRV', { encoding: 'utf8', windowsHide: true });
                    if (serviceStatus.includes('RUNNING') || serviceStatus.includes('STOPPED')) {
                        console.log('[PostInstall] ✅ Usługa RADSRV została poprawnie zainstalowana');
                        
                        // Spróbuj uruchomić usługę jeśli nie działa
                        if (serviceStatus.includes('STOPPED')) {
                            try {
                                execSync('net start RADSRV', { stdio: 'ignore', windowsHide: true });
                                console.log('[PostInstall] ✅ Usługa RADSRV została uruchomiona');
                            } catch (startError) {
                                console.warn('[PostInstall] ⚠️ Nie udało się uruchomić RADSRV (może wymagać restartu)');
                            }
                        }
                    }
                } catch (verifyError) {
                    console.log('[PostInstall] Usługa RADSRV jeszcze nie zarejestrowana (instalator może nadal działać)');
                }
            }, 5000); // Sprawdź po 5 sekundach
        } else {
            console.warn('[PostInstall] ⚠️ Instalacja RADSRV nie powiodła się');
            console.log('[PostInstall] 💡 RADSRV można zainstalować ręcznie z ustawień EuroPlatform');
        }
        
    } catch (error) {
        console.error('[PostInstall] ⚠️ Błąd podczas próby instalacji RADSRV:', error.message);
        console.error('[PostInstall] Stack:', error.stack);
    }
}

// Uruchom instalację RADSRV
installRADSRV();

// === KONFIGURACJA PLIKU HOSTS DLA RADSERV ===
// Dodaj wpis do pliku hosts dla rad.mparagon.pl
function configureHostsFile() {
    try {
        console.log('[PostInstall] Konfiguracja pliku hosts dla RADSRV...');
        
        const hostsPath = 'C:\\Windows\\System32\\drivers\\etc\\hosts';
        const hostsEntry = '127.0.0.1 rad.mparagon.pl';
        
        // Sprawdź czy plik hosts istnieje
        if (!fs.existsSync(hostsPath)) {
            console.warn('[PostInstall] ⚠️ Plik hosts nie znaleziony');
            return;
        }
        
        // Przeczytaj zawartość pliku hosts
        const hostsContent = fs.readFileSync(hostsPath, 'utf8');
        
        // Sprawdź czy wpis już istnieje
        if (hostsContent.includes('rad.mparagon.pl')) {
            console.log('[PostInstall] ✅ Wpis rad.mparagon.pl już istnieje w pliku hosts');
            return;
        }
        
        // Dodaj wpis do pliku hosts
        try {
            const newContent = hostsContent + (hostsContent.endsWith('\n') ? '' : '\n') + hostsEntry + '\n';
            fs.writeFileSync(hostsPath, newContent, 'utf8');
            console.log('[PostInstall] ✅ Dodano wpis rad.mparagon.pl do pliku hosts');
        } catch (writeError) {
            console.warn('[PostInstall] ⚠️ Nie udało się zapisać do pliku hosts (może wymagać uprawnień administratora)');
            console.log('[PostInstall] 💡 Możesz dodać wpis ręcznie: 127.0.0.1 rad.mparagon.pl');
        }
        
    } catch (error) {
        console.warn('[PostInstall] ⚠️ Błąd podczas konfiguracji pliku hosts:', error.message);
    }
}

// Konfiguruj plik hosts
configureHostsFile();

// === UKRYCIE FOLDERU BACKEND ===
// Funkcja ukrywająca folder backend przed zwykłymi użytkownikami
function hideBackendFolder() {
    try {
        const resourcesPath = process.resourcesPath || path.join(__dirname, '..', 'resources');
        const backendPath = path.join(resourcesPath, 'backend');

        if (!fs.existsSync(backendPath)) {
            console.log('[PostInstall] Folder backend nie istnieje - pomijam ukrywanie');
            return;
        }

        console.log('[PostInstall] Ukrywanie folderu backend...');

        if (process.platform === 'win32') {
            // Windows: użyj attrib command do ustawienia hidden + system
            try {
                // Ukryj folder i wszystkie pliki w nim
                // +h = hidden, +s = system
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

                console.log('[PostInstall] ✓ Folder backend został ukryty (hidden + system)');
            } catch (attribError) {
                console.warn('[PostInstall] ⚠️ Nie udało się ukryć folderu backend przez attrib:', attribError.message);
                // Spróbuj alternatywnie przez Node.js (mniej skuteczne, ale działa)
                try {
                    // Ustaw atrybuty przez fs.chmodSync (działa tylko na niektórych systemach)
                    // W Windows lepiej użyć attrib, ale spróbujmy też tego
                    console.log('[PostInstall] Próba alternatywnego ukrycia...');
                } catch (altError) {
                    console.warn('[PostInstall] ⚠️ Alternatywne ukrycie również nie powiodło się');
                }
            }
        } else {
            // Linux/Mac: użyj chmod (mniej skuteczne, ale lepsze niż nic)
            console.log('[PostInstall] Platforma nie-Windows - pomijam ukrywanie (tylko Windows)');
        }
    } catch (error) {
        console.warn('[PostInstall] ⚠️ Błąd podczas ukrywania folderu backend:', error.message);
        // Nie blokuj instalacji jeśli ukrywanie się nie powiodło
    }
}

// Ukryj folder backend po instalacji
hideBackendFolder();

// === SZYFROWANIE PLIKU DEMO-MODE.JSON PO INSTALACJI ===
// Funkcje szyfrowania (skopiowane z main.js)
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

function encryptDemoConfig(data) {
    try {
        const jsonString = JSON.stringify(data);
        const key = generateEncryptionKey();

        // WARSTWA 1: XOR encryption z wieloma kluczami
        let encrypted = jsonString;
        const xorKeys = [0x5A, 0x3F, 0x8C, 0x2D, 0x7E, 0x1A, 0x9B, 0x4C];
        let xorResult = '';
        for (let i = 0; i < encrypted.length; i++) {
            const charCode = encrypted.charCodeAt(i);
            const xorKey = xorKeys[i % xorKeys.length];
            xorResult += String.fromCharCode(charCode ^ xorKey);
        }

        // WARSTWA 2: Permutacja znaków (co drugi znak zamieniamy miejscami)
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

        // WARSTWA 4: Dodatkowe XOR z kluczem pochodzącym z hasha
        const keyBytes = Buffer.from(key, 'hex');
        let finalEncrypted = '';
        for (let i = 0; i < base64.length; i++) {
            const keyByte = keyBytes[i % keyBytes.length];
            const charCode = base64.charCodeAt(i);
            finalEncrypted += String.fromCharCode(charCode ^ keyByte);
        }

        // WARSTWA 5: Ostateczne Base64 encoding
        const finalBase64 = Buffer.from(finalEncrypted, 'utf8').toString('base64');

        // WARSTWA 6: Dodaj hash weryfikacyjny na końcu
        const hash = crypto.createHash('sha256').update(finalBase64 + key, 'utf8').digest('hex').substring(0, 32);
        return finalBase64 + '::' + hash;
    } catch (error) {
        console.error('[PostInstall Encryption] Błąd szyfrowania:', error.message);
        return null;
    }
}

// Funkcja szyfrująca plik demo-mode.json po instalacji
function encryptDemoModeFile() {
    try {
        const resourcesPath = process.resourcesPath || path.join(__dirname, '..', 'resources');
        const demoModePath = path.join(resourcesPath, 'app', 'config', 'app_config_v2.dat');
        const legacyDemoModePath = path.join(resourcesPath, 'demo-mode.json');

        // Sprawdź czy plik istnieje w nowej lokalizacji
        if (fs.existsSync(demoModePath)) {
            const content = fs.readFileSync(demoModePath, 'utf8');
            // Sprawdź czy plik jest już zaszyfrowany (zawiera ::)
            if (!content.includes('::')) {
                try {
                    // Spróbuj sparsować jako JSON
                    const demoModeJson = JSON.parse(content);
                    if (demoModeJson.isDemo === true) {
                        // Zaszyfruj plik
                        const encryptedContent = encryptDemoConfig(demoModeJson);
                        if (encryptedContent) {
                            fs.writeFileSync(demoModePath, encryptedContent, 'utf8');
                            console.log('[PostInstall] ✓ Zaszyfrowano plik demo-mode.json w:', demoModePath);
                        }
                    }
                } catch (parseError) {
                    // Plik może być już zaszyfrowany lub uszkodzony - pomiń
                    console.log('[PostInstall] Plik może być już zaszyfrowany lub w innym formacie');
                }
            } else {
                console.log('[PostInstall] Plik demo-mode.json jest już zaszyfrowany');
            }
        }

        // Sprawdź też starą lokalizację dla kompatybilności
        if (fs.existsSync(legacyDemoModePath)) {
            const content = fs.readFileSync(legacyDemoModePath, 'utf8');
            // Sprawdź czy plik jest już zaszyfrowany (zawiera ::)
            if (!content.includes('::')) {
                try {
                    // Spróbuj sparsować jako JSON
                    const demoModeJson = JSON.parse(content);
                    if (demoModeJson.isDemo === true) {
                        // Zaszyfruj plik
                        const encryptedContent = encryptDemoConfig(demoModeJson);
                        if (encryptedContent) {
                            fs.writeFileSync(legacyDemoModePath, encryptedContent, 'utf8');
                            console.log('[PostInstall] ✓ Zaszyfrowano plik demo-mode.json w:', legacyDemoModePath);
                        }
                    }
                }
            } catch (parseError) {
                // Plik może być już zaszyfrowany lub uszkodzony - pomiń
                console.log('[PostInstall] Plik legacy może być już zaszyfrowany lub w innym formacie');
            }
        } else {
            console.log('[PostInstall] Plik legacy demo-mode.json jest już zaszyfrowany lub nie istnieje');
        }
    } catch (error) {
        console.warn('[PostInstall] ⚠️ Błąd podczas szyfrowania pliku demo-mode.json:', error.message);
        // Nie blokuj instalacji jeśli szyfrowanie się nie powiodło
    }
}

// Szyfruj plik demo-mode.json po instalacji (jeśli tryb demo jest aktywny)
encryptDemoModeFile();

// === UKRYCIE I SZYFROWANIE PLIKU app-update.yml ===
// Funkcja ukrywająca i szyfrująca plik app-update.yml
function hideAndEncryptAppUpdateYml() {
    try {
        const resourcesPath = process.resourcesPath || path.join(__dirname, '..', 'resources');
        const appUpdateYmlPath = path.join(resourcesPath, 'app-update.yml');

        if (!fs.existsSync(appUpdateYmlPath)) {
            console.log('[PostInstall] Plik app-update.yml nie istnieje - pomijam ukrywanie');
            return;
        }

        console.log('[PostInstall] Ukrywanie i szyfrowanie pliku app-update.yml...');

        // Przeczytaj zawartość pliku
        const ymlContent = fs.readFileSync(appUpdateYmlPath, 'utf8');

        // Funkcja szyfrowania YAML (ta sama co w run-build.js)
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
                console.error('[PostInstall] Błąd szyfrowania YAML:', error.message);
                return null;
            }
        }

        // Sprawdź czy plik jest już zaszyfrowany
        if (ymlContent.includes('::')) {
            console.log('[PostInstall] Plik app-update.yml jest już zaszyfrowany');
        } else {
            // Zaszyfruj plik
            const encrypted = encryptYamlFile(ymlContent);
            if (encrypted) {
                fs.writeFileSync(appUpdateYmlPath, encrypted, 'utf8');
                console.log('[PostInstall] ✓ Plik app-update.yml został zaszyfrowany');
            }
        }

        // Zmień nazwę pliku na mniej oczywistą
        const hiddenPath = path.join(resourcesPath, 'cfg.dat');
        try {
            if (fs.existsSync(hiddenPath)) {
                fs.unlinkSync(hiddenPath); // Usuń stary plik jeśli istnieje
            }
            fs.renameSync(appUpdateYmlPath, hiddenPath);
            console.log('[PostInstall] ✓ Plik app-update.yml został przemianowany na cfg.dat');

            // Ukryj plik w Windows (attrib +h +s)
            if (process.platform === 'win32') {
                try {
                    execSync(`attrib +h +s "${hiddenPath}"`, { stdio: 'ignore' });
                    console.log('[PostInstall] ✓ Plik cfg.dat został ukryty (hidden + system)');
                } catch (attribError) {
                    console.warn('[PostInstall] ⚠️ Nie udało się ukryć pliku przez attrib:', attribError.message);
                }
            }
        } catch (renameError) {
            console.warn('[PostInstall] ⚠️ Nie udało się przemianować pliku:', renameError.message);
        }
    } catch (error) {
        console.warn('[PostInstall] ⚠️ Błąd podczas ukrywania pliku app-update.yml:', error.message);
        // Nie blokuj instalacji jeśli ukrywanie się nie powiodło
    }
}

// Ukryj i zaszyfruj plik app-update.yml po instalacji
hideAndEncryptAppUpdateYml();

// === INSTALACJA NEXUS AGENT (autostart z Windows) ===
function installNexusAgent() {
    try {
        console.log('[PostInstall] Konfiguracja Nexus Agent...');
        
        // Ścieżki
        const appDataDir = path.join(os.homedir(), 'AppData', 'Roaming', 'nexus-pos');
        const startupFolder = path.join(os.homedir(), 'AppData', 'Roaming', 'Microsoft', 'Windows', 'Start Menu', 'Programs', 'Startup');
        
        // Znajdź lokalizację agenta
        let agentJsPath;
        if (isPackaged && process.resourcesPath) {
            // W trybie packaged - agent jest w resources/agent/
            agentJsPath = path.join(process.resourcesPath, 'agent', 'nexus-agent.js');
            if (!fs.existsSync(agentJsPath)) {
                // Alternatywna ścieżka
                agentJsPath = path.join(process.resourcesPath, 'app', 'nexus-agent.js');
            }
        } else {
            // W trybie dev
            agentJsPath = path.join(__dirname, 'nexus-agent.js');
        }
        
        if (!fs.existsSync(agentJsPath)) {
            console.log('[PostInstall] ⚠️ Plik nexus-agent.js nie znaleziony w:', agentJsPath);
            console.log('[PostInstall] 💡 Agent będzie dostępny po restarcie aplikacji');
            return;
        }
        
        // Upewnij się, że katalog AppData istnieje
        if (!fs.existsSync(appDataDir)) {
            fs.mkdirSync(appDataDir, { recursive: true });
        }
        
        // Skopiuj agenta do AppData (niezależna kopia)
        const agentDestPath = path.join(appDataDir, 'nexus-agent.js');
        try {
            fs.copyFileSync(agentJsPath, agentDestPath);
            console.log('[PostInstall] ✅ Skopiowano nexus-agent.js do AppData');
        } catch (copyError) {
            console.warn('[PostInstall] ⚠️ Nie udało się skopiować agenta:', copyError.message);
        }
        
        // Skopiuj firebase-admin-key.json
        let firebaseKeyPath;
        if (isPackaged && process.resourcesPath) {
            firebaseKeyPath = path.join(process.resourcesPath, 'agent', 'firebase-admin-key.json');
            if (!fs.existsSync(firebaseKeyPath)) {
                firebaseKeyPath = path.join(process.resourcesPath, 'app', 'firebase-admin-key.json');
            }
        } else {
            firebaseKeyPath = path.join(__dirname, 'firebase-admin-key.json');
        }
        
        if (fs.existsSync(firebaseKeyPath)) {
            try {
                const firebaseKeyDest = path.join(appDataDir, 'firebase-admin-key.json');
                fs.copyFileSync(firebaseKeyPath, firebaseKeyDest);
                console.log('[PostInstall] ✅ Skopiowano firebase-admin-key.json do AppData');
            } catch (copyError) {
                console.warn('[PostInstall] ⚠️ Nie udało się skopiować klucza Firebase:', copyError.message);
            }
        }
        
        // Utwórz VBScript do uruchamiania agenta (ukryty proces)
        const launcherVbsContent = `
' Nexus Agent Launcher - uruchamia agenta w tle
' Utworzony przez Nexus POS postinstall

Set WshShell = CreateObject("WScript.Shell")
Set fso = CreateObject("Scripting.FileSystemObject")

' Ścieżka do agenta
agentDir = "${appDataDir.replace(/\\/g, '\\\\')}"
agentJs = agentDir & "\\\\nexus-agent.js"

' Sprawdź czy plik istnieje
If fso.FileExists(agentJs) Then
    ' Znajdź node.exe
    nodePaths = Array( _
        "C:\\\\Program Files\\\\nodejs\\\\node.exe", _
        "C:\\\\Program Files (x86)\\\\nodejs\\\\node.exe", _
        WshShell.ExpandEnvironmentStrings("%LOCALAPPDATA%") & "\\\\Programs\\\\node\\\\node.exe", _
        WshShell.ExpandEnvironmentStrings("%ProgramFiles%") & "\\\\nodejs\\\\node.exe" _
    )
    
    nodePath = ""
    For Each np In nodePaths
        If fso.FileExists(np) Then
            nodePath = np
            Exit For
        End If
    Next
    
    If nodePath <> "" Then
        ' Uruchom agenta ukrytego
        WshShell.CurrentDirectory = agentDir
        ' Używamy --agent aby bootstrap wiedział że ma odpalić tylko agenta
        WshShell.Run """" & nodePath & """ """ & agentJs & """ --agent", 0, False
    End If
End If

Set fso = Nothing
Set WshShell = Nothing
`;
        
        const launcherVbsPath = path.join(appDataDir, 'start-agent.vbs');
        try {
            fs.writeFileSync(launcherVbsPath, launcherVbsContent, 'utf8');
            console.log('[PostInstall] ✅ Utworzono start-agent.vbs');
        } catch (vbsError) {
            console.warn('[PostInstall] ⚠️ Nie udało się utworzyć VBScript:', vbsError.message);
        }
        
        // Utwórz skrót w folderze Startup
        if (fs.existsSync(startupFolder)) {
            const shortcutPath = path.join(startupFolder, 'Nexus Agent.lnk');
            
            // Użyj PowerShell do utworzenia skrótu
            const psScript = `
$WshShell = New-Object -ComObject WScript.Shell
$Shortcut = $WshShell.CreateShortcut("${shortcutPath.replace(/\\/g, '\\\\')}")
$Shortcut.TargetPath = "wscript.exe"
$Shortcut.Arguments = """${launcherVbsPath.replace(/\\/g, '\\\\')}"""
$Shortcut.WorkingDirectory = "${appDataDir.replace(/\\/g, '\\\\')}"
$Shortcut.Description = "Nexus Agent - uruchamia się z systemem"
$Shortcut.WindowStyle = 7
$Shortcut.Save()
`;
            
            try {
                execSync(`powershell.exe -ExecutionPolicy Bypass -Command "${psScript.replace(/"/g, '\\"').replace(/\n/g, ' ')}"`, { 
                    stdio: 'ignore', 
                    timeout: 10000,
                    windowsHide: true 
                });
                
                if (fs.existsSync(shortcutPath)) {
                    console.log('[PostInstall] ✅ Nexus Agent dodany do autostartu Windows');
                    console.log('[PostInstall] 📁 Skrót:', shortcutPath);
                } else {
                    console.warn('[PostInstall] ⚠️ Skrót nie został utworzony');
                }
            } catch (shortcutError) {
                console.warn('[PostInstall] ⚠️ Nie udało się utworzyć skrótu w Startup:', shortcutError.message);
            }
        }

        // --- DODATKOWE KOPIOWANIE DO AUTOSTARTU (DLA PEWNOŚCI) ---
        try {
            const vbsStartupPath = path.join(startupFolder, 'start-agent.vbs');
            fs.copyFileSync(launcherVbsPath, vbsStartupPath);
            console.log('[PostInstall] ✅ Skopiowano start-agent.vbs bezpośrednio do Startup');
        } catch (copyVbsError) {
            console.warn('[PostInstall] ⚠️ Nie udało się skopiować VBS bezpośrednio do Startup:', copyVbsError.message);
        }
        // --------------------------------------------------------
        
        // Uruchom agenta teraz
        try {
            execSync(`wscript.exe "${launcherVbsPath}"`, { 
                stdio: 'ignore', 
                timeout: 5000,
                windowsHide: true 
            });
            console.log('[PostInstall] ✅ Nexus Agent uruchomiony');
        } catch (startError) {
            console.warn('[PostInstall] ⚠️ Nie udało się uruchomić agenta teraz (uruchomi się po restarcie)');
        }
        
        console.log('[PostInstall] ✅ Konfiguracja Nexus Agent zakończona');
        console.log('[PostInstall] 💡 Agent będzie uruchamiany automatycznie z systemem Windows');
        
    } catch (error) {
        console.warn('[PostInstall] ⚠️ Błąd podczas konfiguracji Nexus Agent:', error.message);
        // Nie blokuj instalacji
    }
}

// Instaluj agenta
installNexusAgent();

console.log('[PostInstall] Instalacja zakończona');
