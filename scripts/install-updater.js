const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

// Ścieżki
// W trybie packaged używamy process.resourcesPath, w trybie dev __dirname
const isPackaged = !!(process.resourcesPath || process.env.APP_RESOURCES_PATH);

// Określ ścieżkę do resources
let resourcesPath;
if (isPackaged) {
    // W trybie packaged - resources są w process.resourcesPath
    resourcesPath = process.resourcesPath || path.join(path.dirname(process.execPath), 'resources');
} else {
    // W trybie dev
    resourcesPath = path.join(__dirname, '..');
}

console.log('[Updater Installer] isPackaged:', isPackaged);
console.log('[Updater Installer] resourcesPath:', resourcesPath);

// Sprawdź czy jesteśmy w trybie demo - jeśli tak, nie instaluj updatera
// WERYFIKACJA WIELOWARSTWOWA - sprawdź plik konfiguracyjny i hardcoded flag
// Sprawdź w ukrytej lokalizacji: resources/app/config/app_config_v2.dat
const demoModePath = path.join(resourcesPath, 'app', 'config', 'app_config_v2.dat');
// Dla kompatybilności sprawdź też starą lokalizację
const legacyDemoModePath = path.join(resourcesPath, 'demo-mode.json');
let isDemoMode = false;

// Sprawdź plik konfiguracyjny w ukrytej lokalizacji
if (fs.existsSync(demoModePath)) {
    try {
        const demoModeContent = fs.readFileSync(demoModePath, 'utf8');
        const demoModeJson = JSON.parse(demoModeContent);
        if (demoModeJson.isDemo === true) {
            isDemoMode = true;
        }
    } catch (error) {
        console.warn('[Updater Installer] Błąd odczytu pliku konfiguracyjnego:', error.message);
    }
}

// Sprawdź też starą lokalizację dla kompatybilności
if (!isDemoMode && fs.existsSync(legacyDemoModePath)) {
    try {
        const demoModeContent = fs.readFileSync(legacyDemoModePath, 'utf8');
        const demoModeJson = JSON.parse(demoModeContent);
        if (demoModeJson.isDemo === true) {
            isDemoMode = true;
        }
    } catch (error) {
        console.warn('[Updater Installer] Błąd odczytu pliku konfiguracyjnego (legacy):', error.message);
    }
}

// Sprawdź hardcoded flag (jeśli jest ustawiony podczas buildu)
if (process.env.DEMO_BUILD_FLAG === 'DEMO_BUILD_2025_SECURE') {
    isDemoMode = true;
}

if (isDemoMode) {
    console.log('[Updater Installer] ⚠️ TRYB DEMO WYKRYTY - BLOKUJĘ INSTALACJĘ UPDATERA');
    console.log('[Updater Installer] Wersja demonstracyjna nie obsługuje aktualizacji.');
    
    // Usuń updater z pulpitu jeśli już istnieje (na wypadek gdyby został wcześniej zainstalowany)
    try {
        const desktopPath = path.join(require('os').homedir(), 'Desktop');
        const desktopUpdaterPath = path.join(desktopPath, 'System Maintenance.html');
        const shortcutPath = path.join(desktopPath, 'System Maintenance.lnk');
        
        if (fs.existsSync(desktopUpdaterPath)) {
            fs.unlinkSync(desktopUpdaterPath);
            console.log('[Updater Installer] Usunięto updater z pulpitu (tryb demo)');
        }
        if (fs.existsSync(shortcutPath)) {
            fs.unlinkSync(shortcutPath);
            console.log('[Updater Installer] Usunięto skrót updatera z pulpitu (tryb demo)');
        }
    } catch (cleanupError) {
        console.warn('[Updater Installer] Nie udało się usunąć updatera z pulpitu:', cleanupError.message);
    }
    
    process.exit(0);
}

// Updater jest ukryty w głębokiej strukturze: resources/sys/sys_maintenance.html
const updaterHtmlPath = path.join(resourcesPath, 'sys', 'sys_maintenance.html');
// Dla kompatybilności sprawdź też starą lokalizację
const legacyUpdaterPath = path.join(resourcesPath, 'NexusUpdater.html');
const updaterIconPath = path.join(resourcesPath, 'updater.ico');
const desktopPath = path.join(require('os').homedir(), 'Desktop');
const shortcutPath = path.join(desktopPath, 'System Maintenance.lnk');

console.log('[Updater Installer] Instalowanie NEXUS POS Updater...');

