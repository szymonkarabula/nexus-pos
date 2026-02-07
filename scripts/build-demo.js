const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const { execSync } = require('child_process');

// === WIELOWARSTWOWE SZYFROWANIE PLIKU KONFIGURACYJNEGO ===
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
        console.error('[BuildDemo Encryption] Błąd szyfrowania:', error.message);
        return null;
    }
}
// === KONIEC SZYFROWANIA ===

// Tworzy plik konfiguracyjny demo (ukryty w głębokiej strukturze)
const demoModeJson = {
    isDemo: true
};

// Utwórz strukturę katalogów app/config jeśli nie istnieje
const appConfigDir = path.join(__dirname, '..', 'app', 'config');
if (!fs.existsSync(appConfigDir)) {
    fs.mkdirSync(appConfigDir, { recursive: true });
}

const demoModePath = path.join(appConfigDir, 'app_config_v2.dat');
// Zaszyfruj zawartość przed zapisem
const demoModeContent = encryptDemoConfig(demoModeJson);
const packageJsonPath = path.join(__dirname, '..', 'package.json');

// === MODYFIKACJA NAZWY PRODUKTU I USUNIĘCIE INSTALACJI UPDATERA DLA TRYBU DEMO ===
// Zmienne muszą być zdefiniowane poza blokiem try-catch, aby były dostępne w catch
let packageJsonBackup = null;
let updaterIncludeBackup = null;
let originalProductName = null;
let originalArtifactName = null;

