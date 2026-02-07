// install-rustdesk-service.js - Skrypt do instalacji usługi RustDesk
const { exec } = require('child_process');
const path = require('path');
const fs = require('fs');
const os = require('os');

/**
 * Znajduje rustdesk.exe w różnych lokalizacjach
 */
function findRustDesk() {
    const possiblePaths = [
        // W trybie packaged - pliki rozpakowane z ASAR
        process.resourcesPath ? path.join(process.resourcesPath, 'rustdesk', 'rustdesk.exe') : null,
        // W trybie deweloperskim
        path.join(__dirname, '..', 'rustdesk', 'rustdesk.exe'),
        // Zainstalowane w systemie
        'C:\\Program Files\\RustDesk\\rustdesk.exe',
        'C:\\Program Files (x86)\\RustDesk\\rustdesk.exe',
        process.env.PROGRAMFILES ? path.join(process.env.PROGRAMFILES, 'RustDesk', 'rustdesk.exe') : null,
        process.env['PROGRAMFILES(X86)'] ? path.join(process.env['PROGRAMFILES(X86)'], 'RustDesk', 'rustdesk.exe') : null,
        // W katalogu użytkownika
        path.join(os.homedir(), 'AppData', 'Local', 'RustDesk', 'rustdesk.exe'),
        path.join(os.homedir(), 'AppData', 'Roaming', 'RustDesk', 'rustdesk.exe')
    ].filter(Boolean);

    for (const rustdeskPath of possiblePaths) {
        if (fs.existsSync(rustdeskPath)) {
            return rustdeskPath;
        }
    }
    return null;
}

/**
 * Sprawdza czy usługa RustDesk jest zainstalowana
 */
function isServiceInstalled() {
    return new Promise((resolve) => {
        const possibleServiceNames = ['RustDesk', 'RustDeskService', 'rustdesk'];
        let checked = 0;
        
        for (const serviceName of possibleServiceNames) {
            exec(`sc query "${serviceName}"`, { windowsHide: true, timeout: 5000 }, (error, stdout) => {
                checked++;
                if (!error) {
                    const output = stdout.toString();
                    if (output.includes(`SERVICE_NAME: ${serviceName}`) || 
                        (output.includes('STATE') && output.length > 50)) {
                        resolve({ installed: true, serviceName });
                        return;
                    }
                }
                
                if (checked === possibleServiceNames.length) {
                    resolve({ installed: false, serviceName: null });
                }
            });
        }
    });
}

/**
 * Instaluje usługę RustDesk
 */
async function installService() {
    console.log('[RustDesk Install] Rozpoczynam instalację usługi RustDesk...');
    
    // Znajdź RustDesk
    const rustdeskPath = findRustDesk();
    if (!rustdeskPath) {
        console.error('[RustDesk Install] ❌ RustDesk nie został znaleziony');
        console.error('[RustDesk Install] 💡 Upewnij się, że rustdesk.exe jest dostępny w jednej z lokalizacji:');
        console.error('[RustDesk Install]   - resources/rustdesk/rustdesk.exe (w trybie packaged)');
        console.error('[RustDesk Install]   - rustdesk/rustdesk.exe (w trybie deweloperskim)');
        console.error('[RustDesk Install]   - C:\\Program Files\\RustDesk\\rustdesk.exe');
        return { success: false, error: 'RustDesk nie został znaleziony' };
    }
    
    console.log(`[RustDesk Install] ✅ Znaleziono RustDesk: ${rustdeskPath}`);
    
    // Sprawdź czy usługa już jest zainstalowana
    const serviceCheck = await isServiceInstalled();
    if (serviceCheck.installed) {
        console.log(`[RustDesk Install] ✅ Usługa RustDesk już jest zainstalowana: "${serviceCheck.serviceName}"`);
        return { success: true, serviceName: serviceCheck.serviceName };
    }
    
    // Instaluj usługę
    console.log('[RustDesk Install] Instaluję usługę RustDesk...');
    
    return new Promise((resolve) => {
        const command = `"${rustdeskPath}" --install-service`;
        console.log(`[RustDesk Install] Wykonuję: ${command}`);
        
        exec(command, { 
            windowsHide: true, 
            timeout: 30000,
            maxBuffer: 1024 * 1024 // 1MB
        }, async (error, stdout, stderr) => {
            // Loguj output dla diagnostyki
            if (stdout) {
                console.log(`[RustDesk Install] stdout: ${stdout}`);
            }
            if (stderr) {
                console.log(`[RustDesk Install] stderr: ${stderr}`);
            }
            
            if (error) {
                // Kod błędu 1 może oznaczać że usługa już istnieje lub inne ostrzeżenie
                if (error.code === 1) {
                    console.log('[RustDesk Install] ⚠️ Kod błędu 1 - sprawdzam czy usługa już istnieje...');
                    // Sprawdź czy usługa już istnieje
                    const verifyCheck = await isServiceInstalled();
                    if (verifyCheck.installed) {
                        console.log(`[RustDesk Install] ✅ Usługa już istnieje: "${verifyCheck.serviceName}"`);
                        resolve({ success: true, serviceName: verifyCheck.serviceName });
                        return;
                    }
                }
                
                console.error(`[RustDesk Install] ❌ Błąd instalacji: ${error.message}`);
                console.error(`[RustDesk Install] Kod błędu: ${error.code}`);
                resolve({ success: false, error: error.message });
                return;
            }
            
            console.log('[RustDesk Install] Komenda wykonana, czekam na rejestrację usługi...');
            
            // Czekaj 5 sekund na rejestrację usługi
            await new Promise(r => setTimeout(r, 5000));
            
            // Weryfikuj instalację
            const verifyCheck = await isServiceInstalled();
            if (verifyCheck.installed) {
                console.log(`[RustDesk Install] ✅ Usługa została pomyślnie zainstalowana: "${verifyCheck.serviceName}"`);
                resolve({ success: true, serviceName: verifyCheck.serviceName });
            } else {
                console.warn('[RustDesk Install] ⚠️ Instalacja zakończona, ale usługa nie została znaleziona');
                console.warn('[RustDesk Install] 💡 Może być potrzebny restart komputera lub ręczna instalacja');
                console.warn('[RustDesk Install] 💡 Spróbuj uruchomić ręcznie: rustdesk.exe --install-service');
                resolve({ success: false, error: 'Usługa nie została znaleziona po instalacji' });
            }
        });
    });
}

// Główna funkcja
async function main() {
    if (process.platform !== 'win32') {
        console.log('[RustDesk Install] ⚠️ Instalacja usługi RustDesk jest dostępna tylko na Windows');
        return;
    }
    
    try {
        const result = await installService();
        if (result.success) {
            console.log('[RustDesk Install] ✅ Instalacja zakończona pomyślnie');
            process.exit(0);
        } else {
            console.error(`[RustDesk Install] ❌ Instalacja nie powiodła się: ${result.error}`);
            process.exit(1);
        }
    } catch (error) {
        console.error('[RustDesk Install] ❌ Błąd podczas instalacji:', error);
        process.exit(1);
    }
}

if (require.main === module) {
    main();
}

module.exports = { installService, findRustDesk, isServiceInstalled };