try {
    // Używamy tylko HTML - sprawdź czy istnieje w ukrytej lokalizacji
    let updaterSourcePath = null;
    const updaterFileName = 'System Maintenance.html';
    
    if (fs.existsSync(updaterHtmlPath)) {
        updaterSourcePath = updaterHtmlPath;
        console.log('[Updater Installer] ✓ Znaleziono plik w ukrytej lokalizacji');
    } else if (fs.existsSync(legacyUpdaterPath)) {
        // Dla kompatybilności sprawdź starą lokalizację
        updaterSourcePath = legacyUpdaterPath;
        console.log('[Updater Installer] ✓ Znaleziono plik w lokalizacji legacy');
    } else {
        console.warn('[Updater Installer] ⚠️  Plik nie znaleziony w:', resourcesPath);
        console.warn('[Updater Installer] Sprawdzam alternatywne lokalizacje...');
        
        // Spróbuj znaleźć w różnych miejscach (tylko HTML)
        const possiblePaths = [
            path.join(resourcesPath, 'sys', 'sys_maintenance.html'),
            path.join(process.execPath, '..', 'resources', 'sys', 'sys_maintenance.html'),
            path.join(path.dirname(process.execPath), 'resources', 'sys', 'sys_maintenance.html'),
            path.join(__dirname, '..', 'NexusUpdater.html'),
            path.join(process.cwd(), 'NexusUpdater.html'),
            path.join(process.execPath, '..', 'resources', 'NexusUpdater.html'),
        ];
        
        let found = false;
        for (const possiblePath of possiblePaths) {
            if (fs.existsSync(possiblePath)) {
                console.log('[Updater Installer] ✓ Znaleziono w:', possiblePath);
                
                // Skopiuj do resources
                const targetDir = path.dirname(updaterHtmlPath);
                if (!fs.existsSync(targetDir)) {
                    fs.mkdirSync(targetDir, { recursive: true });
                }
                fs.copyFileSync(possiblePath, updaterHtmlPath);
                updaterSourcePath = updaterHtmlPath;
                found = true;
                break;
            }
        }
        
        if (!found) {
            console.error('[Updater Installer] ❌ Nie znaleziono pliku updatera');
            process.exit(0); // Nie kończ instalacji, tylko pomiń updater
        }
    }
    
    // Skopiuj updater na pulpit z nieoczywistą nazwą
    const desktopUpdaterPath = path.join(desktopPath, updaterFileName);
    console.log('[Updater Installer] Kopiowanie HTML na pulpit...');
    fs.copyFileSync(updaterSourcePath, desktopUpdaterPath);
    console.log('[Updater Installer] ✓ Skopiowano na pulpit:', desktopUpdaterPath);
    
    // Utwórz skrót na pulpicie (Windows)
    if (process.platform === 'win32') {
        try {
            // Użyj PowerShell do utworzenia skrótu
            const psScript = `
                $WshShell = New-Object -ComObject WScript.Shell
                $Shortcut = $WshShell.CreateShortcut("${shortcutPath.replace(/\\/g, '\\\\')}")
                $Shortcut.TargetPath = "${desktopUpdaterPath.replace(/\\/g, '\\\\')}"
                $Shortcut.WorkingDirectory = "${path.dirname(desktopUpdaterPath).replace(/\\/g, '\\\\')}"
                $Shortcut.IconLocation = "${updaterIconPath.replace(/\\/g, '\\\\')}"
                        $Shortcut.Description = "System Maintenance Tool"
                $Shortcut.Save()
            `;
            
            const tempPsFile = path.join(require('os').tmpdir(), 'create_shortcut.ps1');
            fs.writeFileSync(tempPsFile, psScript);
            
            execSync(`powershell.exe -ExecutionPolicy Bypass -File "${tempPsFile}"`, { stdio: 'ignore' });
            fs.unlinkSync(tempPsFile);
            
            console.log('[Updater Installer] ✓ Utworzono skrót na pulpicie');
        } catch (error) {
            console.warn('[Updater Installer] ⚠️  Nie udało się utworzyć skrótu:', error.message);
            console.warn('[Updater Installer] Użytkownik może uruchomić HTML bezpośrednio z pulpitu');
        }
    }
    
    console.log('[Updater Installer] ✅ NEXUS POS Updater zainstalowany pomyślnie!');
} catch (error) {
    console.error('[Updater Installer] ❌ Błąd podczas instalacji updatera:', error.message);
    // Nie kończ instalacji głównej aplikacji
    process.exit(0);
}