try {
    // Zapisz zaszyfrowany plik konfiguracyjny w ukrytej lokalizacji
    if (!demoModeContent) {
        throw new Error('Nie udało się zaszyfrować pliku konfiguracyjnego!');
    }
    fs.writeFileSync(demoModePath, demoModeContent, 'utf8');
    console.log('[BuildDemo] ✓ Utworzono zaszyfrowany plik konfiguracyjny w:', demoModePath);
    console.log('[BuildDemo] ✓ Plik został zabezpieczony wielowarstwowym szyfrowaniem');
    
    // Sprawdź czy plik rzeczywiście istnieje
    if (!fs.existsSync(demoModePath)) {
        throw new Error('Plik konfiguracyjny nie został utworzony!');
    }
    console.log('[BuildDemo] ✓ Weryfikacja: plik konfiguracyjny istnieje');
    
    // Dla kompatybilności z dev mode, utwórz też demo-mode.json w głównym katalogu (niezaszyfrowany dla dev mode)
    const legacyDemoModePath = path.join(__dirname, '..', 'demo-mode.json');
    const legacyContent = JSON.stringify(demoModeJson, null, 2);
    fs.writeFileSync(legacyDemoModePath, legacyContent, 'utf8');
    console.log('[BuildDemo] ✓ Utworzono również demo-mode.json (kompatybilność dev mode - niezaszyfrowany)');
    
    // === MODYFIKACJA NAZWY PRODUKTU I DODANIE PLIKÓW DEMO DO INSTALATORA ===
    try {
        // Odczytaj package.json
        const packageJson = JSON.parse(fs.readFileSync(packageJsonPath, 'utf8'));
        
        // Zapisz backup oryginalnych wartości
        originalProductName = packageJson.build.productName;
        if (packageJson.build.nsis && packageJson.build.nsis.artifactName) {
            originalArtifactName = packageJson.build.nsis.artifactName;
        }
        
        // Zmień nazwę produktu na "NEXUS POS DEMO"
        packageJson.build.productName = 'NEXUS POS DEMO';
        
        // Ustaw nazwę instalatora na "NEXUS POS DEMO SETUP [wersja]"
        if (!packageJson.build.nsis) {
            packageJson.build.nsis = {};
        }
        packageJson.build.nsis.artifactName = 'NEXUS POS DEMO SETUP ${version}.${ext}';
        
        // Usuń wykluczenie demo-mode.json z instalatora (jeśli istnieje w files)
        if (packageJson.build.files) {
            packageJson.build.files = packageJson.build.files.filter(
                file => file !== '!demo-mode.json' && file !== '!app/config/app_config_v2.dat'
            );
            console.log('[BuildDemo] ✓ Usunięto wykluczenie plików demo z instalatora');
        }
        
        // Upewnij się, że demo-mode.json jest w liście plików (jeśli nie ma już "*.json")
        if (packageJson.build.files) {
            const hasWildcardJson = packageJson.build.files.includes('*.json');
            if (!hasWildcardJson && !packageJson.build.files.includes('demo-mode.json')) {
                packageJson.build.files.push('demo-mode.json');
                console.log('[BuildDemo] ✓ Dodano demo-mode.json do listy plików instalatora');
            }
        }
        
        // Upewnij się, że app_config_v2.dat jest w extraResources
        if (!packageJson.build.extraResources) {
            packageJson.build.extraResources = [];
        }
        const hasAppConfigInExtraResources = packageJson.build.extraResources.some(
            resource => {
                if (typeof resource === 'string') {
                    return resource === 'app/config/app_config_v2.dat';
                } else if (resource && typeof resource === 'object') {
                    return resource.from === 'app/config/app_config_v2.dat';
                }
                return false;
            }
        );
        if (!hasAppConfigInExtraResources) {
            packageJson.build.extraResources.push({
                from: 'app/config/app_config_v2.dat',
                to: 'app/config/app_config_v2.dat'
            });
            console.log('[BuildDemo] ✓ Dodano app_config_v2.dat do extraResources');
        }
        
        // NIE USUWAJ include - zawiera installer-menu.nsh, które musi być zawsze dołączone
        // Menu instalatora musi być zawsze wyświetlane (zarówno dla normalnego buildu jak i demo)
        // Instalacja updatera jest kontrolowana w install-updater.nsh przez sprawdzanie pliku demo
        console.log('[BuildDemo] ✓ Zachowano menu instalatora (installer-menu.nsh)');
        
        // Zapisz zmodyfikowany package.json
        fs.writeFileSync(packageJsonPath, JSON.stringify(packageJson, null, 2), 'utf8');
        console.log('[BuildDemo] ✓ Zmieniono productName na "NEXUS POS DEMO"');
        console.log('[BuildDemo] ✓ Ustawiono nazwę instalatora na "NEXUS POS DEMO SETUP [wersja]"');
    } catch (packageError) {
        console.warn('[BuildDemo] ⚠️ Nie udało się zmodyfikować package.json:', packageError.message);
        // Kontynuuj mimo błędu
    }
    // === KONIEC MODYFIKACJI ===
    
    // Uruchom normalny build przez node z flagą demo
    console.log('[BuildDemo] Uruchamianie normalnego build z flagą demo...');
    const runBuildPath = path.join(__dirname, 'run-build.js');
    // Ustaw zmienną środowiskową dla buildu demo (może być użyta przez inne skrypty)
    process.env.DEMO_BUILD_FLAG = 'DEMO_BUILD_2025_SECURE';
    execSync(`node "${runBuildPath}"`, { stdio: 'inherit', cwd: path.join(__dirname, '..'), env: process.env });
    
    console.log('[BuildDemo] ✓ Build zakończony. Plik konfiguracyjny zostanie skopiowany do resources/app/config/ przez electron-builder.');
    
    // === PRZYWRÓĆ ORYGINALNĄ NAZWĘ PRODUKTU I INSTALACJĘ UPDATERA ===
    if (originalProductName !== null || updaterIncludeBackup !== null || originalArtifactName !== null) {
        try {
            const packageJson = JSON.parse(fs.readFileSync(packageJsonPath, 'utf8'));
            if (originalProductName !== null) {
                packageJson.build.productName = originalProductName;
            }
            if (originalArtifactName !== null && packageJson.build.nsis) {
                packageJson.build.nsis.artifactName = originalArtifactName;
            } else if (originalArtifactName === null && packageJson.build.nsis && packageJson.build.nsis.artifactName) {
                // Jeśli nie było oryginalnego artifactName, usuń go (przywróć domyślne zachowanie)
                delete packageJson.build.nsis.artifactName;
            }
            if (updaterIncludeBackup !== null && packageJson.build.nsis) {
                packageJson.build.nsis.include = updaterIncludeBackup;
                console.log('[BuildDemo] ✓ Przywrócono instalację updatera w konfiguracji NSIS');
            }
            fs.writeFileSync(packageJsonPath, JSON.stringify(packageJson, null, 2), 'utf8');
            console.log('[BuildDemo] ✓ Przywrócono oryginalną konfigurację package.json');
        } catch (restoreError) {
            console.warn('[BuildDemo] ⚠️ Nie udało się przywrócić oryginalnej konfiguracji package.json:', restoreError.message);
        }
    }
    // === KONIEC PRZYWRACANIA ===
    
} catch (error) {
    console.error('[BuildDemo] Błąd podczas tworzenia trybu demo:', error.message);
    
    // === PRZYWRÓĆ ORYGINALNĄ NAZWĘ PRODUKTU I INSTALACJĘ UPDATERA W RAZIE BŁĘDU ===
    if (originalProductName !== null || updaterIncludeBackup !== null || originalArtifactName !== null) {
        try {
            const packageJson = JSON.parse(fs.readFileSync(packageJsonPath, 'utf8'));
            if (originalProductName !== null) {
                packageJson.build.productName = originalProductName;
            }
            if (originalArtifactName !== null && packageJson.build.nsis) {
                packageJson.build.nsis.artifactName = originalArtifactName;
            } else if (originalArtifactName === null && packageJson.build.nsis && packageJson.build.nsis.artifactName) {
                // Jeśli nie było oryginalnego artifactName, usuń go (przywróć domyślne zachowanie)
                delete packageJson.build.nsis.artifactName;
            }
            if (updaterIncludeBackup !== null && packageJson.build.nsis) {
                packageJson.build.nsis.include = updaterIncludeBackup;
            }
            fs.writeFileSync(packageJsonPath, JSON.stringify(packageJson, null, 2), 'utf8');
            console.log('[BuildDemo] ✓ Przywrócono oryginalną konfigurację package.json po błędzie');
        } catch (restoreError) {
            console.warn('[BuildDemo] ⚠️ Nie udało się przywrócić oryginalnej konfiguracji package.json:', restoreError.message);
        }
    }
    // === KONIEC PRZYWRACANIA ===
    
    // Usuń pliki konfiguracyjne jeśli build się nie powiódł
    if (fs.existsSync(demoModePath)) {
        try {
            fs.unlinkSync(demoModePath);
        } catch (e) {
            // Ignoruj błąd usuwania
        }
    }
    const legacyDemoModePath = path.join(__dirname, '..', 'demo-mode.json');
    if (fs.existsSync(legacyDemoModePath)) {
        try {
            fs.unlinkSync(legacyDemoModePath);
        } catch (e) {
            // Ignoruj błąd usuwania
        }
    }
    process.exit(1);
}

