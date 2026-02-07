/**
 * Agent Tray Icon Helper
 * Mały Electron helper tylko do wyświetlenia ikony w system tray
 * Komunikuje się z agentem przez lock file
 * 
 * UWAGA: Ten plik MUSI być uruchamiany przez Electron, nie przez Node!
 * Uruchom: electron agent-tray.js
 */

// Sprawdź czy jest uruchamiany przez Electron
if (!process.versions.electron) {
    console.error('❌ Ten skrypt musi być uruchomiony przez Electron!');
    console.error('Użyj: electron agent-tray.js');
    console.error('Lub: npm start (który automatycznie uruchomi tray helper)');
    process.exit(1);
}

const { app, Tray, Menu, nativeImage } = require('electron');
const path = require('path');
const fs = require('fs');
const { exec } = require('child_process');

let tray = null;
let statusCheckInterval = null;

// Ścieżka do lock file agenta
const lockFile = path.join(require('os').homedir(), 'AppData', 'Roaming', 'nexus-pos', 'agent.lock');

// Utwórz prostą ikonę (zielony/czerwony kwadrat)
function createTrayIcon(isRunning = true) {
    const size = 16;
    
    // Utwórz prostą ikonę jako Buffer (RGBA) - większy rozmiar dla lepszej widoczności
    const iconBuffer = Buffer.alloc(size * size * 4);
    const color = isRunning ? [0, 200, 0, 255] : [200, 0, 0, 255]; // Ciemniejszy zielony/czerwony dla lepszej widoczności
    
    // Wypełnij cały bufor kolorem
    for (let i = 0; i < size * size; i++) {
        const offset = i * 4;
        iconBuffer[offset] = color[0];     // R
        iconBuffer[offset + 1] = color[1]; // G
        iconBuffer[offset + 2] = color[2]; // B
        iconBuffer[offset + 3] = color[3]; // A (255 = nieprzezroczysty)
    }
    
    const image = nativeImage.createFromBuffer(iconBuffer, { width: size, height: size });
    
    // W Windows, upewnij się że ikona jest poprawnie skalowana
    if (process.platform === 'win32') {
        // Resize do różnych rozmiarów dla lepszej kompatybilności
        return image.resize({ width: 16, height: 16 });
    }
    
    return image;
}

// Sprawdź status agenta
function checkAgentStatus() {
    try {
        // Sprawdź lock file
        if (fs.existsSync(lockFile)) {
            const lockPid = parseInt(fs.readFileSync(lockFile, 'utf8').trim());
            try {
                process.kill(lockPid, 0); // Sprawdź czy proces istnieje
                // Agent działa
                updateTrayIcon(true, 'Nexus Agent działa');
                return true;
            } catch (e) {
                // Proces nie istnieje
                updateTrayIcon(false, 'Nexus Agent nie działa');
                return false;
            }
        } else {
            updateTrayIcon(false, 'Nexus Agent nie działa');
            return false;
        }
    } catch (e) {
        updateTrayIcon(false, 'Błąd sprawdzania statusu');
        return false;
    }
}

// Zaktualizuj ikonę tray
function updateTrayIcon(isRunning, tooltip) {
    if (!tray) return;
    
    // Utwórz ikonę (zielony jeśli działa, czerwony jeśli nie)
    const icon = createTrayIcon(isRunning);
    tray.setImage(icon);
    tray.setToolTip(tooltip);
    
    // Zaktualizuj menu
    const menu = tray.getContextMenu();
    if (menu) {
        const statusItem = menu.getMenuItemById('status');
        if (statusItem) {
            statusItem.label = isRunning ? 'Status: Działa ✓' : 'Status: Nie działa ✗';
        }
    }
}

// Zapobiegaj wielu instancjom
const gotTheLock = app.requestSingleInstanceLock();

if (!gotTheLock) {
    app.quit();
} else {
    app.whenReady().then(() => {
        // Utwórz tray icon (domyślnie zielony - zakładamy że działa)
        const icon = createTrayIcon(true);
        tray = new Tray(icon);
        
        // Debug: sprawdź czy ikona jest poprawnie utworzona
        console.log('[AgentTray] Ikona utworzona, rozmiar:', icon.getSize());
        console.log('[AgentTray] Ikona isEmpty:', icon.isEmpty());
        
        // Menu kontekstowe
        const contextMenu = Menu.buildFromTemplate([
            {
                label: 'Nexus Agent',
                enabled: false
            },
            { type: 'separator' },
            {
                label: 'Status: Sprawdzam...',
                id: 'status',
                enabled: false
            },
            { type: 'separator' },
            {
                label: 'Otwórz logi',
                click: () => {
                    const logFile = path.join(require('os').homedir(), 'AppData', 'Roaming', 'nexus-pos', 'agent.log');
                    if (fs.existsSync(logFile)) {
                        exec(`notepad "${logFile}"`);
                    } else {
                        const devLog = path.join(__dirname, 'agent_debug.log');
                        if (fs.existsSync(devLog)) {
                            exec(`notepad "${devLog}"`);
                        }
                    }
                }
            },
            {
                label: 'Zamknij tray',
                click: () => {
                    app.quit();
                }
            }
        ]);
        
        tray.setContextMenu(contextMenu);
        tray.setToolTip('Nexus Agent');
        
        // Sprawdź status co 3 sekundy
        statusCheckInterval = setInterval(() => {
            checkAgentStatus();
        }, 3000);
        
        // Sprawdź od razu
        checkAgentStatus();
        
        console.log('[AgentTray] ✅ Tray icon utworzony');
        console.log('[AgentTray] Ikona powinna być widoczna w system tray (zielona = działa, czerwona = nie działa)');
    });
    
    app.on('window-all-closed', (e) => {
        // Nie zamykaj aplikacji gdy wszystkie okna są zamknięte (tray icon)
        e.preventDefault();
    });
    
    app.on('before-quit', () => {
        if (statusCheckInterval) {
            clearInterval(statusCheckInterval);
        }
    });
}
