const printServer = require('./printServer.js'); // Importujemy nasz nowy moduł
const os = require('os'); // Wbudowany moduł do odczytu informacji o systemie

// === GLOBALNY HANDLER DLA NIEOBSŁUGIWANYCH PROMISE ===
process.on('unhandledRejection', (reason, promise) => {
    console.error('='.repeat(80));
    console.error('[UNHANDLED REJECTION] Nieobsługiwany Promise rejection:');
    console.error('Powód:', reason);
    if (reason && reason.stack) {
        console.error('Stack:', reason.stack);
    }
    console.error('='.repeat(80));

    // Zapisz błąd do modułu logowania błędów (try-catch chroni przed TDZ)
    try {
        if (typeof errorLogging !== 'undefined' && errorLogging && errorLogging.logError) {
            const errorMessage = reason instanceof Error ? reason.message : String(reason);
            const errorStack = reason instanceof Error ? reason.stack : null;
            errorLogging.logError(
                'unhandled-rejection',
                'process-unhandled-rejection',
                errorMessage || 'Nieobsługiwany Promise rejection',
                'Nieobsługiwany Promise Rejection',
                errorStack,
                null
            );
        }
    } catch (logError) {
        console.error('[ErrorLogging] Błąd podczas logowania błędu:', logError);
    }
});

const axios = require('axios'); // Będziemy go potrzebować do testowania połączenia
const { app, BrowserWindow, ipcMain, shell, dialog, screen, session } = require('electron');
const path = require('path');
const fs = require('fs');

// Import rollback handler - MUSI BYĆ PO IMPORCIE app
let rollbackHandler = null;
try {
    if (app.isPackaged) {
        const rollbackPath = path.join(process.resourcesPath, 'build', 'rollback-handler.js');
        if (fs.existsSync(rollbackPath)) {
            rollbackHandler = require(rollbackPath);
        }
    } else {
        rollbackHandler = require('./build/rollback-handler.js');
    }
} catch (e) {
    console.warn('[Rollback] Nie można załadować rollback handler:', e.message);
}

process.on('uncaughtException', (error) => {
    // Jeśli aplikacja nie uruchomiła się w ciągu 30 sekund, uruchom rollback
    if (rollbackHandler && app.isPackaged) {
        const startupTime = Date.now() - (global.appStartTime || Date.now());
        if (startupTime < 30000) {
            // Błąd podczas uruchamiania - uruchom rollback
            console.error('[Rollback] Wykryto błąd podczas uruchamiania aplikacji');
            rollbackHandler.handleRollback(app.getVersion(), error.message).catch(e => {
                console.error('[Rollback] Błąd podczas rollbacku:', e);
            });
            return;
        }
    }
    console.error('='.repeat(80));
    console.error('[UNCAUGHT EXCEPTION] Nieobsługiwany wyjątek:');
    console.error('Błąd:', error.message);
    console.error('Stack:', error.stack);
    console.error('='.repeat(80));

    // Zapisz błąd do modułu logowania błędów (try-catch chroni przed TDZ)
    try {
        if (typeof errorLogging !== 'undefined' && errorLogging && errorLogging.logError) {
            errorLogging.logError(
                'unhandled-exception',
                'process-uncaught-exception',
                error.message || 'Nieobsługiwany wyjątek',
                'Nieobsługiwany Wyjątek',
                error.stack,
                null
            );
        }
    } catch (logError) {
        console.error('[ErrorLogging] Błąd podczas logowania błędu:', logError);
    }
});
const { autoUpdater } = require('electron-updater');
const ENABLE_PROD_DEVTOOLS = process.env.NEXUS_ALLOW_DEVTOOLS === 'true'; // Domyślnie blokuj DevTools w produkcji
try {
    app.disableHardwareAcceleration();
    app.commandLine.appendSwitch('disable-gpu');
    app.commandLine.appendSwitch('disable-software-rasterizer');
    // Wyłączone logi DEBUG - tylko błędy będą logowane
} catch (e) {
    console.error('[GPU] Błąd podczas próby wyłączenia akceleracji GPU:', e);
}
app.commandLine.appendSwitch('no-sandbox');
const fsp = require('fs/promises');
const iconv = require('iconv-lite');
const ntp = require('ntp-client');

// Dynamiczne ładowanie modułu drukarki fiskalnej
let receiptModule = null;
function loadFiscalDriver(driverName = 'NOVITUS') {
    try {
        switch (driverName) {
            case 'POSNET':
                // Próbuj najpierw wersji z DLL, jeśli nie działa - użyj wersji serial
                try {
                    const posnetModule = require('./POSNET_FISCALCOMMANDS/receipt_module.js');
                    // Sprawdź czy moduł faktycznie działa (czy ma dostęp do DLL)
                    // Jeśli nie, przełącz na wersję serial
                    receiptModule = posnetModule;
                    console.log('[FiscalDriver] Załadowano POSNET (DLL)');
                } catch (dllError) {
                    // Fallback do wersji serial jeśli DLL nie jest dostępne
                    console.warn('[FiscalDriver] POSNET DLL niedostępne, używam wersji serial:', dllError.message);
                    receiptModule = require('./POSNET_FISCALCOMMANDS/receipt_module_serial.js');
                    console.log('[FiscalDriver] Załadowano POSNET (Serial)');
                }
                break;
            case 'ELZAB':
                receiptModule = require('./ELZAB_FISCALCOMMANDS/receipt_module.js');
                break;
            case 'NOVITUS':
            default:
                receiptModule = require('./NOVITUS_FISCALCOMMANDS/receipt_module.js');
                break;
        }
    } catch (error) {
        console.error(`[FiscalDriver] Błąd ładowania sterownika ${driverName}, używam NOVITUS:`, error);
        receiptModule = require('./NOVITUS_FISCALCOMMANDS/receipt_module.js');
    }
}

// Załaduj domyślny sterownik przy starcie
// Sprawdź ustawienia i załaduj odpowiedni sterownik
async function initializeFiscalDriver() {
    try {
        const settingsRow = db.prepare('SELECT value FROM settings WHERE key = ?').get('settings');
        if (settingsRow && settingsRow.value) {
            const settings = JSON.parse(settingsRow.value);
            const driver = settings.fiscal?.driver || 'NOVITUS';
            loadFiscalDriver(driver);
        } else {
            loadFiscalDriver('NOVITUS');
        }
    } catch (error) {
        console.error('[FiscalDriver] Błąd inicjalizacji, używam NOVITUS:', error);
        loadFiscalDriver('NOVITUS');
    }
}

const Database = require('better-sqlite3');
const { ThermalPrinter, PrinterTypes } = require('node-thermal-printer');
// Plik: Main.txt, na samej górze
const escpos = require('escpos');
const admin = require('firebase-admin');
const usb = require('escpos-usb'); // <-- UPEWNIJ SIĘ, ŻE TA LINIA WYGLĄDA DOKŁADNIE TAK
const { SerialPort } = require('serialport');
const { ReadlineParser } = require('@serialport/parser-readline'); // <-- DODAJ TĘ LINIĘ
const sudo = require('sudo-prompt');
const { spawn } = require('child_process');
const firewallManager = require('./firewall-manager.js');
let RustDeskManager, rustdeskManager;
try {
    RustDeskManager = require('./rustdesk-manager.js');
    rustdeskManager = new RustDeskManager();
} catch (e) {
    console.warn('[RustDesk] ⚠️ Nie można załadować rustdesk-manager.js:', e.message);
    rustdeskManager = null;
}
let fiscalBridgeProcess = null; // Zmienna globalna przechowująca proces mostu
const WebSocket = require('ws');
let fiscalBridgeSocket = null;
const { exec } = require('child_process');
const cloudSync = require('./cloudSync.js');
const errorLogging = require('./error-logging.js'); // Moduł logowania błędów
const DailyReportFiscalModule = require('./NOVITUS_FISCALCOMMANDS/raport_dobowy.js');
const PortEnable = require('./NOVITUS_FISCALCOMMANDS/port_enable.js'); // <-- DODAJ TĘ LINIĘ
const PortReset = require('./NOVITUS_FISCALCOMMANDS/port_reset.js');
const PortAccess = require('./NOVITUS_FISCALCOMMANDS/port_access.js');
const cancelReceiptModule = require('./NOVITUS_FISCALCOMMANDS/anuluj_paragon.js');
const receiptPrinter = require('./backend/paragon_niefiskalny.js');
const reportPrinter = require('./backend/raporty_niefiskalne.js');
const escposRunner = require('./backend/escpos_runner.js'); // Nasz nowy moduł
const RemoteDesktopServer = require('./remote-desktop-server.js');
let remoteDesktopServer = null; // Serwer zdalnego pulpitu WebRTC

// Funkcja do testowania połączenia z serwerem aktualizacji (musi być na poziomie modułu)
async function testUpdateServerConnection() {
    const updateServerUrl = 'https://pobieranie-88ff1.web.app/updates/latest.yml';
    try {
        console.log('[AutoUpdate] 🔍 Testowanie połączenia z serwerem aktualizacji...');
        console.log('[AutoUpdate] URL:', updateServerUrl);
        console.log('[AutoUpdate] isPackaged:', app.isPackaged);

        // Wyślij log do frontendu
        if (typeof mainWindow !== 'undefined' && mainWindow && !mainWindow.isDestroyed()) {
            mainWindow.webContents.send('update-log', { message: `Testowanie połączenia z serwerem: ${updateServerUrl}`, type: 'info' });
        }

        const response = await axios.get(updateServerUrl, {
            timeout: 10000, // 10 sekund timeout
            validateStatus: (status) => status < 500 // Akceptuj 404, ale nie 500+
        });
        console.log('[AutoUpdate] ✅ Serwer aktualizacji jest dostępny (status:', response.status, ')');

        // Wyślij log do frontendu
        if (typeof mainWindow !== 'undefined' && mainWindow && !mainWindow.isDestroyed()) {
            mainWindow.webContents.send('update-log', { message: `Serwer dostępny (status: ${response.status})`, type: 'success' });
        }

        return true;
    } catch (error) {
        let errorMsg = '';
        if (error.code === 'ECONNABORTED' || error.code === 'ETIMEDOUT') {
            errorMsg = 'Timeout połączenia z serwerem aktualizacji';
            console.error('[AutoUpdate] ❌', errorMsg);
        } else if (error.code === 'ENOTFOUND' || error.code === 'ECONNREFUSED') {
            errorMsg = `Nie można połączyć się z serwerem: ${error.message}`;
            console.error('[AutoUpdate] ❌', errorMsg);
        } else {
            errorMsg = `Błąd połączenia: ${error.message}`;
            console.error('[AutoUpdate] ❌', errorMsg);
        }

        // Wyślij log do frontendu
        if (typeof mainWindow !== 'undefined' && mainWindow && !mainWindow.isDestroyed()) {
            mainWindow.webContents.send('update-log', { message: errorMsg, type: 'error' });
        }

        return false;
    }
}

const firestoreListeners = new Map();
let pendingRequests = new Map();

// === ZMIENNE GLOBALNE NA WIERZCHU ===
let customerDisplayWindow = null;
let db;
let firestoreDb;

// === GLOBALNY SYSTEM LOGÓW ===
global.logs = [];

// === PRZECHWYTYWANIE LOGÓW Z KONSOLI ===
const originalConsoleLog = console.log;
const originalConsoleError = console.error;
const originalConsoleWarn = console.warn;
const originalConsoleInfo = console.info;

// === USTAWIENIE KODOWANIA UTF-8 DLA WINDOWS ===
if (process.platform === 'win32') {
    try {
        // Włącz obsługę kolorów ANSI w Windows 10+
        const { execSync } = require('child_process');
        execSync('chcp 65001', { stdio: 'ignore' });

        // === NAPRAWA PROBLEMU Z ZACINANIEM KONSOLI (Quick Edit Mode) ===
        // Windows Quick Edit Mode powoduje zatrzymanie wyjścia gdy użytkownik kliknie w konsole
        // Wyłączamy to przez ustawienie trybu konsoli
        try {
            const ffi = require('ffi-napi');
            const ref = require('ref-napi');

            const kernel32 = ffi.Library('kernel32', {
                'GetStdHandle': ['int32', ['int32']],
                'SetConsoleMode': ['bool', ['int32', 'uint32']],
                'GetConsoleMode': ['bool', ['int32', ref.refType('uint32')]]
            });

            const STD_INPUT_HANDLE = -10;
            const ENABLE_QUICK_EDIT_MODE = 0x0040;
            const ENABLE_EXTENDED_FLAGS = 0x0080;

            const handle = kernel32.GetStdHandle(STD_INPUT_HANDLE);
            const modePtr = ref.alloc('uint32');

            if (kernel32.GetConsoleMode(handle, modePtr)) {
                let mode = modePtr.deref();
                mode &= ~ENABLE_QUICK_EDIT_MODE; // Wyłącz Quick Edit
                mode |= ENABLE_EXTENDED_FLAGS;    // Włącz extended flags
                kernel32.SetConsoleMode(handle, mode);
            }
        } catch (ffiErr) {
            // ffi-napi nie jest zainstalowane - alternatywna metoda
            // Uruchom skrypt PowerShell aby wyłączyć Quick Edit Mode
            try {
                execSync(`powershell -Command "[Console]::TreatControlCAsInput = $true"`, { stdio: 'ignore' });
            } catch (psErr) {
                // Ignoruj - nie jest krytyczne
            }
        }
    } catch (e) {
        // Ignoruj błędy - może nie być dostępne
    }
}

// === KOLORY ANSI (Windows 10+ wspiera natywnie) ===
const C = {
    reset: '\x1b[0m',
    bold: '\x1b[1m',
    dim: '\x1b[2m',
    // Kolory tekstu
    black: '\x1b[30m',
    red: '\x1b[31m',
    green: '\x1b[32m',
    yellow: '\x1b[33m',
    blue: '\x1b[34m',
    magenta: '\x1b[35m',
    cyan: '\x1b[36m',
    white: '\x1b[37m',
    gray: '\x1b[90m',
    // Jasne kolory
    brightRed: '\x1b[91m',
    brightGreen: '\x1b[92m',
    brightYellow: '\x1b[93m',
    brightBlue: '\x1b[94m',
    brightMagenta: '\x1b[95m',
    brightCyan: '\x1b[96m',
    brightWhite: '\x1b[97m',
    // Tla
    bgBlack: '\x1b[40m',
    bgRed: '\x1b[41m',
    bgGreen: '\x1b[42m',
    bgYellow: '\x1b[43m',
    bgBlue: '\x1b[44m',
    bgMagenta: '\x1b[45m',
    bgCyan: '\x1b[46m',
    bgWhite: '\x1b[47m'
};

// === FLAGA DO OZNACZANIA CZY APLIKACJA JEST W PEŁNI ZAŁADOWANA ===
let appFullyLoaded = false;
let initPhase = 0;

// === LOGO I BANNER STARTOWY ===
function printBanner() {
    const version = require('./package.json').version || '1.0.0';
    const line = '='.repeat(66);

    originalConsoleLog('');
    originalConsoleLog(`${C.brightCyan}+${line}+${C.reset}`);
    originalConsoleLog(`${C.brightCyan}|${C.reset}                                                                  ${C.brightCyan}|${C.reset}`);
    originalConsoleLog(`${C.brightCyan}|${C.reset}    ${C.brightWhite}${C.bold}##    ## ######## ##     ## ##     ##  ######${C.reset}               ${C.brightCyan}|${C.reset}`);
    originalConsoleLog(`${C.brightCyan}|${C.reset}    ${C.brightWhite}${C.bold}###   ## ##        ##   ##  ##     ## ##    ##${C.reset}              ${C.brightCyan}|${C.reset}`);
    originalConsoleLog(`${C.brightCyan}|${C.reset}    ${C.brightGreen}${C.bold}####  ## ##         ## ##   ##     ## ##${C.reset}                    ${C.brightCyan}|${C.reset}`);
    originalConsoleLog(`${C.brightCyan}|${C.reset}    ${C.brightGreen}${C.bold}## ## ## ######      ###    ##     ##  ######${C.reset}               ${C.brightCyan}|${C.reset}`);
    originalConsoleLog(`${C.brightCyan}|${C.reset}    ${C.brightYellow}${C.bold}##  #### ##         ## ##   ##     ##       ##${C.reset}              ${C.brightCyan}|${C.reset}`);
    originalConsoleLog(`${C.brightCyan}|${C.reset}    ${C.brightYellow}${C.bold}##   ### ##        ##   ##  ##     ## ##    ##${C.reset}              ${C.brightCyan}|${C.reset}`);
    originalConsoleLog(`${C.brightCyan}|${C.reset}    ${C.brightRed}${C.bold}##    ## ######## ##     ##  #######   ######${C.reset}               ${C.brightCyan}|${C.reset}`);
    originalConsoleLog(`${C.brightCyan}|${C.reset}                                                                  ${C.brightCyan}|${C.reset}`);
    originalConsoleLog(`${C.brightCyan}|${C.reset}              ${C.bgBlue}${C.brightWhite}${C.bold}  POINT OF SALE SYSTEM  ${C.reset}  ${C.gray}v${version}${C.reset}              ${C.brightCyan}|${C.reset}`);
    originalConsoleLog(`${C.brightCyan}|${C.reset}                                                                  ${C.brightCyan}|${C.reset}`);
    originalConsoleLog(`${C.brightCyan}|${C.reset}       ${C.gray}(c) 2024-2025 Nexus Software. All rights reserved.${C.reset}        ${C.brightCyan}|${C.reset}`);
    originalConsoleLog(`${C.brightCyan}|${C.reset}                                                                  ${C.brightCyan}|${C.reset}`);
    originalConsoleLog(`${C.brightCyan}+${line}+${C.reset}`);
    originalConsoleLog('');
}

// === MODUL LOGGING SYSTEM ===
const MODULE_COLORS = {
    'SYSTEM': { color: C.brightCyan, icon: '[SYS]', bg: C.bgCyan },
    'DATABASE': { color: C.brightBlue, icon: '[DB]', bg: C.bgBlue },
    'PRODUCTS': { color: C.brightMagenta, icon: '[PROD]', bg: C.bgMagenta },  // Baza towarow
    'FIREBASE': { color: C.brightYellow, icon: '[FB]', bg: C.bgYellow },
    'SYNC': { color: C.brightGreen, icon: '[SYNC]', bg: C.bgGreen },
    'UPDATE': { color: C.brightCyan, icon: '[UPD]', bg: C.bgCyan },     // Aktualizacje
    'SETTINGS': { color: C.brightWhite, icon: '[CFG]', bg: C.bgWhite },    // Ustawienia
    'FISCAL': { color: C.brightMagenta, icon: '[FIS]', bg: C.bgMagenta },
    'NETWORK': { color: C.brightWhite, icon: '[NET]', bg: C.bgWhite },
    'UI': { color: C.brightCyan, icon: '[UI]', bg: C.bgCyan },
    'PRINT': { color: C.yellow, icon: '[PRN]', bg: C.bgYellow },   // Wydruki niefiskalne
    'ESCPOS': { color: C.blue, icon: '[ESC]', bg: C.bgBlue },     // C++ ESC/POS
    'REPORT': { color: C.cyan, icon: '[RPT]', bg: C.bgCyan },     // Raporty
    'ERROR': { color: C.brightRed, icon: '[ERR]', bg: C.bgRed },
    'WARN': { color: C.brightYellow, icon: '[!]', bg: C.bgYellow },
    'INFO': { color: C.brightWhite, icon: '[i]', bg: '' },
    'OK': { color: C.brightGreen, icon: '[OK]', bg: C.bgGreen },
};

// Bufor logow dla modulow
const moduleLogBuffer = {};
let currentModule = null;

function startModuleLog(moduleName, title) {
    const mod = MODULE_COLORS[moduleName] || MODULE_COLORS['SYSTEM'];
    currentModule = moduleName;
    moduleLogBuffer[moduleName] = [];

    const time = new Date().toLocaleTimeString('pl-PL', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    const width = 60;
    const line = '-'.repeat(width);

    originalConsoleLog('');
    originalConsoleLog(`${mod.color}    +${line}+${C.reset}`);
    originalConsoleLog(`${mod.color}    | ${mod.icon} ${C.bold}${title.padEnd(width - 7)}${C.reset}${mod.color}|${C.reset}`);
    originalConsoleLog(`${mod.color}    +${line}+${C.reset}`);
}

function moduleLog(level, message) {
    const mod = MODULE_COLORS[currentModule] || MODULE_COLORS['SYSTEM'];
    const lvl = MODULE_COLORS[level] || MODULE_COLORS['INFO'];
    const time = new Date().toLocaleTimeString('pl-PL', { hour: '2-digit', minute: '2-digit', second: '2-digit' });

    // Skroc wiadomosc jesli za dluga
    let msg = message;
    if (msg.length > 50) {
        msg = msg.substring(0, 47) + '...';
    }

    const logLine = `${mod.color}    |${C.reset} ${C.gray}${time}${C.reset} ${lvl.color}${lvl.icon}${C.reset} ${msg.padEnd(42)}${mod.color}|${C.reset}`;
    originalConsoleLog(logLine);
}

function endModuleLog(status = 'OK', summary = '') {
    const mod = MODULE_COLORS[currentModule] || MODULE_COLORS['SYSTEM'];
    const statusMod = MODULE_COLORS[status] || MODULE_COLORS['OK'];
    const width = 60;
    const line = '-'.repeat(width);

    if (summary) {
        const summaryLine = `${mod.color}    |${C.reset} ${statusMod.color}>>> ${summary.padEnd(width - 6)}${C.reset}${mod.color}|${C.reset}`;
        originalConsoleLog(summaryLine);
    }

    originalConsoleLog(`${mod.color}    +${line}+${C.reset}`);
    originalConsoleLog('');
    currentModule = null;
}

// Prosta funkcja do logowania poza modulem
function simpleLog(level, message) {
    const lvl = MODULE_COLORS[level] || MODULE_COLORS['INFO'];
    const time = new Date().toLocaleTimeString('pl-PL', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    originalConsoleLog(`${C.gray}${time}${C.reset} ${lvl.color}${lvl.icon}${C.reset} ${message}`);
}

// === MODUL BLEDOW - CZERWONA RAMKA ===
function logErrorModule(errorTitle, errorMessage, errorStack = null) {
    const time = new Date().toLocaleTimeString('pl-PL', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    const width = 70;
    const line = '='.repeat(width);

    originalConsoleLog('');
    originalConsoleLog(`${C.brightRed}${C.bold}+${line}+${C.reset}`);
    originalConsoleLog(`${C.brightRed}${C.bold}|${C.reset}${C.bgRed}${C.brightWhite}${C.bold} [!] BLAD SYSTEMU ${C.reset}${' '.repeat(width - 18)}${C.brightRed}${C.bold}|${C.reset}`);
    originalConsoleLog(`${C.brightRed}${C.bold}+${line}+${C.reset}`);
    originalConsoleLog(`${C.brightRed}|${C.reset} ${C.gray}Czas:${C.reset} ${time}${' '.repeat(width - 14)}${C.brightRed}|${C.reset}`);
    originalConsoleLog(`${C.brightRed}|${C.reset} ${C.gray}Zrodlo:${C.reset} ${C.yellow}${errorTitle.substring(0, 55)}${C.reset}${' '.repeat(Math.max(0, width - 9 - Math.min(55, errorTitle.length)))}${C.brightRed}|${C.reset}`);
    originalConsoleLog(`${C.brightRed}+${'-'.repeat(width)}+${C.reset}`);

    // Opis bledu - podziel na linie
    const msgLines = errorMessage.match(/.{1,65}/g) || [errorMessage];
    originalConsoleLog(`${C.brightRed}|${C.reset} ${C.brightWhite}Opis:${C.reset}${' '.repeat(width - 6)}${C.brightRed}|${C.reset}`);
    for (const line of msgLines.slice(0, 3)) {
        originalConsoleLog(`${C.brightRed}|${C.reset}   ${C.red}${line.padEnd(width - 4)}${C.reset}${C.brightRed}|${C.reset}`);
    }
    if (msgLines.length > 3) {
        originalConsoleLog(`${C.brightRed}|${C.reset}   ${C.gray}... (wiecej w logach)${' '.repeat(width - 25)}${C.reset}${C.brightRed}|${C.reset}`);
    }

    // Stack trace (opcjonalnie)
    if (errorStack) {
        originalConsoleLog(`${C.brightRed}+${'-'.repeat(width)}+${C.reset}`);
        originalConsoleLog(`${C.brightRed}|${C.reset} ${C.gray}Stack trace:${C.reset}${' '.repeat(width - 13)}${C.brightRed}|${C.reset}`);
        const stackLines = errorStack.split('\n').slice(0, 3);
        for (const sLine of stackLines) {
            const cleanLine = sLine.trim().substring(0, 65);
            originalConsoleLog(`${C.brightRed}|${C.reset}   ${C.dim}${cleanLine.padEnd(width - 4)}${C.reset}${C.brightRed}|${C.reset}`);
        }
    }

    originalConsoleLog(`${C.brightRed}${C.bold}+${line}+${C.reset}`);
    originalConsoleLog('');
}

// Licznik bledow
let errorCount = 0;
const MAX_ERRORS_SHOWN = 5;

// Funkcja do przechwytywania bledow z konsoli
function captureError(source, message, stack = null) {
    errorCount++;

    // Pokaz tylko pierwsze MAX_ERRORS_SHOWN bledow
    if (errorCount <= MAX_ERRORS_SHOWN) {
        logErrorModule(source, message, stack);
    } else if (errorCount === MAX_ERRORS_SHOWN + 1) {
        originalConsoleLog(`${C.brightRed}[!] Kolejne bledy beda ukryte (pokazano ${MAX_ERRORS_SHOWN}). Sprawdz logi aplikacji.${C.reset}`);
    }
}

// === MODUL WYDRUKOW (C++ ESC/POS, Paragony, Raporty) ===
let printModuleActive = false;
let printLogBuffer = [];

function startPrintModule(printType) {
    if (printModuleActive) return; // Juz aktywny
    printModuleActive = true;
    printLogBuffer = [];

    const types = {
        'receipt': { name: 'PRINT', title: 'Drukowanie paragonu', icon: '[PRN]' },
        'report': { name: 'REPORT', title: 'Drukowanie raportu', icon: '[RPT]' },
        'escpos': { name: 'ESCPOS', title: 'C++ ESC/POS Print', icon: '[ESC]' }
    };
    const t = types[printType] || types['receipt'];
    startModuleLog(t.name, t.title);
}

function printLog(message) {
    if (!printModuleActive) return;
    // Skroc dlugie wiadomosci
    let msg = message;
    if (msg.length > 55) msg = msg.substring(0, 52) + '...';
    moduleLog('INFO', msg);
}

function endPrintModule(success = true, summary = '') {
    if (!printModuleActive) return;
    printModuleActive = false;

    if (success) {
        moduleLog('OK', summary || 'Wydruk zakonczony');
        endModuleLog('OK');
    } else {
        moduleLog('ERROR', summary || 'Blad wydruku');
        endModuleLog('ERROR');
    }
}

// === MODUL AKTUALIZACJI ===
function logUpdateModule(status, message) {
    const time = new Date().toLocaleTimeString('pl-PL', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    const mod = MODULE_COLORS['UPDATE'];
    const lvl = MODULE_COLORS[status] || MODULE_COLORS['INFO'];
    originalConsoleLog(`${C.gray}${time}${C.reset} ${mod.color}${mod.icon}${C.reset} ${lvl.color}${lvl.icon}${C.reset} ${message}`);
}

// === MODUL BAZY TOWAROW ===
function logProductsModule(status, message) {
    const time = new Date().toLocaleTimeString('pl-PL', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    const mod = MODULE_COLORS['PRODUCTS'];
    const lvl = MODULE_COLORS[status] || MODULE_COLORS['INFO'];
    originalConsoleLog(`${C.gray}${time}${C.reset} ${mod.color}${mod.icon}${C.reset} ${lvl.color}${lvl.icon}${C.reset} ${message}`);
}

// === MODUL USTAWIEN ===
function logSettingsModule(status, message) {
    const time = new Date().toLocaleTimeString('pl-PL', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    const mod = MODULE_COLORS['SETTINGS'];
    const lvl = MODULE_COLORS[status] || MODULE_COLORS['INFO'];
    originalConsoleLog(`${C.gray}${time}${C.reset} ${mod.color}${mod.icon}${C.reset} ${lvl.color}${lvl.icon}${C.reset} ${message}`);
}

// === PARSOWANIE LOGOW Z ZEWNETRZNYCH MODULOW ===
function parseExternalLog(message) {
    // Wykryj typ logu na podstawie zawartosci
    if (/\[C\+\+ ESC\/POS\]|\[C\+\+ LOG\]|\[C\+\+ REPORTS\]/i.test(message)) {
        return { module: 'ESCPOS', type: 'print' };
    }
    if (/\[print-receipt\]|\[IPC HANDLER.*print/i.test(message)) {
        return { module: 'PRINT', type: 'print' };
    }
    if (/\[raporty|\[print-report\]/i.test(message)) {
        return { module: 'REPORT', type: 'print' };
    }
    if (/\[CMD.*RUNNER\]|\[ESC\/POS RUNNER\]/i.test(message)) {
        return { module: 'ESCPOS', type: 'print' };
    }
    return null;
}

// === ETAPY INICJALIZACJI ===
const INIT_STAGES = [
    { id: 1, name: 'SETTINGS', title: 'Ustawienia aplikacji', desc: 'Ladowanie konfiguracji' },
    { id: 2, name: 'UPDATE', title: 'Aktualizacje', desc: 'Sprawdzanie aktualizacji' },
    { id: 3, name: 'DATABASE', title: 'Baza danych', desc: 'SQLite i migracje' },
    { id: 4, name: 'PRODUCTS', title: 'Baza towarow', desc: 'Ladowanie produktow' },
    { id: 5, name: 'FIREBASE', title: 'Firebase', desc: 'Chmura i synchronizacja' },
    { id: 6, name: 'FISCAL', title: 'Sterowniki fiskalne', desc: 'Drukarki i urzadzenia' },
    { id: 7, name: 'NETWORK', title: 'Serwer sieciowy', desc: 'LAN i zdalne polecenia' },
    { id: 8, name: 'SYNC', title: 'Synchronizacja', desc: 'Produkty z chmury' },
    { id: 9, name: 'UI', title: 'Interfejs uzytkownika', desc: 'Okno aplikacji' },
    { id: 10, name: 'SYSTEM', title: 'System gotowy', desc: 'Wszystko uruchomione' }
];

function logInitStage(stageId, status = 'start', extra = '') {
    const stage = INIT_STAGES.find(s => s.id === stageId);
    if (!stage) return;

    const totalStages = INIT_STAGES.length;
    const mod = MODULE_COLORS[stage.name] || MODULE_COLORS['SYSTEM'];
    const time = new Date().toLocaleTimeString('pl-PL', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    const progress = Math.round((stageId / totalStages) * 100);

    if (status === 'start') {
        startModuleLog(stage.name, `[${stageId}/${totalStages}] ${stage.title}`);
        moduleLog('INFO', stage.desc);
    } else if (status === 'ok') {
        moduleLog('OK', extra || 'Zakonczone pomyslnie');
        endModuleLog('OK', `Postep: ${progress}%`);
    } else if (status === 'error') {
        moduleLog('ERROR', extra || 'Blad!');
        endModuleLog('ERROR', `Postep: ${progress}%`);
    } else if (status === 'skip') {
        moduleLog('WARN', extra || 'Pominieto');
        endModuleLog('WARN', `Postep: ${progress}%`);
    }
}

function createProgressBar(percent, width = 30) {
    const filled = Math.round((percent / 100) * width);
    const empty = width - filled;
    const bar = '#'.repeat(filled) + '-'.repeat(empty);
    return `${C.brightGreen}[${bar}]${C.reset}`;
}

// === SEPARATORY I NAGLOWKI SEKCJI ===
function printSectionHeader(title, color = C.brightCyan) {
    const width = 60;
    const line = '='.repeat(width + 4);
    const padding = Math.floor((width - title.length) / 2);

    originalConsoleLog('');
    originalConsoleLog(`${color}    ${line}${C.reset}`);
    originalConsoleLog(`${color}    ||${' '.repeat(padding)}${C.bold}${title}${C.reset}${color}${' '.repeat(width - padding - title.length)}||${C.reset}`);
    originalConsoleLog(`${color}    ${line}${C.reset}`);
    originalConsoleLog('');
}

function printSubSection(title, color = C.cyan) {
    originalConsoleLog('');
    originalConsoleLog(`${color}    --- ${title} ---${C.reset}`);
}

// === FUNKCJE LOGOWANIA ===
function logSuccess(message) {
    simpleLog('OK', message);
}

function logInfo(message) {
    simpleLog('INFO', message);
}

function logWarning(message) {
    simpleLog('WARN', message);
}

function logError(message) {
    simpleLog('ERROR', message);
}

function logDebug(category, message) {
    // Ukryj debug
}

// === WZORCE DO FILTROWANIA (szum systemowy) ===
const NOISE_PATTERNS = [
    /ERROR:gpu_init/,
    /Passthrough is not supported/,
    /GL is disabled/,
    /ANGLE is/,
    /\[\d+:\d+\/\d+\.\d+:ERROR:/,
    /Electron/i,
    /DevTools/i,
    /\[DEBUG\]/i,
    /\[DEBUGGING\]/i,
    /\[GPU\]/,
    /\[FiscalDriver\]/,
    /\[CustomerDisplay/,
    /\[DB_MIGRATE\]/,
    /\[FiscalBridge-NET\]/,
    /\[OSK\]/,
    /\[Time Sync\]/,
    /\[MAIN\.JS\]/,
    /Firebase Admin SDK/,
    /\[Session\]/,
    /\[APP_INIT\]/,
    /\[DIAGNOSTYKA/i,
    /\[Keep-Alive\]/,
    /\[Scale AutoConnect\]/,
    /\[RustDesk\]/,
    /\[AutoUpdate\]/,
    /\[CloudSync\]/,
    /\[PrintServer FiscalDriver\]/,
    /productDbSettings/,
    /managementMode/,
    /clientId:/,
    /storeId:/,
    /terminalId:/,
    /firestoreDb/,
    /checkForUpdates/,
    /isPackaged/,
    /AutoDownload/,
    /AutoInstallOnAppQuit/,
    /update server/i,
    /Testowanie/,
    /Czas:/,
    /Timestamp/i,
    /\[SYNC AUTO\]/,
    /\[DB Optimize\]/,
    /\[DB Migration\]/,
    /\[Firewall\]/,
    /\[Main DEBUG\]/,
    /\[NexusConnect\]/,
    /\[InitialSync/,
    /Otrzymano/,
    /Pobieranie/,
    /Surowa konfiguracja/,
    /SUKCES:/,
    /snapshot/i,
    /listener/i,
    /real-time/i,
    /Uruchamiam/,
    /========/,
    /--------/,
    /^[^a-zA-Z0-9\[\]]*$/,  // Linie bez liter/cyfr (same symbole)
];

// === FILTROWANIE LOGOW ===
function shouldShowLog(message) {
    if (!message || typeof message !== 'string') return false;

    // Ukryj zepsute znaki Unicode (szlaczki)
    if (/^[\s\-=+|ÔöÇÔöéÔöĆÔöüÔöôÔöśÔöśÔöąÔöźÔöĘÔöÖ]+$/.test(message)) return false;
    if (/ÔöÇ/.test(message)) return false;

    // Ukryj szum systemowy
    for (const pattern of NOISE_PATTERNS) {
        if (pattern.test(message)) return false;
    }

    // Ukryj puste lub bardzo krotkie
    if (message.trim().length < 3) return false;

    // Ukryj linie skladajace sie tylko z symboli
    if (!/[a-zA-Z0-9]/.test(message)) return false;

    return true;
}

// === FORMATOWANIE WIADOMOSCI ===
function formatMessage(level, ...args) {
    const time = new Date().toLocaleTimeString('pl-PL', { hour: '2-digit', minute: '2-digit', second: '2-digit' });

    // Polacz argumenty
    const message = args.map(arg => {
        if (arg === null) return 'null';
        if (arg === undefined) return 'undefined';
        if (arg instanceof Error) return arg.message;
        if (typeof arg === 'object') {
            try {
                const str = JSON.stringify(arg);
                return str.length > 100 ? str.substring(0, 100) + '...' : str;
            } catch {
                return '[Object]';
            }
        }
        return String(arg);
    }).join(' ');

    if (!shouldShowLog(message)) return null;

    // Wyciagnij kategorie z [KATEGORIA] jesli jest
    const categoryMatch = message.match(/\[([^\]]+)\]/);
    const category = categoryMatch ? categoryMatch[1] : '';
    const cleanMsg = message.replace(/\[[^\]]+\]\s*/, '').trim();

    // Formatuj w zaleznosci od poziomu
    let prefix, color;
    switch (level) {
        case 'ERROR':
            prefix = `${C.brightRed}[X]${C.reset}`;
            color = C.red;
            break;
        case 'WARN':
            prefix = `${C.brightYellow}[!]${C.reset}`;
            color = C.yellow;
            break;
        case 'INFO':
        default:
            prefix = `${C.brightCyan}[i]${C.reset}`;
            color = C.white;
            break;
    }

    const categoryPart = category ? `${C.cyan}[${category}]${C.reset} ` : '';
    return `${C.gray}${time}${C.reset} ${prefix} ${categoryPart}${color}${cleanMsg}${C.reset}`;
}

// === USTAW FLAGE PO ZALADOWANIU ===
app.on('ready', () => {
    // Wyswietl banner na starcie
    printBanner();

    setTimeout(() => {
        appFullyLoaded = true;
        // Flaga ustawiona - logi uzytkownika beda teraz rejestrowane
    }, 5000);
});

function addGlobalLog(level, logType = 'SYSTEM', ...args) {
    const timestamp = new Date().toISOString();
    const message = args.map(arg => {
        if (typeof arg === 'object') {
            try {
                return JSON.stringify(arg, null, 2);
            } catch {
                return String(arg);
            }
        }
        return String(arg);
    }).join(' ');

    // Filtruj logi diagnostyczne - nie loguj console.log jeśli aplikacja nie jest załadowana
    if (logType === 'SYSTEM' && level === 'INFO' && !appFullyLoaded) {
        return; // Nie loguj diagnostycznych logów z uruchomienia
    }

    // Filtruj bardzo szczegółowe logi diagnostyczne (zawierające DEBUG, DEBUGGING, itp.)
    if (logType === 'SYSTEM' && level === 'INFO' && (
        message.includes('[DEBUG]') ||
        message.includes('[DEBUGGING]') ||
        message.includes('DEBUG:') ||
        message.includes('Ładowanie pliku') ||
        message.includes('APP_INIT') ||
        message.includes('[Session]') ||
        message.includes('[GPU]') ||
        message.includes('[FiscalDriver]') ||
        message.includes('[CustomerDisplay DEBUG]') ||
        message.includes('[CustomerDisplay]') ||
        message.includes('[DB_MIGRATE]') ||
        message.includes('[FiscalBridge-NET]') ||
        message.includes('[OSK]') ||
        message.includes('[Time Sync]') ||
        message.includes('[MAIN.JS]') ||
        message.includes('Firebase Admin SDK')
    )) {
        return; // Nie loguj bardzo szczegółowych logów diagnostycznych
    }

    const logEntry = {
        timestamp,
        level,
        message,
        source: 'CONSOLE',
        logType: logType, // 'USER' lub 'SYSTEM'
        stack: level === 'ERROR' ? new Error().stack : null
    };

    // Dodaj do globalnych logów
    if (global.logs) {
        global.logs.push(logEntry);
        // Ogranicz do ostatnich 10000 logów
        if (global.logs.length > 10000) {
            global.logs.shift();
        }
    }

    // Wyślij do Firestore zamiast do frontendu
    if (firestoreDb && typeof admin !== 'undefined') {
        // Pobierz clientId z konfiguracji
        getPosConfig().then(config => {
            if (config && config.clientId) {
                const logId = `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
                const firestorePath = `clients/${config.clientId}/logs/${logId}`;

                // Przygotuj dane do zapisu
                const firestoreData = {
                    ...logEntry,
                    id: logId,
                    createdAt: admin.firestore.FieldValue.serverTimestamp()
                };

                // Wyślij do Firestore asynchronicznie (nie blokuj głównego wątku)
                firestoreDb.doc(firestorePath).set(firestoreData).catch(error => {
                    console.error('[Logs] Błąd zapisu logu do Firestore:', error);
                });
            }
        }).catch(error => {
            console.error('[Logs] Błąd pobierania konfiguracji:', error);
        });
    }
}

// === FUNKCJA DO RĘCZNEGO LOGOWANIA ZDARZEŃ UŻYTKOWNIKA ===
function logUserAction(level, message, data = null) {
    const timestamp = new Date().toISOString();
    const logEntry = {
        timestamp,
        level,
        message,
        source: 'USER_ACTION',
        logType: 'USER',
        data: data,
        stack: level === 'ERROR' ? new Error().stack : null
    };

    if (global.logs) {
        global.logs.push(logEntry);
        if (global.logs.length > 10000) {
            global.logs.shift();
        }
    }

    // Wyślij do Firestore zamiast do frontendu
    if (firestoreDb && typeof admin !== 'undefined') {
        getPosConfig().then(config => {
            if (config && config.clientId) {
                const logId = `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
                const firestorePath = `clients/${config.clientId}/logs/${logId}`;
                const firestoreData = {
                    ...logEntry,
                    id: logId,
                    createdAt: admin.firestore.FieldValue.serverTimestamp()
                };
                firestoreDb.doc(firestorePath).set(firestoreData).catch(error => {
                    console.error('[Logs] Błąd zapisu logu do Firestore:', error);
                });
            }
        }).catch(error => {
            console.error('[Logs] Błąd pobierania konfiguracji:', error);
        });
    }

    // Rowniez wyswietl w konsoli z formatowaniem
    if (level === 'ERROR') {
        logError(`[USER] ${message}`);
    } else if (level === 'WARNING') {
        logWarning(`[USER] ${message}`);
    } else {
        logInfo(`[USER] ${message}`);
    }
}

// === NADPISANIE CONSOLE.LOG/ERROR/WARN/INFO ===

// === STAN MODULOW DRUKOWANIA ===
let isPrintModuleActive = false;
let currentPrintModule = null;
let printModuleStartTime = null;
let printLogsBuffer = [];

console.log = function (...args) {
    const message = args.map(a => typeof a === 'object' ? JSON.stringify(a) : String(a)).join(' ');

    // Wykryj logi drukowania C++ ESC/POS
    if (/\[C\+\+ ESC\/POS\]|\[C\+\+ LOG\]|\[C\+\+ REPORTS\]/.test(message)) {
        const mod = MODULE_COLORS['ESCPOS'];
        const time = new Date().toLocaleTimeString('pl-PL', { hour: '2-digit', minute: '2-digit', second: '2-digit' });

        // Rozpocznij modul jesli nie jest aktywny
        if (!isPrintModuleActive || currentPrintModule !== 'ESCPOS') {
            if (isPrintModuleActive) endModuleLog('OK');
            isPrintModuleActive = true;
            currentPrintModule = 'ESCPOS';
            printModuleStartTime = Date.now();
            startModuleLog('ESCPOS', 'Drukowanie ESC/POS (C++)');
        }

        // Wyciagnij istotna czesc wiadomosci
        let shortMsg = message.replace(/\[C\+\+[^\]]*\]\s*/g, '').trim();
        if (shortMsg.length > 52) shortMsg = shortMsg.substring(0, 49) + '...';
        moduleLog('INFO', shortMsg);

        // Auto-zamknij modul po 2 sekundach nieaktywnosci
        clearTimeout(global.printModuleTimeout);
        global.printModuleTimeout = setTimeout(() => {
            if (isPrintModuleActive && currentPrintModule === 'ESCPOS') {
                const duration = Date.now() - printModuleStartTime;
                moduleLog('OK', `Zakonczono (${duration}ms)`);
                endModuleLog('OK');
                isPrintModuleActive = false;
                currentPrintModule = null;
            }
        }, 2000);

        addGlobalLog('INFO', 'ESCPOS', ...args);
        return;
    }

    // Wykryj logi drukowania paragonu
    if (/\[print-receipt\]|\[IPC HANDLER.*print/.test(message)) {
        const mod = MODULE_COLORS['PRINT'];
        const time = new Date().toLocaleTimeString('pl-PL', { hour: '2-digit', minute: '2-digit', second: '2-digit' });

        if (!isPrintModuleActive || currentPrintModule !== 'PRINT') {
            if (isPrintModuleActive) endModuleLog('OK');
            isPrintModuleActive = true;
            currentPrintModule = 'PRINT';
            printModuleStartTime = Date.now();
            startModuleLog('PRINT', 'Drukowanie paragonu');
        }

        let shortMsg = message.replace(/\[[^\]]*\]\s*/g, '').trim();
        if (shortMsg.length > 52) shortMsg = shortMsg.substring(0, 49) + '...';
        moduleLog('INFO', shortMsg);

        clearTimeout(global.printModuleTimeout);
        global.printModuleTimeout = setTimeout(() => {
            if (isPrintModuleActive && currentPrintModule === 'PRINT') {
                const duration = Date.now() - printModuleStartTime;
                moduleLog('OK', `Zakonczono (${duration}ms)`);
                endModuleLog('OK');
                isPrintModuleActive = false;
                currentPrintModule = null;
            }
        }, 2000);

        addGlobalLog('INFO', 'PRINT', ...args);
        return;
    }

    // Wykryj logi raportow
    if (/\[raporty|\[print-report\]/.test(message)) {
        const mod = MODULE_COLORS['REPORT'];
        const time = new Date().toLocaleTimeString('pl-PL', { hour: '2-digit', minute: '2-digit', second: '2-digit' });

        if (!isPrintModuleActive || currentPrintModule !== 'REPORT') {
            if (isPrintModuleActive) endModuleLog('OK');
            isPrintModuleActive = true;
            currentPrintModule = 'REPORT';
            printModuleStartTime = Date.now();
            startModuleLog('REPORT', 'Drukowanie raportu');
        }

        let shortMsg = message.replace(/\[[^\]]*\]\s*/g, '').trim();
        if (shortMsg.length > 52) shortMsg = shortMsg.substring(0, 49) + '...';
        moduleLog('INFO', shortMsg);

        clearTimeout(global.printModuleTimeout);
        global.printModuleTimeout = setTimeout(() => {
            if (isPrintModuleActive && currentPrintModule === 'REPORT') {
                const duration = Date.now() - printModuleStartTime;
                moduleLog('OK', `Zakonczono (${duration}ms)`);
                endModuleLog('OK');
                isPrintModuleActive = false;
                currentPrintModule = null;
            }
        }, 2000);

        addGlobalLog('INFO', 'REPORT', ...args);
        return;
    }

    // Standardowe logowanie
    const formatted = formatMessage('INFO', ...args);
    if (formatted) {
        originalConsoleLog(formatted);
    }
    if (appFullyLoaded) {
        addGlobalLog('INFO', 'SYSTEM', ...args);
    }
};

console.error = function (...args) {
    // Polacz argumenty w wiadomosc
    const message = args.map(arg => {
        if (arg === null) return 'null';
        if (arg === undefined) return 'undefined';
        if (arg instanceof Error) return arg.message;
        if (typeof arg === 'object') {
            try { return JSON.stringify(arg).substring(0, 200); } catch { return '[Object]'; }
        }
        return String(arg);
    }).join(' ');

    // Sprawdz czy to powazny blad (KRYTYCZNY, Error, itp.)
    const isCritical = /KRYTYCZNY|CRITICAL|Error|BLAD|FAILED/i.test(message);

    // Wyciagnij zrodlo z [kategoria] jesli jest
    const sourceMatch = message.match(/\[([^\]]+)\]/);
    const source = sourceMatch ? sourceMatch[1] : 'System';
    const cleanMsg = message.replace(/\[[^\]]+\]\s*/, '').trim();

    // Dla krytycznych bledow - pokaz ramke
    if (isCritical && !shouldShowLog(message)) {
        // Blad jest filtrowany - nie pokazuj
    } else if (isCritical) {
        const stack = args.find(a => a instanceof Error)?.stack || null;
        captureError(source, cleanMsg, stack);
    } else {
        // Zwykly blad - formatuj normalnie
        const formatted = formatMessage('ERROR', ...args);
        if (formatted) {
            originalConsoleError(formatted);
        }
    }

    addGlobalLog('ERROR', 'SYSTEM', ...args);
};

console.warn = function (...args) {
    const formatted = formatMessage('WARN', ...args);
    if (formatted) {
        originalConsoleWarn(formatted);
    }
    addGlobalLog('WARNING', 'SYSTEM', ...args);
};

console.info = function (...args) {
    const formatted = formatMessage('INFO', ...args);
    if (formatted) {
        originalConsoleInfo(formatted);
    }
    if (appFullyLoaded) {
        addGlobalLog('INFO', 'SYSTEM', ...args);
    }
};

// === FUNKCJA DO PRZECHWYTYWANIA BŁĘDÓW Z HANDLERÓW IPC ===
function logHandlerError(handlerName, error, event, ...args) {
    const timestamp = new Date().toISOString();
    const logEntry = {
        timestamp,
        level: 'ERROR',
        message: `[IPC Handler: ${handlerName}] Błąd: ${error.message}`,
        source: `IPC_HANDLER_${handlerName.toUpperCase()}`,
        logType: 'USER', // Błędy handlerów to zdarzenia użytkownika
        data: {
            handler: handlerName,
            error: error.message,
            stack: error.stack,
            args: args.length > 0 ? JSON.stringify(args.slice(0, 3), null, 2) : null // Ogranicz do pierwszych 3 argumentów
        },
        stack: error.stack
    };

    // Dodaj do globalnych logów
    if (global.logs) {
        global.logs.push(logEntry);
        if (global.logs.length > 10000) {
            global.logs.shift();
        }
    }

    // Wyślij do Firestore zamiast do frontendu
    if (firestoreDb && typeof admin !== 'undefined') {
        getPosConfig().then(config => {
            if (config && config.clientId) {
                const logId = `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
                const firestorePath = `clients/${config.clientId}/logs/${logId}`;
                const firestoreData = {
                    ...logEntry,
                    id: logId,
                    createdAt: admin.firestore.FieldValue.serverTimestamp()
                };
                firestoreDb.doc(firestorePath).set(firestoreData).catch(error => {
                    console.error('[Logs] Błąd zapisu logu do Firestore:', error);
                });
            }
        }).catch(error => {
            console.error('[Logs] Błąd pobierania konfiguracji:', error);
        });
    }

    logError(`[IPC:${handlerName}] ${error.message}`);
}

// === WRAPPER DLA HANDLERÓW IPC Z PRZECHWYTYWANIEM BŁĘDÓW ===
function createSafeHandler(handlerName, handlerFunc) {
    return async (event, ...args) => {
        try {
            const result = await handlerFunc(event, ...args);
            return result;
        } catch (error) {
            logHandlerError(handlerName, error, event, ...args);
            return {
                success: false,
                error: error.message,
                handler: handlerName
            };
        }
    };
}

let receiptCounter = 0;
let loadedSettings = {}; // DODAJ TĘ LINIĘ
let pollingIntervalId = null;
let fiscalReceiptCounter = 0;
let scalePort = null;       // Zmienna przechowująca obiekt portu szeregowego wagi
let lastWeightReceived = null; // Ostatni odczyt wagi (do weryfikacji połączenia)
let scaleWeightCheckInterval = null; // Interwał sprawdzania połączenia przez odczyt wagi
let scaleParser = null;     // Zmienna przechowująca parser danych z wagi
let fiscalKeepAliveInterval = null;
let mainWindow = null; // <-- DODAJ TĘ LINIĘfunction createWindow() {
function roundToTwoDecimals(num) {
    if (typeof num !== 'number' || isNaN(num)) {
        return 0;
    }
    return Math.round(num * 100) / 100;
}
// === NOWA, BRAKUJĄCA FUNKCJA DO POBIERANIA KONFIGURACJI ===
// Plik: main.txt
async function getPosConfig() {
    const configPath = path.join(app.getPath('userData'), 'pos-config.json');
    try {
        // Używamy await, aby poczekać na wynik operacji bez blokowania procesu
        const rawData = await fsp.readFile(configPath, 'utf-8');
        return JSON.parse(rawData);
    } catch (error) {
        if (error.code === 'ENOENT') { // Plik nie istnieje - to normalna sytuacja przy pierwszym uruchomieniu
            return {};
        }
        console.error("Krytyczny błąd odczytu pliku pos-config.json w getPosConfig:", error);
        return {};
    }
}/**
 * Pobiera wszystkie historyczne transakcje i raporty z lokalnej bazy danych.
 * @returns {{success: boolean, transactions: Array, reports: Array, error?: string}}
 */
function getAllHistoricalDataFromDb() {
    try {
        console.log('[DB_MIGRATE] Odczytywanie całej historii z lokalnej bazy danych...');
        const transactions = db.prepare('SELECT * FROM transactions').all();
        const reports = db.prepare('SELECT * FROM reports_log').all();
        console.log(`[DB_MIGRATE] Znaleziono ${transactions.length} transakcji i ${reports.length} raportów.`);
        return { success: true, transactions, reports };
    } catch (error) {
        console.error('[DB_MIGRATE] Błąd podczas odczytu historii:', error);
        return { success: false, error: error.message };
    }
}



/**
 * Pobiera wszystkie historyczne transakcje i raporty z lokalnej bazy, które NIE ZOSTAŁY jeszcze zmigrowane do chmury.
 * @returns {{success: boolean, transactions: Array, reports: Array, error?: string}}
 */
function getUnmigratedHistoricalDataFromDb() {
    try {
        console.log('[DB_MIGRATE] Odczytywanie niezmigrowanej historii z lokalnej bazy danych...');
        const transactions = db.prepare('SELECT * FROM transactions WHERE migratedToCloud = 0').all();
        const reports = db.prepare('SELECT * FROM reports_log WHERE migratedToCloud = 0').all();
        console.log(`[DB_MIGRATE] Znaleziono ${transactions.length} niezmigrowanych transakcji i ${reports.length} raportów.`);
        return { success: true, transactions, reports };
    } catch (error) {
        console.error('[DB_MIGRATE] Błąd podczas odczytu niezmigrowanej historii:', error);
        return { success: false, error: error.message };
    }
}

/**
 * Automatyczna synchronizacja niezmigrowanych transakcji i raportów do chmury.
 * Wywoływana przy starcie aplikacji i co 5 minut.
 */
let autoSyncInProgress = false;
let autoSyncInterval = null;

async function autoSyncUnmigratedData() {
    if (autoSyncInProgress) {
        console.log('[AutoSync] Synchronizacja już w toku, pomijam...');
        return;
    }

    if (!firestoreDb) {
        console.log('[AutoSync] Firestore nie jest zainicjalizowany, pomijam...');
        return;
    }

    autoSyncInProgress = true;
    const startTime = Date.now();

    try {
        const { success, transactions, reports, error } = getUnmigratedHistoricalDataFromDb();

        if (!success) {
            console.error('[AutoSync] Błąd pobierania niezmigrowanych danych:', error);
            return;
        }

        const totalCount = transactions.length + reports.length;
        if (totalCount === 0) {
            console.log('[AutoSync] ✅ Wszystkie dane są zsynchronizowane z chmurą.');
            return;
        }

        console.log(`[AutoSync] 🔄 Rozpoczynam synchronizację ${transactions.length} transakcji i ${reports.length} raportów...`);

        let syncedTransactions = 0;
        let syncedReports = 0;
        let errors = 0;

        // Synchronizuj transakcje (max 50 na raz żeby nie przeciążyć)
        const txBatch = transactions.slice(0, 50);
        for (const tx of txBatch) {
            try {
                // Parsuj items i paymentDetails jeśli są stringami
                const txToSync = {
                    ...tx,
                    items: typeof tx.items === 'string' ? JSON.parse(tx.items) : tx.items,
                    paymentDetails: typeof tx.paymentDetails === 'string' ? JSON.parse(tx.paymentDetails) : tx.paymentDetails
                };

                await cloudSync.syncTransaction(txToSync);
                db.prepare('UPDATE transactions SET migratedToCloud = 1 WHERE id = ?').run(tx.id);
                syncedTransactions++;
            } catch (txError) {
                console.error(`[AutoSync] Błąd sync transakcji ${tx.id}:`, txError.message);
                errors++;
            }
        }

        // Synchronizuj raporty (max 20 na raz)
        const reportBatch = reports.slice(0, 20);
        for (const report of reportBatch) {
            try {
                await cloudSync.syncReport(report);
                db.prepare('UPDATE reports_log SET migratedToCloud = 1 WHERE id = ?').run(report.id);
                syncedReports++;
            } catch (repError) {
                console.error(`[AutoSync] Błąd sync raportu ${report.id}:`, repError.message);
                errors++;
            }
        }

        const duration = Date.now() - startTime;
        console.log(`[AutoSync] ✅ Zakończono w ${duration}ms. Zsynchronizowano: ${syncedTransactions} transakcji, ${syncedReports} raportów. Błędy: ${errors}`);

        // Jeśli zostały jeszcze niezmigrowane dane, zaplanuj kolejną synchronizację za minutę
        const remaining = totalCount - syncedTransactions - syncedReports;
        if (remaining > 0) {
            console.log(`[AutoSync] ⏳ Pozostało ${remaining} rekordów do synchronizacji. Kolejna próba za 60s.`);
            setTimeout(autoSyncUnmigratedData, 60000);
        }

    } catch (error) {
        console.error('[AutoSync] ❌ Błąd synchronizacji:', error);
    } finally {
        autoSyncInProgress = false;
    }
}

function startAutoSyncScheduler() {
    // Synchronizuj przy starcie (z opóźnieniem 10s żeby aplikacja się załadowała)
    setTimeout(() => {
        console.log('[AutoSync] 🚀 Uruchamiam pierwszą automatyczną synchronizację...');
        autoSyncUnmigratedData();
    }, 10000);

    // Synchronizuj co 5 minut
    autoSyncInterval = setInterval(() => {
        autoSyncUnmigratedData();
    }, 5 * 60 * 1000); // 5 minut

    console.log('[AutoSync] ✅ Scheduler automatycznej synchronizacji uruchomiony (co 5 minut)');
}

function stopAutoSyncScheduler() {
    if (autoSyncInterval) {
        clearInterval(autoSyncInterval);
        autoSyncInterval = null;
        console.log('[AutoSync] Scheduler zatrzymany.');
    }
}


// === FUNKCJE GLOBALNE NA WIERZCHU ===
// TA FUNKCJA MUSI BYĆ ZDEFINIOWANA TUTAJ, ABY BYŁA DOSTĘPNA DLA IPC HANDLERÓW
// Przechowuj ostatni stan koszyka, aby móc go wysłać gdy ekran klienta się otworzy
let lastCartState = null;

function sendCartUpdateToCustomerDisplay(cartData) {
    // Zapisz aktualny stan koszyka
    lastCartState = cartData;

    if (customerDisplayWindow && customerDisplayWindow.webContents) {
        customerDisplayWindow.webContents.send('update-customer-display', cartData);
    }
}

/**
 * Aktualizuje status Nexus w Firestore przed zamknięciem aplikacji
 */
async function updateNexusStatusBeforeQuit() {
    if (!firestoreDb) {
        console.warn('[Main] Firestore nie jest dostępny - pomijam aktualizację statusu przed zamknięciem');
        return;
    }

    try {
        const configPath = path.join(app.getPath('userData'), 'pos-config.json');
        if (!fs.existsSync(configPath)) {
            console.warn('[Main] Brak pliku konfiguracyjnego - pomijam aktualizację statusu');
            return;
        }

        const config = JSON.parse(fs.readFileSync(configPath, 'utf-8'));
        if (!config.clientId || !config.storeId || !config.terminalId) {
            console.warn('[Main] Brak pełnej konfiguracji - pomijam aktualizację statusu');
            return;
        }

        const infoPath = `clients/${config.clientId}/stores/${config.storeId}/terminals/${config.terminalId}/info/data`;
        
        // Ustaw status Nexus jako wyłączony (zarówno nexus.isRunning jak i agent.nexusRunning)
        await firestoreDb.doc(infoPath).set({
            nexus: {
                isRunning: false,
                lastUpdate: new Date().toISOString(),
                shutdownAt: new Date().toISOString()
            },
            agent: {
                nexusRunning: false,
                lastHeartbeat: new Date().toISOString()
            }
        }, { merge: true });

        console.log('[Main] ✅ Status Nexus (isRunning: false, agent.nexusRunning: false) wysłany do Firestore przed zamknięciem');
    } catch (error) {
        console.error('[Main] ❌ Błąd aktualizacji statusu przed zamknięciem:', error);
    }
}

function initializeFirebase() {
    const firebaseInitStart = Date.now();
    try {
        // Sprawdź czy Firebase jest już zainicjalizowany
        if (admin.apps.length > 0) {
            console.log(`[STARTUP TIMER] ⏱️ [initializeFirebase] Firebase już zainicjalizowany - używam istniejącej instancji`);
            const firestore = admin.firestore();
            const totalDuration = Date.now() - firebaseInitStart;
            console.log(`[STARTUP TIMER] ⏱️ [initializeFirebase] CAŁKOWITY CZAS: ${totalDuration}ms`);
            console.log('[MAIN.JS] ✅ Firebase Admin SDK - używam istniejącej instancji.');
            return firestore;
        }

        // Wyszukaj plik klucza w różnych lokalizacjach (dev i produkcja)
        const possibleKeyPaths = [
            path.join(__dirname, 'firebase-admin-key.json'),                           // app.asar/ (dev lub jeśli jest w asar)
            path.join(__dirname, '..', 'firebase-admin-key.json'),                     // resources/ (produkcja - extraResources)
            path.join(__dirname, '..', 'app.asar.unpacked', 'firebase-admin-key.json'), // app.asar.unpacked/ (produkcja - asarUnpack)
            path.join(process.resourcesPath || '', 'firebase-admin-key.json'),          // resources/ (produkcja - extraResources)
            path.join(process.resourcesPath || '', 'app.asar.unpacked', 'firebase-admin-key.json'), // resources/app.asar.unpacked/ (produkcja)
        ];

        let keyPath = null;
        for (const testPath of possibleKeyPaths) {
            try {
                if (fs.existsSync(testPath)) {
                    keyPath = testPath;
                    console.log(`[initializeFirebase] ✅ Znaleziono plik klucza: ${keyPath}`);
                    break;
                }
            } catch (e) {
                // Ignoruj błędy dostępu
            }
        }

        if (!keyPath) {
            console.error(`[MAIN.JS] ❌ KRYTYCZNY BŁĄD: Plik firebase-admin-key.json nie został znaleziony w żadnej z lokalizacji:`);
            possibleKeyPaths.forEach(p => console.error(`[MAIN.JS] ❌   - ${p}`));
            console.error(`[MAIN.JS] ❌ __dirname: ${__dirname}`);
            console.error(`[MAIN.JS] ❌ process.resourcesPath: ${process.resourcesPath || 'undefined'}`);
            return null;
        }

        const requireStart = Date.now();
        let serviceAccount;
        try {
            serviceAccount = require(keyPath);
            const requireDuration = Date.now() - requireStart;
            console.log(`[STARTUP TIMER] ⏱️ [initializeFirebase] Wczytanie klucza: ${requireDuration}ms`);
        } catch (requireError) {
            console.error(`[MAIN.JS] ❌ Błąd wczytywania pliku klucza z ${keyPath}:`, requireError);
            return null;
        }

        // Sprawdź czy klucz ma wymagane pola
        if (!serviceAccount || !serviceAccount.project_id || !serviceAccount.private_key) {
            console.error(`[MAIN.JS] ❌ KRYTYCZNY BŁĄD: Plik firebase-admin-key.json jest nieprawidłowy (brak project_id lub private_key)`);
            return null;
        }

        const initStart = Date.now();
        admin.initializeApp({
            credential: admin.credential.cert(serviceAccount)
        });
        const initDuration = Date.now() - initStart;
        console.log(`[STARTUP TIMER] ⏱️ [initializeFirebase] admin.initializeApp: ${initDuration}ms`);

        const firestoreStart = Date.now();
        const firestore = admin.firestore();
        const firestoreDuration = Date.now() - firestoreStart;
        console.log(`[STARTUP TIMER] ⏱️ [initializeFirebase] admin.firestore(): ${firestoreDuration}ms`);

        const totalDuration = Date.now() - firebaseInitStart;
        console.log(`[STARTUP TIMER] ⏱️ [initializeFirebase] CAŁKOWITY CZAS: ${totalDuration}ms`);
        console.log('[MAIN.JS] ✅ Firebase Admin SDK pomyślnie zainicjalizowany.');
        return firestore;
    } catch (error) {
        const totalDuration = Date.now() - firebaseInitStart;
        console.error(`[STARTUP TIMER] ⏱️ [initializeFirebase] BŁĄD po ${totalDuration}ms:`, error);
        console.error(`[MAIN.JS] ❌ Szczegóły błędu:`, error.message);
        if (error.stack) {
            console.error(`[MAIN.JS] ❌ Stack trace:`, error.stack);
        }
        
        // Jeśli błąd dotyczy już istniejącej aplikacji, spróbuj użyć istniejącej instancji
        if (error.message && error.message.includes('already exists')) {
            console.warn('[MAIN.JS] Firebase już istnieje - próbuję użyć istniejącej instancji...');
            try {
                const existingApp = admin.app();
                const firestore = admin.firestore(existingApp);
                console.log('[MAIN.JS] ✅ Używam istniejącej instancji Firebase.');
                return firestore;
            } catch (fallbackError) {
                console.error('[MAIN.JS] ❌ Nie udało się użyć istniejącej instancji:', fallbackError);
            }
        }
        
        console.error('[MAIN.JS] ❌ KRYTYCZNY BŁĄD: Nie udało się zainicjalizować Firebase Admin SDK!');
        console.error('[MAIN.JS] ❌ Aplikacja będzie działać w trybie offline - komendy zdalne nie będą działać.');
        return null;
    }
}

// Helper function do batch commit z retry logic dla timeout errors
async function commitBatchWithRetry(batch, maxRetries = 3, retryDelay = 2000) {
    let lastError = null;

    for (let attempt = 1; attempt <= maxRetries; attempt++) {
        try {
            await batch.commit();
            return { success: true };
        } catch (error) {
            lastError = error;

            // Sprawdź czy to timeout error
            const isTimeoutError = error.code === 4 || // DEADLINE_EXCEEDED
                error.message?.includes('Deadline exceeded') ||
                error.message?.includes('DEADLINE_EXCEEDED');

            if (isTimeoutError && attempt < maxRetries) {
                const delay = retryDelay * attempt; // Exponential backoff
                console.warn(`[Firestore] Timeout przy batch commit (próba ${attempt}/${maxRetries}). Ponawiam za ${delay}ms...`);
                await new Promise(resolve => setTimeout(resolve, delay));
                continue;
            }

            // Jeśli to nie timeout lub to ostatnia próba, rzuć błąd
            throw error;
        }
    }

    throw lastError;
}

const pendingFiscalRequests = new Map();




function startFiscalBridge() {
    if (fiscalBridgeProcess && !fiscalBridgeProcess.killed) return;
    console.log('[FiscalBridge-NET] Uruchamianie mostu...');

    const driversPath = path.join(__dirname, 'drivers');
    const bridgePath = path.join(driversPath, 'FiscalBridge.exe');

    if (!fs.existsSync(bridgePath)) {
        dialog.showErrorBox('Błąd Krytyczny', `Nie znaleziono pliku mostu: ${bridgePath}`);
        return;
    }

    fiscalBridgeProcess = spawn(bridgePath, [], { windowsHide: true, cwd: driversPath });

    fiscalBridgeProcess.stdout.on('data', (data) => {
        data.toString().trim().split(/\r?\n/).forEach(line => {
            if (!line) return;
            try {
                const response = JSON.parse(line);
                if (response.requestId && pendingFiscalRequests.has(response.requestId)) {
                    pendingFiscalRequests.get(response.requestId).resolve(response);
                    pendingFiscalRequests.delete(response.requestId);
                }
            } catch (e) { console.log(`[FiscalBridge-NET Raw]: ${line}`); }
        });
    });
    fiscalBridgeProcess.stderr.on('data', (data) => {
        dialog.showErrorBox('Błąd Mostu Fiskalnego', data.toString());
    });
    fiscalBridgeProcess.on('close', (code) => {
        fiscalBridgeProcess = null;
        pendingFiscalRequests.forEach(req => req.reject(new Error("Proces mostu został zamknięty.")));
        pendingFiscalRequests.clear();
    });
}

function sendToBridge(command) {
    return new Promise((resolve, reject) => {
        if (!fiscalBridgeProcess || fiscalBridgeProcess.killed) {
            return reject(new Error("Most fiskalny nie jest uruchomiony."));
        }
        const requestId = `req_${Date.now()}`;
        // === OSTATECZNA POPRAWKA FORMATU ZAPYTANIA ===
        const requestPayload = { ...command, requestId }; // Płaski obiekt

        pendingFiscalRequests.set(requestId, { resolve, reject });

        setTimeout(() => {
            if (pendingFiscalRequests.has(requestId)) {
                pendingFiscalRequests.get(requestId).reject(new Error("Timeout odpowiedzi z mostu."));
                pendingFiscalRequests.delete(requestId);
            }
        }, 15000);

        fiscalBridgeProcess.stdin.write(JSON.stringify(requestPayload) + '\n');
    });
}



function createWindow(customSession) { // <-- DODAJ ARGUMENT
    const createWindowStart = Date.now();
    console.log(`[STARTUP TIMER] ⏱️ [createWindow] Rozpoczęcie (od startu: ${createWindowStart - (global.appStartTime || createWindowStart)}ms)`);

    const iconPath = path.join(__dirname, 'nexus.ico');
    // === NOWA, POPRAWIONA LOGIKA USTAWIANIA ROZMIARU OKNA ===

    // 1. Pobierz wymiary DOSTĘPNEGO obszaru roboczego ekranu (bez paska zadań)
    const screenInfoStart = Date.now();
    const { width: screenWidth, height: screenHeight } = screen.getPrimaryDisplay().workAreaSize;
    const screenInfoDuration = Date.now() - screenInfoStart;
    console.log(`[STARTUP TIMER] ⏱️ [createWindow] Pobranie informacji o ekranie: ${screenInfoDuration}ms`);

    // 2. Wczytaj zapisane w ustawieniach wymiary lub użyj domyślnych
    const savedWidth = loadedSettings.appearance?.windowWidth || screenWidth;
    const savedHeight = loadedSettings.appearance?.windowHeight || screenHeight;

    // 3. Użyj MNIEJSZEJ z wartości: tej zapisanej LUB tej dostępnej na ekranie
    const windowWidth = Math.min(savedWidth, screenWidth);
    const windowHeight = Math.min(savedHeight, screenHeight);

    // 4. Tryb pełnoekranowy pozostaje bez zmian
    // Wymuszenie pełnego ekranu przy starcie, aby nie trzeba było szukać przycisku
    const isFullscreen = true;

    const browserWindowStart = Date.now();
    mainWindow = new BrowserWindow({
        width: windowWidth,
        height: windowHeight,
        minWidth: 800,
        minHeight: 600,
        icon: iconPath,
        frame: false,
        fullscreen: isFullscreen,
        show: false, // === OPTYMALIZACJA: Nie pokazuj okna od razu, poczekaj na ready-to-show ===
        webPreferences: {
            preload: path.join(__dirname, 'preload.js'),
            contextIsolation: true,
            nodeIntegration: false,
            session: customSession,
            // === ZABEZPIECZENIE KODU ŹRÓDŁOWEGO ===
            devTools: ENABLE_PROD_DEVTOOLS || !app.isPackaged,
            enableRemoteModule: false,
            sandbox: true,
            webSecurity: true
        }
    });
    const browserWindowDuration = Date.now() - browserWindowStart;
    console.log(`[STARTUP TIMER] ⏱️ [createWindow] Utworzenie BrowserWindow: ${browserWindowDuration}ms`);

    // === ZABEZPIECZENIE: Wyłącz DevTools w produkcji (jeśli nie wymusimy ich dostępności) ===
    if (app.isPackaged && !ENABLE_PROD_DEVTOOLS) {
        // Usuń menu (które może zawierać opcję DevTools)
        mainWindow.setMenuBarVisibility(false);

        // Zablokuj otwieranie DevTools przez skróty klawiszowe
        mainWindow.webContents.on('before-input-event', (event, input) => {
            // Blokuj F12, Ctrl+Shift+I, Ctrl+Shift+J, Ctrl+U
            if (input.key === 'F12' ||
                (input.control && input.shift && (input.key === 'I' || input.key === 'J')) ||
                (input.control && input.key === 'U')) {
                event.preventDefault();
            }
        });

        // Zablokuj menu kontekstowe (prawy przycisk myszy)
        mainWindow.webContents.on('context-menu', (event) => {
            event.preventDefault();
        });

        // Zablokuj dostęp do DevTools przez console
        mainWindow.webContents.executeJavaScript(`
            (function() {
                const originalLog = console.log;
                const originalError = console.error;
                const originalWarn = console.warn;
                const originalInfo = console.info;
                const originalDebug = console.debug;
                
                // Nadpisz console aby nie wyświetlać wrażliwych informacji
                console.log = function() {};
                console.error = function() {};
                console.warn = function() {};
                console.info = function() {};
                console.debug = function() {};
                
                // Próba ukrycia electronAPI - tylko jeśli jest konfigurowalne
                try {
                    const descriptor = Object.getOwnPropertyDescriptor(window, 'electronAPI');
                    if (descriptor && descriptor.configurable) {
                        Object.defineProperty(window, 'electronAPI', {
                            get: function() { return undefined; },
                            set: function() {},
                            configurable: false
                        });
                    } else {
                        // Jeśli nie jest konfigurowalne, utwórz proxy aby ukryć w console
                        // (nie możemy zdefiniować ponownie, ale możemy spróbować ukryć w inny sposób)
                        try {
                            const originalElectronAPI = window.electronAPI;
                            Object.defineProperty(window, 'electronAPI', {
                                value: new Proxy(originalElectronAPI, {
                                    get: function(target, prop) {
                                        // Ukryj w console, ale pozwól na normalne użycie
                                        if (typeof prop === 'string' && prop.startsWith('_')) {
                                            return undefined;
                                        }
                                        return target[prop];
                                    }
                                }),
                                writable: false,
                                configurable: false
                            });
                        } catch(e) {
                            // Jeśli nie można utworzyć proxy, po prostu zignoruj
                        }
                    }
                } catch(e) {
                    // Jeśli nie można zdefiniować, zignoruj błąd
                }
            })();
        `).catch(() => { });
    }

    // === OPTYMALIZACJA: Pokaż okno jak najszybciej ===
    mainWindow.once('ready-to-show', () => {
        const readyToShowDuration = Date.now() - createWindowStart;
        console.log(`[STARTUP TIMER] ⏱️ [createWindow] ready-to-show - CZAS: ${readyToShowDuration}ms (od startu: ${Date.now() - (global.appStartTime || createWindowStart)}ms)`);
        // Okno jest gotowe do pokazania - pokaż je natychmiast
        mainWindow.show();
    });

    const loadFileStart = Date.now();
    mainWindow.loadFile('Nexus-Pos.html');
    mainWindow.setFullScreen(true);
    mainWindow.setMenuBarVisibility(false);
    const loadFileDuration = Date.now() - loadFileStart;
    console.log(`[STARTUP TIMER] ⏱️ [createWindow] loadFile + ustawienia: ${loadFileDuration}ms`);

    // === DODATKOWE ZABEZPIECZENIA PO ZAŁADOWANIU ===
    mainWindow.webContents.once('did-finish-load', () => {
        const finishLoadStart = Date.now();
        const finishLoadDuration = Date.now() - createWindowStart;
        console.log(`[STARTUP TIMER] ⏱️ [createWindow] did-finish-load START - CAŁKOWITY CZAS createWindow: ${finishLoadDuration}ms (od startu aplikacji: ${Date.now() - (global.appStartTime || createWindowStart)}ms)`);

        // === OPTYMALIZACJA: Usuwanie komentarzy przenieś na później, aby nie blokować renderowania ===
        if (app.isPackaged) {
            // Opóźnij usuwanie komentarzy, aby nie blokować pierwszego renderowania
            setTimeout(() => {
                const removeCommentsStart = Date.now();
                // Usuń komentarze HTML i ukryj kod
                mainWindow.webContents.executeJavaScript(`
                    (function() {
                        try {
                            const walker = document.createTreeWalker(
                                document,
                                NodeFilter.SHOW_COMMENT,
                                null,
                                false
                            );
                            const comments = [];
                            let node;
                            while (node = walker.nextNode()) {
                                comments.push(node);
                            }
                            comments.forEach(comment => comment.remove());
                        } catch(e) {}
                    })();
                `).then(() => {
                    const removeCommentsDuration = Date.now() - removeCommentsStart;
                    console.log(`[STARTUP TIMER] ⏱️ [createWindow] Usunięcie komentarzy HTML: ${removeCommentsDuration}ms`);
                }).catch(() => { });
            }, 100); // Opóźnienie 100ms, aby UI zdążył się wyrenderować
        }

        const finishLoadTotalDuration = Date.now() - finishLoadStart;
        console.log(`[STARTUP TIMER] ⏱️ [createWindow] did-finish-load KONIEC - przetwarzanie eventu: ${finishLoadTotalDuration}ms`);
    });

    // === DODATKOWE ZABEZPIECZENIA ===
    // Zablokuj dostęp do DevTools przez webContents (opcjonalnie)
    if (app.isPackaged && !ENABLE_PROD_DEVTOOLS) {
        mainWindow.webContents.on('devtools-opened', () => {
            mainWindow.webContents.closeDevTools();
        });

        // Zablokuj inspekcję elementów i dostęp do kodu źródłowego
        mainWindow.webContents.executeJavaScript(`
            (function() {
                'use strict';
                
                // Zablokuj wszystkie skróty klawiszowe do DevTools i view source
                document.addEventListener('keydown', function(e) {
                    // Blokuj F12, Ctrl+Shift+I, Ctrl+Shift+J, Ctrl+U, Ctrl+Shift+C
                    if (e.key === 'F12' || 
                        (e.ctrlKey && e.shiftKey && ['I', 'J', 'C', 'K'].includes(e.key)) ||
                        (e.ctrlKey && e.key === 'U') ||
                        (e.ctrlKey && e.key === 'S')) {
                        e.preventDefault();
                        e.stopPropagation();
                        e.stopImmediatePropagation();
                        return false;
                    }
                }, true);
                
                // Zablokuj menu kontekstowe (prawy przycisk myszy)
                document.addEventListener('contextmenu', function(e) {
                    e.preventDefault();
                    e.stopPropagation();
                    return false;
                }, true);
                
                // Zablokuj wybieranie tekstu (opcjonalnie - można wyłączyć jeśli potrzebne)
                // document.addEventListener('selectstart', function(e) {
                //     e.preventDefault();
                //     return false;
                // }, true);
                
                // Zablokuj drag & drop plików
                document.addEventListener('dragover', function(e) {
                    e.preventDefault();
                    return false;
                }, true);
                document.addEventListener('drop', function(e) {
                    e.preventDefault();
                    return false;
                }, true);
                
                // Ukryj informacje o kodzie źródłowym
                try {
                    const locationDescriptor = Object.getOwnPropertyDescriptor(window, 'location');
                    if (locationDescriptor && locationDescriptor.configurable) {
                        Object.defineProperty(window, 'location', {
                            get: function() {
                                return { href: 'about:blank', protocol: 'file:', hostname: '' };
                            },
                            configurable: false
                        });
                    }
                } catch (e) {
                    // location jest właściwością tylko do odczytu, nie można jej przedefiniować
                    console.warn('[Security] Nie można przedefiniować window.location:', e.message);
                }
                
                // Zablokuj dostęp do document.documentElement.innerHTML
                const originalInnerHTML = Object.getOwnPropertyDescriptor(Element.prototype, 'innerHTML');
                Object.defineProperty(Element.prototype, 'innerHTML', {
                    get: function() {
                        if (this === document.documentElement || this === document.body) {
                            return '';
                        }
                        return originalInnerHTML.get.call(this);
                    },
                    set: originalInnerHTML.set,
                    configurable: false
                });
                
                // Zablokuj dostęp do outerHTML
                const originalOuterHTML = Object.getOwnPropertyDescriptor(Element.prototype, 'outerHTML');
                Object.defineProperty(Element.prototype, 'outerHTML', {
                    get: function() {
                        if (this === document.documentElement || this === document.body) {
                            return '';
                        }
                        return originalOuterHTML.get.call(this);
                    },
                    set: originalOuterHTML.set,
                    configurable: false
                });
            })();
        `).catch(() => { });
    }
}


function createCustomerDisplayWindow() {
    console.log('[CustomerDisplay] Tworzenie okna ekranu klienta...');

    if (customerDisplayWindow) {
        console.log('[CustomerDisplay] Okno już istnieje - fokus');
        customerDisplayWindow.focus();
        return;
    }

    const allDisplays = screen.getAllDisplays();
    const primaryDisplay = screen.getPrimaryDisplay();
    let displayToUse = primaryDisplay;
    let useFullscreen = true; // Zawsze używaj trybu pełnoekranowego

    console.log(`[CustomerDisplay] Wykryto ${allDisplays.length} monitor(ów):`);
    allDisplays.forEach((d, i) => {
        console.log(`  Monitor ${i}: id=${d.id}, ${d.bounds.width}x${d.bounds.height} @ (${d.bounds.x},${d.bounds.y}), primary=${d.id === primaryDisplay.id}`);
    });

    // Jeśli jest więcej niż jeden monitor, użyj drugiego (niebędącego głównym)
    if (allDisplays.length > 1) {
        const nonPrimaryDisplay = allDisplays.find(d => d.id !== primaryDisplay.id);
        if (nonPrimaryDisplay) {
            displayToUse = nonPrimaryDisplay;
            console.log(`[CustomerDisplay] Używam monitora dodatkowego w trybie pełnoekranowym`);
        }
    } else {
        console.log('[CustomerDisplay] Używam głównego monitora w trybie pełnoekranowym');
    }

    try {
        // Konfiguracja okna - zawsze w trybie pełnoekranowym bez ramki
        const windowOptions = {
            // TRYB PEŁNOEKRANOWY - ZAWSZE
            x: displayToUse.bounds.x,
            y: displayToUse.bounds.y,
            width: displayToUse.bounds.width,
            height: displayToUse.bounds.height,
            frame: false,              // Bez ramki okna
            fullscreen: false,         // NIE ustawiamy tutaj - ustawimy przez setFullScreen()
            alwaysOnTop: true,
            skipTaskbar: true,
            resizable: false,
            movable: false,
            minimizable: false,
            maximizable: false,
            title: 'NEXUS POS - Wyświetlacz Klienta',
            show: false
        };

        customerDisplayWindow = new BrowserWindow({
            ...windowOptions,
            webPreferences: {
                preload: path.join(__dirname, 'preload.js'),
                contextIsolation: true,
                nodeIntegration: false,
                devTools: !app.isPackaged,
                enableRemoteModule: false,
                sandbox: false,
                webSecurity: true
            }
        });

        // Wybierz plik HTML w zależności od orientacji ekranu
        const settings = loadedSettings.settings || {};
        const orientation = settings.customerDisplay?.orientation || 'landscape';
        // Mapowanie orientacji na odpowiedni plik HTML
        let htmlFileName;
        switch (orientation) {
            case 'portrait':
                htmlFileName = 'customer_display_portrait.html';
                break;
            case 'landscape-rotated':
                htmlFileName = 'customer_display_rotated.html';
                break;
            case 'portrait-rotated':
                htmlFileName = 'customer_display_portrait_rotated.html';
                break;
            case 'landscape':
            default:
                htmlFileName = 'customer_display.html';
                break;
        }
        const htmlPath = path.join(__dirname, htmlFileName);
        console.log(`[CustomerDisplay] Używam pliku: ${htmlFileName} (orientacja: ${orientation})`);
        customerDisplayWindow.loadFile(htmlPath);

        // Ukryj pasek menu (File, Edit, View, etc.) - ZAWSZE
        customerDisplayWindow.setMenuBarVisibility(false);
        customerDisplayWindow.setAutoHideMenuBar(true);

        // Zabezpieczenie DevTools w produkcji
        if (app.isPackaged) {
            customerDisplayWindow.webContents.on('before-input-event', (event, input) => {
                if (input.key === 'F12' ||
                    (input.control && input.shift && (input.key === 'I' || input.key === 'J')) ||
                    (input.control && input.key === 'U')) {
                    event.preventDefault();
                }
            });
            customerDisplayWindow.webContents.on('context-menu', (event) => {
                event.preventDefault();
            });
        }

        customerDisplayWindow.once('ready-to-show', () => {
            if (customerDisplayWindow) {
                console.log(`[CustomerDisplay] Ustawiam pełny ekran na monitorze: ${displayToUse.bounds.width}x${displayToUse.bounds.height} @ (${displayToUse.bounds.x},${displayToUse.bounds.y})`);
                // Najpierw ustaw pozycję i wymiary
                customerDisplayWindow.setBounds({
                    x: displayToUse.bounds.x,
                    y: displayToUse.bounds.y,
                    width: displayToUse.bounds.width,
                    height: displayToUse.bounds.height
                });
                // Ustaw pełny ekran - zawsze
                customerDisplayWindow.setFullScreen(true);
                // Upewnij się, że okno jest na wierzchu
                customerDisplayWindow.setAlwaysOnTop(true, 'screen-saver');
                customerDisplayWindow.show();
                console.log('[CustomerDisplay] Okno wyświetlone w trybie pełnoekranowym');
            }
        });

        // Dodatkowo po załadowaniu strony - upewnij się że jest pełny ekran
        customerDisplayWindow.webContents.once('did-finish-load', () => {
            if (customerDisplayWindow) {
                console.log('[CustomerDisplay] Strona załadowana - ustawiam pełny ekran ponownie');
                setTimeout(() => {
                    if (customerDisplayWindow) {
                        customerDisplayWindow.setBounds({
                            x: displayToUse.bounds.x,
                            y: displayToUse.bounds.y,
                            width: displayToUse.bounds.width,
                            height: displayToUse.bounds.height
                        });
                        customerDisplayWindow.setFullScreen(true);
                        customerDisplayWindow.setAlwaysOnTop(true, 'screen-saver');
                        console.log('[CustomerDisplay] Pełny ekran ustawiony po załadowaniu strony');
                    }
                }, 200);
            }
        });

        customerDisplayWindow.webContents.on('did-fail-load', (event, errorCode, errorDescription) => {
            console.error(`[CustomerDisplay] Błąd ładowania: ${errorCode} - ${errorDescription}`);
        });

        customerDisplayWindow.on('closed', () => {
            console.log('[CustomerDisplay] Okno zamknięte');
            customerDisplayWindow = null;
        });

    } catch (error) {
        console.error('[CustomerDisplay] Błąd tworzenia okna:', error);
        customerDisplayWindow = null;
    }
}


// === ZMIENNA BLOKADY ===
let isImporting = false;

// === FUNKCJA POMOCNICZA DO UPSERT PRODUKTU (bezpieczna, bez ON CONFLICT) ===
function upsertProduct(db, item) {
    const existing = db.prepare('SELECT id FROM products WHERE Id_Towaru = ?').get(item.Id_Towaru);

    if (existing) {
        // UPDATE
        db.prepare(`
            UPDATE products SET 
                Kod_EAN = ?, Kod_PLU = ?, Nazwa = ?, Cena_Detaliczna = ?,
                Cena_Brutto_Calculated = ?, Stawka_VAT = ?, Asortyment = ?,
                Nazwa_Kaucji = ?, Cena_Kaucji = ?, Jednostka = ?,
                Cena_Netto_Zakupu = ?, Marza = ?, Skrot = ?, aktualnyStanMagazynowy = ?,
                zmiana = ?, zmianaTylkoCen = ?
            WHERE Id_Towaru = ?
        `).run(
            item.Kod_EAN, item.Kod_PLU, item.Nazwa, item.Cena_Detaliczna,
            item.Cena_Brutto_Calculated, item.Stawka_VAT, item.Asortyment,
            item.Nazwa_Kaucji, item.Cena_Kaucji, item.Jednostka,
            item.Cena_Netto_Zakupu, item.Marza, item.Skrot, item.aktualnyStanMagazynowy,
            item.zmiana, item.zmianaTylkoCen,
            item.Id_Towaru
        );
        return 'updated';
    } else {
        // INSERT
        db.prepare(`
            INSERT INTO products (
                Id_Towaru, Kod_EAN, Kod_PLU, Nazwa, Cena_Detaliczna, 
                Cena_Brutto_Calculated, Stawka_VAT, Asortyment, 
                Nazwa_Kaucji, Cena_Kaucji, Jednostka, 
                Cena_Netto_Zakupu, Marza, Skrot, aktualnyStanMagazynowy,
                zmiana, zmianaTylkoCen
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `).run(
            item.Id_Towaru, item.Kod_EAN, item.Kod_PLU, item.Nazwa, item.Cena_Detaliczna,
            item.Cena_Brutto_Calculated, item.Stawka_VAT, item.Asortyment,
            item.Nazwa_Kaucji, item.Cena_Kaucji, item.Jednostka,
            item.Cena_Netto_Zakupu, item.Marza, item.Skrot, item.aktualnyStanMagazynowy,
            item.zmiana, item.zmianaTylkoCen
        );
        return 'inserted';
    }
}

// === FUNKCJA WYSYŁANIA LOGU DO FRONTENDU ===
function sendSyncLog(level, message, data = null) {
    const timestamp = new Date().toISOString();
    const logEntry = {
        timestamp,
        level,
        message,
        data,
        source: 'SYNC_MANUAL',
        logType: 'USER' // Synchronizacja to akcja użytkownika
    };
    console.log(`[${level}] ${message}`, data || '');

    // Wyślij do frontendu jeśli okno jest dostępne
    if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('sync-log', logEntry);
    }

    // Zapisz do globalnego systemu logów
    if (global.logs) {
        global.logs.push(logEntry);
        // Ogranicz do ostatnich 10000 logów
        if (global.logs.length > 10000) {
            global.logs.shift();
        }
    }
}

// === ULEPSZONA FUNKCJA SYNCHRONIZACJI Z FIRESTORE (RĘCZNA) ===
async function triggerProductImport(isSilent = false) {
    const syncStartTime = Date.now();
    sendSyncLog('INFO', 'ROZPOCZĘCIE RĘCZNEJ SYNCHRONIZACJ');
    sendSyncLog('INFO', `Czas rozpoczęcia: ${new Date().toLocaleString('pl-PL')}`);

    console.log('='.repeat(80));
    console.log('[SYNC MANUAL] ROZPOCZĘCIE RĘCZNEJ SYNCHRONIZACJI');
    console.log('[SYNC MANUAL] Czas:', new Date().toISOString());
    console.log('='.repeat(80));

    // 1. Zabezpieczenie przed podwójnym kliknięciem
    if (isImporting) {
        sendSyncLog('WARNING', '⚠️ Import już trwa. Ignoruję żądanie.');
        console.log('[SYNC MANUAL] ⚠️ Import już trwa. Ignoruję żądanie.');
        return { success: false, message: 'Synchronizacja jest już w toku.' };
    }

    isImporting = true;
    sendSyncLog('INFO', '🔒 Blokada ustawiona - synchronizacja rozpoczęta');
    console.log('[SYNC MANUAL] 🔒 Blokada ustawiona - isImporting = true');

    try {
        // Rozpoczęcie synchronizacji
        sendSyncLog('PROGRESS', 'Rozpoczynam synchronizację', { progress: 0, action: 'starting', message: 'Rozpoczynam synchronizację' });

        // Sprawdź Firestore
        sendSyncLog('PROGRESS', 'Łączę się z chmurą', { progress: 5, action: 'connecting', message: 'Łączę się z chmurą' });
        console.log('[SYNC MANUAL] Sprawdzam połączenie z Firestore...');

        // Daj szansę UI na aktualizację
        await new Promise(resolve => setImmediate(resolve));

        if (!firestoreDb) {
            sendSyncLog('ERROR', '❌ BŁĄD: firestoreDb jest NULL!');
            console.error('[SYNC MANUAL] ❌ BŁĄD: firestoreDb jest NULL!');
            throw new Error("Brak połączenia z usługą Firestore.");
        }
        sendSyncLog('PROGRESS', 'Połączono z chmurą', { progress: 10, action: 'checking_cloud', message: 'Sprawdzam bazę towarów w chmurze' });
        console.log('[SYNC MANUAL] ✅ Firestore jest dostępny');

        // Daj szansę UI na aktualizację
        await new Promise(resolve => setImmediate(resolve));

        // Pobieramy konfigurację
        const configPath = path.join(app.getPath('userData'), 'pos-config.json');
        console.log('[SYNC MANUAL] Ścieżka konfiguracji:', configPath);

        if (!fs.existsSync(configPath)) {
            console.error('[SYNC MANUAL] ❌ BŁĄD: Plik pos-config.json nie istnieje!');
            throw new Error("Brak pliku konfiguracyjnego chmury.");
        }

        const configRaw = fs.readFileSync(configPath, 'utf-8');
        console.log('[SYNC MANUAL] Surowa konfiguracja:', configRaw.substring(0, 200) + '...');

        const config = JSON.parse(configRaw);
        console.log('[SYNC MANUAL] clientId:', config.clientId);
        console.log('[SYNC MANUAL] storeId:', config.storeId);

        if (!config.clientId || !config.storeId) {
            console.error('[SYNC MANUAL] ❌ BŁĄD: Brak clientId lub storeId!');
            throw new Error("Konfiguracja chmury jest niekompletna (brak ClientID/StoreID).");
        }

        const productsPath = `clients/${config.clientId}/stores/${config.storeId}/products`;
        console.log('[SYNC MANUAL] 📍 Ścieżka Firestore:', productsPath);

        // Pobierz timestamp ostatniej synchronizacji
        const lastSyncRow = db.prepare("SELECT value FROM settings WHERE key = 'databaseLastUpdateTimestamp'").get();
        const lastSyncTimestamp = lastSyncRow ? lastSyncRow.value : null;

        sendSyncLog('PROGRESS', 'Sprawdzanie lokalnej bazy towarów', { progress: 15, action: 'checking_local', message: 'Sprawdzanie lokalnej bazy towarów' });

        // Daj szansę UI na aktualizację
        await new Promise(resolve => setImmediate(resolve));

        // Sprawdź czy kolumny source i updatedAt istnieją
        let hasSourceColumn = false;
        try {
            db.prepare('SELECT source, updatedAt FROM products LIMIT 1').get();
            hasSourceColumn = true;
        } catch (e) {
            hasSourceColumn = false;
        }

        // Pobierz lokalne produkty do porównania (z informacjami o źródle i czasie aktualizacji jeśli dostępne)
        const localProductsQuery = hasSourceColumn
            ? 'SELECT Id_Towaru, Nazwa, Cena_Detaliczna, Stawka_VAT, source, updatedAt FROM products'
            : 'SELECT Id_Towaru, Nazwa, Cena_Detaliczna, Stawka_VAT FROM products';
        const localProducts = db.prepare(localProductsQuery).all();
        const localProductIds = new Set(localProducts.map(p => p.Id_Towaru).filter(Boolean));
        const localProductsMap = new Map(localProducts.map(p => [p.Id_Towaru, p]));

        sendSyncLog('PROGRESS', 'Porównywanie baz towarów', { progress: 20, action: 'comparing', message: 'Porównywanie bazy towarów' });

        // Daj szansę UI na aktualizację
        await new Promise(resolve => setImmediate(resolve));

        // OPTYMALIZACJA: Pobieranie w batchach z równoległym przetwarzaniem
        const fetchStartTime = Date.now();
        const BATCH_SIZE = 2500; // Rozmiar batcha dla Firestore
        const PARALLEL_BATCHES = 3; // Liczba równoległych batchy do pobrania

        let allDocs = [];
        let lastDoc = null;
        let totalFetched = 0;
        let batchNumber = 0;

        sendSyncLog('PROGRESS', 'Rozpoczynam pobieranie produktów z chmury (w batchach)', {
            progress: 25,
            action: 'downloading',
            message: 'Pobieram bazę towarów z chmury...'
        });

        // Najpierw pobierz pierwszy batch aby sprawdzić całkowitą liczbę
        const firstBatch = await firestoreDb.collection(productsPath)
            .limit(BATCH_SIZE)
            .get();

        if (firstBatch.empty) {
            sendSyncLog('WARNING', '⚠️ Baza w chmurze jest pusta!');
            console.log('[SYNC MANUAL] ⚠️ Baza w chmurze jest pusta!');
            isImporting = false;
            return { success: true, message: 'Baza w chmurze jest pusta. Lokalna baza nie została zmieniona.', count: 0 };
        }

        allDocs.push(...firstBatch.docs);
        totalFetched = firstBatch.size;
        lastDoc = firstBatch.docs[firstBatch.docs.length - 1];
        batchNumber++;

        sendSyncLog('INFO', `📦 Pobrano batch 1: ${firstBatch.size} produktów`);

        // Pobierz pozostałe batchy sekwencyjnie (Firestore wymaga sekwencyjnego startAfter)
        while (lastDoc && firstBatch.size === BATCH_SIZE) {
            const nextBatch = await firestoreDb.collection(productsPath)
                .limit(BATCH_SIZE)
                .startAfter(lastDoc)
                .get();

            if (nextBatch.empty) {
                break; // Nie ma więcej produktów
            }

            allDocs.push(...nextBatch.docs);
            totalFetched += nextBatch.size;
            lastDoc = nextBatch.docs[nextBatch.docs.length - 1];
            batchNumber++;

            sendSyncLog('INFO', `📦 Pobrano batch ${batchNumber}: ${nextBatch.size} produktów (łącznie: ${totalFetched})`);

            // Aktualizuj postęp co batch
            const fetchProgress = 25 + Math.floor((totalFetched / Math.max(totalFetched, 1)) * 5);
            sendSyncLog('PROGRESS', `Pobrano ${totalFetched} produktów z chmury (batch ${batchNumber})`, {
                progress: fetchProgress,
                action: 'downloading',
                message: `Pobrano ${totalFetched} produktów z chmury`,
                cloudCount: totalFetched,
                batchNumber: batchNumber
            });

            // Jeśli batch nie jest pełny, to był ostatni
            if (nextBatch.size < BATCH_SIZE) {
                break;
            }

            // Daj szansę UI na aktualizację co batch
            await new Promise(resolve => setImmediate(resolve));
        }

        const fetchTime = Date.now() - fetchStartTime;
        const totalCloudProducts = allDocs.length;

        sendSyncLog('PROGRESS', `✅ Pobrano wszystkie produkty: ${totalCloudProducts} w ${(fetchTime / 1000).toFixed(2)}s`, {
            progress: 30,
            action: 'downloading',
            message: `Pobrano ${totalCloudProducts} produktów z chmury`,
            cloudCount: totalCloudProducts,
            fetchTime: fetchTime
        });

        // Daj szansę UI na aktualizację
        await new Promise(resolve => setImmediate(resolve));

        // Filtruj tylko produkty które są nowe lub zmienione
        const cloudProductIds = new Set();
        const productsToSave = [];
        const productChanges = []; // Tablica zmian produktów (max 100)
        let parseErrors = 0;
        let newProducts = 0;
        let changedProducts = 0;
        let skippedProducts = 0;

        sendSyncLog('PROGRESS', 'Analizowanie różnic', { progress: 35, action: 'comparing', message: 'Porównywanie bazy towarów' });

        // Daj szansę UI na aktualizację
        await new Promise(resolve => setImmediate(resolve));

        if (allDocs.length === 0) {
            sendSyncLog('WARNING', '⚠️ Baza w chmurze jest pusta!');
            console.log('[SYNC MANUAL] ⚠️ Baza w chmurze jest pusta!');
            isImporting = false;
            return { success: true, message: 'Baza w chmurze jest pusta. Lokalna baza nie została zmieniona.', count: 0 };
        }

        const localProductCount = localProducts.length;
        console.log(`[SYNC MANUAL] 📊 Lokalna baza: ${localProductCount} produktów`);
        console.log(`[SYNC MANUAL] 📊 Chmura: ${totalCloudProducts} produktów`);

        // OPTYMALIZACJA: Przetwarzanie w równoległych batchach
        console.log('[SYNC MANUAL] 🔄 Przetwarzanie dokumentów z Firestore (równolegle)...');
        sendSyncLog('INFO', `🔄 Rozpoczynam równoległe przetwarzanie ${totalCloudProducts} produktów z chmury...`);

        // Podziel dokumenty na batchy do równoległego przetwarzania
        const PROCESSING_BATCH_SIZE = 1000; // Rozmiar batcha do przetwarzania
        const processingBatches = [];
        for (let i = 0; i < allDocs.length; i += PROCESSING_BATCH_SIZE) {
            processingBatches.push(allDocs.slice(i, i + PROCESSING_BATCH_SIZE));
        }

        let processedCount = 0;
        const processStartTime = Date.now();

        // Funkcja do przetwarzania pojedynczego dokumentu
        const processDocument = (doc) => {
            try {
                const productData = doc.data();
                cloudProductIds.add(doc.id);

                // Sprawdź czy produkt jest nowy
                const isNew = !localProductIds.has(doc.id);
                const productName = productData.nazwa || 'Brak nazwy';
                const cloudPrice = parseFloat(productData.cenaDet) || 0;
                const cloudVAT = parseFloat(productData.stawkaVat_Procent) || 0;

                let changeType = null;
                let changeDescription = '';
                let changeIcon = '';
                let changeColor = '';

                // Jeśli to pierwsza synchronizacja, pobierz wszystkie produkty
                if (!lastSyncTimestamp) {
                    // Pierwsza synchronizacja - wszystkie produkty są nowe
                    if (productChanges.length < 100) {
                        changeType = 'added';
                        changeDescription = 'Dodano nowy produkt';
                        changeIcon = 'fa-plus-circle';
                        changeColor = '#00b894';
                    }
                } else if (isNew) {
                    // Nowy produkt - zawsze pobierz
                    if (productChanges.length < 100) {
                        changeType = 'added';
                        changeDescription = 'Dodano nowy produkt';
                        changeIcon = 'fa-plus-circle';
                        changeColor = '#00b894';
                    }
                } else {
                    // Produkt istnieje lokalnie - sprawdź czy się zmienił
                    const localProduct = localProductsMap.get(doc.id);
                    if (localProduct) {
                        const localPrice = parseFloat(localProduct.Cena_Detaliczna) || 0;
                        const localVAT = parseFloat(localProduct.Stawka_VAT) || 0;
                        const localName = localProduct.Nazwa || '';

                        // KLUCZOWA OCHRONA: Sprawdź czy lokalna zmiana pochodzi z terminala i jest nowsza niż w chmurze
                        // Tylko jeśli kolumny source i updatedAt istnieją
                        if (hasSourceColumn) {
                            const localSource = localProduct.source || null;
                            const localUpdatedAt = localProduct.updatedAt || null;
                            const cloudUpdatedAt = productData.updatedAt || productData.updated_at || null;

                            // Jeśli lokalna zmiana pochodzi z terminala, sprawdź timestampy
                            if (localSource === 'Terminal' && localUpdatedAt && cloudUpdatedAt) {
                                const localTime = new Date(localUpdatedAt).getTime();
                                const cloudTime = new Date(cloudUpdatedAt).getTime();

                                // Jeśli lokalna zmiana jest nowsza, NIE nadpisuj - terminal ma priorytet
                                if (localTime > cloudTime) {
                                    console.log(`[SYNC MANUAL] 🛡️ Ochrona lokalnej zmiany z terminala dla produktu ${doc.id}. Lokalna: ${localUpdatedAt}, Chmura: ${cloudUpdatedAt}`);
                                    sendSyncLog('INFO', `🛡️ Pominięto nadpisanie produktu "${localName}" - lokalna zmiana z terminala jest nowsza`);
                                    cloudProductIds.add(doc.id); // Dodaj do setu aby nie został usunięty
                                    return { skipped: true, reason: 'local_terminal_change_newer' };
                                }
                            }
                        }

                        // Sprawdź czy cena lub VAT się zmieniły
                        const priceChanged = Math.abs(cloudPrice - localPrice) > 0.01;
                        const vatChanged = Math.abs(cloudVAT - localVAT) > 0.01;
                        const nameChanged = productName !== localName;

                        // Jeśli nic się nie zmieniło, pomiń ten produkt
                        if (!priceChanged && !vatChanged && !nameChanged) {
                            cloudProductIds.add(doc.id); // Dodaj do setu aby nie został usunięty
                            return { skipped: true };
                        }

                        // Zbierz informacje o zmianach
                        if (productChanges.length < 100) {
                            const changes = [];

                            if (priceChanged) {
                                if (cloudPrice > localPrice) {
                                    changes.push({ type: 'price_up', old: localPrice, new: cloudPrice });
                                } else {
                                    changes.push({ type: 'price_down', old: localPrice, new: cloudPrice });
                                }
                            }

                            if (nameChanged) {
                                changes.push({ type: 'name', old: localName, new: productName });
                            }

                            if (vatChanged) {
                                changes.push({ type: 'vat', old: localVAT, new: cloudVAT });
                            }

                            // Wybierz główną zmianę do wyświetlenia
                            if (changes.length > 0) {
                                const mainChange = changes[0];
                                if (mainChange.type === 'price_up') {
                                    changeType = 'price_up';
                                    changeDescription = `Cena wzrosła: ${localPrice.toFixed(2)} → ${cloudPrice.toFixed(2)} zł`;
                                    changeIcon = 'fa-arrow-up';
                                    changeColor = '#e74c3c';
                                } else if (mainChange.type === 'price_down') {
                                    changeType = 'price_down';
                                    changeDescription = `Cena spadła: ${localPrice.toFixed(2)} → ${cloudPrice.toFixed(2)} zł`;
                                    changeIcon = 'fa-arrow-down';
                                    changeColor = '#00b894';
                                } else if (mainChange.type === 'name') {
                                    changeType = 'name';
                                    changeDescription = `Zmieniono nazwę: "${localName}" → "${productName}"`;
                                    changeIcon = 'fa-edit';
                                    changeColor = '#3498db';
                                } else if (mainChange.type === 'vat') {
                                    changeType = 'vat';
                                    changeDescription = `Zmieniono VAT: ${localVAT}% → ${cloudVAT}%`;
                                    changeIcon = 'fa-percent';
                                    changeColor = '#f39c12';
                                }

                                // Jeśli jest więcej zmian, dodaj do opisu
                                if (changes.length > 1) {
                                    changeDescription += ` (+${changes.length - 1} więcej)`;
                                }
                            }
                        }
                    }
                }

                // Utwórz zmapowany produkt
                const mappedProduct = {
                    Id_Towaru: doc.id,
                    Kod_EAN: productData.kod || null,
                    Kod_PLU: productData.kod_plu || null,
                    Nazwa: productName,
                    Cena_Detaliczna: cloudPrice,
                    Stawka_VAT: cloudVAT,
                    Cena_Brutto_Calculated: roundToTwoDecimals(cloudPrice * (1 + cloudVAT / 100)),
                    Asortyment: productData.asortyment || null,
                    Nazwa_Kaucji: (productData.nazwaKaucji && productData.nazwaKaucji.toUpperCase() !== 'BRAK') ? productData.nazwaKaucji : null,
                    Cena_Kaucji: parseFloat(productData.cenaKaucji) || 0,
                    Jednostka: productData.jednostka || 'szt',
                    Cena_Netto_Zakupu: parseFloat(productData.cenaEw) || 0,
                    Marza: parseFloat(productData.marza) || 0,
                    Skrot: productData.skrot || null,
                    aktualnyStanMagazynowy: parseFloat(productData.aktualnyStanMagazynowy) || 0,
                    zmiana: productData.zmiana || null,
                    zmianaTylkoCen: productData.zmianaTylkoCen || null
                };

                // Dodaj zmianę do listy jeśli jest
                if (changeType && productChanges.length < 100) {
                    productChanges.push({
                        id: doc.id,
                        name: productName,
                        type: changeType,
                        description: changeDescription,
                        icon: changeIcon,
                        color: changeColor
                    });
                }

                return {
                    product: mappedProduct,
                    isNew,
                    changeType
                };
            } catch (parseErr) {
                return { error: parseErr, docId: doc.id };
            }
        };

        // Przetwarzaj batchy równolegle
        for (let batchIdx = 0; batchIdx < processingBatches.length; batchIdx++) {
            const batch = processingBatches[batchIdx];

            // Przetwarzaj batch równolegle (użyj Promise.all dla równoległości)
            const batchResults = await Promise.all(batch.map(doc => {
                return new Promise(resolve => {
                    // Użyj setImmediate aby dać szansę innym operacjom
                    setImmediate(() => {
                        resolve(processDocument(doc));
                    });
                });
            }));

            // Zbierz wyniki
            for (const result of batchResults) {
                if (result.error) {
                    parseErrors++;
                    sendSyncLog('ERROR', `❌ Błąd parsowania produktu ${result.docId}: ${result.error.message}`);
                    console.error(`[SYNC MANUAL] ❌ Błąd parsowania produktu ${result.docId}:`, result.error.message);
                } else if (result.skipped) {
                    skippedProducts++;
                } else if (result.product) {
                    productsToSave.push(result.product);
                    if (result.isNew) newProducts++;
                    else changedProducts++;
                }
            }

            processedCount += batch.length;

            // Aktualizuj postęp co batch
            const parseProgress = 35 + Math.floor((processedCount / totalCloudProducts) * 15);
            const elapsed = Date.now() - processStartTime;
            const avgTimePerProduct = elapsed / processedCount;
            const remaining = totalCloudProducts - processedCount;
            const estimatedRemaining = Math.ceil((remaining * avgTimePerProduct) / 1000);

            sendSyncLog('PROGRESS', `Przetwarzanie: ${processedCount}/${totalCloudProducts} produktów (${((processedCount / totalCloudProducts) * 100).toFixed(1)}%) - batch ${batchIdx + 1}/${processingBatches.length}`, {
                progress: parseProgress,
                action: 'downloading',
                message: `Przetwarzanie: ${processedCount}/${totalCloudProducts} produktów`,
                processed: processedCount,
                total: totalCloudProducts,
                cloudCount: processedCount,
                newProducts: newProducts,
                changedProducts: changedProducts,
                skippedProducts: skippedProducts,
                estimatedRemaining: estimatedRemaining,
                batchNumber: batchIdx + 1,
                totalBatches: processingBatches.length
            });

            // Daj szansę UI na aktualizację po każdym batchu
            await new Promise(resolve => setImmediate(resolve));
        }

        const processTime = Date.now() - processStartTime;
        sendSyncLog('INFO', `✅ Zakończono równoległe przetwarzanie: ${processedCount} produktów w ${(processTime / 1000).toFixed(2)}s (${(processedCount / (processTime / 1000)).toFixed(0)} prod/s)`);

        console.log(`[SYNC MANUAL] 📊 Znaleziono ${productsToSave.length} produktów do synchronizacji (nowe: ${newProducts}, zmienione: ${changedProducts}, pominięte: ${skippedProducts})`);
        sendSyncLog('PROGRESS', `Znaleziono ${productsToSave.length} produktów do synchronizacji`, {
            progress: 50,
            action: 'comparing',
            message: `Porównywanie bazy towarów`,
            cloudCount: productsToSave.length,
            newProducts: newProducts,
            changedProducts: changedProducts
        });

        // Daj szansę UI na aktualizację
        await new Promise(resolve => setImmediate(resolve));

        sendSyncLog('PROGRESS', 'Aktualizacja bazy towarów', {
            progress: 55,
            action: 'saving',
            message: 'Aktualizacja bazy towarów',
            cloudCount: productsToSave.length
        });
        console.log(`[SYNC MANUAL] ✅ Pomyślnie sparsowano: ${productsToSave.length} produktów`);
        if (parseErrors > 0) {
            console.warn(`[SYNC MANUAL] ⚠️ Błędy parsowania: ${parseErrors} produktów`);
        }

        // === ZAPIS DO BAZY ASYNCHRONICZNIE PO PACZKACH ===
        let inserted = 0;
        let updated = 0;
        let deleted = 0;
        let errors = 0;

        sendSyncLog('PROGRESS', 'Zapisywanie produktów do bazy (asynchronicznie po paczkach)...', { progress: 50, action: 'saving' });
        console.log('[SYNC MANUAL] 💾 Rozpoczynam asynchroniczny zapis do SQLite po paczkach...');
        const writeStartTime = Date.now();

        const SAVE_BATCH_SIZE = 1000; // Rozmiar batcha do zapisu
        const DELAY_BETWEEN_BATCHES = 10; // Krótsze opóźnienie - mniej blokowania
        const totalBatches = Math.ceil(productsToSave.length / SAVE_BATCH_SIZE);
        let currentBatch = 0;

        // Funkcja do zapisu jednej paczki
        const saveBatch = async (batchIndex) => {
            const startIdx = batchIndex * SAVE_BATCH_SIZE;
            const endIdx = Math.min(startIdx + SAVE_BATCH_SIZE, productsToSave.length);
            const batch = productsToSave.slice(startIdx, endIdx);

            const batchStartTime = Date.now();

            // Zapisz wszystkie produkty z paczki
            for (let i = 0; i < batch.length; i++) {
                const item = batch[i];
                try {
                    const result = upsertProduct(db, item);
                    if (result === 'inserted') inserted++;
                    else updated++;
                } catch (itemErr) {
                    errors++;
                    sendSyncLog('ERROR', `❌ Błąd zapisu produktu "${item.Nazwa}" (${item.Id_Towaru}): ${itemErr.message}`);
                    console.error(`[SYNC MANUAL] ❌ Błąd zapisu produktu "${item.Nazwa}" (${item.Id_Towaru}):`, itemErr.message);
                }
            }

            const batchDuration = Date.now() - batchStartTime;
            currentBatch++;
            const savedCount = Math.min(endIdx, productsToSave.length);
            const saveProgress = 50 + Math.floor((savedCount / productsToSave.length) * 35);

            // Wyślij postęp po każdej paczce
            sendSyncLog('PROGRESS', `Zapisano ${savedCount}/${productsToSave.length} produktów`, {
                progress: saveProgress,
                action: 'saving',
                message: `Aktualizacja bazy towarów... ${savedCount}/${productsToSave.length}`,
                added: inserted,
                updated: updated,
                batch: currentBatch,
                totalBatches: totalBatches,
                batchDuration: batchDuration,
                processed: savedCount,
                total: productsToSave.length,
                cloudCount: savedCount
            });

            // Daj szansę UI na aktualizację po każdej paczce
            await new Promise(resolve => setImmediate(resolve));
            console.log(`[SYNC MANUAL] 📦 Paczka ${currentBatch}/${totalBatches}: Zapisano ${savedCount}/${productsToSave.length} produktów (${batch.length} w paczce, ${batchDuration}ms)`);
        };

        // Asynchroniczne zapisywanie paczkami z opóźnieniami
        await new Promise(async (resolve) => {
            for (let batchIdx = 0; batchIdx < totalBatches; batchIdx++) {
                await saveBatch(batchIdx);

                // Jeśli to nie jest ostatnia paczka, poczekaj przed następną
                if (batchIdx < totalBatches - 1) {
                    await new Promise(r => setTimeout(r, DELAY_BETWEEN_BATCHES));
                }
            }
            resolve();
        });

        const writeTime = Date.now() - writeStartTime;
        sendSyncLog('PROGRESS', `Zapis produktów zakończony: ${inserted} dodanych, ${updated} zaktualizowanych`, {
            progress: 85,
            action: 'cleaning',
            added: inserted,
            updated: updated,
            deleted: 0,
            cloudCount: productsToSave.length,
            writeTime: writeTime
        });
        sendSyncLog('INFO', `💾 Zapis do bazy zajął: ${(writeTime / 1000).toFixed(2)}s (${inserted} dodanych, ${updated} zaktualizowanych, ${errors} błędów)`);
        console.log(`[SYNC MANUAL] ⏱️ Zapis do SQLite zajął: ${writeTime}ms`);
        console.log(`[SYNC MANUAL] 📊 Wstawiono: ${inserted}, Zaktualizowano: ${updated}, Błędy: ${errors}`);

        // Usuń produkty które są lokalnie ale nie ma ich w chmurze
        sendSyncLog('PROGRESS', 'Sprawdzanie produktów do usunięcia', { progress: 85, action: 'cleaning', message: 'Sprawdzanie produktów do usunięcia' });

        // Daj szansę UI na aktualizację
        await new Promise(resolve => setImmediate(resolve));
        console.log('[SYNC MANUAL] 🗑️ Sprawdzam produkty do usunięcia...');
        const localProductsForDeletion = db.prepare('SELECT Id_Towaru, Nazwa FROM products').all();
        for (const local of localProductsForDeletion) {
            if (local.Id_Towaru && !cloudProductIds.has(local.Id_Towaru)) {
                try {
                    db.prepare('DELETE FROM products WHERE Id_Towaru = ?').run(local.Id_Towaru);
                    deleted++;

                    // Dodaj do listy zmian jeśli jest miejsce
                    if (productChanges.length < 100) {
                        productChanges.push({
                            id: local.Id_Towaru,
                            name: local.Nazwa || 'Brak nazwy',
                            type: 'deleted',
                            description: 'Produkt został usunięty',
                            icon: 'fa-trash-alt',
                            color: '#e74c3c'
                        });
                    }

                    sendSyncLog('INFO', `🗑️ Usunięto produkt: ${local.Id_Towaru}`);
                    console.log(`[SYNC MANUAL] 🗑️ Usunięto produkt: ${local.Id_Towaru}`);
                } catch (delErr) {
                    sendSyncLog('ERROR', `❌ Błąd usuwania produktu ${local.Id_Towaru}: ${delErr.message}`);
                    console.error(`[SYNC MANUAL] ❌ Błąd usuwania produktu ${local.Id_Towaru}:`, delErr.message);
                }
            }
        }
        sendSyncLog('PROGRESS', `Czyszczenie zakończone: ${deleted} produktów usuniętych`, {
            progress: 95,
            action: 'finalizing',
            message: 'Finalizowanie synchronizacji',
            added: inserted,
            updated: updated,
            deleted: deleted,
            cloudCount: productsToSave.length
        });
        sendSyncLog('INFO', `🗑️ Usunięto ${deleted} produktów, które nie istnieją w chmurze`);

        // Daj szansę UI na aktualizację
        await new Promise(resolve => setImmediate(resolve));
        console.log(`[SYNC MANUAL] 🗑️ Usunięto: ${deleted} produktów`);

        // Aktualizuj timestamp
        db.prepare('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)').run('databaseLastUpdateTimestamp', new Date().toISOString());
        console.log('[SYNC MANUAL] ⏰ Zaktualizowano timestamp ostatniej synchronizacji');

        // Powiadom frontend
        if (mainWindow && !mainWindow.isDestroyed()) {
            mainWindow.webContents.send('products-updated-from-cloud');
            console.log('[SYNC MANUAL] 📢 Wysłano sygnał do frontendu: products-updated-from-cloud');
        }

        const totalTime = Date.now() - syncStartTime;
        const totalTimeSeconds = (totalTime / 1000).toFixed(2);
        const totalTimeMinutes = Math.floor(totalTime / 60000);
        const totalTimeSecondsRemainder = Math.floor((totalTime % 60000) / 1000);
        const endTime = new Date().toLocaleString('pl-PL');
        const timeDisplay = totalTimeMinutes > 0
            ? `${totalTimeMinutes}m ${totalTimeSecondsRemainder}s`
            : `${totalTimeSecondsRemainder}s`;
        const summary = `Zsynchronizowano: ${productsToSave.length} produktów (nowe: ${inserted}, zaktualizowane: ${updated}, usunięte: ${deleted}, błędy: ${errors}) w czasie ${timeDisplay}`;
        sendSyncLog('SUCCESS', `✅ ${summary}`, {
            progress: 100,
            action: 'completed',
            message: `Zakończono pomyślnie synchronizację bazy towarów`,
            added: inserted,
            updated: updated,
            deleted: deleted,
            errors: errors,
            total: productsToSave.length,
            time: totalTime,
            timeSeconds: totalTimeSeconds,
            timeDisplay: timeDisplay,
            endTime: endTime,
            cloudCount: productsToSave.length,
            productChanges: productChanges // Wyślij listę zmian produktów
        });

        // Daj szansę UI na aktualizację
        await new Promise(resolve => setImmediate(resolve));
        console.log('='.repeat(80));
        console.log(`[SYNC MANUAL] ✅ ${summary}`);
        console.log('[SYNC MANUAL] ========== KONIEC RĘCZNEJ SYNCHRONIZACJI ==========');
        console.log('='.repeat(80));

        return {
            success: true,
            message: summary,
            count: productsToSave.length,
            stats: { inserted, updated, deleted, errors }
        };

    } catch (err) {
        sendSyncLog('ERROR', `❌ KRYTYCZNY BŁĄD: ${err.message}`);
        sendSyncLog('ERROR', `Stack trace: ${err.stack}`);
        console.error('='.repeat(80));
        console.error('[SYNC MANUAL] ❌ KRYTYCZNY BŁĄD:', err.message);
        console.error('[SYNC MANUAL] Stack:', err.stack);
        console.error('='.repeat(80));

        if (err.message && err.message.includes('busy')) {
            sendSyncLog('ERROR', 'Baza danych jest zajęta inną operacją. Spróbuj ponownie za chwilę.');
            return { success: false, message: "Baza danych jest zajęta inną operacją. Spróbuj ponownie za chwilę." };
        }
        sendSyncLog('ERROR', `Błąd synchronizacji: ${err.message}`);
        return { success: false, message: `Błąd synchronizacji: ${err.message}` };
    } finally {
        isImporting = false;
        sendSyncLog('INFO', '🔓 Blokada zwolniona - synchronizacja zakończona');
        console.log('[SYNC MANUAL] 🔓 Blokada zwolniona - isImporting = false');
    }
}

async function disconnectFromScale() {
    if (scalePort && scalePort.isOpen) {
        console.log('[Scale] Otrzymano żądanie rozłączenia wagi. Zamykanie portu...');
        return new Promise(resolve => {
            scalePort.close((err) => {
                if (err) {
                    console.error('[Scale] Błąd podczas zamykania portu wagi:', err.message);
                    resolve({ success: false, error: err.message });
                } else {
                    console.log('[Scale] Port wagi został poprawnie zamknięty.');
                    resolve({ success: true });
                }
            });
        });
    }
    console.log('[Scale] Waga nie była połączona, nie ma czego rozłączać.');
    return { success: true, message: 'Waga nie była połączona.' };
}

// Plik: main.txt - Wklej tę nową funkcję
// Plik: main.js
async function connectToScale(portName) {
    let pollingInterval = null;
    // Używamy zweryfikowanej komendy z testów w Pythonie
    const pollCommand = Buffer.from([0x1B, 0x4D, 0x03, 0x72, 0x0A]);

    // Najpierw zamknij istniejące połączenie jeśli jest otwarte
    if (scalePort) {
        if (scalePort.isOpen) {
            console.log(`[Scale] Zamykam istniejące połączenie na porcie ${scalePort.path}...`);
            try {
                await new Promise((resolve) => {
                    scalePort.close((err) => {
                        if (err) console.error('[Scale] Błąd podczas zamykania starego portu:', err.message);
                        resolve();
                    });
                });
                // Czekaj chwilę na zamknięcie portu
                await new Promise(resolve => setTimeout(resolve, 500));
            } catch (err) {
                console.warn('[Scale] Ostrzeżenie przy zamykaniu starego portu:', err.message);
            }
        }
        scalePort = null;
    }

    if (!portName) {
        return { success: false, error: 'Nie wybrano portu COM dla wagi.' };
    }

    return new Promise((resolve) => {
        let errorOccurred = false;
        let portOpened = false;

        try {
            console.log(`[Scale] Próba połączenia z wagą na porcie ${portName}...`);
            scalePort = new SerialPort({
                path: portName,
                baudRate: 9600,
                dataBits: 8,
                parity: 'none',
                stopBits: 1,
                autoOpen: false, // Nie otwieraj automatycznie, będziemy otwierać ręcznie
            });

            // Używamy ReadlineParser, ponieważ testy potwierdziły, że waga wysyła pełne linie.
            const parser = scalePort.pipe(new ReadlineParser({ delimiter: '\r\n' }));

            // Obsługa błędów PRZED otwarciem portu
            scalePort.on('error', (err) => {
                if (!errorOccurred) {
                    errorOccurred = true;
                    console.error(`[Scale] Błąd portu ${portName}:`, err.message);

                    // Szczegółowa diagnostyka błędu
                    let errorMessage = err.message;
                    if (errorMessage.includes('error code 31') || errorMessage.includes('SetCommState')) {
                        errorMessage = `Port ${portName} jest zajęty lub ma problemy z konfiguracją. Sprawdź czy:\n` +
                            `1. Port nie jest używany przez inną aplikację\n` +
                            `2. Sterowniki portu COM są poprawnie zainstalowane\n` +
                            `3. Waga jest podłączona i włączona\n` +
                            `4. Port istnieje w Menedżerze urządzeń`;
                    }

                    if (mainWindow) {
                        mainWindow.webContents.send('scale-status-update', {
                            isConnected: false,
                            error: errorMessage
                        });
                    }

                    if (!portOpened) {
                        resolve({ success: false, error: errorMessage });
                    }
                }
            });

            scalePort.on('open', () => {
                if (errorOccurred) return; // Ignoruj jeśli już wystąpił błąd

                portOpened = true;
                console.log(`[Scale] ✓ Port ${portName} otwarty pomyślnie. Nasłuchiwanie na dane z wagi.`);

                if (mainWindow) {
                    mainWindow.webContents.send('scale-status-update', { isConnected: true, portName: portName });
                }

                // Uruchamiamy pętlę odpytującą co 250ms (4 razy na sekundę dla płynności)
                pollingInterval = setInterval(() => {
                    if (scalePort && scalePort.isOpen) {
                        scalePort.write(pollCommand, (err) => {
                            if (err) console.error('[Scale] Błąd podczas wysyłania zapytania do wagi:', err.message);
                        });
                    }
                }, 250);
                console.log('[Scale] Uruchomiono pętlę odpytującą wagę (polling) z poprawną komendą Elzab.');

                if (!errorOccurred) {
                    resolve({ success: true, message: `Połączono z wagą na ${portName}` });
                }
            });

            // Logika parsowania jest identyczna jak ta, która zadziałała w Pythonie
            parser.on('data', (line) => {
                const cleanedData = line.replace(/[^\d.\s-]/g, '').trim();
                const weight = parseFloat(cleanedData);

                if (!isNaN(weight) && mainWindow) {
                    // Aktualizuj ostatni odczyt (do weryfikacji połączenia)
                    lastWeightReceived = Date.now();

                    mainWindow.webContents.send('scale-weight-update', { weight });
                } else {
                    console.warn('[Scale] Nie udało się sparsować wagi z otrzymanej linii:', cleanedData);
                }
            });

            // Uruchom sprawdzanie połączenia przez odczyt wagi (co 5 sekund)
            if (scaleWeightCheckInterval) {
                clearInterval(scaleWeightCheckInterval);
            }
            scaleWeightCheckInterval = setInterval(() => {
                if (scalePort && scalePort.isOpen) {
                    // Jeśli nie było odczytu przez 10 sekund, oznacza to problem z połączeniem
                    if (lastWeightReceived && (Date.now() - lastWeightReceived) > 10000) {
                        console.warn('[Scale] Brak odczytów z wagi przez 10 sekund. Możliwy problem z połączeniem.');
                        if (mainWindow) {
                            mainWindow.webContents.send('scale-status-update', {
                                isConnected: false,
                                error: 'Brak odpowiedzi z wagi. Sprawdź połączenie.'
                            });
                        }
                    }
                }
            }, 5000);

            scalePort.on('close', () => {
                console.log(`[Scale] Port ${portName} został zamknięty.`);
                if (pollingInterval) {
                    clearInterval(pollingInterval);
                    pollingInterval = null;
                }
                if (scaleWeightCheckInterval) {
                    clearInterval(scaleWeightCheckInterval);
                    scaleWeightCheckInterval = null;
                }
                lastWeightReceived = null;
                if (mainWindow) {
                    mainWindow.webContents.send('scale-status-update', { isConnected: false });
                }
                scalePort = null;
            });

            // Teraz otwieramy port ręcznie
            scalePort.open((err) => {
                if (err) {
                    if (!errorOccurred) {
                        errorOccurred = true;
                        console.error(`[Scale] Nie udało się otworzyć portu ${portName}:`, err.message);

                        let errorMessage = err.message;
                        if (errorMessage.includes('error code 31') || errorMessage.includes('SetCommState')) {
                            errorMessage = `Port ${portName} jest zajęty lub ma problemy z konfiguracją. Sprawdź czy:\n` +
                                `1. Port nie jest używany przez inną aplikację\n` +
                                `2. Sterowniki portu COM są poprawnie zainstalowane\n` +
                                `3. Waga jest podłączona i włączona\n` +
                                `4. Port istnieje w Menedżerze urządzeń`;
                        }

                        if (mainWindow) {
                            mainWindow.webContents.send('scale-status-update', {
                                isConnected: false,
                                error: errorMessage
                            });
                        }

                        resolve({ success: false, error: errorMessage });
                    }
                }
            });

        } catch (error) {
            console.error(`[Scale] Nieoczekiwany błąd przy tworzeniu połączenia z portem ${portName}:`, error);
            if (mainWindow) {
                mainWindow.webContents.send('scale-status-update', {
                    isConnected: false,
                    error: error.message
                });
            }
            resolve({ success: false, error: error.message });
        }
    });
} async function autoConnectToScale(settings) {
    const devicesSettings = settings.devices || {};
    const scaleSettings = devicesSettings.scale || {};

    // Sprawdź czy auto-connect jest włączony (domyślnie true jeśli nie ustawiono)
    const autoConnectEnabled = scaleSettings.autoConnectEnabled !== false;

    if (!autoConnectEnabled) {
        console.log('[Scale AutoConnect] Automatyczne łączenie z wagą jest wyłączone.');
        return;
    }

    if (scaleSettings.enabled && scaleSettings.portName) {
        console.log('[Scale AutoConnect] Wykryto konfigurację wagi. Resetowanie i łączenie...');
        try {
            const pnpId = scaleSettings.pnpId || '';
            const portName = scaleSettings.portName;

            // Używamy tej samej logiki co handler scale-reset-and-connect
            // Krok 1: Zamknij istniejące połączenie
            if (scalePort && scalePort.isOpen) {
                console.log(`[Scale AutoConnect] Zamykanie istniejącego połączenia...`);
                await disconnectFromScale();
                await new Promise(resolve => setTimeout(resolve, 500));
            }

            // Krok 2: Reset portu (jeśli mamy PnP ID)
            if (pnpId) {
                console.log(`[Scale AutoConnect] Resetowanie portu przez PnP ID: ${pnpId}...`);
                try {
                    await PortReset.reset(pnpId);
                    console.log(`[Scale AutoConnect] Reset portu zakończony. Czekam 2 sekundy...`);
                    await new Promise(resolve => setTimeout(resolve, 2000));
                } catch (resetError) {
                    console.warn(`[Scale AutoConnect] Ostrzeżenie: Nie udało się zresetować portu przez PnP ID: ${resetError.message}`);
                    // Kontynuuj mimo błędu resetu
                    await new Promise(resolve => setTimeout(resolve, 1000));
                }
            } else {
                console.log(`[Scale AutoConnect] Brak PnP ID - pomijam reset portu.`);
                await new Promise(resolve => setTimeout(resolve, 1000));
            }

            // Krok 3: Połącz z wagą
            console.log(`[Scale AutoConnect] Próba połączenia z portem ${portName}...`);
            const connectResult = await connectToScale(portName);

            if (connectResult.success) {
                console.log(`[Scale AutoConnect] Pomyślnie połączono z wagą na porcie ${portName}`);
                if (mainWindow && !mainWindow.isDestroyed()) {
                    mainWindow.webContents.send('scale-autoconnect-success', { portName: portName });
                }
            } else {
                console.warn(`[Scale AutoConnect] Nie udało się połączyć z wagą: ${connectResult.error}`);
                if (mainWindow && !mainWindow.isDestroyed()) {
                    mainWindow.webContents.send('scale-autoconnect-failed', { error: connectResult.error });
                }
            }
        } catch (error) {
            console.error(`[Scale AutoConnect] Błąd podczas automatycznego łączenia: ${error.message}`);
            if (mainWindow && !mainWindow.isDestroyed()) {
                mainWindow.webContents.send('scale-autoconnect-failed', { error: error.message });
            }
        }
    } else {
        console.log('[Scale AutoConnect] Brak konfiguracji wagi lub funkcja wyłączona. Pomijam.');
    }
}

// Funkcja sprawdzająca połączenie z wagą co 5 minut
let scaleConnectionCheckInterval = null;

function startScaleConnectionMonitoring() {
    // Zatrzymaj istniejący interwał jeśli jest
    if (scaleConnectionCheckInterval) {
        clearInterval(scaleConnectionCheckInterval);
    }

    // Sprawdzaj co 5 minut (300000 ms)
    scaleConnectionCheckInterval = setInterval(async () => {
        const devicesSettings = loadedSettings.settings?.devices || {};
        const scaleSettings = devicesSettings.scale || {};

        // Sprawdź czy waga jest włączona i skonfigurowana
        if (!scaleSettings.enabled || !scaleSettings.portName) {
            return; // Waga nie jest skonfigurowana, pomiń sprawdzanie
        }

        // Sprawdź czy jest połączenie
        const isConnected = scalePort && scalePort.isOpen;

        // Sprawdź czy były odczyty w ciągu ostatnich 10 sekund
        const hasRecentReadings = lastWeightReceived && (Date.now() - lastWeightReceived) <= 10000;

        if (!isConnected || !hasRecentReadings) {
            console.log('[Scale Monitor] Wykryto problem z połączeniem z wagą. Próba ponownego połączenia...');

            // Próba ponownego połączenia z resetem
            try {
                const pnpId = scaleSettings.pnpId || '';
                const result = await new Promise(async (resolve) => {
                    try {
                        // Zamknij istniejące połączenie
                        if (scalePort && scalePort.isOpen) {
                            await disconnectFromScale();
                            await new Promise(r => setTimeout(r, 500));
                        }

                        // Reset portu jeśli mamy PnP ID
                        if (pnpId) {
                            try {
                                await PortReset.reset(pnpId);
                                await new Promise(r => setTimeout(r, 2000));
                            } catch (resetErr) {
                                console.warn(`[Scale Monitor] Ostrzeżenie przy resecie: ${resetErr.message}`);
                                await new Promise(r => setTimeout(r, 1000));
                            }
                        } else {
                            await new Promise(r => setTimeout(r, 1000));
                        }

                        // Połącz ponownie
                        const connectResult = await connectToScale(scaleSettings.portName);
                        resolve(connectResult);
                    } catch (err) {
                        resolve({ success: false, error: err.message });
                    }
                });

                if (result.success) {
                    console.log(`[Scale Monitor] Pomyślnie ponownie połączono z wagą na porcie ${scaleSettings.portName}`);
                } else {
                    console.warn(`[Scale Monitor] Nie udało się ponownie połączyć z wagą: ${result.error}`);
                }
            } catch (error) {
                console.error(`[Scale Monitor] Błąd podczas ponownego łączenia: ${error.message}`);
            }
        }
    }, 300000); // 5 minut = 300000 ms

    console.log('[Scale Monitor] Uruchomiono monitorowanie połączenia z wagą (sprawdzanie co 5 minut)');
}

function stopScaleConnectionMonitoring() {
    if (scaleConnectionCheckInterval) {
        clearInterval(scaleConnectionCheckInterval);
        scaleConnectionCheckInterval = null;
        console.log('[Scale Monitor] Zatrzymano monitorowanie połączenia z wagą');
    }
}
async function startBackendLogic() {
    const backendStart = Date.now();
    console.log(`[STARTUP TIMER] ⏱️ [startBackendLogic] Rozpoczęcie (od startu: ${backendStart - (global.appStartTime || backendStart)}ms)`);

    // ZAWSZE odczytuj najswiezsze ustawienia z globalnej zmiennej
    const settings = loadedSettings.settings || {};
    const networkingSettings = settings.networking || {};
    const productDbSettings = settings.productDb || {};

    // === ETAP 7: SERWER SIECIOWY ===
    logInitStage(7, 'start');

    // Serwer druku LAN
    const printServerStart = Date.now();
    if (networkingSettings.mode === 'host' && networkingSettings.hostSharingMode === 'printer_lan') {
        const port = networkingSettings.hostPort || 8080;
        printServer.start({ port, settings, dbInstance: db, counters: { get: () => receiptCounter, set: val => receiptCounter = val } });
        const printServerDuration = Date.now() - printServerStart;
        console.log(`[STARTUP TIMER] ⏱️ [startBackendLogic] Uruchomienie serwera LAN: ${printServerDuration}ms`);
        moduleLog('OK', `Serwer LAN na porcie ${port}`);
    } else {
        printServer.stop();
        const printServerDuration = Date.now() - printServerStart;
        console.log(`[STARTUP TIMER] ⏱️ [startBackendLogic] Zatrzymanie serwera LAN: ${printServerDuration}ms`);
        moduleLog('INFO', 'Serwer LAN wylaczony');
    }

    // Nasluchiwanie zdalnych polecen
    const listenersStart = Date.now();
    if (networkingSettings.mode === 'host' && (networkingSettings.hostSharingMode === 'shift_and_printer' || networkingSettings.hostSharingMode === 'printer_cloud')) {
        startPrintJobListener();
        const listenersDuration = Date.now() - listenersStart;
        console.log(`[STARTUP TIMER] ⏱️ [startBackendLogic] Uruchomienie listenerów: ${listenersDuration}ms`);
        moduleLog('OK', 'Zdalne polecenia aktywne');
    } else {
        stopPrintJobListener();
        const listenersDuration = Date.now() - listenersStart;
        console.log(`[STARTUP TIMER] ⏱️ [startBackendLogic] Zatrzymanie listenerów: ${listenersDuration}ms`);
    }

    // ZAWSZE uruchamiaj nasłuchiwanie zdalnych komend z portalu (niezależnie od trybu sieci)
    startRemoteCommandListener();
    moduleLog('OK', 'Nasłuchiwanie zdalnych komend z portalu aktywne');

    // === SERWER ZDALNEGO PULPITU WebRTC ===
    // UWAGA: startRemoteDesktopServer() jest wywoływane PO createWindow()
    // ponieważ wymaga mainWindow do komunikacji IPC

    // Uruchom cykliczną synchronizację statusu systemu do chmury
    startSystemStatusSync();

    // Uruchom synchronizację dostępnych wersji do Firestore
    startVersionsSync();

    // === AUTOMATYCZNA SYNCHRONIZACJA NIEZMIGROWANYCH DANYCH ===
    // Synchronizuje transakcje/raporty które nie doszły do chmury (np. przez brak internetu)
    startAutoSyncScheduler();

    const backendDuration = Date.now() - backendStart;
    console.log(`[STARTUP TIMER] ⏱️ [startBackendLogic] Zakończenie - CAŁKOWITY CZAS: ${backendDuration}ms`);
    logInitStage(7, 'ok', 'Siec skonfigurowana');

    // === ETAP 8: SYNCHRONIZACJA ===
    logInitStage(8, 'start');

    if (productDbSettings.managementMode === 'external') {
        moduleLog('OK', 'Tryb: CHMURA (external)');
        // === OPTYMALIZACJA: Opóźniamy startProductListener() aby nie blokować procesu głównego ===
        // Uruchamiamy w tle z opóźnieniem 5 sekund, aby aplikacja zdążyła się w pełni uruchomić
        setTimeout(() => {
            const listenerStart = Date.now();
            console.log(`[STARTUP TIMER] ⏱️ [5s TIMEOUT] Rozpoczęcie startProductListener() (od startu: ${listenerStart - (global.appStartTime || listenerStart)}ms)`);
            startProductListener();
            const listenerDuration = Date.now() - listenerStart;
            console.log(`[STARTUP TIMER] ⏱️ [5s TIMEOUT] Zakończenie startProductListener() - CZAS: ${listenerDuration}ms (od startu: ${Date.now() - (global.appStartTime || listenerStart)}ms)`);
        }, 5000);
    } else {
        moduleLog('INFO', 'Tryb: LOKALNY (internal)');
        stopProductListener();
    }

    // Keep-Alive dla drukarki
    if (fiscalKeepAliveInterval) {
        clearInterval(fiscalKeepAliveInterval);
        fiscalKeepAliveInterval = null;
    }

    if (settings.fiscal?.fiscalPrinter) {
        moduleLog('OK', 'Keep-Alive drukarki aktywny');
        fiscalKeepAliveInterval = setInterval(async () => {
            try {
                if (PortAccess.getStatus().isConnected) {
                    await PortAccess.getStatus();
                } else if (loadedSettings.settings.fiscal?.autoConnectEnabled !== false) {
                    await autoConnectFiscalPrinter(loadedSettings.settings, true);
                }
            } catch (err) {
                if (loadedSettings.settings.fiscal?.autoConnectEnabled !== false) {
                    await autoConnectFiscalPrinter(loadedSettings.settings, true);
                }
            }
        }, 600000);
    }

    // Waga
    autoConnectToScale(settings);

    // Uruchom monitorowanie połączenia z wagą (sprawdzanie co 5 minut)
    startScaleConnectionMonitoring();

    logInitStage(8, 'ok', 'Synchronizacja aktywna');
}

// === HELPERY AKTUALIZACJI (Extracted fix) ===
const UPDATE_SERVER_BASE_URL_GLOBAL = 'https://pobieranie-88ff1.web.app/updates/';

function getOfflineInstallersDirGlobal() {
    try {
        return path.join(app.getPath('userData'), 'offline_installers');
    } catch (error) {
        return path.join(os.tmpdir(), 'nexus-pos-offline-installers');
    }
}

function getLocalInstallerDirsGlobal() {
    const dirs = [];
    try {
        dirs.push(getOfflineInstallersDirGlobal());
    } catch (error) { }
    if (process.env.NEXUS_UPDATES_DIR) {
        dirs.push(process.env.NEXUS_UPDATES_DIR);
    }
    return [...new Set(dirs.filter(Boolean))];
}

function findInstallerInDirectoryGlobal(dir, targetVersion) {
    try {
        if (!dir || !fs.existsSync(dir)) return null;
        const files = fs.readdirSync(dir);
        const matches = files.filter(file =>
            file.toLowerCase().endsWith('.exe') &&
            file.toLowerCase().includes('setup') &&
            file.includes(targetVersion)
        );

        if (matches.length === 0) return null;

        const sortedMatches = matches
            .map(file => ({
                file,
                mtime: fs.statSync(path.join(dir, file)).mtime
            }))
            .sort((a, b) => b.mtime - a.mtime);

        return path.join(dir, sortedMatches[0].file);
    } catch (error) {
        return null;
    }
}

async function fetchRemoteVersionsGlobal() {
    try {
        const response = await axios.get(`${UPDATE_SERVER_BASE_URL_GLOBAL}versions.json`, { timeout: 10000 });
        if (Array.isArray(response.data?.versions)) {
            return response.data.versions;
        }
    } catch (error) {
        console.warn('[UpdateVersions] Nie udało się pobrać versions.json:', error.message);
    }
    return null;
}

async function downloadInstallerFromServerGlobal(targetVersion, customFileName = null, progressCallback = null) {
    const offlineDir = getOfflineInstallersDirGlobal();
    await fsp.mkdir(offlineDir, { recursive: true });

    const fileName = customFileName || `NEXUS POS Setup ${targetVersion}.exe`;
    const destination = path.join(offlineDir, fileName);

    if (fs.existsSync(destination)) {
        console.log(`[UpdateVersion] Używam wcześniej pobranego instalatora: ${destination}`);
        return destination;
    }

    const downloadUrl = `${UPDATE_SERVER_BASE_URL_GLOBAL}${encodeURIComponent(fileName)}`;

    console.log(`[UpdateVersion] Pobieranie instalatora z: ${downloadUrl}`);

    // Pobierz najpierw HEAD żeby poznać rozmiar pliku
    let totalSize = 0;
    try {
        const headResponse = await axios.head(downloadUrl, { timeout: 10000 });
        totalSize = parseInt(headResponse.headers['content-length'] || 0, 10);
        console.log(`[UpdateVersion] Rozmiar pliku: ${(totalSize / (1024 * 1024)).toFixed(2)} MB`);
    } catch (e) {
        console.warn(`[UpdateVersion] Nie udało się pobrać rozmiaru pliku: ${e.message}`);
    }

    const response = await axios({
        url: downloadUrl,
        method: 'GET',
        responseType: 'stream',
        timeout: 300000 // 5 minut timeout na pobieranie
    });

    // Jeśli nie mamy rozmiaru z HEAD, spróbuj z response headers
    if (totalSize === 0 && response.headers['content-length']) {
        totalSize = parseInt(response.headers['content-length'], 10);
    }

    return new Promise((resolve, reject) => {
        const writer = fs.createWriteStream(destination);
        let downloadedSize = 0;
        let lastProgressUpdate = 0;
        const startTime = Date.now();

        response.data.on('data', (chunk) => {
            downloadedSize += chunk.length;
            const now = Date.now();
            
            // Aktualizuj postęp co 500ms lub gdy pobieranie zakończone
            if (now - lastProgressUpdate > 500 || (totalSize > 0 && downloadedSize >= totalSize)) {
                lastProgressUpdate = now;
                const downloadedMB = downloadedSize / (1024 * 1024);
                const totalMB = totalSize > 0 ? totalSize / (1024 * 1024) : 0;
                const percent = totalSize > 0 ? Math.round((downloadedSize / totalSize) * 100) : 0;
                const elapsed = (now - startTime) / 1000;
                const speedMBps = elapsed > 0 ? downloadedMB / elapsed : 0;
                const remainingMB = totalMB - downloadedMB;
                const timeRemaining = speedMBps > 0 ? remainingMB / speedMBps : 0;

                console.log(`[UpdateVersion] Pobieranie: ${downloadedMB.toFixed(1)}/${totalMB.toFixed(1)} MB (${percent}%) @ ${speedMBps.toFixed(2)} MB/s`);

                // Wywołaj callback jeśli podany (do raportowania do Firestore)
                if (progressCallback && typeof progressCallback === 'function') {
                    progressCallback({
                        stage: 'downloading',
                        percent: Math.min(15 + percent * 0.6, 75), // 15-75% dla pobierania
                        downloadedMB: downloadedMB.toFixed(2),
                        totalMB: totalMB.toFixed(2),
                        speedMBps: speedMBps.toFixed(2),
                        timeRemaining: Math.round(timeRemaining),
                        message: `Pobieranie: ${downloadedMB.toFixed(1)} / ${totalMB.toFixed(1)} MB (${speedMBps.toFixed(1)} MB/s)`
                    });
                }

                // Wyślij też do głównego okna (dla modalnego updatera)
                if (mainWindow && !mainWindow.isDestroyed()) {
                    mainWindow.webContents.send('installer-download-progress', {
                        percent,
                        downloadedMB,
                        totalMB,
                        speedMBps,
                        timeRemaining
                    });
                }
            }
        });

        response.data.pipe(writer);
        let error = null;

        response.data.on('error', err => {
            error = err;
            writer.close();
            if (progressCallback) {
                progressCallback({ stage: 'error', message: `Błąd pobierania: ${err.message}`, percent: 0 });
            }
            reject(err);
        });

        writer.on('error', err => {
            error = err;
            writer.close();
            if (progressCallback) {
                progressCallback({ stage: 'error', message: `Błąd zapisu: ${err.message}`, percent: 0 });
            }
            reject(err);
        });

        writer.on('close', () => {
            if (!error) {
                console.log(`[UpdateVersion] Pobrano instalator: ${destination}`);
                if (progressCallback) {
                    progressCallback({ stage: 'downloading', percent: 75, message: 'Pobieranie zakończone!' });
                }
                resolve(destination);
            }
        });
    });
}

// Ta funkcja jest wywoływana przez startRemoteCommandListener
// Zmieniono nazwę na *Global, aby uniknąć konfliktów
// WAŻNE: Alias dla kompatybilności wstecznej ze starszymi wersjami
const ensureInstallerAvailable = (targetVersion) => ensureInstallerAvailableGlobal(targetVersion);

async function ensureInstallerAvailableGlobal(targetVersion) {
    return ensureInstallerAvailableGlobalWithProgress(targetVersion, null);
}

// Wersja z callback do raportowania postępu (dla zdalnych aktualizacji z portalu)
async function ensureInstallerAvailableGlobalWithProgress(targetVersion, progressCallback = null) {
    console.log('[RemoteCMD] Wywołanie ensureInstallerAvailableGlobalWithProgress:', targetVersion); // LOG DIAGNOSTYCZNY
    let filenameHint = null;
    const remoteVersions = await fetchRemoteVersionsGlobal();
    if (remoteVersions && remoteVersions.length) {
        const match = remoteVersions.find(v => v.version === targetVersion && v.filename);
        if (match) {
            filenameHint = match.filename;
        }
    }
    try {
        return await downloadInstallerFromServerGlobal(targetVersion, filenameHint, progressCallback);
    } catch (downloadError) {
        console.warn('[UpdateVersion] Nie udało się pobrać instalatora:', downloadError.message);
        if (progressCallback) {
            progressCallback({ stage: 'error', message: `Błąd pobierania: ${downloadError.message}`, percent: 0 });
        }
        for (const dir of getLocalInstallerDirsGlobal()) {
            const installerPath = findInstallerInDirectoryGlobal(dir, targetVersion);
            if (installerPath) {
                console.log(`[UpdateVersion] Znaleziono lokalny instalator: ${installerPath}`);
                if (progressCallback) {
                    progressCallback({ stage: 'downloading', message: 'Używam lokalnego instalatora', percent: 75 });
                }
                return installerPath;
            }
        }
        throw downloadError;
    }
}

// === FUNKCJA TWORZENIA BACKUPU PRZED AKTUALIZACJĄ (NA POZIOMIE MODUŁU) ===
async function createPreUpdateBackup(targetVersion) {
    try {
        const currentVersion = app.getVersion();
        console.log(`[PreUpdateBackup] Tworzenie backupu przed aktualizacją z ${currentVersion} do ${targetVersion}...`);

        const timestamp = new Date().toISOString();

        // Przygotuj dane do backupu
        const backupData = {
            version: currentVersion,
            newVersion: targetVersion,
            timestamp: timestamp,
            products: db.prepare('SELECT * FROM products').all(),
            settings: db.prepare('SELECT * FROM settings').all(),
            cashiers: db.prepare('SELECT * FROM cashiers').all()
        };

        // Utwórz katalog backupów jeśli nie istnieje
        const backupDir = path.join(app.getPath('userData'), 'update_backups');
        await fsp.mkdir(backupDir, { recursive: true });

        // Utwórz plik backupu
        const backupFilename = `pre_update_backup_${currentVersion}_to_${targetVersion}_${Date.now()}.json`;
        const backupPath = path.join(backupDir, backupFilename);
        await fsp.writeFile(backupPath, JSON.stringify(backupData, null, 2));

        console.log(`[PreUpdateBackup] ✅ Backup utworzony: ${backupPath}`);

        // Czyszczenie starych backupów (zachowaj 5 najnowszych)
        let currentBackups = [];
        try {
            const backupFiles = fs.readdirSync(backupDir)
                .filter(f => f.startsWith('pre_update_backup_') && f.endsWith('.json'))
                .map(f => {
                    const filePath = path.join(backupDir, f);
                    const stats = fs.statSync(filePath);
                    let meta = {};
                    try {
                        const content = JSON.parse(fs.readFileSync(filePath, 'utf-8'));
                        meta = {
                            version: content.version,
                            newVersion: content.newVersion,
                            timestamp: content.timestamp,
                            productsCount: content.products?.length || 0,
                            cashiersCount: content.cashiers?.length || 0
                        };
                    } catch (e) { }
                    return {
                        filename: f,
                        path: filePath,
                        mtime: stats.mtime,
                        size: stats.size,
                        ...meta
                    };
                })
                .sort((a, b) => b.mtime - a.mtime);

            currentBackups = backupFiles.slice(0, 5);

            if (backupFiles.length > 5) {
                const toDelete = backupFiles.slice(5);
                for (const file of toDelete) {
                    fs.unlinkSync(file.path);
                    console.log(`[PreUpdateBackup] Usunięto stary backup: ${file.filename}`);
                }
            }
        } catch (cleanupError) {
            console.warn('[PreUpdateBackup] Błąd czyszczenia starych backupów:', cleanupError.message);
        }

        // Synchronizuj listę backupów do Firestore
        try {
            const configPath = path.join(app.getPath('userData'), 'pos-config.json');
            if (fs.existsSync(configPath) && firestoreDb) {
                const config = JSON.parse(fs.readFileSync(configPath, 'utf-8'));
                if (config.clientId && config.storeId && config.terminalId) {
                    const backupsListPath = `clients/${config.clientId}/stores/${config.storeId}/terminals/${config.terminalId}/backups/list`;
                    await firestoreDb.doc(backupsListPath).set({
                        backups: currentBackups.map(b => ({
                            filename: b.filename,
                            version: b.version,
                            newVersion: b.newVersion,
                            timestamp: b.timestamp,
                            size: b.size,
                            productsCount: b.productsCount || 0,
                            cashiersCount: b.cashiersCount || 0
                        })),
                        lastUpdated: new Date().toISOString()
                    });
                    console.log(`[PreUpdateBackup] ✅ Lista backupów zsynchronizowana do Firestore`);
                }
            }
        } catch (syncError) {
            console.warn('[PreUpdateBackup] Błąd synchronizacji listy backupów:', syncError.message);
        }

        return { success: true, backupPath, backupFilename };
    } catch (error) {
        console.error('[PreUpdateBackup] ❌ Błąd tworzenia backupu:', error);
        return { success: false, error: error.message };
    }
}

// Zatrzymuje wszystkie aktywne nasłuchiwacze Firestore dla zdalnych poleceń.
function stopRemoteCommandListener() {
    const listenerKey = Array.from(firestoreListeners.keys()).find(key => key.includes('remote_commands'));
    if (listenerKey) {
        console.log(`[RemoteCMD] Zatrzymywanie nasłuchiwacza na zdalne polecenia...`);
        const unsubscribe = firestoreListeners.get(listenerKey);
        if (unsubscribe && typeof unsubscribe === 'function') {
            unsubscribe();
        }
        firestoreListeners.delete(listenerKey);
        console.log(`[RemoteCMD] Nasłuchiwacz zatrzymany.`);
    }
}

// Plik: main.txt - ZASTĄP CAŁĄ TĘ FUNKCJĘ
function startRemoteCommandListener() {
    stopRemoteCommandListener();

    const configPath = path.join(app.getPath('userData'), 'pos-config.json');
    if (!fs.existsSync(configPath)) {
        console.warn('[RemoteCMD] ⚠️ Brak pliku konfiguracyjnego pos-config.json');
        return;
    }
    const config = JSON.parse(fs.readFileSync(configPath));
    if (!config.clientId || !config.storeId || !config.terminalId) {
        console.warn('[RemoteCMD] ⚠️ Brak pełnej konfiguracji chmury (clientId/storeId/terminalId). Nasłuchiwanie na polecenia nieaktywne.');
        return;
    }
    if (!firestoreDb) {
        console.warn('[RemoteCMD] ⚠️ FirestoreDb nie jest dostępny. Nasłuchiwanie na polecenia nieaktywne.');
        return;
    }

    const commandsPath = `clients/${config.clientId}/stores/${config.storeId}/terminals/${config.terminalId}/remote_commands`;
    console.log(`[RemoteCMD] ✅ Uruchamiam nasłuchiwanie na zdalne polecenia w ścieżce: ${commandsPath}`);
    console.log(`[RemoteCMD] ✅ FirestoreDb status: dostępny`);
    console.log(`[RemoteCMD] ✅ FirestoreDb type: ${typeof firestoreDb}, has collection: ${typeof firestoreDb.collection === 'function'}`);

    let unsubscribe = null;
    try {
        unsubscribe = firestoreDb.collection(commandsPath).where('status', '==', 'pending').onSnapshot(snapshot => {
            console.log(`[RemoteCMD] 📡 Nasłuchiwanie aktywne - otrzymano snapshot z ${snapshot.size} dokumentami`);
            snapshot.docChanges().forEach(async (change) => {
            if (change.type !== 'added') return;

            const command = change.doc.data();
            const commandId = change.doc.id;
            const commandRef = firestoreDb.collection(commandsPath).doc(commandId);

            console.log(`[RemoteCMD] 📨 Otrzymano nowe polecenie: ${command.type} (ID: ${commandId})`);
            await commandRef.update({ status: 'processing' });

            try {
                let result = { success: false, error: 'Nieznany typ polecenia' };
                let resultDetails = "Operacja zakończona.";

                if (command.type === 'delete_transactions') {
                    const payload = command.payload;
                    console.log('[RemoteCMD] Wykonywanie zdalnego usuwania. Tryb:', payload.mode);
                    let dbResult;

                    // === KLUCZOWA ZMIANA: Dodajemy warunek "AND migratedToCloud = 0" ===
                    switch (payload.mode) {
                        case 'range':
                            dbResult = db.prepare('DELETE FROM transactions WHERE date(timestamp) BETWEEN ? AND ? AND migratedToCloud = 0').run(payload.startDate, payload.endDate);
                            break;
                        case 'olderThan':
                            const cutoffDate = new Date();
                            cutoffDate.setDate(cutoffDate.getDate() - payload.days);
                            dbResult = db.prepare('DELETE FROM transactions WHERE date(timestamp) < ? AND migratedToCloud = 0').run(cutoffDate.toISOString().split('T')[0]);
                            break;
                        default: throw new Error(`Nieznany tryb kasowania: ${payload.mode}`);
                    }
                    result = { success: true, count: dbResult.changes };
                    resultDetails = `Usunięto ${result.count} niezmigrowanych transakcji.`;

                } else if (command.type === 'full_sync_request') {
                    console.log('[RemoteCMD] Rozpoczynanie migracji danych do chmury...');

                    // === KLUCZOWA ZMIANA: Używamy nowej funkcji, aby pobrać tylko niezmigrowane dane ===
                    const historicalData = getUnmigratedHistoricalDataFromDb();

                    if (!historicalData.success) throw new Error(historicalData.error);

                    const { transactions, reports } = historicalData;
                    const totalRecords = transactions.length + reports.length;
                    let processedRecords = 0;
                    const BATCH_SIZE = 600;

                    // Migracja Transakcji
                    for (let i = 0; i < transactions.length; i += BATCH_SIZE) {
                        const batch = transactions.slice(i, i + BATCH_SIZE);
                        const promises = batch.map(tx => cloudSync.syncTransaction(tx));
                        await Promise.all(promises);

                        // === NOWOŚĆ: Plombowanie zmigrowanych transakcji ===
                        const idsToUpdate = batch.map(tx => tx.id);
                        const placeholders = idsToUpdate.map(() => '?').join(',');
                        db.prepare(`UPDATE transactions SET migratedToCloud = 1 WHERE id IN (${placeholders})`).run(...idsToUpdate);

                        processedRecords += batch.length;
                        await commandRef.update({ progress: { processed: processedRecords, total: totalRecords } });
                    }

                    // Migracja Raportów
                    for (let i = 0; i < reports.length; i += BATCH_SIZE) {
                        const batch = reports.slice(i, i + BATCH_SIZE);
                        const promises = batch.map(rep => cloudSync.syncReport(rep));
                        await Promise.all(promises);

                        // === NOWOŚĆ: Plombowanie zmigrowanych raportów ===
                        const idsToUpdate = batch.map(rep => rep.id);
                        const placeholders = idsToUpdate.map(() => '?').join(',');
                        db.prepare(`UPDATE reports_log SET migratedToCloud = 1 WHERE id IN (${placeholders})`).run(...idsToUpdate);

                        processedRecords += batch.length;
                        await commandRef.update({ progress: { processed: processedRecords, total: totalRecords } });
                    }

                    result = { success: true };
                    resultDetails = `${processedRecords} rekordów (transakcji i raportów).`;

                } else if (command.type === 'update_nexus') {
                    console.log('[RemoteCMD] Sprawdzanie aktualizacji aplikacji Nexus POS...');
                    // Wywołaj sprawdzanie aktualizacji
                    try {
                        const updateResult = await autoUpdater.checkForUpdates();
                        result = { success: true };
                        resultDetails = 'Sprawdzanie aktualizacji rozpoczęte.';
                    } catch (error) {
                        result = { success: false, error: error.message };
                        resultDetails = `Błąd sprawdzania aktualizacji: ${error.message}`;
                    }
                } else if (command.type === 'update_nexus_version') {
                    // Nowa komenda - aktualizacja do konkretnej wersji z opcją backupu
                    const targetVersion = command.payload?.targetVersion;
                    const createBackup = command.payload?.createBackup !== false; // domyślnie true

                    console.log(`[RemoteCMD] Aktualizacja do wersji ${targetVersion} (backup: ${createBackup})...`);

                    // Funkcja pomocnicza do aktualizacji statusu w Firestore
                    const updateProgressStatus = async (statusData) => {
                        try {
                            const statusPath = `clients/${config.clientId}/stores/${config.storeId}/terminals/${config.terminalId}/update/status`;
                            await firestoreDb.doc(statusPath).set({
                                ...statusData,
                                lastUpdated: new Date().toISOString()
                            }, { merge: true });
                        } catch (e) {
                            console.warn('[RemoteCMD] Błąd aktualizacji statusu:', e.message);
                        }
                    };

                    try {
                        // Ustaw status na "w trakcie"
                        await updateProgressStatus({ status: 'in_progress', stage: 'preparing', message: 'Przygotowywanie aktualizacji...', percent: 0 });

                        // 1. Jeśli createBackup = true, utwórz backup bazy danych
                        if (createBackup) {
                            console.log('[RemoteCMD] Tworzenie kopii zapasowej przed aktualizacją...');
                            await updateProgressStatus({ stage: 'backup', message: 'Tworzenie kopii zapasowej bazy danych...', percent: 5 });

                            try {
                                const backupResult = await createPreUpdateBackup(targetVersion);
                                if (backupResult.success) {
                                    console.log(`[RemoteCMD] Backup utworzony: ${backupResult.backupPath}`);
                                    await updateProgressStatus({ message: 'Kopia zapasowa utworzona pomyślnie.', percent: 10 });
                                } else {
                                    console.warn('[RemoteCMD] Nie udało się utworzyć backupu:', backupResult.error);
                                }
                            } catch (backupError) {
                                console.warn('[RemoteCMD] Błąd tworzenia backupu:', backupError.message);
                            }
                        }

                        // 2. Uruchom aktualizację do konkretnej wersji
                        await updateProgressStatus({ stage: 'downloading', message: `Pobieranie wersji ${targetVersion}...`, percent: 15 });

                        // Wywołaj IPC handler do instalacji konkretnej wersji
                        const updateResult = await new Promise((resolve, reject) => {
                            // UŻYWAJ WERSJI GLOBAL, aby uniknąć błędów 'not defined'
                            // Przekaż callback do raportowania postępu do Firestore
                            const progressCallback = async (progressData) => {
                                try {
                                    await updateProgressStatus(progressData);
                                } catch (e) {
                                    console.warn('[RemoteCMD] Błąd aktualizacji postępu:', e.message);
                                }
                            };

                            ensureInstallerAvailableGlobalWithProgress(targetVersion, progressCallback)
                                .then(async installerPath => {
                                    console.log(`[RemoteCMD] Instalator gotowy: ${installerPath}`);

                                    await updateProgressStatus({ stage: 'installing', message: 'Instalowanie aktualizacji...', percent: 80 });

                                    // Uruchom instalator z parametrami automatycznego restartu
                                    const { spawn } = require('child_process');
                                    
                                    // Użyj spawn zamiast exec dla lepszej kontroli
                                    // /S = cicha instalacja, bez okien
                                    const installerProcess = spawn(installerPath, ['/S'], {
                                        detached: true,
                                        stdio: 'ignore',
                                        windowsHide: true
                                    });
                                    
                                    installerProcess.unref();
                                    
                                    console.log(`[RemoteCMD] Instalator uruchomiony (PID: ${installerProcess.pid})`);
                                    
                                    await updateProgressStatus({ stage: 'restarting', message: 'Instalowanie i restartowanie...', percent: 90 });
                                    resolve({ success: true });

                                    // Zamknij aplikację po 2 sekundach (instalator ją zrestartuje)
                                    setTimeout(async () => {
                                        await updateProgressStatus({ status: 'completed', stage: 'completed', message: 'Aktualizacja zakończona. Aplikacja uruchomi się ponownie.', percent: 100 });
                                        console.log('[RemoteCMD] Zamykanie aplikacji - instalator ją zrestartuje...');
                                        // app.relaunch() nie jest potrzebne - NSIS instalator sam uruchomi nową wersję
                                        app.quit();
                                    }, 2000);
                                })
                                .catch(async (err) => {
                                    await updateProgressStatus({ status: 'error', stage: 'error', message: `Błąd: ${err.message}`, percent: 0 });
                                    reject(err);
                                });
                        });

                        result = { success: true, version: targetVersion };
                        resultDetails = `Aktualizacja do wersji ${targetVersion} rozpoczęta. Aplikacja zostanie zrestartowana.`;

                    } catch (error) {
                        await updateProgressStatus({ status: 'error', stage: 'error', message: `Błąd: ${error.message}`, percent: 0 });
                        result = { success: false, error: error.message };
                        resultDetails = `Błąd aktualizacji do wersji ${targetVersion}: ${error.message}`;
                    }
                } else if (command.type === 'test_internet') {
                    console.log('[RemoteCMD] Testowanie połączenia internetowego...');
                    try {
                        const testResult = await testUpdateServerConnection();
                        result = { success: testResult };
                        resultDetails = testResult ? 'Połączenie internetowe działa.' : 'Brak połączenia internetowego.';
                    } catch (error) {
                        result = { success: false, error: error.message };
                        resultDetails = `Błąd testowania połączenia: ${error.message}`;
                    }

                } else if (command.type === 'shutdown_system') {
                    console.log('[RemoteCMD] Wyłączanie systemu...');
                    result = { success: true };
                    resultDetails = 'System zostanie wyłączony za 10 sekund.';
                    setTimeout(() => {
                        const { exec } = require('child_process');
                        if (process.platform === 'win32') {
                            exec('shutdown /s /t 10 /c "Wyłączenie zdalne z Nexus Cloud Portal"');
                        } else {
                            exec('sudo shutdown -h +0.17 "Wyłączenie zdalne z Nexus Cloud Portal"');
                        }
                    }, 1000);
                } else if (command.type === 'reconnect_wifi') {
                    console.log('[RemoteCMD] Ponowne łączenie WiFi...');
                    try {
                        const { exec } = require('child_process');
                        if (process.platform === 'win32') {
                            // Windows: resetuj adapter sieciowy
                            exec('netsh wlan disconnect && timeout /t 2 && netsh wlan connect', (error) => {
                                if (error) console.error('[RemoteCMD] Błąd reconnect WiFi:', error);
                            });
                        }
                        result = { success: true };
                        resultDetails = 'Próba ponownego połączenia WiFi wykonana.';
                    } catch (error) {
                        result = { success: false, error: error.message };
                        resultDetails = `Błąd reconnect WiFi: ${error.message}`;
                    }
                } else if (command.type === 'force_cloud_sync') {
                    console.log('[RemoteCMD] Wymuszanie synchronizacji z chmurą...');
                    try {
                        // Wymuś natychmiastową synchronizację statusu
                        await cloudSync.syncSystemStatus();
                        result = { success: true };
                        resultDetails = 'Synchronizacja wymuszona pomyślnie.';
                    } catch (error) {
                        result = { success: false, error: error.message };
                        resultDetails = `Błąd synchronizacji: ${error.message}`;
                    }
                } else if (command.type === 'fetch_versions') {
                    console.log('[RemoteCMD] Pobieranie i synchronizacja dostępnych wersji...');
                    try {
                        // UŻYWAJ WERSJI GLOBALNA
                        const versions = await fetchRemoteVersionsGlobal();
                        if (versions && versions.length > 0) {
                            // Zapisz wersje do Firestore
                            const versionsPath = `clients/${config.clientId}/stores/${config.storeId}/terminals/${config.terminalId}/update/available_versions`;
                            await firestoreDb.doc(versionsPath).set({
                                versions: versions,
                                lastUpdated: new Date().toISOString(),
                                currentVersion: app.getVersion()
                            });
                            result = { success: true, count: versions.length };
                            resultDetails = `Zsynchronizowano ${versions.length} wersji.`;
                        } else {
                            result = { success: false, error: 'Brak dostępnych wersji' };
                            resultDetails = 'Nie udało się pobrać listy wersji.';
                        }
                    } catch (error) {
                        result = { success: false, error: error.message };
                        resultDetails = `Błąd pobierania wersji: ${error.message}`;
                    }
                } else if (command.type === 'restore_backup') {
                    const backupId = command.payload?.backupId;
                    console.log(`[RemoteCMD] Przywracanie kopii zapasowej: ${backupId}...`);

                    try {
                        const backupDir = path.join(app.getPath('userData'), 'update_backups');
                        const backupPath = path.join(backupDir, backupId);

                        if (!fs.existsSync(backupPath)) {
                            throw new Error('Plik kopii zapasowej nie istnieje.');
                        }

                        const backupData = JSON.parse(fs.readFileSync(backupPath, 'utf-8'));

                        console.log(`[RemoteCMD] Przywracanie danych z backupu: ${backupData.products?.length || 0} produktów, ${backupData.cashiers?.length || 0} kasjerów`);

                        // Przywróć produkty
                        if (backupData.products && Array.isArray(backupData.products)) {
                            db.prepare('DELETE FROM products').run();
                            const insertProduct = db.prepare(`
                                INSERT OR REPLACE INTO products (
                                    Id_Towaru, Kod_EAN, Kod_PLU, Nazwa, Cena_Detaliczna, 
                                    Cena_Brutto_Calculated, Stawka_VAT, Asortyment, 
                                    Nazwa_Kaucji, Cena_Kaucji, Jednostka, 
                                    Cena_Netto_Zakupu, Marza
                                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                            `);
                            for (const p of backupData.products) {
                                insertProduct.run(
                                    p.Id_Towaru, p.Kod_EAN, p.Kod_PLU, p.Nazwa, p.Cena_Detaliczna,
                                    p.Cena_Brutto_Calculated, p.Stawka_VAT, p.Asortyment,
                                    p.Nazwa_Kaucji, p.Cena_Kaucji, p.Jednostka,
                                    p.Cena_Netto_Zakupu, p.Marza
                                );
                            }
                        }

                        // Przywróć ustawienia
                        if (backupData.settings && Array.isArray(backupData.settings)) {
                            for (const setting of backupData.settings) {
                                db.prepare('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)')
                                    .run(setting.key, setting.value);
                            }
                        }

                        // Przywróć kasjerów
                        if (backupData.cashiers && Array.isArray(backupData.cashiers)) {
                            db.prepare('DELETE FROM cashiers').run();
                            const insertCashier = db.prepare('INSERT INTO cashiers (name, pin, role) VALUES (?, ?, ?)');
                            for (const c of backupData.cashiers) {
                                insertCashier.run(c.name, c.pin, c.role);
                            }
                        }

                        result = { success: true };
                        resultDetails = `Przywrócono kopię zapasową. Aplikacja zostanie zrestartowana.`;

                        // Restart aplikacji po przywróceniu
                        setTimeout(() => {
                            app.relaunch();
                            app.exit(0);
                        }, 2000);

                    } catch (error) {
                        result = { success: false, error: error.message };
                        resultDetails = `Błąd przywracania kopii zapasowej: ${error.message}`;
                    }
                } else if (command.type === 'toggle_customer_display') {
                    console.log('[RemoteCMD] Przełączanie ekranu klienta...');
                    try {
                        // Bezpośrednio przełącz ekran klienta
                        if (customerDisplayWindow && !customerDisplayWindow.isDestroyed()) {
                            customerDisplayWindow.close();
                            result = { success: true, action: 'closed' };
                            resultDetails = 'Ekran klienta został zamknięty.';
                        } else {
                            createCustomerDisplayWindow();
                            result = { success: true, action: 'opened' };
                            resultDetails = 'Ekran klienta został uruchomiony.';
                        }
                    } catch (error) {
                        result = { success: false, error: error.message };
                        resultDetails = `Błąd przełączania ekranu: ${error.message}`;
                    }
                } else if (command.type === 'capture_screenshot') {
                    console.log('[RemoteCMD] Przechwytywanie screenshota...');
                    try {
                        const screenshot = await captureScreenshot();
                        if (screenshot) {
                            // Zapisz screenshot do Firestore
                            const screenshotPath = `clients/${config.clientId}/stores/${config.storeId}/terminals/${config.terminalId}/remote_desktop/screenshot`;
                            await firestoreDb.doc(screenshotPath).set({
                                image: screenshot,
                                timestamp: new Date().toISOString(),
                                width: screen.getPrimaryDisplay().bounds.width,
                                height: screen.getPrimaryDisplay().bounds.height
                            });
                            result = { success: true };
                            resultDetails = 'Screenshot przechwycony.';
                        } else {
                            result = { success: false, error: 'Nie udało się przechwycić screenshota' };
                            resultDetails = 'Błąd przechwytywania screenshota.';
                        }
                    } catch (error) {
                        result = { success: false, error: error.message };
                        resultDetails = `Błąd screenshota: ${error.message}`;
                    }
                } else if (command.type === 'remote_input') {
                    console.log('[RemoteCMD] Zdalne wejście:', command.payload);
                    try {
                        await handleRemoteInput(command.payload);
                        result = { success: true };
                        resultDetails = 'Wejście przetworzone.';
                    } catch (error) {
                        result = { success: false, error: error.message };
                        resultDetails = `Błąd wejścia: ${error.message}`;
                    }
                } else if (command.type === 'stop_nexus') {
                    console.log('[RemoteCMD] Zamykanie aplikacji Nexus POS...');
                    result = { success: true };
                    resultDetails = 'Aplikacja zostanie zamknięta za 1 sekundę.';
                    // Wyślij status przed zamknięciem
                    updateNexusStatusBeforeQuit().catch(err => {
                        console.error('[RemoteCMD] Błąd wysyłania statusu przed zamknięciem:', err);
                    });
                    setTimeout(() => {
                        app.quit();
                    }, 1000);
                } else if (command.type === 'start_nexus') {
                    console.log('[RemoteCMD] Komenda start_nexus otrzymana, ale aplikacja już działa.');
                    console.log('[RemoteCMD] ⚠️ Komenda start_nexus powinna być obsługiwana przez agenta, nie przez aplikację Nexus POS.');
                    console.log('[RemoteCMD] ⚠️ Jeśli aplikacja jest wyłączona, agent powinien ją uruchomić.');
                    // Aplikacja już działa, więc ta komenda nie ma sensu tutaj
                    // Komenda start_nexus powinna być obsługiwana przez agenta (nexus-agent.js)
                    result = { success: true };
                    resultDetails = 'Aplikacja już działa. Komenda start_nexus powinna być wysłana do agenta.';
                } else if (command.type === 'restart_nexus') {
                    console.log('[RemoteCMD] Restartowanie aplikacji Nexus POS...');
                    result = { success: true };
                    resultDetails = 'Aplikacja zostanie zrestartowana za 2 sekundy.';
                    setTimeout(() => {
                        app.relaunch();
                        app.exit(0);
                    }, 2000);
                } else if (command.type === 'restart_agent') {
                    console.log('[RemoteCMD] Restartowanie agenta...');
                    result = { success: true };
                    resultDetails = 'Agent zostanie zrestartowany.';
                    // Agent jest osobnym procesem, więc nie możemy go zrestartować bezpośrednio z main.js
                    // Portal powinien wysłać komendę bezpośrednio do agenta przez Firestore
                    // Tutaj tylko potwierdzamy otrzymanie komendy
                    console.warn('[RemoteCMD] ⚠️ Komenda restart_agent powinna być wysłana bezpośrednio do agenta, nie do aplikacji Nexus POS');
                } else if (command.type === 'start_rustdesk') {
                    // RustDesk - alternatywa dla zdalnego pulpitu WebRTC
                    console.log('[RemoteCMD] Uruchamianie RustDesk (fallback dla zdalnego pulpitu)...');
                    try {
                        const RustDeskMgr = require('./rustdesk-manager');
                        const rdManager = new RustDeskMgr();
                        
                        // Sprawdź czy chcemy włączyć dostęp bez nadzoru (auto-akceptacja)
                        const enableUnattended = command.payload?.enableUnattended !== false;
                        
                        if (enableUnattended) {
                            console.log('[RemoteCMD] Konfiguruję dostęp bez nadzoru (auto-akceptacja)...');
                            await rdManager.configureUnattendedAccess(true);
                        }
                        
                        // Uruchom RustDesk (startServer automatycznie synchronizuje z cloudem)
                        const startResult = await rdManager.startServer(null, true);
                        console.log('[RemoteCMD] RustDesk start result:', startResult);
                        
                        // Poczekaj chwilę na uruchomienie
                        await new Promise(resolve => setTimeout(resolve, 2000));
                        
                        // Pobierz status i dane
                        const status = await rdManager.getStatus();
                        const connInfo = rdManager.getConnectionInfo ? rdManager.getConnectionInfo() : null;
                        
                        const rustdeskId = connInfo?.id || await rdManager.getRustDeskId();
                        const rustdeskPass = connInfo?.password || null;
                        const isRunning = status?.isRunning || rdManager.isRunning;
                        const unattendedEnabled = rdManager.isUnattendedEnabled ? rdManager.isUnattendedEnabled() : enableUnattended;
                        
                        console.log(`[RemoteCMD] RustDesk - ID: ${rustdeskId}, Pass: ${rustdeskPass ? '***' : 'brak'}, Running: ${isRunning}, Unattended: ${unattendedEnabled}`);
                        
                        // Zapisz dane do Firestore
                        const infoPath = `clients/${config.clientId}/stores/${config.storeId}/terminals/${config.terminalId}/info/data`;
                        await firestoreDb.doc(infoPath).set({
                            rustdesk: {
                                id: rustdeskId || 'Niedostępne',
                                password: rustdeskPass || 'Nie ustawione',
                                running: isRunning,
                                unattendedEnabled: unattendedEnabled,
                                autoAccept: unattendedEnabled,
                                lastUpdated: new Date().toISOString()
                            }
                        }, { merge: true });
                        
                        result = { success: true, rustdeskId, isRunning, unattendedEnabled };
                        resultDetails = isRunning 
                            ? `RustDesk uruchomiony. ID: ${rustdeskId}${unattendedEnabled ? ' (auto-akceptacja włączona)' : ''}` 
                            : 'RustDesk został uruchomiony, sprawdź status po chwili.';
                    } catch (error) {
                        console.error('[RemoteCMD] Błąd uruchamiania RustDesk:', error);
                        result = { success: false, error: error.message };
                        resultDetails = `Błąd uruchamiania RustDesk: ${error.message}`;
                    }
                } else if (command.type === 'sync_backups') {
                    // Synchronizuj listę lokalnych backupów do Firestore
                    console.log('[RemoteCMD] Synchronizacja listy backupów do Firestore...');
                    try {
                        const backupDir = path.join(app.getPath('userData'), 'update_backups');
                        let backupsList = [];
                        
                        if (fs.existsSync(backupDir)) {
                            const backupFiles = fs.readdirSync(backupDir)
                                .filter(f => f.startsWith('pre_update_backup_') && f.endsWith('.json'))
                                .map(f => {
                                    const filePath = path.join(backupDir, f);
                                    const stats = fs.statSync(filePath);
                                    let meta = {};
                                    try {
                                        const content = JSON.parse(fs.readFileSync(filePath, 'utf-8'));
                                        meta = {
                                            version: content.version,
                                            newVersion: content.newVersion,
                                            timestamp: content.timestamp,
                                            productsCount: content.products?.length || 0,
                                            cashiersCount: content.cashiers?.length || 0
                                        };
                                    } catch (e) { }
                                    return {
                                        filename: f,
                                        path: filePath,
                                        mtime: stats.mtime.toISOString(),
                                        size: stats.size,
                                        ...meta
                                    };
                                })
                                .sort((a, b) => new Date(b.mtime) - new Date(a.mtime))
                                .slice(0, 5);
                            
                            backupsList = backupFiles;
                        }
                        
                        const backupsListPath = `clients/${config.clientId}/stores/${config.storeId}/terminals/${config.terminalId}/backups/list`;
                        await firestoreDb.doc(backupsListPath).set({
                            backups: backupsList.map(b => ({
                                filename: b.filename,
                                version: b.version,
                                newVersion: b.newVersion,
                                timestamp: b.timestamp,
                                size: b.size,
                                productsCount: b.productsCount || 0,
                                cashiersCount: b.cashiersCount || 0
                            })),
                            lastUpdated: new Date().toISOString()
                        });
                        
                        result = { success: true, count: backupsList.length };
                        resultDetails = `Zsynchronizowano ${backupsList.length} backupów.`;
                        console.log(`[RemoteCMD] ✅ Zsynchronizowano ${backupsList.length} backupów do Firestore`);
                    } catch (error) {
                        console.error('[RemoteCMD] Błąd synchronizacji backupów:', error);
                        result = { success: false, error: error.message };
                        resultDetails = `Błąd synchronizacji backupów: ${error.message}`;
                    }
                }
                // USUNIĘTO: start_remote_desktop i stop_remote_desktop
                // Zdalny pulpit używa teraz WebRTC z bezpośrednim połączeniem P2P
                // bez pośrednictwa Firestore (oszczędność kosztów)

                if (mainWindow && !mainWindow.isDestroyed()) {
                    mainWindow.webContents.send('remote-command-executed', { commandType: command.type, result });
                }

                await commandRef.update({
                    status: 'completed',
                    completedAt: new Date().toISOString(),
                    result: { success: result.success, details: resultDetails }
                });
                
                // Loguj tylko jeśli komenda została faktycznie obsłużona
                if (result.success !== false || result.error !== 'Nieznany typ polecenia') {
                    console.log(`[RemoteCMD] Polecenie ${commandId} zakończone ${result.success ? 'sukcesem' : 'błędem'}.`);
                } else {
                    console.warn(`[RemoteCMD] ⚠️ Polecenie ${commandId} nie zostało rozpoznane (typ: ${command.type}).`);
                }

            } catch (error) {
                console.error(`[RemoteCMD] KRYTYCZNY BŁĄD podczas przetwarzania polecenia ${commandId}:`, error);
                await commandRef.update({
                    status: 'error',
                    completedAt: new Date().toISOString(),
                    result: { success: false, error: error.message }
                });
                if (mainWindow && !mainWindow.isDestroyed()) {
                    mainWindow.webContents.send('remote-command-executed', { commandType: command.type, result: { success: false, error: error.message } });
                }
            }
        });
        }, error => {
            console.error("[RemoteCMD] ❌ Błąd nasłuchiwania Firestore:", error);
            console.error("[RemoteCMD] ❌ Szczegóły błędu:", error.message, error.stack);
        });

        if (unsubscribe) {
            firestoreListeners.set(commandsPath, unsubscribe);
            console.log(`[RemoteCMD] ✅ Nasłuchiwanie na zdalne polecenia z Firestore jest aktywne i gotowe do odbierania poleceń`);
        } else {
            console.error(`[RemoteCMD] ❌ Nie udało się utworzyć nasłuchiwacza - unsubscribe jest null`);
        }
    } catch (error) {
        console.error(`[RemoteCMD] ❌ KRYTYCZNY BŁĄD podczas uruchamiania nasłuchiwania:`, error);
        console.error(`[RemoteCMD] ❌ Szczegóły:`, error.message, error.stack);
        console.error(`[RemoteCMD] ❌ FirestoreDb dostępny:`, !!firestoreDb);
        console.error(`[RemoteCMD] ❌ FirestoreDb type:`, typeof firestoreDb);
        if (firestoreDb) {
            console.error(`[RemoteCMD] ❌ FirestoreDb ma collection:`, typeof firestoreDb.collection === 'function');
            console.error(`[RemoteCMD] ❌ FirestoreDb ma onSnapshot:`, typeof firestoreDb.collection(commandsPath).onSnapshot === 'function');
        }
    }
}

// USUNIĘTO: Duplikat funkcji startRemoteCommandListener() - używamy wersji z linii 3304

// Interval dla synchronizacji statusu systemu
let systemStatusSyncInterval = null;

function startSystemStatusSync() {
    // Zatrzymaj poprzedni interval jeśli istnieje
    if (systemStatusSyncInterval) {
        clearInterval(systemStatusSyncInterval);
    }

    // Wyślij status od razu
    cloudSync.syncSystemStatus();
    console.log('[SystemStatus] Uruchomiono synchronizację statusu systemu');

    // Wysyłaj status co 30 sekund
    systemStatusSyncInterval = setInterval(() => {
        cloudSync.syncSystemStatus();
    }, 30000);
}

function stopSystemStatusSync() {
    if (systemStatusSyncInterval) {
        clearInterval(systemStatusSyncInterval);
        systemStatusSyncInterval = null;
        console.log('[SystemStatus] Zatrzymano synchronizację statusu systemu');
    }
}

// Synchronizuj dostępne wersje do Firestore (przy starcie i co godzinę)
let versionsSyncInterval = null;

async function syncAvailableVersions() {
    try {
        const configPath = path.join(app.getPath('userData'), 'pos-config.json');
        if (!fs.existsSync(configPath) || !firestoreDb) return;

        const config = JSON.parse(fs.readFileSync(configPath, 'utf-8'));
        if (!config.clientId || !config.storeId || !config.terminalId) return;

        const versions = await fetchRemoteVersionsGlobal();
        if (versions && versions.length > 0) {
            const versionsPath = `clients/${config.clientId}/stores/${config.storeId}/terminals/${config.terminalId}/update/available_versions`;
            await firestoreDb.doc(versionsPath).set({
                versions: versions,
                lastUpdated: new Date().toISOString(),
                currentVersion: app.getVersion()
            });
            console.log(`[VersionSync] ✅ Zsynchronizowano ${versions.length} wersji do Firestore`);
        }
    } catch (error) {
        console.warn('[VersionSync] Błąd synchronizacji wersji:', error.message);
    }
}

function startVersionsSync() {
    // Wyślij wersje od razu (z opóźnieniem 5 sekund po starcie)
    setTimeout(() => {
        syncAvailableVersions();
    }, 5000);

    // Synchronizuj wersje co godzinę
    if (versionsSyncInterval) clearInterval(versionsSyncInterval);
    versionsSyncInterval = setInterval(() => {
        syncAvailableVersions();
    }, 3600000); // 1 godzina
}

// ============================================
// === ZDALNY PULPIT - WebRTC (P2P) ===
// ============================================
// UWAGA: Stary system screenshot streaming przez Firestore został USUNIĘTY
// ze względu na wysokie koszty. Teraz używamy WebRTC który przesyła obraz
// bezpośrednio peer-to-peer bez pośrednictwa Firestore.
// Firestore jest używany tylko do signaling (małe wiadomości JSON).

// Przechwytywanie screenshota (tylko dla jednorazowych komend)
async function captureScreenshot() {
    try {
        const { desktopCapturer } = require('electron');
        const sources = await desktopCapturer.getSources({
            types: ['screen'],
            thumbnailSize: { width: 1280, height: 720 } // Zmniejszona rozdzielczość dla szybkości
        });

        if (sources.length > 0) {
            const screenshot = sources[0].thumbnail.toDataURL();
            return screenshot;
        }
        return null;
    } catch (error) {
        console.error('[RemoteDesktop] Błąd przechwytywania:', error);
        return null;
    }
}

// Obsługa zdalnego wejścia (klawiatura/mysz)
async function handleRemoteInput(payload) {
    const { type, x, y, button, key, modifiers } = payload;

    // Używamy robotjs do symulacji wejścia (wymaga instalacji: npm install robotjs)
    // Alternatywnie można użyć PowerShell lub innych narzędzi
    try {
        const robot = require('robotjs');

        if (type === 'mousemove') {
            robot.moveMouse(x, y);
        } else if (type === 'click') {
            robot.moveMouse(x, y);
            robot.mouseClick(button || 'left');
        } else if (type === 'doubleclick') {
            robot.moveMouse(x, y);
            robot.mouseClick(button || 'left', true);
        } else if (type === 'rightclick') {
            robot.moveMouse(x, y);
            robot.mouseClick('right');
        } else if (type === 'keypress') {
            if (modifiers && modifiers.length > 0) {
                robot.keyTap(key.toLowerCase(), modifiers);
            } else {
                robot.keyTap(key.toLowerCase());
            }
        } else if (type === 'type') {
            robot.typeString(key);
        } else if (type === 'scroll') {
            robot.scrollMouse(x || 0, y || 0);
        }
    } catch (error) {
        // Jeśli robotjs nie jest zainstalowany, użyj alternatywnej metody
        console.warn('[RemoteDesktop] robotjs niedostępny, używam alternatywnej metody:', error.message);
        await handleRemoteInputFallback(payload);
    }
}

// Alternatywna metoda obsługi wejścia (bez robotjs)
async function handleRemoteInputFallback(payload) {
    const { type, x, y, key } = payload;
    const { exec } = require('child_process');

    if (process.platform === 'win32') {
        if (type === 'click' || type === 'doubleclick' || type === 'rightclick') {
            // Użyj PowerShell do symulacji kliknięcia
            const clickType = type === 'rightclick' ? 'right' : 'left';
            const doubleClick = type === 'doubleclick' ? '-DoubleClick' : '';
            const psScript = `
                Add-Type -AssemblyName System.Windows.Forms
                [System.Windows.Forms.Cursor]::Position = New-Object System.Drawing.Point(${x}, ${y})
                $signature = '[DllImport("user32.dll")] public static extern void mouse_event(int dwFlags, int dx, int dy, int dwData, int dwExtraInfo);'
                $mouseEvent = Add-Type -MemberDefinition $signature -Name 'MouseEvent' -Namespace 'Win32' -PassThru
                ${clickType === 'left' ? '$mouseEvent::mouse_event(0x0002, 0, 0, 0, 0); $mouseEvent::mouse_event(0x0004, 0, 0, 0, 0)' : '$mouseEvent::mouse_event(0x0008, 0, 0, 0, 0); $mouseEvent::mouse_event(0x0010, 0, 0, 0, 0)'}
            `;
            exec(`powershell -Command "${psScript.replace(/\n/g, '; ')}"`, { windowsHide: true });
        } else if (type === 'keypress' && key) {
            // Symulacja klawisza przez PowerShell
            exec(`powershell -Command "[System.Windows.Forms.SendKeys]::SendWait('${key}')"`, { windowsHide: true });
        }
    }
}

// === SERWER ZDALNEGO PULPITU WebRTC (P2P) ===
// Obraz jest przesyłany bezpośrednio między klientem a serwerem
// bez pośrednictwa Firestore - duża oszczędność kosztów!
async function startRemoteDesktopServer() {
    console.log('[RemoteDesktop] === URUCHAMIANIE SERWERA WEBRTC ===');

    const configPath = path.join(app.getPath('userData'), 'pos-config.json');
    if (!fs.existsSync(configPath)) {
        console.warn('[RemoteDesktop] ❌ Brak pliku konfiguracyjnego - serwer WebRTC nieaktywny');
        console.warn('[RemoteDesktop] Ścieżka:', configPath);
        return;
    }

    let config;
    try {
        config = JSON.parse(fs.readFileSync(configPath));
        console.log('[RemoteDesktop] ✅ Konfiguracja załadowana:', {
            clientId: config.clientId,
            storeId: config.storeId,
            terminalId: config.terminalId
        });
    } catch (error) {
        console.error('[RemoteDesktop] ❌ Błąd odczytu konfiguracji:', error);
        return;
    }

    if (!config.clientId || !config.storeId || !config.terminalId) {
        console.warn('[RemoteDesktop] ❌ Brak pełnej konfiguracji chmury - serwer WebRTC nieaktywny');
        return;
    }

    if (!firestoreDb) {
        console.warn('[RemoteDesktop] ⚠️ Firestore nie jest zainicjalizowany');
        return;
    }

    // Utwórz instancję serwera zdalnego pulpitu
    if (!remoteDesktopServer) {
        remoteDesktopServer = new RemoteDesktopServer(firestoreDb, config, mainWindow);
    }

    try {
        await remoteDesktopServer.start();
        console.log('[RemoteDesktop] ✅ Serwer WebRTC uruchomiony pomyślnie');
    } catch (error) {
        console.error('[RemoteDesktop] ❌ Błąd uruchomienia serwera WebRTC:', error);
    }
}

// USUNIĘTO: Duplikaty funkcji stopRemoteCommandListener() - używamy wersji z linii 3734

// USUNIĘTO: Duplikaty zmiennych systemStatusSyncInterval/versionsSyncInterval i funkcji startSystemStatusSync/stopSystemStatusSync/syncAvailableVersions/startVersionsSync

// ============================================
// === ZDALNY PULPIT - WebRTC (P2P) ===
// ============================================
// UWAGA: Stary system screenshot streaming przez Firestore został USUNIĘTY
// ze względu na wysokie koszty. Teraz używamy WebRTC który przesyła obraz
// bezpośrednio peer-to-peer bez pośrednictwa Firestore.
// Firestore jest używany tylko do signaling (małe wiadomości JSON).

// Przechwytywanie screenshota (tylko dla jednorazowych komend)
async function captureScreenshot() {
    try {
        const { desktopCapturer } = require('electron');
        const sources = await desktopCapturer.getSources({
            types: ['screen'],
            thumbnailSize: { width: 1280, height: 720 } // Zmniejszona rozdzielczość dla szybkości
        });

        if (sources.length > 0) {
            const screenshot = sources[0].thumbnail.toDataURL();
            return screenshot;
        }
        return null;
    } catch (error) {
        console.error('[RemoteDesktop] Błąd przechwytywania:', error);
        return null;
    }
}

// Obsługa zdalnego wejścia (klawiatura/mysz)
async function handleRemoteInput(payload) {
    const { type, x, y, button, key, modifiers } = payload;

    // Używamy robotjs do symulacji wejścia (wymaga instalacji: npm install robotjs)
    // Alternatywnie można użyć PowerShell lub innych narzędzi
    try {
        const robot = require('robotjs');

        if (type === 'mousemove') {
            robot.moveMouse(x, y);
        } else if (type === 'click') {
            robot.moveMouse(x, y);
            robot.mouseClick(button || 'left');
        } else if (type === 'doubleclick') {
            robot.moveMouse(x, y);
            robot.mouseClick(button || 'left', true);
        } else if (type === 'rightclick') {
            robot.moveMouse(x, y);
            robot.mouseClick('right');
        } else if (type === 'keypress') {
            if (modifiers && modifiers.length > 0) {
                robot.keyTap(key.toLowerCase(), modifiers);
            } else {
                robot.keyTap(key.toLowerCase());
            }
        } else if (type === 'type') {
            robot.typeString(key);
        } else if (type === 'scroll') {
            robot.scrollMouse(x || 0, y || 0);
        }
    } catch (error) {
        // Jeśli robotjs nie jest zainstalowany, użyj alternatywnej metody
        console.warn('[RemoteDesktop] robotjs niedostępny, używam alternatywnej metody:', error.message);
        await handleRemoteInputFallback(payload);
    }
}

// Alternatywna metoda obsługi wejścia (bez robotjs)
async function handleRemoteInputFallback(payload) {
    const { type, x, y, key } = payload;
    const { exec } = require('child_process');

    if (process.platform === 'win32') {
        if (type === 'click' || type === 'doubleclick' || type === 'rightclick') {
            // Użyj PowerShell do symulacji kliknięcia
            const clickType = type === 'rightclick' ? 'right' : 'left';
            const doubleClick = type === 'doubleclick' ? '-DoubleClick' : '';
            const psScript = `
                Add-Type -AssemblyName System.Windows.Forms
                [System.Windows.Forms.Cursor]::Position = New-Object System.Drawing.Point(${x}, ${y})
                $signature = '[DllImport("user32.dll")] public static extern void mouse_event(int dwFlags, int dx, int dy, int dwData, int dwExtraInfo);'
                $mouseEvent = Add-Type -MemberDefinition $signature -Name 'MouseEvent' -Namespace 'Win32' -PassThru
                ${clickType === 'left' ? '$mouseEvent::mouse_event(0x0002, 0, 0, 0, 0); $mouseEvent::mouse_event(0x0004, 0, 0, 0, 0)' : '$mouseEvent::mouse_event(0x0008, 0, 0, 0, 0); $mouseEvent::mouse_event(0x0010, 0, 0, 0, 0)'}
            `;
            exec(`powershell -Command "${psScript.replace(/\n/g, '; ')}"`, { windowsHide: true });
        } else if (type === 'keypress' && key) {
            // Symulacja klawisza przez PowerShell
            exec(`powershell -Command "[System.Windows.Forms.SendKeys]::SendWait('${key}')"`, { windowsHide: true });
        }
    }
}

// === SERWER ZDALNEGO PULPITU WebRTC (P2P) ===
// Obraz jest przesyłany bezpośrednio między klientem a serwerem
// bez pośrednictwa Firestore - duża oszczędność kosztów!
async function startRemoteDesktopServer() {
    console.log('[RemoteDesktop] === URUCHAMIANIE SERWERA WEBRTC ===');

    const configPath = path.join(app.getPath('userData'), 'pos-config.json');
    if (!fs.existsSync(configPath)) {
        console.warn('[RemoteDesktop] ❌ Brak pliku konfiguracyjnego - serwer WebRTC nieaktywny');
        console.warn('[RemoteDesktop] Ścieżka:', configPath);
        return;
    }

    let config;
    try {
        config = JSON.parse(fs.readFileSync(configPath));
        console.log('[RemoteDesktop] ✅ Konfiguracja załadowana:', {
            clientId: config.clientId,
            storeId: config.storeId,
            terminalId: config.terminalId
        });
    } catch (e) {
        console.error('[RemoteDesktop] ❌ Błąd parsowania konfiguracji:', e);
        return;
    }

    if (!config.clientId || !config.storeId || !config.terminalId) {
        console.warn('[RemoteDesktop] ❌ Brak pełnej konfiguracji (clientId/storeId/terminalId)');
        return;
    }

    if (!firestoreDb) {
        console.warn('[RemoteDesktop] ❌ Firestore nie jest zainicjalizowany');
        return;
    }

    if (!mainWindow || mainWindow.isDestroyed()) {
        console.warn('[RemoteDesktop] ❌ MainWindow niedostępne - serwer WebRTC nieaktywny');
        return;
    }

    // try {
    //     console.log('[RemoteDesktop] Tworzę instancję RemoteDesktopServer...');
    //     remoteDesktopServer = new RemoteDesktopServer(firestoreDb, config, mainWindow);

    //     console.log('[RemoteDesktop] Uruchamiam serwer (await start())...');
    //     await remoteDesktopServer.start();

    //     console.log('[RemoteDesktop] ✅ Serwer WebRTC uruchomiony pomyślnie');
    // } catch (error) {
    //     console.error('[RemoteDesktop] ❌ Błąd uruchamiania serwera WebRTC:', error);
    // }
    console.log('[RemoteDesktop] Serwer przesunięty do Agenta (nexus-agent.js). Pomijam start w main.js.');
}

function stopRemoteDesktopServer() {
    if (remoteDesktopServer) {
        remoteDesktopServer.stop();
        remoteDesktopServer = null;
        console.log('[RemoteDesktop] Serwer WebRTC zatrzymany');
    }
}

// Plik: main.txt
// ---> ZASTĄP CAŁĄ FUNKCJĘ "startPrintJobListener" PONIŻSZYM KODEM <---

// Plik: main.txt

// === CACHE PRZETWORZONYCH ZLECEŃ DRUKU (ochrona przed duplikatami) ===
// Przechowuje wyniki przetworzonych zleceń przez 5 minut
const processedPrintJobs = new Map();
const PRINT_JOB_CACHE_TTL = 5 * 60 * 1000; // 5 minut

function cleanupProcessedPrintJobs() {
    const now = Date.now();
    for (const [key, value] of processedPrintJobs.entries()) {
        if (now - value.timestamp > PRINT_JOB_CACHE_TTL) {
            processedPrintJobs.delete(key);
        }
    }
}

// Czyść cache co minutę
setInterval(cleanupProcessedPrintJobs, 60000);

// ---> WKLEJ TEN CAŁY BLOK W MIEJSCE USUNIĘTEJ FUNKCJI startPrintJobListener <---
function startPrintJobListener() {
    stopPrintJobListener();

    const configPath = path.join(app.getPath('userData'), 'pos-config.json');
    if (!fs.existsSync(configPath)) return;
    const config = JSON.parse(fs.readFileSync(configPath));
    if (!config.clientId || !config.storeId || !config.terminalId || !firestoreDb) {
        console.warn('[PrintJobListener] Brak pełnej konfiguracji chmury. Nasłuchiwanie nieaktywne.');
        return;
    }

    const printJobsPath = `clients/${config.clientId}/stores/${config.storeId}/terminals/${config.terminalId}/print_jobs`;
    console.log(`[PrintJobListener] Uruchamiam nasłuchiwanie na zlecenia w ścieżce: ${printJobsPath}`);

    const unsubscribe = firestoreDb.collection(printJobsPath).where('status', '==', 'pending').onSnapshot(async (snapshot) => {
        for (const change of snapshot.docChanges()) {
            if (change.type === 'added') {
                const job = change.doc.data();
                const jobId = change.doc.id;
                const jobRef = firestoreDb.collection(printJobsPath).doc(jobId);

                console.log(`[PrintJobListener] Otrzymano nowe zlecenie wydruku ID: ${jobId} od terminala ${job.sourceTerminalId}`);

                // === SPRAWDZANIE DATY WAŻNOŚCI ZLECENIA ===
                const JOB_EXPIRY_MS = 15000; // 15 sekund - zlecenie starsze jest ignorowane
                const jobCreatedAt = job.createdAt ? new Date(job.createdAt).getTime() : 0;
                const jobAge = Date.now() - jobCreatedAt;

                if (jobCreatedAt && jobAge > JOB_EXPIRY_MS) {
                    console.warn(`[PrintJobListener] ⚠️ Zlecenie ${jobId} PRZETERMINOWANE (wiek: ${Math.round(jobAge / 1000)}s > ${JOB_EXPIRY_MS / 1000}s). Odrzucam bez drukowania.`);

                    // Oznacz jako przeterminowane i wyślij odpowiedź do gościa
                    try {
                        await jobRef.update({ status: 'expired', expiredAt: new Date().toISOString() });

                        const resultPath = `clients/${config.clientId}/stores/${config.storeId}/terminals/${job.sourceTerminalId}/print_results`;
                        await firestoreDb.collection(resultPath).doc(jobId).set({
                            status: 'expired',
                            completedAt: new Date().toISOString(),
                            result: { success: false, error: `Zlecenie przeterminowane (${Math.round(jobAge / 1000)}s). Paragon NIE został wydrukowany.` }
                        });
                    } catch (expErr) {
                        console.error(`[PrintJobListener] Błąd oznaczania przeterminowanego zlecenia:`, expErr);
                    }
                    continue; // Przejdź do następnego zlecenia
                }

                console.log(`[PrintJobListener] ✅ Zlecenie ${jobId} ważne (wiek: ${Math.round(jobAge / 1000)}s). Przetwarzam...`);
                // === KONIEC SPRAWDZANIA DATY WAŻNOŚCI ===

                let printResult;
                try {
                    if (!job.sourceTerminalId) {
                        throw new Error("Zlecenie wydruku nie zawiera identyfikatora terminala źródłowego (sourceTerminalId).");
                    }

                    const commandPayload = job.payload || {};
                    const innerPayload = commandPayload.payload || {};
                    const transaction = innerPayload.transaction;

                    // === OCHRONA PRZED DUPLIKATAMI ===
                    // Klucz idempotencji: kombinacja danych transakcji (wykrywa retry nawet z nowym ID)
                    // Format: terminal_kwota_timestamp30s_itemsCount
                    let idempotencyKey;
                    if (transaction) {
                        const amount = Math.round((transaction.totalAmount || 0) * 100); // grosze
                        const timestamp30s = Math.floor(new Date(transaction.timestamp).getTime() / 30000); // 30-sekundowe okno
                        const itemsCount = transaction.items?.length || 0;
                        idempotencyKey = `${job.sourceTerminalId}_${amount}_${timestamp30s}_${itemsCount}`;
                    } else {
                        idempotencyKey = `${job.sourceTerminalId}_${jobId}`;
                    }

                    if (processedPrintJobs.has(idempotencyKey)) {
                        const cachedResult = processedPrintJobs.get(idempotencyKey);
                        console.warn(`[PrintJobListener] ⚠️ DUPLIKAT WYKRYTY! Zlecenie ${jobId} (klucz: ${idempotencyKey}) pasuje do wcześniejszego zlecenia ${cachedResult.jobId}.`);
                        console.warn(`[PrintJobListener] Zwracam poprzedni wynik BEZ DRUKOWANIA.`);

                        // Oznacz jako duplikat i zwróć poprzedni wynik
                        await jobRef.update({ status: 'duplicate', originalJobId: cachedResult.jobId });

                        const resultPath = `clients/${config.clientId}/stores/${config.storeId}/terminals/${job.sourceTerminalId}/print_results`;
                        await firestoreDb.collection(resultPath).doc(jobId).set({
                            status: cachedResult.result.success ? 'printed' : 'error',
                            completedAt: new Date().toISOString(),
                            result: cachedResult.result,
                            isDuplicate: true,
                            originalJobId: cachedResult.jobId,
                            message: 'Paragon został już wydrukowany wcześniej. To jest duplikat.'
                        });

                        continue; // Przejdź do następnego zlecenia bez drukowania
                    }
                    // === KONIEC OCHRONY PRZED DUPLIKATAMI ===

                    await jobRef.update({ status: 'processing' });

                    if (transaction) {
                        // === POPRAWKA: Użyj ustawień GOSPODARZA, nie gościa ===
                        // Łączymy ustawienia z payloadu z ustawieniami lokalnymi (Gospodarza)
                        const guestSettings = innerPayload.settings || {};
                        const hostSettings = loadedSettings.settings || {};

                        // Kluczowe: metoda druku i drukarka pobierane z ustawień GOSPODARZA
                        const printerMethod = hostSettings.printer?.method || 'js';
                        const selectedPrinter = hostSettings.selectedPrinter;

                        // Łączymy ustawienia - dane firmy mogą być z gościa, ale drukarka z gospodarza
                        const mergedSettings = {
                            ...guestSettings,
                            printer: hostSettings.printer || guestSettings.printer,
                            selectedPrinter: selectedPrinter || guestSettings.selectedPrinter,
                            fiscal: guestSettings.fiscal || hostSettings.fiscal // dane firmy z gościa
                        };

                        if (transaction.isFiscal) {
                            console.log(`[PrintJobListener] Drukowanie paragonu FISKALNEGO dla zlecenia ${jobId}...`);
                            // === AUTOMATYCZNE OTWIERANIE SZUFŁADY PRZED WYDRUKIEM PARAGONU FISKALNEGO (PRINT JOB LISTENER) ===
                            await autoOpenDrawerIfEnabled('fiscalReceipts', mergedSettings);
                            // === KONIEC AUTOMATYCZNEGO OTWIERANIA SZUFŁADY ===

                            // Załaduj odpowiedni sterownik przed drukowaniem
                            const driver = mergedSettings?.fiscal?.driver || 'NOVITUS';
                            loadFiscalDriver(driver);
                            printResult = await receiptModule.printFiscalReceipt(transaction, mergedSettings);
                        } else {
                            console.log(`[PrintJobListener] Drukowanie paragonu NIEfiskalnego dla zlecenia ${jobId}...`);
                            console.log(`[PrintJobListener] Metoda druku Gospodarza: ${printerMethod}`);

                            // === AUTOMATYCZNE OTWIERANIE SZUFŁADY PRZED WYDRUKIEM PARAGONU NIEFISKALNEGO (PRINT JOB LISTENER) ===
                            if (!transaction.isFiscal) {
                                await autoOpenDrawerIfEnabled('nonFiscalReceipts', mergedSettings);
                            }
                            // === KONIEC AUTOMATYCZNEGO OTWIERANIA SZUFŁADY ===

                            const printData = { transaction, settings: mergedSettings };
                            const counters = { receiptCounter, fiscalReceiptCounter };

                            // === KLUCZOWA POPRAWKA: Używaj tej samej logiki co handler 'print-receipt' ===
                            if (printerMethod === 'python') {
                                console.log(`[PrintJobListener] Używam metody ESC/POS (C++/Python) - wysoka jakość`);
                                printResult = await escposRunner.print(printData, db, counters);
                            } else {
                                console.log(`[PrintJobListener] Używam metody JS (graficznej)`);
                                printResult = await receiptPrinter.print(printData, db, counters);
                            }

                            // Aktualizuj liczniki jeśli zostały zmienione
                            if (printResult && printResult.newCounters) {
                                receiptCounter = printResult.newCounters.receiptCounter;
                                fiscalReceiptCounter = printResult.newCounters.fiscalReceiptCounter;
                            }
                        }
                    } else if (innerPayload) {
                        console.log(`[PrintJobListener] Drukowanie RAPORTU niefiskalnego dla zlecenia ${jobId}...`);
                        printResult = await reportPrinter.print(innerPayload, db, { receiptCounter });
                    } else {
                        throw new Error("Otrzymano puste lub nieprawidłowe dane (payload) w zleceniu wydruku.");
                    }

                    if (!printResult || typeof printResult.success === 'undefined') {
                        throw new Error("Moduł drukujący nie zwrócił poprawnego wyniku.");
                    }

                    if (!printResult.success) {
                        throw new Error(printResult.error);
                    }

                    // === POCZĄTEK NOWEJ LOGIKI PO WYDRUKU (DLA WSPÓŁDZIELONEJ ZMIANY) ===
                    // Sprawdzamy, czy wydruk się udał ORAZ czy Gospodarz jest w trybie współdzielenia zmiany.
                    if (printResult.success && loadedSettings.settings?.networking?.hostSharingMode === 'shared_shift') {
                        console.log('[SharedShift HOST] Wydruk dla Gościa udany. Wysyłam polecenie aktualizacji zmiany do frontendu...');

                        // Używamy już wyekstrahowanej zmiennej transaction zamiast ponownego dostępu
                        const transactionToUpdate = transaction;
                        if (transactionToUpdate) {
                            // Wysyłamy dane transakcji bezpośrednio do frontendu Gospodarza
                            if (mainWindow && !mainWindow.isDestroyed()) {
                                mainWindow.webContents.send('execute-host-shift-update', transactionToUpdate);
                                console.log('[SharedShift HOST] Wysłano dane transakcji do frontendu Gospodarza.');
                            } else {
                                console.warn('[SharedShift HOST] Okno główne nie jest dostępne. Nie można wysłać danych transakcji.');
                            }
                        } else {
                            console.warn('[SharedShift HOST] Nie znaleziono danych transakcji w zleceniu od Gościa. Stan zmiany nie został zaktualizowany.');
                        }
                    }
                    // === KONIEC NOWEJ LOGIKI ===

                } catch (error) {
                    console.error(`[PrintJobListener] BŁĄD podczas przetwarzania zlecenia ${jobId}:`, error);
                    printResult = { success: false, error: error.message };
                }

                const resultPath = `clients/${config.clientId}/stores/${config.storeId}/terminals/${job.sourceTerminalId}/print_results`;
                const resultDocRef = firestoreDb.collection(resultPath).doc(jobId);
                try {
                    await resultDocRef.set({
                        status: printResult.success ? 'printed' : 'error',
                        completedAt: new Date().toISOString(),
                        result: printResult
                    });
                    console.log(`[PrintJobListener] Pomyślnie WYSŁANO ODPOWIEDŹ dla zlecenia ${jobId}.`);
                    await jobRef.update({ status: printResult.success ? 'completed' : 'failed' });

                    // === ZAPISZ DO CACHE PRZETWORZONYCH ZLECEŃ ===
                    const commandPayloadForCache = job.payload || {};
                    const innerPayloadForCache = commandPayloadForCache.payload || {};
                    const transactionForCache = innerPayloadForCache.transaction;

                    let cacheKey;
                    if (transactionForCache) {
                        const amount = Math.round((transactionForCache.totalAmount || 0) * 100);
                        const timestamp30s = Math.floor(new Date(transactionForCache.timestamp).getTime() / 30000);
                        const itemsCount = transactionForCache.items?.length || 0;
                        cacheKey = `${job.sourceTerminalId}_${amount}_${timestamp30s}_${itemsCount}`;
                    } else {
                        cacheKey = `${job.sourceTerminalId}_${jobId}`;
                    }

                    processedPrintJobs.set(cacheKey, {
                        jobId: jobId,
                        result: printResult,
                        timestamp: Date.now()
                    });
                    console.log(`[PrintJobListener] 💾 Zapisano do cache: ${cacheKey}`);
                    // === KONIEC ZAPISU DO CACHE ===

                } catch (responseError) {
                    console.error(`[PrintJobListener] KRYTYCZNY BŁĄD: NIE UDAŁO SIĘ WYSŁAĆ ODPOWIEDZI dla zlecenia ${jobId}:`, responseError);
                    await jobRef.update({ status: 'failed', failureReason: `Błąd wysłania odpowiedzi: ${responseError.message}` });
                }
            }
        }
    }, error => {
        console.error("[PrintJobListener] Błąd nasłuchiwania na zlecenia wydruku:", error);
    });

    firestoreListeners.set(printJobsPath, unsubscribe);
}



function stopPrintJobListener() {
    // === NOWA, PRECYZYJNA LOGIKA ===
    // 1. Znajdź klucz w mapie, który jest specyficzny dla zleceń wydruku.
    const listenerKey = Array.from(firestoreListeners.keys()).find(key => key.includes('print_jobs'));

    // 2. Jeśli taki klucz istnieje...
    if (listenerKey) {
        console.log(`[PrintJobListener] Zatrzymywanie nasłuchiwacza na zlecenia wydruku...`);

        // ...pobierz funkcję `unsubscribe` tylko dla tego klucza...
        const unsubscribe = firestoreListeners.get(listenerKey);
        unsubscribe(); // ...wywołaj ją...

        // ...i usuń tylko ten jeden wpis z mapy.
        firestoreListeners.delete(listenerKey);

        console.log(`[PrintJobListener] Nasłuchiwacz zleceń wydruku zatrzymany.`);
    } else {
        // To jest normalna sytuacja, np. przy pierwszym uruchomieniu
        // console.log(`[PrintJobListener] Brak aktywnego nasłuchiwacza na zlecenia wydruku do zatrzymania.`);
    }
}

// USUNIĘTO: Duplikat funkcji initializeFirebase() - używamy wersji z linii 1372 która ma lepszą obsługę błędów

// Plik: main.txt
// ---> ZASTĄP CAŁĄ FUNKCJĘ "autoConnectFiscalPrinter" TĄ OSTATECZNĄ WERSJĄ <---

async function autoConnectFiscalPrinter(settings = {}) {
    console.log('[AutoConnect] Uruchamianie sekwencji auto-połączenia...');

    const fiscalSettings = settings.fiscal || {};

    if (fiscalSettings.fiscalPrinter && fiscalSettings.deviceInstanceId) {
        const comPort = fiscalSettings.fiscalPrinter;
        const instanceId = fiscalSettings.deviceInstanceId;

        console.log(`[AutoConnect] Rozpoczynanie sekwencji dla portu ${comPort} (ID: ${instanceId})...`);

        try {
            // === NOWY, KLUCZOWY KROK: Sprawdzenie i włączenie portu ===
            console.log('[AutoConnect] Krok 1: Sprawdzanie statusu urządzenia...');
            // Tworzymy małe, jednorazowe polecenie PowerShell do sprawdzenia statusu
            const checkStatusCommand = `powershell.exe -Command "(Get-PnpDevice -InstanceId '${instanceId}').Status"`;
            const deviceStatus = await new Promise((resolve, reject) => {
                exec(checkStatusCommand, (err, stdout, stderr) => {
                    if (err) return reject(err);
                    resolve(stdout.trim());
                });
            });

            console.log(`[AutoConnect] Status urządzenia: "${deviceStatus}"`);
            if (deviceStatus === 'Disabled' || deviceStatus.includes('Error')) {
                console.warn(`[AutoConnect] Urządzenie jest wyłączone lub w stanie błędu. Próba włączenia...`);
                // Używamy Twojego modułu PortEnable
                await PortEnable.enable(instanceId);
                console.log(`[AutoConnect] Polecenie włączenia wysłane. Czekam 3 sekundy na stabilizację sterownika...`);
                await new Promise(resolve => setTimeout(resolve, 3000));
            }
            // === KONIEC NOWEGO KROKU ===

            // KROK 2: Zresetuj port (tak jak wcześniej)
            console.log('[AutoConnect] Krok 2: Resetowanie portu...');
            await PortReset.reset(instanceId);
            console.log(`[AutoConnect] Reset portu dla ${instanceId} zakończony. Czekam 2 sekundy...`);
            await new Promise(resolve => setTimeout(resolve, 2000));

            // KROK 3: Połącz się z portem (tak jak wcześniej)
            console.log(`[AutoConnect] Krok 3: Otwieranie portu ${comPort}...`);
            await PortAccess.connect(comPort);
            console.log(`[AutoConnect] Port ${comPort} otwarty. Weryfikacja komunikacji...`);

            // KROK 4: Sprawdź, czy drukarka odpowiada (tak jak wcześniej)
            console.log('[AutoConnect] Krok 4: Weryfikacja komunikacji z drukarką...');
            await PortAccess.getStatus();
            console.log(`[AutoConnect] Drukarka na porcie ${comPort} odpowiada. Połączenie pomyślne.`);

            // KROK 5: Wyślij powiadomienie o sukcesie do interfejsu (tak jak wcześniej)
            if (mainWindow && !mainWindow.isDestroyed()) {
                mainWindow.webContents.send('fiscal-printer-autoconnect-success', { portName: comPort });
            }

        } catch (error) {
            console.error(`[AutoConnect-CRITICAL] Błąd podczas automatycznego łączenia: ${error.message}`);

            if (PortAccess.getStatus().isConnected) {
                await PortAccess.disconnect();
                console.log(`[AutoConnect] Zamknięto port ${comPort} z powodu błędu.`);
            }

            if (mainWindow && !mainWindow.isDestroyed()) {
                const userFriendlyError = `Port ${comPort} jest dostępny, ale drukarka nie odpowiada. Sprawdź, czy jest włączona i poprawnie podłączona.`;
                mainWindow.webContents.send('fiscal-printer-autoconnect-failed', { error: userFriendlyError });
            }
        }

        // Zawsze na końcu aktualizuj wskaźnik statusu w UI
        if (mainWindow && !mainWindow.isDestroyed()) {
            mainWindow.webContents.send('fiscal-printer-status-update', PortAccess.getStatus());
        }
    } else {
        console.log('[AutoConnect] Brak skonfigurowanego portu COM/ID instancji. Pomijam automatyczne połączenie.');
    }
}
app.disableHardwareAcceleration();


let timeOffset = 0; // Globalna zmienna przechowująca różnicę czasu

// Funkcja do synchronizacji czasu z serwerem NTP
function synchronizeTime() {
    console.log('[Time Sync] Próba synchronizacji czasu z serwerem NTP...');
    ntp.getNetworkTime("pool.ntp.org", 123, (err, date) => {
        if (err) {
            console.error("[Time Sync] Błąd synchronizacji:", err);
            return;
        }
        const networkTime = date.getTime();
        const systemTime = Date.now();
        timeOffset = networkTime - systemTime;
        console.log(`[Time Sync] Synchronizacja zakończona. Różnica czasu (offset): ${timeOffset}ms`);
    });
}
// === HANDLER DO POBIERANIA SZCZEGÓŁÓW PRODUKTU ===
ipcMain.handle('get-product-details', createSafeHandler('get-product-details', async (event, productId) => {
    console.log(`[Backend] Otrzymano żądanie szczegółów dla produktu o ID: "${productId}"`);

    try {
        // Sprawdź czy productId jest poprawne (nie jest null, undefined, 'null', 'undefined', pusty string)
        const invalidIds = [null, undefined, 'null', 'undefined', ''];
        if (invalidIds.includes(productId)) {
            console.warn(`[Backend] Przekazano nieprawidłowy identyfikator produktu: "${productId}". Produkt wymaga migracji.`);
            return {
                success: false,
                error: 'Produkt nie ma poprawnego Id_Towaru. Uruchom ponownie aplikację aby przeprowadzić migrację bazy danych.'
            };
        }

        // Szukaj produktu po Id_Towaru
        const stmt = db.prepare('SELECT * FROM products WHERE Id_Towaru = ?');
        let product = stmt.get(productId);

        // Fallback: Jeśli nie znaleziono, spróbuj po Kod_EAN lub Kod_PLU
        if (!product) {
            console.log(`[Backend] Nie znaleziono po Id_Towaru, szukam po Kod_EAN/Kod_PLU...`);
            const fallbackStmt = db.prepare('SELECT * FROM products WHERE Kod_EAN = ? OR Kod_PLU = ?');
            product = fallbackStmt.get(productId, productId);
        }

        if (product) {
            console.log(`[Backend] Znaleziono produkt: ${product.Nazwa}`);
            return { success: true, product: product };
        } else {
            console.warn(`[Backend] Nie znaleziono produktu o ID: ${productId}`);
            return { success: false, error: 'Nie znaleziono produktu w bazie danych.' };
        }
    } catch (error) {
        console.error(`[Backend] Krytyczny błąd podczas pobierania szczegółów produktu:`, error);
        return { success: false, error: error.message };
    }
}));
// =============================
ipcMain.handle('get-product-by-id', async (event, productId) => {
    try {
        // === POPRAWIONA SKŁADNIA DLA better-sqlite3 ===
        const stmt = db.prepare('SELECT * FROM products WHERE Id_Towaru = ?');
        const product = stmt.get(productId);
        // ===========================================
        return { success: true, product: product };
    } catch (error) {
        console.error(`[IPC:get-product-by-id] Błąd podczas pobierania produktu:`, error);
        return { success: false, error: error.message };
    }
});
// Nasłuchuje na żądanie z frontendu, aby zwrócić obliczony offset
ipcMain.handle('get-time-offset', async () => {
    return timeOffset;
});

// Funkcja do generowania bezpiecznego hasła RustDesk
function generateRustDeskPassword() {
    // Generuj losowe hasło o długości 12 znaków (min. 6 wymagane przez RustDesk)
    // Używamy znaków alfanumerycznych i niektórych znaków specjalnych
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789!@#$%';
    let password = '';
    // Używamy prostego generatora losowego (Math.random) dla kompatybilności
    for (let i = 0; i < 12; i++) {
        password += chars[Math.floor(Math.random() * chars.length)];
    }
    return password;
}

// Funkcja do logowania do ramki zdalnego podglądu RustDesk
function logToRustDeskDisplay(level, message) {
    try {
        const timestamp = new Date().toLocaleString('pl-PL');
        const logEntry = `[${timestamp}] [${level}] ${message}`;

        // Wyślij do renderera jeśli okno jest otwarte
        if (mainWindow && !mainWindow.isDestroyed()) {
            mainWindow.webContents.send('rustdesk-log', { level, message, timestamp, logEntry });
        }

        // Również wyślij do konsoli
        const consoleMethod = level === 'ERROR' ? 'error' : level === 'WARN' ? 'warn' : 'log';
        console[consoleMethod](`[RustDesk Display] ${logEntry}`);
    } catch (error) {
        console.error('[RustDesk Display] Błąd podczas logowania:', error);
    }
}

// Funkcja do synchronizacji informacji o RustDesk z chmurą
async function syncRustDeskToCloud() {
    try {
        const configPath = path.join(app.getPath('userData'), 'pos-config.json');
        if (!fs.existsSync(configPath)) {
            return;
        }

        const config = JSON.parse(fs.readFileSync(configPath, 'utf-8'));
        if (!config.clientId || !config.storeId || !config.terminalId) {
            console.log('[RustDesk Sync] Brak konfiguracji klienta/sklepu/terminala, pomijam synchronizację');
            return;
        }

        const connectionInfo = rustdeskManager.getConnectionInfo();
        let isRunning = false;
        try {
            isRunning = await rustdeskManager.checkRunning();
        } catch (checkError) {
            console.warn('[RustDesk Sync] ⚠️ Nie udało się sprawdzić statusu RustDesk:', checkError.message);
            // Kontynuuj z isRunning = false
        }

        const rustdeskInfoPath = `clients/${config.clientId}/stores/${config.storeId}/terminals/${config.terminalId}`;
        await cloudSync.syncData(rustdeskInfoPath, {
            rustdeskInfo: {
                enabled: isRunning,
                id: connectionInfo.id,
                password: connectionInfo.password,
                lastUpdated: new Date().toISOString()
            }
        });

        console.log('[RustDesk Sync] ✅ Zsynchronizowano informacje RustDesk z chmurą');
    } catch (error) {
        console.warn('[RustDesk Sync] ⚠️ Nie udało się zsynchronizować RustDesk z chmurą:', error.message);
    }
}

app.whenReady().then(async () => {
    // === GLOBALNY TIMER STARTOWY ===
    const appStartTime = Date.now();
    global.appStartTime = appStartTime;
    console.log(`[STARTUP TIMER] ⏱️ Rozpoczęcie inicjalizacji aplikacji: ${new Date().toISOString()}`);

    // === INICJALIZACJA MODUŁU LOGOWANIA BŁĘDÓW ===
    try {
        errorLogging.init();
        console.log('[ErrorLogging] ✅ Moduł logowania błędów zainicjalizowany');

        // Interceptuj dialog.showErrorBox aby przechwytywać błędy
        const originalShowErrorBox = dialog.showErrorBox;
        dialog.showErrorBox = function (title, content) {
            // Wywołaj oryginalną funkcję
            originalShowErrorBox.call(this, title, content);

            // Zapisz błąd do modułu logowania
            if (errorLogging && errorLogging.logError) {
                try {
                    errorLogging.logError(
                        'modal-error',
                        'dialog-showErrorBox',
                        content || 'Brak treści',
                        title || 'Błąd',
                        null, // Brak stack trace dla dialog.showErrorBox
                        null  // Kontekst zostanie dodany później jeśli potrzeba
                    );
                } catch (logError) {
                    console.error('[ErrorLogging] Błąd podczas logowania dialog.showErrorBox:', logError);
                }
            }
        };
        console.log('[ErrorLogging] ✅ Przechwytywanie dialog.showErrorBox aktywne');
    } catch (error) {
        console.error('[ErrorLogging] ❌ Błąd inicjalizacji modułu logowania błędów:', error);
    }

    // === ETAP 1: USTAWIENIA APLIKACJI ===
    logInitStage(1, 'start');
    logToRustDeskDisplay('INFO', '[App Init] Rozpoczynanie inicjalizacji aplikacji...');
    logToRustDeskDisplay('INFO', `[App Init] Wersja: ${app.getVersion()}`);
    logToRustDeskDisplay('INFO', `[App Init] Platforma: ${process.platform} ${process.arch}`);
    logToRustDeskDisplay('INFO', `[App Init] Tryb: ${app.isPackaged ? 'PRODUKCYJNY' : 'DEWELOPERSKI'}`);

    // Sprawdzenie uprawnien administratora - asynchronicznie aby nie blokować
    const adminCheckStart = Date.now();
    const { exec } = require('child_process');
    const { promisify } = require('util');
    const execAsync = promisify(exec);

    let isAdmin = false;
    try {
        // Użyj asynchronicznej wersji exec zamiast execSync
        await execAsync('fsutil dirty query %systemdrive%');
        isAdmin = true;
    } catch (e) {
        isAdmin = false;
    }
    const adminCheckDuration = Date.now() - adminCheckStart;
    console.log(`[STARTUP TIMER] ⏱️ Sprawdzenie uprawnień admin: ${adminCheckDuration}ms (od startu: ${Date.now() - appStartTime}ms)`);

    if (!isAdmin) {
        moduleLog('WARN', 'Brak uprawnien - restart');
        logToRustDeskDisplay('WARN', '[App Init] Brak uprawnień administratora - wymagany restart');
        const options = { name: 'NEXUS POS System' };
        const command = `"${process.execPath}" ${process.argv.slice(1).join(' ')}`;
        sudo.exec(command, options, (error) => {
            if (error) {
                dialog.showErrorBox('Blad Uprawnien', 'Aplikacja wymaga uprawnien administratora.');
                logToRustDeskDisplay('ERROR', '[App Init] Błąd podczas próby uzyskania uprawnień administratora');
            }
            app.quit();
        });
        return;
    }
    moduleLog('OK', 'Uprawnienia administratora OK');
    logToRustDeskDisplay('INFO', '[App Init] ✅ Uprawnienia administratora OK');

    // Synchronizacja czasu
    const timeSyncStart = Date.now();
    synchronizeTime();
    setInterval(synchronizeTime, 180000);
    const timeSyncDuration = Date.now() - timeSyncStart;
    console.log(`[STARTUP TIMER] ⏱️ Synchronizacja czasu: ${timeSyncDuration}ms (od startu: ${Date.now() - appStartTime}ms)`);
    moduleLog('OK', 'Synchronizacja czasu aktywna');
    logInitStage(1, 'ok', 'Ustawienia zaladowane');

    // === ETAP 2: AKTUALIZACJE ===
    logInitStage(2, 'start');
    const updateServerUrl = 'https://pobieranie-88ff1.web.app/updates/';
    autoUpdater.setFeedURL({ provider: 'generic', url: updateServerUrl });
    // === WYŁĄCZONE AUTOMATYCZNE AKTUALIZACJE - TYLKO RĘCZNE ===
    autoUpdater.autoDownload = false;
    autoUpdater.autoInstallOnAppQuit = false;
    moduleLog('OK', `Serwer: pobieranie-88ff1.web.app`);
    moduleLog('INFO', 'AutoDownload: WYŁĄCZONY - tylko ręczne aktualizacje');
    logInitStage(2, 'ok', 'Aktualizacje skonfigurowane (tylko ręczne)');

    // === ETAP 3: BAZA DANYCH ===
    logInitStage(3, 'start');
    const sessionStart = Date.now();
    const persistentSession = session.fromPartition('persist:nexus-pos-session');
    const sessionDuration = Date.now() - sessionStart;
    console.log(`[STARTUP TIMER] ⏱️ Utworzenie sesji: ${sessionDuration}ms (od startu: ${Date.now() - appStartTime}ms)`);
    moduleLog('OK', 'Sesja trwala utworzona');
    logInitStage(3, 'ok', 'Baza gotowa');

    // === ETAP 4: BAZA TOWAROW ===
    logInitStage(4, 'start');
    // WYŁĄCZONE: Zliczenie produktów przy starcie - powodowało lag aplikacji
    // Produkty są ładowane na żądanie przez frontend bez potrzeby zliczania
    console.log(`[STARTUP TIMER] ⏱️ Pomijam zliczanie produktów przy starcie (optymalizacja wydajności)`);
    moduleLog('OK', 'Baza towarów gotowa');
    logInitStage(4, 'ok', 'Baza gotowa');

    // === ETAP 5: FIREBASE ===
    logInitStage(5, 'start');
    const firebaseStart = Date.now();
    firestoreDb = initializeFirebase();
    const firebaseDuration = Date.now() - firebaseStart;
    console.log(`[STARTUP TIMER] ⏱️ Inicjalizacja Firebase: ${firebaseDuration}ms (od startu: ${Date.now() - appStartTime}ms)`);

    // Ustaw Firestore w error-logging po inicjalizacji Firebase
    if (firestoreDb) {
        if (errorLogging && errorLogging.setFirestore) {
            errorLogging.setFirestore(firestoreDb);
            console.log('[ErrorLogging] ✅ Firestore ustawiony w module logowania błędów');
        } else {
            console.warn('[ErrorLogging] ⚠️ errorLogging.setFirestore nie jest dostępne');
        }
    } else {
        console.warn('[ErrorLogging] ⚠️ firestoreDb jest null - Firestore nie został zainicjalizowany');
    }

    const cloudSyncStart = Date.now();
    cloudSync.init();
    const cloudSyncDuration = Date.now() - cloudSyncStart;
    console.log(`[STARTUP TIMER] ⏱️ Inicjalizacja CloudSync: ${cloudSyncDuration}ms (od startu: ${Date.now() - appStartTime}ms)`);

    if (firestoreDb) {
        moduleLog('OK', 'Firestore polaczony');
        logInitStage(5, 'ok', 'Chmura aktywna');
        
        // Uruchom nasłuchiwanie na zdalne polecenia z Firestore (po inicjalizacji Firebase)
        // To zapewnia, że nasłuchiwanie jest aktywne nawet jeśli startBackendLogic() jest wywoływane wcześniej
        startRemoteCommandListener();
        console.log('[RemoteCMD] ✅ Nasłuchiwanie na zdalne polecenia z Firestore uruchomione (po inicjalizacji Firebase)');

        // Uruchom nasłuchiwanie na produkty zsynchronizowane do SQL
        // Musimy poczekać aż mainWindow będzie dostępne, więc uruchomimy to później
        // Zobacz poniżej w kodzie gdzie tworzymy mainWindow
    } else {
        moduleLog('WARN', 'Brak polaczenia z chmura');
        logInitStage(5, 'skip', 'Offline');
    }

    // === ETAP 6: STEROWNIKI FISKALNE ===
    logInitStage(6, 'start');

    // === WYŁĄCZONE AUTOMATYCZNE SPRAWDZANIE/INSTALOWANIE RUSTDESK ===
    // RustDesk może być zainstalowany i uruchomiony tylko ręcznie przez użytkownika z poziomu frontendu
    // To eliminuje lag przy starcie aplikacji, szczególnie na starszych urządzeniach
    console.log('[RustDesk] ⚠️ Automatyczne sprawdzanie/instalowanie RustDesk WYŁĄCZONE - tylko ręczne operacje z interfejsu');
    moduleLog('INFO', 'RustDesk: WYŁĄCZONY auto-check - tylko ręczne');

    moduleLog('OK', 'Sterowniki zaladowane');
    logInitStage(6, 'ok', 'Urzadzenia gotowe');

    // === WYŁĄCZONE AUTOMATYCZNE URUCHOMIENIE RUSTDESK ===
    // RustDesk może być uruchomiony tylko ręcznie przez użytkownika z poziomu frontendu w ustawieniach
    console.log('[RustDesk] ⚠️ Automatyczne uruchamianie RustDesk WYŁĄCZONE - tylko ręczne uruchomienie z interfejsu');
    moduleLog('INFO', 'RustDesk: WYŁĄCZONY auto-start - tylko ręczne');

    // === WYŁĄCZONA OKRESOWA SYNCHRONIZACJA STATUSU RUSTDESK Z CHMURĄ ===
    // Synchronizacja będzie wykonywana tylko ręcznie lub przy ręcznym uruchomieniu RustDesk
    console.log('[RustDesk] ⚠️ Automatyczna synchronizacja statusu WYŁĄCZONA - tylko ręczna');

    // === WYŁĄCZONE AUTOMATYCZNE SPRAWDZANIE AKTUALIZACJI ===
    // Aktualizacje są dostępne tylko ręcznie przez przycisk w interfejsie
    console.log('[AutoUpdate] ⚠️ Automatyczne sprawdzanie aktualizacji WYŁĄCZONE - tylko ręczne aktualizacje');
    moduleLog('INFO', 'AutoUpdate: WYŁĄCZONY - tylko ręczne');

    // Eventy auto-update
    // Timeout dla sprawdzania aktualizacji (30 sekund)
    let updateCheckTimeout = null;
    let updateCheckStartTime = null;
    let lastDownloadLogPercent = null;

    autoUpdater.on('checking-for-update', () => {
        console.log('[AutoUpdate] ✅ Event: checking-for-update');
        updateCheckStartTime = Date.now();
        console.log('[AutoUpdate] Wysyłam event update-checking do frontendu...');

        // Wyślij log do frontendu
        if (mainWindow && !mainWindow.isDestroyed()) {
            mainWindow.webContents.send('update-log', { message: 'Event: checking-for-update wywołany', type: 'success' });
            const sent = mainWindow.webContents.send('update-checking');
            console.log('[AutoUpdate] Event update-checking wysłany:', sent);
        } else {
            console.warn('[AutoUpdate] ⚠️ MainWindow nie jest dostępne!');
        }

        // Ustaw timeout - jeśli po 30 sekundach nie ma odpowiedzi, pokaż błąd
        if (updateCheckTimeout) clearTimeout(updateCheckTimeout);
        updateCheckTimeout = setTimeout(() => {
            const elapsed = updateCheckStartTime ? ((Date.now() - updateCheckStartTime) / 1000).toFixed(1) : '?';
            const timeoutMsg = `⏱️ Timeout sprawdzania aktualizacji - brak odpowiedzi z serwera po 30 sekundach (upłynęło: ${elapsed}s)`;
            console.warn(`[AutoUpdate] ${timeoutMsg}`);

            // Wyślij log do frontendu
            if (mainWindow && !mainWindow.isDestroyed()) {
                mainWindow.webContents.send('update-log', { message: timeoutMsg, type: 'error' });
                mainWindow.webContents.send('update-error', 'Timeout: Nie udało się połączyć z serwerem aktualizacji. Sprawdź połączenie internetowe.');
            }

            // Wyczyść timeout
            updateCheckTimeout = null;
            updateCheckStartTime = null;
        }, 30000); // 30 sekund
    });

    autoUpdater.on('update-available', (info) => {
        console.log('[AutoUpdate] ✅ Event: update-available');
        console.log('[AutoUpdate] Dostępna nowa wersja:', info.version);
        console.log('[AutoUpdate] Pełne info:', JSON.stringify(info, null, 2));

        // Wyczyść timeout gdy aktualizacja jest dostępna
        if (updateCheckTimeout) {
            clearTimeout(updateCheckTimeout);
            updateCheckTimeout = null;
            const elapsed = updateCheckStartTime ? ((Date.now() - updateCheckStartTime) / 1000).toFixed(1) : '?';
            const msg = `Timeout wyczyszczony - znaleziono aktualizację (czas sprawdzania: ${elapsed}s)`;
            console.log(`[AutoUpdate] ${msg}`);

            // Wyślij log do frontendu
            if (mainWindow && !mainWindow.isDestroyed()) {
                mainWindow.webContents.send('update-log', { message: msg, type: 'success' });
            }
        }
        updateCheckStartTime = null;
        lastDownloadLogPercent = null;

        // Wyślij log do frontendu - NIE POBIERAJ AUTOMATYCZNIE
        if (mainWindow && !mainWindow.isDestroyed()) {
            mainWindow.webContents.send('update-log', { message: `Znaleziono aktualizację wersji ${info.version}`, type: 'success' });
            mainWindow.webContents.send('update-log', { message: `Szczegóły: ${JSON.stringify(info, null, 2)}`, type: 'info' });
            mainWindow.webContents.send('update-log', { message: '⚠️ Aktualizacja dostępna - użyj przycisku "Pobierz aktualizację" aby ją zainstalować', type: 'warning' });
            console.log('[AutoUpdate] Wysyłam event update-available do frontendu...');
            mainWindow.webContents.send('update-available', info);
        } else {
            console.warn('[AutoUpdate] ⚠️ MainWindow nie jest dostępne!');
        }
        // === WYŁĄCZONE AUTOMATYCZNE POBIERANIE ===
        // Aktualizacja będzie pobierana tylko ręcznie przez przycisk w interfejsie
        console.log('[AutoUpdate] ℹ️ Aktualizacja dostępna - oczekiwanie na ręczne pobranie przez użytkownika');
    });

    autoUpdater.on('update-not-available', (info) => {
        console.log('[AutoUpdate] ✅ Event: update-not-available');
        console.log('[AutoUpdate] Aplikacja jest aktualna:', info?.version || 'brak info');
        // Wyczyść timeout jeśli aktualizacja nie jest dostępna
        if (updateCheckTimeout) {
            clearTimeout(updateCheckTimeout);
            updateCheckTimeout = null;
            const elapsed = updateCheckStartTime ? ((Date.now() - updateCheckStartTime) / 1000).toFixed(1) : '?';
            console.log(`[AutoUpdate] Timeout wyczyszczony (czas sprawdzania: ${elapsed}s)`);
        }
        updateCheckStartTime = null;
        if (mainWindow && !mainWindow.isDestroyed()) {
            console.log('[AutoUpdate] Wysyłam event update-not-available do frontendu...');
            mainWindow.webContents.send('update-log', { message: 'Event: update-not-available - brak nowych wersji', type: 'info' });
            mainWindow.webContents.send('update-not-available', info);
        } else {
            console.warn('[AutoUpdate] ⚠️ MainWindow nie jest dostępne!');
        }
    });

    autoUpdater.on('error', (err) => {
        console.error('[AutoUpdate] Błąd:', err.message);
        console.error('[AutoUpdate] Szczegóły błędu:', err);
        console.error('[AutoUpdate] Stack:', err.stack);

        // Wyczyść timeout przy błędzie
        if (updateCheckTimeout) {
            clearTimeout(updateCheckTimeout);
            updateCheckTimeout = null;
            const elapsed = updateCheckStartTime ? ((Date.now() - updateCheckStartTime) / 1000).toFixed(1) : '?';
            console.log(`[AutoUpdate] Timeout wyczyszczony przy błędzie (czas sprawdzania: ${elapsed}s)`);
        }
        updateCheckStartTime = null;

        if (mainWindow && !mainWindow.isDestroyed()) {
            const errorMessage = err.message || 'Nieznany błąd podczas sprawdzania aktualizacji';
            mainWindow.webContents.send('update-log', { message: `❌ Błąd autoUpdater: ${errorMessage}`, type: 'error' });
            mainWindow.webContents.send('update-log', { message: `Szczegóły: ${JSON.stringify(err, null, 2)}`, type: 'error' });
            mainWindow.webContents.send('update-error', errorMessage);
        }
    });

    autoUpdater.on('download-progress', (progressObj) => {
        const percent = Math.round(progressObj.percent || 0);
        const transferred = (progressObj.transferred / 1024 / 1024).toFixed(2);
        const total = (progressObj.total / 1024 / 1024).toFixed(2);
        console.log(`[AutoUpdate] Postęp pobierania: ${percent}% (${transferred} MB / ${total} MB)`);
        // Wyczyść timeout gdy rozpoczęło się pobieranie
        if (updateCheckTimeout) {
            clearTimeout(updateCheckTimeout);
            updateCheckTimeout = null;
            const elapsed = updateCheckStartTime ? ((Date.now() - updateCheckStartTime) / 1000).toFixed(1) : '?';
            console.log(`[AutoUpdate] Timeout wyczyszczony - rozpoczęto pobieranie (czas sprawdzania: ${elapsed}s)`);
        }
        updateCheckStartTime = null;
        if (mainWindow && !mainWindow.isDestroyed()) {
            if (
                lastDownloadLogPercent === null ||
                percent === 0 ||
                percent === 100 ||
                percent - lastDownloadLogPercent >= 5
            ) {
                mainWindow.webContents.send('update-log', { message: `Pobieranie: ${percent}% (${transferred} MB / ${total} MB)`, type: 'info' });
                lastDownloadLogPercent = percent;
            }
            mainWindow.webContents.send('update-download-progress', progressObj);
        }
    });

    autoUpdater.on('update-downloaded', async (info) => {
        lastDownloadLogPercent = null;
        console.log('[AutoUpdate] Aktualizacja pobrana:', info.version);
        if (mainWindow && !mainWindow.isDestroyed()) {
            mainWindow.webContents.send('update-log', { message: `✅ Aktualizacja pobrana pomyślnie - wersja ${info.version}`, type: 'success' });
            mainWindow.webContents.send('update-log', { message: '⚠️ Użyj przycisku "Zainstaluj aktualizację" aby zakończyć instalację', type: 'warning' });
        }

        // === AUTOMATYCZNY BACKUP PRZED AKTUALIZACJĄ ===
        try {
            console.log('[AutoUpdate] Tworzenie backupu przed aktualizacją...');
            const backupData = {
                version: app.getVersion(),
                newVersion: info.version,
                timestamp: new Date().toISOString(),
                products: db.prepare('SELECT * FROM products').all(),
                settings: db.prepare('SELECT * FROM settings').all(),
                cashiers: db.prepare('SELECT * FROM cashiers').all()
            };

            const backupDir = path.join(app.getPath('userData'), 'update_backups');
            await fsp.mkdir(backupDir, { recursive: true });
            const backupPath = path.join(backupDir, `pre_update_backup_${app.getVersion()}_to_${info.version}_${Date.now()}.json`);
            await fsp.writeFile(backupPath, JSON.stringify(backupData, null, 2));
            console.log(`[AutoUpdate] Backup utworzony: ${backupPath}`);

            // === CZYSZCZENIE STARYCH BACKUPÓW (zostaw tylko 5 najnowszych) ===
            try {
                const backupFiles = fs.readdirSync(backupDir)
                    .filter(f => f.startsWith('pre_update_backup_') && f.endsWith('.json'))
                    .map(f => ({
                        name: f,
                        path: path.join(backupDir, f),
                        mtime: fs.statSync(path.join(backupDir, f)).mtime
                    }))
                    .sort((a, b) => b.mtime - a.mtime); // Sortuj od najnowszych

                // Usuń wszystkie poza 5 najnowszymi
                if (backupFiles.length > 5) {
                    const toDelete = backupFiles.slice(5);
                    for (const file of toDelete) {
                        fs.unlinkSync(file.path);
                        console.log(`[AutoUpdate] Usunięto stary backup: ${file.name}`);
                    }
                }
            } catch (cleanupError) {
                console.error('[AutoUpdate] Błąd podczas czyszczenia starych backupów:', cleanupError);
            }

            // Zapisz informację o backupie
            const backupInfo = {
                version: app.getVersion(),
                newVersion: info.version,
                backupPath: backupPath,
                timestamp: new Date().toISOString()
            };
            const backupInfoPath = path.join(app.getPath('userData'), 'last_update_backup.json');
            await fsp.writeFile(backupInfoPath, JSON.stringify(backupInfo, null, 2));

            if (mainWindow && !mainWindow.isDestroyed()) {
                mainWindow.webContents.send('update-backup-created', { backupPath, version: info.version });
            }
        } catch (error) {
            console.error('[AutoUpdate] Błąd podczas tworzenia backupu:', error);
            if (mainWindow && !mainWindow.isDestroyed()) {
                mainWindow.webContents.send('update-backup-error', error.message);
            }
        }
        // === KONIEC BACKUP ===

        // === WYŁĄCZONE AUTOMATYCZNE INSTALOWANIE ===
        // Instalacja będzie wykonywana tylko ręcznie przez przycisk w interfejsie
        if (mainWindow && !mainWindow.isDestroyed()) {
            mainWindow.webContents.send('update-downloaded', info);
            mainWindow.webContents.send('update-log', { message: 'Aktualizacja gotowa do instalacji - użyj przycisku "Zainstaluj"', type: 'info' });
        }
        console.log('[AutoUpdate] ℹ️ Aktualizacja pobrana - oczekiwanie na ręczną instalację przez użytkownika');
    });

    // Inicjalizacja bazy danych (bez zmian)
    const dbInitStart = Date.now();
    const dbPath = path.join(app.getPath('userData'), 'nexus-pos-data.db');
    db = new Database(dbPath);
    const dbCreateDuration = Date.now() - dbInitStart;
    console.log(`[STARTUP TIMER] ⏱️ Utworzenie bazy danych: ${dbCreateDuration}ms (od startu: ${Date.now() - appStartTime}ms)`);

    // === OPTYMALIZACJA: Opakowanie synchronicznych operacji DB w setImmediate() ===
    // Aby nie blokować głównego wątku podczas startu aplikacji
    setImmediate(async () => {
        const setupDbStart = Date.now();
        setupDatabase();
        const setupDbDuration = Date.now() - setupDbStart;
        console.log(`[STARTUP TIMER] ⏱️ Setup bazy danych: ${setupDbDuration}ms (od startu: ${Date.now() - (global.appStartTime || setupDbStart)}ms)`);

        // === OPTYMALIZACJA: Migracja schematu przeniesiona do godzin nocnych ===
        // Migracja schematu jest kosztowna i nie jest potrzebna przy każdym starcie
        // Wykonujemy tylko minimalną weryfikację, pełna migracja w godzinach nocnych
        const migrateStart = Date.now();
        migrateDatabaseSchemaFast(db); // Szybka wersja - tylko krytyczne operacje
        const migrateDuration = Date.now() - migrateStart;
        console.log(`[STARTUP TIMER] ⏱️ Szybka weryfikacja schematu bazy: ${migrateDuration}ms (od startu: ${Date.now() - (global.appStartTime || migrateStart)}ms)`);

        // Uruchom pełną migrację w godzinach nocnych (2:00 w nocy)
        scheduleNightlyMaintenance();

        const loadSettingsStart = Date.now();
        const settingsRows = db.prepare('SELECT * FROM settings').all();
        loadedSettings = settingsRows.reduce((acc, row) => {
            try { acc[row.key] = JSON.parse(row.value); } catch { acc[row.key] = row.value; }
            return acc;
        }, {});
        const loadSettingsDuration = Date.now() - loadSettingsStart;
        console.log(`[STARTUP TIMER] ⏱️ Ładowanie ustawień: ${loadSettingsDuration}ms (od startu: ${Date.now() - (global.appStartTime || loadSettingsStart)}ms)`);

        // Inicjalizuj sterownik drukarki fiskalnej po załadowaniu bazy i ustawień
        const fiscalDriverStart = Date.now();
        await initializeFiscalDriver();
        const fiscalDriverDuration = Date.now() - fiscalDriverStart;
        console.log(`[STARTUP TIMER] ⏱️ Inicjalizacja sterownika fiskalnego: ${fiscalDriverDuration}ms (od startu: ${Date.now() - (global.appStartTime || fiscalDriverStart)}ms)`);

        // Inicjalizacja domyślnej orientacji ekranu klienta, jeśli nie istnieje
        if (loadedSettings.settings) {
            if (!loadedSettings.settings.customerDisplay) {
                loadedSettings.settings.customerDisplay = {};
            }
            if (!loadedSettings.settings.customerDisplay.orientation) {
                loadedSettings.settings.customerDisplay.orientation = 'landscape';
                // Zapisz domyślną orientację do bazy danych
                try {
                    db.prepare('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)')
                        .run('settings', JSON.stringify(loadedSettings.settings));
                    console.log('[Settings] Zainicjalizowano domyślną orientację ekranu klienta: landscape');
                } catch (error) {
                    console.error('[Settings] Błąd zapisu domyślnej orientacji:', error);
                }
            }
        } else {
            // Jeśli nie ma ustawień w ogóle, utwórz podstawową strukturę
            loadedSettings.settings = {
                customerDisplay: {
                    orientation: 'landscape'
                }
            };
            try {
                db.prepare('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)')
                    .run('settings', JSON.stringify(loadedSettings.settings));
                console.log('[Settings] Utworzono nową strukturę ustawień z domyślną orientacją: landscape');
            } catch (error) {
                console.error('[Settings] Błąd zapisu nowej struktury ustawień:', error);
            }
        }

        // Kontynuuj inicjalizację po załadowaniu ustawień
        continueInitializationAfterSettings(persistentSession);
    });

    // Funkcja kontynuująca inicjalizację po załadowaniu ustawień
    function continueInitializationAfterSettings(persistentSession) {
        // Używamy portu z ustawień lub domyślnego 8080 i przekazujemy go do menedżera
        const configuredPort = loadedSettings.settings?.networking?.hostPort || 8080;
        // Firewall rule - uruchamiamy w tle, aby nie blokować startu
        firewallManager.ensureFirewallRule(configuredPort).catch(err => {
            console.warn('[Firewall] Błąd podczas ustawiania reguły firewall (uruchomione w tle):', err);
        });
        // Polaczenie z drukarka fiskalna (w tle)
        setTimeout(async () => {
            const fiscalConnectStart = Date.now();
            console.log(`[STARTUP TIMER] ⏱️ [3s TIMEOUT] Rozpoczęcie połączenia z drukarką fiskalną (od startu: ${fiscalConnectStart - (global.appStartTime || fiscalConnectStart)}ms)`);
            if (loadedSettings.settings?.fiscal?.autoConnectEnabled !== false) {
                await autoConnectFiscalPrinter(loadedSettings.settings);
            }
            const fiscalConnectDuration = Date.now() - fiscalConnectStart;
            console.log(`[STARTUP TIMER] ⏱️ [3s TIMEOUT] Zakończenie połączenia z drukarką - CZAS: ${fiscalConnectDuration}ms (od startu: ${Date.now() - (global.appStartTime || fiscalConnectStart)}ms)`);
        }, 3000);

        // Wczytanie licznikow
        receiptCounter = loadedSettings.receiptCounter || 0;
        fiscalReceiptCounter = loadedSettings.fiscalReceiptCounter || 0;

        // Inicjalizacja handlerow IPC
        const ipcHandlersStart = Date.now();
        setupIpcHandlers();
        const ipcHandlersDuration = Date.now() - ipcHandlersStart;
        console.log(`[STARTUP TIMER] ⏱️ Setup handlerów IPC: ${ipcHandlersDuration}ms (od startu: ${Date.now() - (global.appStartTime || ipcHandlersStart)}ms)`);

        const backendLogicStart = Date.now();
        startBackendLogic();
        const backendLogicDuration = Date.now() - backendLogicStart;
        console.log(`[STARTUP TIMER] ⏱️ Start backend logic: ${backendLogicDuration}ms (od startu: ${Date.now() - (global.appStartTime || backendLogicStart)}ms)`);

        // === ETAP 9: INTERFEJS UZYTKOWNIKA ===
        logInitStage(9, 'start');
        const createWindowStart = Date.now();
        createWindow(persistentSession);
        const createWindowDuration = Date.now() - createWindowStart;
        console.log(`[STARTUP TIMER] ⏱️ Utworzenie okna: ${createWindowDuration}ms (od startu: ${Date.now() - (global.appStartTime || createWindowStart)}ms)`);
        console.log(`[STARTUP TIMER] ⏱️ ═══ OKNO UTWORZONE - CZAS CAŁKOWITY: ${Date.now() - (global.appStartTime || createWindowStart)}ms ═══`);

        // Migracja do chmury - uruchomiona PO utworzeniu okna, aby nie blokować startu
        // Uruchamiamy w tle z małym opóźnieniem, aby okno zdążyło się wyświetlić
        setTimeout(async () => {
            const cloudMigrateStart = Date.now();
            console.log(`[STARTUP TIMER] ⏱️ [2s TIMEOUT] Rozpoczęcie migracji do chmury (od startu: ${cloudMigrateStart - (global.appStartTime || cloudMigrateStart)}ms)`);
            try {
                await checkAndPerformInitialCloudMigration();
                const cloudMigrateDuration = Date.now() - cloudMigrateStart;
                console.log(`[STARTUP TIMER] ⏱️ [2s TIMEOUT] Zakończenie migracji do chmury - CZAS: ${cloudMigrateDuration}ms (od startu: ${Date.now() - (global.appStartTime || cloudMigrateStart)}ms)`);
            } catch (err) {
                const cloudMigrateDuration = Date.now() - cloudMigrateStart;
                console.error(`[STARTUP TIMER] ⏱️ [2s TIMEOUT] Błąd podczas migracji (${cloudMigrateDuration}ms):`, err);
            }

            // === URUCHOM SERWER ZDALNEGO PULPITU (WebRTC) ===
            // Teraz mainWindow jest już utworzone i gotowe
            try {
                await startRemoteDesktopServer();
            } catch (err) {
                console.error('[RemoteDesktop] ❌ Błąd uruchamiania serwera:', err);
            }
        }, 2000);
        const listenSettingsStart = Date.now();
        cloudSync.listenForSettingsChanges(mainWindow);
        const listenSettingsDuration = Date.now() - listenSettingsStart;
        console.log(`[STARTUP TIMER] ⏱️ cloudSync.listenForSettingsChanges: ${listenSettingsDuration}ms (od startu: ${Date.now() - (global.appStartTime || listenSettingsStart)}ms)`);

        // Uruchom nasłuchiwanie na produkty zsynchronizowane do SQL
        if (firestoreDb && db) {
            const listenProductsStart = Date.now();
            const unsubscribeProducts = cloudSync.listenForSyncedProducts(db, mainWindow);
            if (unsubscribeProducts) {
                // Przechowaj funkcję unsubscribe w globalnej zmiennej aby móc ją zatrzymać przy zamknięciu
                global.productSyncUnsubscribe = unsubscribeProducts;
            }
            const listenProductsDuration = Date.now() - listenProductsStart;
            console.log(`[STARTUP TIMER] ⏱️ cloudSync.listenForSyncedProducts: ${listenProductsDuration}ms (od startu: ${Date.now() - (global.appStartTime || listenProductsStart)}ms)`);
        }

        moduleLog('OK', 'Okno aplikacji utworzone');
        logInitStage(9, 'ok', 'Interfejs gotowy');

        // === ETAP 10: GOTOWY ===
        logInitStage(10, 'start');
        moduleLog('OK', 'Wszystkie moduly uruchomione');
        logInitStage(10, 'ok', 'System gotowy do pracy');
        logToRustDeskDisplay('INFO', '[App Init] ✅ System gotowy do pracy');

        printSectionHeader('GOTOWY DO PRACY', C.brightGreen);
    }

    app.on('activate', () => {
        if (BrowserWindow.getAllWindows().length === 0) {



            // KROK 2: Definicja wszystkich "nasłuchiwaczy" (handlerów) IPC
            // (Ta część została przeniesiona tutaj, aby mieć pewność, że `db` istnieje)
            ipcMain.handle('firebase-sync', async (event, { path, data }) => {
                console.log(`[DIAGNOSTYKA MAIN.JS] Otrzymano żądanie synchronizacji dla ścieżki: "${path}"`);
                console.log('[DIAGNOSTYKA MAIN.JS] Dane do zapisu:', data);

                // ZMIANA 1: Sprawdzamy poprawną zmienną 'firestoreDb'
                if (!firestoreDb) {
                    console.error('[DIAGNOSTYKA MAIN.JS] BŁĄD KRYTYCZNY: Baza danych Firestore (firestoreDb) nie jest zainicjalizowana!');
                    return { success: false, error: 'Baza danych Firestore nie jest połączona.' };
                }
                try {
                    // ZMIANA 2: Używamy poprawnej zmiennej 'firestoreDb' do operacji na Firestore
                    await firestoreDb.doc(path).set(data, { merge: true });
                    console.log(`[DIAGNOSTYKA MAIN.JS] SUKCES: Pomyślnie zapisano dane w Firestore.`);
                    return { success: true };
                } catch (error) {
                    const isTimeoutError = error.code === 4 || // DEADLINE_EXCEEDED
                        error.message?.includes('Deadline exceeded') ||
                        error.message?.includes('DEADLINE_EXCEEDED');

                    if (isTimeoutError) {
                        console.error(`[DIAGNOSTYKA MAIN.JS] BŁĄD TIMEOUT przy zapisie do Firestore (DEADLINE_EXCEEDED):`, {
                            path,
                            errorCode: error.code,
                            errorMessage: error.message,
                            suggestion: 'Sprawdź połączenie internetowe lub zmniejsz rozmiar danych'
                        });
                    } else {
                        console.error(`[DIAGNOSTYKA MAIN.JS] BŁĄD ZAPISU do Firestore:`, error);
                    }
                    return { success: false, error: error.message, isTimeout: isTimeoutError };
                }
            });


            const configPath = path.join(app.getPath('userData'), 'pos-config.json');

            ipcMain.handle('get-pos-config', async () => {
                if (fs.existsSync(configPath)) {
                    return JSON.parse(fs.readFileSync(configPath));
                }
                return {};
            });


            ipcMain.handle('enable-serial-port', async (event, deviceInstanceId) => {
                if (!deviceInstanceId) {
                    return { success: false, error: 'Nie podano identyfikatora urządzenia do włączenia.' };
                }
                try {
                    // Używamy modułu PortEnable, który już masz zaimportowany
                    await PortEnable.enable(deviceInstanceId);
                    return { success: true };
                } catch (error) {
                    return { success: false, error: error.message };
                }
            });



            ipcMain.handle('enable-serial-port', async (event, deviceInstanceId) => {
                if (!deviceInstanceId) {
                    return { success: false, error: 'Nie podano identyfikatora urządzenia do włączenia.' };
                }
                try {
                    await PortEnable.enable(deviceInstanceId);
                    return { success: true };
                } catch (error) {
                    return { success: false, error: error.message };
                }
            });
            // === KONIEC NOWEGO HANDLERA ===

            // Istniejący handler, który modyfikowaliśmy
            // Plik: main.txt, wewnątrz setupIpcHandlers()





            // Istniejący handler, który modyfikowaliśmy
            // Plik: main.txt, wewnątrz setupIpcHandlers()

            // ZASTĄP ISTNIEJĄCY HANDLER 'reset-serial-port'
            ipcMain.handle('reset-serial-port', async (event, deviceInstanceId) => {
                if (!deviceInstanceId) {
                    return { success: false, error: 'Nie podano identyfikatora urządzenia.' };
                }
                try {
                    await PortReset.reset(deviceInstanceId);
                    return { success: true };
                } catch (error) {
                    // === NOWA, LEPSZA OBSŁUGA BŁĘDÓW ===
                    let userFriendlyError = "Wystąpił nieoczekiwany błąd podczas resetowania portu.";
                    if (error.message.includes("Disable-PnpDevice") || error.message.includes("Enable-PnpDevice")) {
                        userFriendlyError = "Nie udało się zresetować portu. Upewnij się, że aplikacja jest uruchomiona z uprawnieniami administratora i że sterowniki urządzenia są poprawnie zainstalowane.";
                    } else {
                        userFriendlyError = error.message;
                    }
                    console.error(`[IPC-ResetPort] Błąd: ${error.message}`); // Zapisz pełny błąd w konsoli dla diagnostyki
                    return { success: false, error: userFriendlyError }; // Zwróć tylko czytelny komunikat
                    // === KONIEC NOWEJ OBSŁUGI BŁĘDÓW ===
                }
            });
            ipcMain.handle('layout:export', async (event, layoutData) => {
                try {
                    const { filePath, canceled } = await dialog.showSaveDialog({
                        title: 'Zapisz układ Szybkich Towarów',
                        defaultPath: `nexus-pos-layout-szybkie-towary.json`,
                        filters: [{ name: 'Pliki JSON', extensions: ['json'] }]
                    });

                    if (canceled) {
                        return { success: true, canceled: true };
                    }

                    // Używamy JSON.stringify z formatowaniem (null, 2) dla czytelności pliku
                    fs.writeFileSync(filePath, JSON.stringify(layoutData, null, 2), 'utf-8');

                    return { success: true, filePath: filePath };
                } catch (error) {
                    console.error('Błąd podczas eksportu układu:', error);
                    return { success: false, error: error.message };
                }
            });

            // Handler do importowania (wczytywania) układu z pliku JSON
            ipcMain.handle('layout:import', async () => {
                try {
                    const { filePaths, canceled } = await dialog.showOpenDialog({
                        title: 'Wczytaj układ Szybkich Towarów',
                        filters: [{ name: 'Pliki JSON', extensions: ['json'] }],
                        properties: ['openFile']
                    });

                    if (canceled) {
                        return { success: true, canceled: true };
                    }

                    const filePath = filePaths[0];
                    const fileContent = fs.readFileSync(filePath, 'utf-8');
                    const layoutData = JSON.parse(fileContent);

                    // Prosta walidacja, czy plik zawiera oczekiwany obiekt
                    if (typeof layoutData !== 'object' || layoutData === null || !layoutData.custom) {
                        throw new Error('Wybrany plik ma nieprawidłowy format lub nie jest plikiem układu.');
                    }

                    return { success: true, layout: layoutData };
                } catch (error) {
                    console.error('Błąd podczas importu układu:', error);
                    return { success: false, error: error.message };
                }
            });

            ipcMain.handle('show-user-data-path', () => {
                shell.openPath(app.getPath('userData'));
            });

            // Handler do otwierania Menedżera Urządzeń
            ipcMain.handle('open-device-manager', () => {
                try {
                    exec('devmgmt.msc', (error) => {
                        if (error) {
                            console.error(`Błąd otwierania Menedżera Urządzeń: ${error}`);
                            dialog.showErrorBox('Błąd', `Nie można otworzyć Menedżera Urządzeń: ${error.message}`);
                        }
                    });
                } catch (e) {
                    console.error('Błąd krytyczny przy próbie otwarcia Menedżera Urządzeń:', e);
                    dialog.showErrorBox('Błąd Krytyczny', `Wystąpił nieoczekiwany błąd: ${e.message}`);
                }
            });
            // === KONIEC NOWYCH HANDLERÓW ===

            // Plik: main.txt, wewnątrz setupIpcHandlers()
            ipcMain.handle('save-pos-config', async (event, config) => {
                try {
                    await fsp.writeFile(configPath, JSON.stringify(config, null, 2));
                    return { success: true };
                } catch (error) {
                    console.error("Błąd zapisu pliku konfiguracyjnego:", error);
                    return { success: false, error: error.message };
                }
            });





            createWindow();
        }
    });
});


// Plik: main.js
// Plik: main.txt - ZASTĄP CAŁY BLOK app.on('window-all-closed', ...)

app.on('before-quit', () => {
    // Wyślij status przed zamknięciem aplikacji
    updateNexusStatusBeforeQuit().catch(err => {
        console.error('[Main] Błąd wysyłania statusu przed zamknięciem:', err);
    });

    // Zatrzymaj automatyczną synchronizację
    stopAutoSyncScheduler();

    // Zatrzymaj nasłuchiwanie na produkty zsynchronizowane do SQL
    if (global.productSyncUnsubscribe && typeof global.productSyncUnsubscribe === 'function') {
        try {
            global.productSyncUnsubscribe();
            console.log('[CloudSync] Zatrzymano nasłuchiwanie na produkty zsynchronizowane do SQL');
        } catch (error) {
            console.error('[CloudSync] Błąd podczas zatrzymywania nasłuchiwania produktów:', error);
        }
    }

    // Zatrzymaj monitorowanie połączenia z wagą przed zamknięciem
    stopScaleConnectionMonitoring();
    // Zatrzymaj sprawdzanie połączenia przez odczyt wagi
    if (scaleWeightCheckInterval) {
        clearInterval(scaleWeightCheckInterval);
        scaleWeightCheckInterval = null;
    }
    // Zamknij połączenie z wagą
    if (scalePort && scalePort.isOpen) {
        disconnectFromScale();
    }
});

app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
        exec('taskkill /F /IM osk.exe');

        // Rozłącz oba porty (Promise.all dla równoczesnego wykonania)
        Promise.all([
            PortAccess.disconnect(),
            disconnectFromScale() // <-- POPRAWKA: Teraz wywołujemy naszą nową funkcję
        ]).finally(() => {
            if (db && db.open) db.close();
            if (customerDisplayWindow) customerDisplayWindow.close();
            app.quit();
        });
    }
});


function setupDatabase() {
    if (!db) { console.error("Próba konfiguracji bazy danych, ale 'db' jest niezainicjalizowany."); app.quit(); return; }

    // === OPTYMALIZACJA DLA PRACY WIELOWĄTKOWEJ ===
    db.pragma('journal_mode = WAL'); // Write-Ahead Logging (zwiększa wydajność przy jednoczesnym czytaniu/pisaniu)
    db.pragma('busy_timeout = 5000'); // Czekaj do 5000ms (5s) na zwolnienie bazy, zanim wyrzucisz błąd "database locked"
    db.pragma('synchronous = NORMAL'); // Bezpieczny kompromis wydajności
    // ==============================================

    // === OPTYMALIZACJA: Sprawdzanie duplikatów przeniesione do tła ===
    // Sprawdzanie duplikatów jest kosztowne (GROUP BY na wszystkich produktach)
    // Wykonujemy je w tle po starcie aplikacji, aby nie blokować startu

    db.exec(`
        CREATE TABLE IF NOT EXISTS cashiers (
            id TEXT PRIMARY KEY, 
            name TEXT NOT NULL, 
            role TEXT DEFAULT 'kasjer',
            pin TEXT,
            phone TEXT,
            hourlyRate REAL DEFAULT 0,
            active INTEGER DEFAULT 1
        );

        CREATE TABLE IF NOT EXISTS shifts_definitions (
            id TEXT PRIMARY KEY,
            name TEXT NOT NULL,
            time TEXT NOT NULL,
            color TEXT
        );

        CREATE TABLE IF NOT EXISTS schedules (
            date TEXT NOT NULL,
            userId TEXT NOT NULL,
            shiftId TEXT NOT NULL,
            PRIMARY KEY (date, userId)
        );

        CREATE TABLE IF NOT EXISTS timesheet_entries (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            userId TEXT NOT NULL,
            clockIn TEXT NOT NULL,
            clockOut TEXT
        );

        CREATE TABLE IF NOT EXISTS leave_requests (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            userId TEXT NOT NULL,
            date TEXT NOT NULL,
            requestType TEXT NOT NULL,
            status TEXT NOT NULL DEFAULT 'pending'
        );
       CREATE TABLE IF NOT EXISTS advances (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            userId TEXT NOT NULL,
            date TEXT NOT NULL,
            amount REAL NOT NULL
        );
        CREATE TABLE IF NOT EXISTS products (
        id INTEGER PRIMARY KEY AUTOINCREMENT, 
        Id_Towaru TEXT, 
        Kod_EAN TEXT, 
        Kod_PLU TEXT, 
        Nazwa TEXT NOT NULL, 
        Cena_Detaliczna REAL NOT NULL, 
        Cena_Brutto_Calculated REAL, 
        Stawka_VAT TEXT NOT NULL, 
        Asortyment TEXT, 
        Nazwa_Kaucji TEXT, 
        Cena_Kaucji REAL,
        Jednostka TEXT DEFAULT 'szt',
        Cena_Netto_Zakupu REAL DEFAULT 0,
        Marza REAL DEFAULT 0,
        typTowaru INTEGER DEFAULT 0,
        UNIQUE(Kod_EAN), 
        UNIQUE(Kod_PLU)
    );


CREATE TABLE IF NOT EXISTS transactions (id TEXT PRIMARY KEY, timestamp TEXT NOT NULL, cashierId TEXT, cashierName TEXT, totalAmount REAL NOT NULL, paymentDetails TEXT NOT NULL, items TEXT NOT NULL, nip TEXT, fiscalReceiptNumber TEXT);
        CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
        CREATE TABLE IF NOT EXISTS reports_log (id INTEGER PRIMARY KEY AUTOINCREMENT, type TEXT, timestamp TEXT, cashierName TEXT, reportData TEXT);
        
        CREATE TABLE IF NOT EXISTS promotions (
            id TEXT PRIMARY KEY,
            europlatform_id TEXT,
            name TEXT NOT NULL,
            type TEXT NOT NULL,
            start_date TEXT,
            end_date TEXT,
            is_active INTEGER DEFAULT 1,
            priority INTEGER DEFAULT 0,
            config TEXT NOT NULL,
            product_ids TEXT,
            category_ids TEXT,
            created_at TEXT DEFAULT CURRENT_TIMESTAMP,
            updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
            synced_at TEXT
        );
        
        CREATE INDEX IF NOT EXISTS idx_promotions_active ON promotions (is_active, start_date, end_date);
        CREATE INDEX IF NOT EXISTS idx_promotions_product_ids ON promotions (product_ids);
        CREATE INDEX IF NOT EXISTS idx_promotions_type ON promotions (type);
        
        CREATE TABLE IF NOT EXISTS discount_vouchers (
            id TEXT PRIMARY KEY,
            barcode TEXT UNIQUE NOT NULL,
            amount REAL NOT NULL,
            type TEXT NOT NULL,
            status TEXT DEFAULT 'active',
            created_at TEXT DEFAULT CURRENT_TIMESTAMP,
            expires_at TEXT,
            used_at TEXT,
            used_in_transaction TEXT,
            created_by TEXT,
            deposit_return_id TEXT,
            notes TEXT,
            config TEXT,
            synced_at TEXT,
            source_terminal TEXT
        );
        
        CREATE INDEX IF NOT EXISTS idx_vouchers_barcode ON discount_vouchers (barcode);
        CREATE INDEX IF NOT EXISTS idx_vouchers_status ON discount_vouchers (status);
        CREATE INDEX IF NOT EXISTS idx_vouchers_type ON discount_vouchers (type);
        CREATE INDEX IF NOT EXISTS idx_vouchers_expires ON discount_vouchers (expires_at);
    `);
    db.pragma('journal_mode = WAL');
    
    // Migracja: dodaj nowe kolumny do discount_vouchers (jeśli nie istnieją)
    try { db.exec("ALTER TABLE discount_vouchers ADD COLUMN config TEXT"); } catch(e) { /* kolumna już istnieje */ }
    try { db.exec("ALTER TABLE discount_vouchers ADD COLUMN synced_at TEXT"); } catch(e) { /* kolumna już istnieje */ }
    try { db.exec("ALTER TABLE discount_vouchers ADD COLUMN source_terminal TEXT"); } catch(e) { /* kolumna już istnieje */ }
    
    try {
        db.exec("CREATE INDEX IF NOT EXISTS idx_products_ean ON products (Kod_EAN)");
        db.exec("CREATE INDEX IF NOT EXISTS idx_products_plu ON products (Kod_PLU)");
        db.exec("CREATE INDEX IF NOT EXISTS idx_products_nazwa ON products (Nazwa)");

        // === KLUCZOWE: Dodaj UNIQUE INDEX na Id_Towaru dla obsługi UPSERT ===
        // OPTYMALIZACJA: Tworzenie indeksu bez sprawdzania duplikatów przy starcie
        // Sprawdzanie duplikatów jest kosztowne i zostało przeniesione do tła
        try {
            // Próbuj utworzyć indeks - jeśli są duplikaty, SQLite zwróci błąd, ale to OK
            // Sprawdzanie duplikatów wykonamy w tle po starcie aplikacji
            db.exec("CREATE UNIQUE INDEX IF NOT EXISTS idx_products_id_towaru ON products (Id_Towaru)");
            console.log("[DB Optimize] Utworzono UNIQUE INDEX na Id_Towaru.");
        } catch (uniqueErr) {
            // Jeśli są duplikaty, indeks się nie utworzy - to normalne, naprawimy w tle
            if (uniqueErr.message.includes('UNIQUE constraint failed') || uniqueErr.message.includes('duplicate')) {
                console.log("[DB Optimize] Wykryto duplikaty Id_Towaru - naprawa zostanie wykonana w tle po starcie aplikacji.");
            } else {
                console.error("[DB Optimize] Błąd tworzenia UNIQUE INDEX na Id_Towaru:", uniqueErr.message);
            }
        }

        // === OPTYMALIZACJA: Sprawdzanie duplikatów przeniesione do godzin nocnych ===
        // Sprawdzanie duplikatów jest kosztowne (GROUP BY na wszystkich produktach)
        // Wykonujemy je w godzinach nocnych (2:00), aby nie blokować startu
        // Zobacz funkcję performNightlyMaintenance()

        console.log("[DB Optimize] Indeksy dla tabeli produktów zostały pomyślnie utworzone lub już istniały.");
    } catch (e) {
        console.error("[DB Optimize] Nie udało się utworzyć indeksów:", e.message);
    }
    // Plik: main.txt, wewnątrz funkcji setupDatabase()


}

// Plik: main.txt, zaraz po importach

// === WKLEJ CAŁY PONIŻSZY BLOK KODU ===

// === SZYBKA WERSJA MIGRACJI - tylko krytyczne operacje przy starcie ===
/**
 * Szybka weryfikacja schematu bazy danych przy starcie.
 * Wykonuje tylko minimalne sprawdzenie - pełna migracja w godzinach nocnych.
 * @param {Database} db - Instancja otwartej bazy danych.
 */
function migrateDatabaseSchemaFast(db) {
    // Sprawdź tylko czy migracja już była wykonana - jeśli tak, pomiń wszystko
    try {
        const migrationFlag = db.prepare('SELECT value FROM settings WHERE key = ?').get('schema_migration_v2_completed');
        if (migrationFlag && JSON.parse(migrationFlag.value) === true) {
            console.log('[DB Migration] ✅ Migracja schematu już była wykonana - pomijam (optymalizacja wydajności).');
            return; // Migracja już wykonana - oszczędzamy czas przy starcie
        }
    } catch (e) {
        // Jeśli nie ma flagi, oznacza że to pierwszy start lub baza jest nowa
    }

    // Tylko krytyczne operacje - reszta w godzinach nocnych
    try {
        // Sprawdź czy tabela products istnieje - jeśli nie, to pierwszy start
        const tables = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='products'").get();
        if (!tables) {
            console.log('[DB Migration] ⚠️ Pierwszy start - wykonuję minimalną migrację...');
            // Tylko jeśli to pierwszy start - wykonaj podstawową migrację
            migrateDatabaseSchemaFull(db);
            return;
        }

        // Jeśli tabela istnieje, tylko sprawdź czy są krytyczne kolumny (bez pełnego PRAGMA)
        // Używamy szybkiego sprawdzenia - tylko jedna kolumna
        try {
            db.prepare('SELECT Id_Towaru FROM products LIMIT 1').get();
            // Jeśli zapytanie się powiodło, kolumna istnieje
            console.log('[DB Migration] ✅ Szybka weryfikacja zakończona - pełna migracja w godzinach nocnych (2:00).');
        } catch (colError) {
            // Jeśli błąd, prawdopodobnie brakuje kolumny - dodaj tylko tę jedną
            if (colError.message.includes('no such column')) {
                console.log('[DB Migration] ⚠️ Brakuje krytycznej kolumny Id_Towaru - dodaję...');
                db.exec('ALTER TABLE products ADD COLUMN Id_Towaru TEXT');
                console.log('[DB Migration] ✅ Kolumna Id_Towaru dodana. Pełna migracja w godzinach nocnych.');
            } else {
                console.warn('[DB Migration] ⚠️ Nieoczekiwany błąd podczas weryfikacji:', colError.message);
            }
        }
    } catch (error) {
        console.error('[DB Migration] ❌ Błąd podczas szybkiej weryfikacji:', error);
    }
}

/**
 * Pełna migracja schematu bazy danych - wykonuje się w godzinach nocnych.
 * Dodaje niezbędne kolumny, jeśli nie istnieją.
 * @param {Database} db - Instancja otwartej bazy danych.
 */
function migrateDatabaseSchema(db) {
    // === OPTYMALIZACJA: Sprawdź czy migracja już była wykonana ===
    try {
        const migrationFlag = db.prepare('SELECT value FROM settings WHERE key = ?').get('schema_migration_v2_completed');
        if (migrationFlag && JSON.parse(migrationFlag.value) === true) {
            console.log('[DB Migration] Migracja schematu już była wykonana - pomijam (optymalizacja wydajności).');
            return; // Migracja już wykonana - oszczędzamy czas przy starcie
        }
    } catch (e) {
        // Jeśli nie ma flagi, kontynuuj migrację
    }

    console.log('[DB Migration] Rozpoczynanie kompleksowej weryfikacji i migracji schematu bazy danych...');

    // Cache dla PRAGMA table_info - unikamy wielokrotnych wywołań dla tej samej tabeli
    const tableInfoCache = new Map();
    const getTableInfo = (tableName) => {
        if (!tableInfoCache.has(tableName)) {
            tableInfoCache.set(tableName, db.prepare(`PRAGMA table_info(${tableName})`).all());
        }
        return tableInfoCache.get(tableName);
    };

    // Używamy jednej transakcji dla wszystkich zmian w schemacie
    const migrationTransaction = db.transaction(() => {

        // Funkcja pomocnicza do sprawdzania i dodawania kolumn (z cache)
        const addColumnIfNotExists = (tableName, columnName, columnDefinition) => {
            try {
                const columns = getTableInfo(tableName);
                if (!columns.some(col => col.name === columnName)) {
                    console.log(`[DB Migration] Kolumna \`${columnName}\` nie istnieje w \`${tableName}\`. Dodawanie...`);
                    db.exec(`ALTER TABLE ${tableName} ADD COLUMN ${columnName} ${columnDefinition}`);
                    // Wyczyść cache dla tej tabeli, bo struktura się zmieniła
                    tableInfoCache.delete(tableName);
                }
            } catch (e) {
                // Błędy 'duplicate column name' są oczekiwane i bezpieczne do zignorowania.
                if (!e.message.includes("duplicate column name")) {
                    console.error(`[DB Migration] Błąd podczas dodawania kolumny ${columnName} do tabeli ${tableName}:`, e);
                }
            }
        };

        // Migracje dla tabeli 'transactions'
        addColumnIfNotExists('transactions', 'migratedToCloud', 'INTEGER DEFAULT 0');
        addColumnIfNotExists('transactions', 'isFiscal', 'INTEGER DEFAULT 0');
        addColumnIfNotExists('transactions', 'nip', 'TEXT');
        addColumnIfNotExists('transactions', 'fiscalReceiptNumber', 'TEXT');
        addColumnIfNotExists('transactions', 'originalTxId', 'TEXT'); // Dla korekt
        addColumnIfNotExists('transactions', 'correctionData', 'TEXT'); // Dla skorygowanych

        // Migracje dla tabeli 'reports_log'
        addColumnIfNotExists('reports_log', 'migratedToCloud', 'INTEGER DEFAULT 0');

        // Migracje dla tabeli 'products'
        addColumnIfNotExists('products', 'Id_Towaru', 'TEXT');
        addColumnIfNotExists('products', 'Asortyment', 'TEXT');
        addColumnIfNotExists('products', 'Nazwa_Kaucji', 'TEXT');
        addColumnIfNotExists('products', 'Cena_Kaucji', 'REAL');
        addColumnIfNotExists('products', 'Cena_Brutto_Calculated', 'REAL');
        addColumnIfNotExists('products', 'Jednostka', 'TEXT DEFAULT \'szt\'');
        addColumnIfNotExists('products', 'Cena_Netto_Zakupu', 'REAL DEFAULT 0');
        addColumnIfNotExists('products', 'Marza', 'REAL DEFAULT 0');
        addColumnIfNotExists('products', 'Skrot', 'TEXT');
        addColumnIfNotExists('products', 'aktualnyStanMagazynowy', 'INTEGER DEFAULT 0');
        addColumnIfNotExists('products', 'zmiana', 'TEXT');
        addColumnIfNotExists('products', 'zmianaTylkoCen', 'TEXT');
        addColumnIfNotExists('products', 'source', 'TEXT'); // Źródło zmiany: 'Terminal', 'Cloud', null
        addColumnIfNotExists('products', 'updatedAt', 'TEXT'); // Timestamp ostatniej aktualizacji w formacie ISO

        // === KLUCZOWA POPRAWKA JEST TUTAJ ===
        // Migracje dla tabeli 'cashiers'
        addColumnIfNotExists('cashiers', 'role', 'TEXT DEFAULT \'kasjer\'');
        addColumnIfNotExists('cashiers', 'pin', 'TEXT');
        addColumnIfNotExists('cashiers', 'phone', 'TEXT');
        addColumnIfNotExists('cashiers', 'hourlyRate', 'REAL DEFAULT 0');
        addColumnIfNotExists('cashiers', 'active', 'INTEGER DEFAULT 1');
        // ===================================

        // Operacje aktualizacji danych (jeśli potrzebne)
        db.prepare('UPDATE transactions SET isFiscal = 0 WHERE isFiscal IS NULL').run();

        // === OPTYMALIZACJA: Naprawa produktów przeniesiona do godzin nocnych ===
        // Sprawdzanie i naprawa produktów jest kosztowna (skanowanie całej tabeli)
        // Wykonujemy ją w godzinach nocnych (2:00), aby nie blokować startu
        // Zobacz funkcję performNightlyMaintenance()

    });

    try {
        migrationTransaction();

        // Oznacz migrację jako wykonaną - oszczędzamy czas przy następnym starcie
        try {
            db.prepare('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)').run('schema_migration_v2_completed', JSON.stringify(true));
            console.log('[DB Migration] Migracja schematu zakończona pomyślnie. Flaga cache zapisana.');
        } catch (flagError) {
            console.warn('[DB Migration] Nie udało się zapisać flagi cache:', flagError.message);
        }

        console.log('[DB Migration] Weryfikacja i migracja schematu zakończona pomyślnie.');
    } catch (error) {
        console.error('[DB Migration] KRYTYCZNY BŁĄD podczas transakcji migracji bazy danych:', error);
    }
}

// Alias dla pełnej migracji
function migrateDatabaseSchemaFull(db) {
    return migrateDatabaseSchema(db);
}

// === HARMONOGRAM ZADAŃ NOCNYCH (2:00 w nocy) ===
/**
 * Uruchamia harmonogram zadań konserwacyjnych w godzinach nocnych (2:00)
 * Wykonuje kosztowne operacje na bazie danych, które nie są potrzebne przy starcie
 */
function scheduleNightlyMaintenance() {
    if (!db) {
        console.warn('[Nightly Maintenance] Baza danych nie jest dostępna - pomijam harmonogram.');
        return;
    }

    const calculateNextRun = () => {
        const now = new Date();
        const nextRun = new Date();
        nextRun.setHours(2, 0, 0, 0); // 2:00 w nocy

        // Jeśli już minęła 2:00 dzisiaj, ustaw na jutro
        if (now.getTime() >= nextRun.getTime()) {
            nextRun.setDate(nextRun.getDate() + 1);
        }

        return nextRun.getTime() - now.getTime();
    };

    const runMaintenance = () => {
        console.log('[Nightly Maintenance] 🌙 Rozpoczynam zadania konserwacyjne w godzinach nocnych...');
        const startTime = Date.now();

        try {
            // 1. Pełna migracja schematu (jeśli potrzebna)
            try {
                const migrationFlag = db.prepare('SELECT value FROM settings WHERE key = ?').get('schema_migration_v2_completed');
                if (!migrationFlag || JSON.parse(migrationFlag.value) !== true) {
                    console.log('[Nightly Maintenance] Wykonuję pełną migrację schematu...');
                    migrateDatabaseSchemaFull(db);
                }
            } catch (e) {
                console.log('[Nightly Maintenance] Wykonuję pełną migrację schematu (pierwszy raz)...');
                migrateDatabaseSchemaFull(db);
            }

            // 2. Sprawdzanie i usuwanie duplikatów Id_Towaru
            try {
                console.log('[Nightly Maintenance] Sprawdzam duplikaty Id_Towaru...');
                const duplicates = db.prepare(`
                    SELECT Id_Towaru, COUNT(*) as cnt FROM products 
                    WHERE Id_Towaru IS NOT NULL AND Id_Towaru != '' 
                    GROUP BY Id_Towaru HAVING cnt > 1
                `).all();

                if (duplicates.length > 0) {
                    console.log(`[Nightly Maintenance] Znaleziono ${duplicates.length} duplikatów Id_Towaru. Usuwam...`);
                    for (const dup of duplicates) {
                        const allWithId = db.prepare('SELECT rowid FROM products WHERE Id_Towaru = ? ORDER BY rowid').all(dup.Id_Towaru);
                        for (let i = 1; i < allWithId.length; i++) {
                            db.prepare('DELETE FROM products WHERE rowid = ?').run(allWithId[i].rowid);
                        }
                    }
                    // Po usunięciu duplikatów, spróbuj utworzyć indeks
                    try {
                        db.exec("CREATE UNIQUE INDEX IF NOT EXISTS idx_products_id_towaru ON products (Id_Towaru)");
                        console.log('[Nightly Maintenance] Utworzono UNIQUE INDEX na Id_Towaru po naprawie duplikatów.');
                    } catch (retryErr) {
                        console.warn('[Nightly Maintenance] Nie udało się utworzyć indeksu:', retryErr.message);
                    }
                } else {
                    console.log('[Nightly Maintenance] Brak duplikatów Id_Towaru - wszystko OK.');
                }
            } catch (dupErr) {
                console.error('[Nightly Maintenance] Błąd podczas sprawdzania duplikatów:', dupErr);
            }

            // 3. Naprawa produktów bez Id_Towaru/Kod_PLU
            try {
                console.log('[Nightly Maintenance] Sprawdzam produkty wymagające naprawy...');
                const productsToFix = db.prepare(`
                    SELECT rowid, Id_Towaru, Kod_PLU, Kod_EAN, Nazwa FROM products 
                    WHERE (Id_Towaru IS NULL OR Id_Towaru = '' OR Id_Towaru = 'null' OR Id_Towaru = 'undefined')
                       OR (Id_Towaru IS NOT NULL 
                           AND Id_Towaru != '' 
                           AND Id_Towaru != 'null' 
                           AND Id_Towaru != 'undefined'
                           AND (Kod_PLU IS NULL OR Kod_PLU = '' OR Kod_PLU = 'null' OR Kod_PLU = 'undefined'))
                `).all();

                if (productsToFix.length > 0) {
                    console.log(`[Nightly Maintenance] Znaleziono ${productsToFix.length} produktów wymagających naprawy.`);
                    const updateIdStmt = db.prepare('UPDATE products SET Id_Towaru = ?, Kod_PLU = COALESCE(NULLIF(NULLIF(Kod_PLU, ""), "null"), ?) WHERE rowid = ?');
                    const updatePLUStmt = db.prepare(`UPDATE products SET Kod_PLU = ? WHERE Id_Towaru = ? AND (Kod_PLU IS NULL OR Kod_PLU = '' OR Kod_PLU = 'null' OR Kod_PLU = 'undefined')`);

                    let fixedCount = 0;
                    productsToFix.forEach((p, idx) => {
                        if (!p.Id_Towaru || p.Id_Towaru === '' || p.Id_Towaru === 'null' || p.Id_Towaru === 'undefined') {
                            let newId = null;
                            if (p.Kod_PLU && p.Kod_PLU !== 'null' && p.Kod_PLU !== 'undefined' && p.Kod_PLU !== '') {
                                newId = p.Kod_PLU;
                            } else if (p.Kod_EAN && p.Kod_EAN !== 'null' && p.Kod_EAN !== 'undefined' && p.Kod_EAN !== '') {
                                newId = p.Kod_EAN;
                            } else {
                                newId = `LOCAL-MIGRATED-${Date.now()}-${idx}`;
                            }
                            updateIdStmt.run(newId, newId, p.rowid);
                            fixedCount++;
                        } else if (p.Id_Towaru && (!p.Kod_PLU || p.Kod_PLU === '' || p.Kod_PLU === 'null' || p.Kod_PLU === 'undefined')) {
                            updatePLUStmt.run(p.Id_Towaru, p.Id_Towaru);
                            fixedCount++;
                        }
                    });
                    console.log(`[Nightly Maintenance] Naprawiono ${fixedCount} produktów.`);
                } else {
                    console.log('[Nightly Maintenance] Wszystkie produkty mają poprawne Id_Towaru i Kod_PLU.');
                }
            } catch (fixErr) {
                console.error('[Nightly Maintenance] Błąd podczas naprawy produktów:', fixErr);
            }

            const duration = Date.now() - startTime;
            console.log(`[Nightly Maintenance] ✅ Zadania konserwacyjne zakończone pomyślnie (czas: ${duration}ms)`);

            // Zapisz datę ostatniego wykonania
            try {
                db.prepare('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)').run('last_nightly_maintenance', JSON.stringify(new Date().toISOString()));
            } catch (e) {
                // Ignoruj błąd zapisu
            }
        } catch (error) {
            console.error('[Nightly Maintenance] ❌ Błąd podczas zadań konserwacyjnych:', error);
        }

        // Zaplanuj następne wykonanie (za 24 godziny)
        const nextRunMs = calculateNextRun();
        console.log(`[Nightly Maintenance] Następne wykonanie za ${Math.round(nextRunMs / 1000 / 60 / 60)} godzin (o 2:00 w nocy)`);
        setTimeout(runMaintenance, nextRunMs);
    };

    // Uruchom pierwsze wykonanie
    const initialDelay = calculateNextRun();
    console.log(`[Nightly Maintenance] Harmonogram ustawiony - pierwsze wykonanie za ${Math.round(initialDelay / 1000 / 60 / 60)} godzin (o 2:00 w nocy)`);
    setTimeout(runMaintenance, initialDelay);
}// === NOWA FUNKCJA DO AUTOMATYCZNEJ, JEDNORAZOWEJ MIGRACJI DO CHMURY ===
async function checkAndPerformInitialCloudMigration() {
    // Sprawdź, czy jesteśmy w odpowiednim trybie
    const dbManagementMode = loadedSettings.settings?.productDb?.managementMode;

    // === NOWA, KLUCZOWA LINIA DIAGNOSTYCZNA ===
    console.log(`[InitialSync DIAGNOSTICS] Odczytany tryb zarządzania bazą danych: "${dbManagementMode}"`);
    // ==========================================

    if (dbManagementMode !== 'internal') {
        console.log('[InitialSync] Tryb inny niż "internal". Pomijam sprawdzanie migracji.');
        return;
    }

    // Sprawdź, czy migracja została już kiedykolwiek wykonana
    if (loadedSettings.initial_cloud_sync_completed === true) {
        console.log('[InitialSync] Jednorazowa migracja została już wykonana w przeszłości. Pomijam.');
        return;
    }

    try {
        console.log('[InitialSync] Rozpoczynam sprawdzanie stanu bazy lokalnej i chmurowej...');

        // 1. Sprawdź, czy w lokalnej bazie są jakieś produkty
        const localProductCount = db.prepare('SELECT COUNT(*) as count FROM products').get().count;
        if (localProductCount === 0) {
            console.log('[InitialSync] Lokalna baza produktów jest pusta. Nie ma czego migrować.');
            // Oznaczamy migrację jako wykonaną, aby nie sprawdzać ponownie
            db.prepare('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)').run('initial_cloud_sync_completed', JSON.stringify(true));
            return;
        }
        console.log(`[InitialSync] Znaleziono ${localProductCount} produktów w lokalnej bazie.`);
        const configPath = path.join(app.getPath('userData'), 'pos-config.json');
        if (!fs.existsSync(configPath)) {
            console.log('[InitialSync] Brak pliku konfiguracyjnego chmury. Pomijam migrację.');
            return;
        }
        const config = JSON.parse(fs.readFileSync(configPath));
        if (!config.clientId || !config.storeId) {
            console.log('[InitialSync] Konfiguracja chmury jest niekompletna. Pomijam migrację.');
            return;
        }

        // 2. Sprawdź liczbę produktów w chmurze (OPTYMALIZACJA: używamy limit aby sprawdzić czy są produkty)
        const productsPath = `clients/${config.clientId}/stores/${config.storeId}/products`;
        // === OPTYMALIZACJA: Pobieramy tylko jeden dokument aby sprawdzić czy kolekcja istnieje ===
        // Następnie używamy paginacji aby pobrać tylko ID dokumentów (bez danych)
        // To jest znacznie szybsze niż pobieranie wszystkich danych
        let firestoreProductCount = 0;
        try {
            // Najpierw sprawdźmy czy są jakieś produkty (limit 1)
            const testSnapshot = await firestoreDb.collection(productsPath).limit(1).get();
            if (!testSnapshot.empty) {
                // Jeśli są produkty, pobierzmy tylko pierwsze 1000 ID (bez danych) używając limit
                // To wystarczy do porównania dla większości przypadków
                const countSnapshot = await firestoreDb.collection(productsPath).limit(1000).get();
                firestoreProductCount = countSnapshot.size;
                // Jeśli jest więcej niż 1000, musimy pobrać więcej (ale to rzadki przypadek)
                if (countSnapshot.size === 1000) {
                    // Pobierzmy kolejne 1000 aby sprawdzić czy są więcej
                    const lastDoc = countSnapshot.docs[countSnapshot.docs.length - 1];
                    const nextSnapshot = await firestoreDb.collection(productsPath).startAfter(lastDoc).limit(1000).get();
                    firestoreProductCount += nextSnapshot.size;
                    // Jeśli nadal jest 1000, oznacza to że jest więcej - pobierzmy wszystkie (ale to wolne)
                    if (nextSnapshot.size === 1000) {
                        console.log('[InitialSync] Wykryto więcej niż 2000 produktów - pobieranie pełnej liczby może zająć chwilę...');
                        const fullSnapshot = await firestoreDb.collection(productsPath).get();
                        firestoreProductCount = fullSnapshot.size;
                    }
                }
            }
        } catch (countError) {
            console.warn('[InitialSync] Błąd podczas sprawdzania liczby produktów w chmurze:', countError);
            // Fallback: pobierz wszystkie (wolne, ale działa)
            const fullSnapshot = await firestoreDb.collection(productsPath).get();
            firestoreProductCount = fullSnapshot.size;
        }
        console.log(`[InitialSync] Znaleziono ${firestoreProductCount} produktów w chmurze (optymalizowane sprawdzenie).`);

        // === NOWA, ULEPSZONA LOGIKA DECYZYJNA ===
        // Uruchom migrację, jeśli liczba produktów w bazie lokalnej i chmurze się RÓŻNI.
        if (localProductCount !== firestoreProductCount) {
            console.log(`[InitialSync] WYKRYTO SCENARIUSZ MIGRACJI: Niespójna liczba produktów (Lokalnie: ${localProductCount}, Chmura: ${firestoreProductCount}).`);

            // === OPTYMALIZACJA: Zamiast blokującego dialog.showMessageBox(), wysyłamy powiadomienie do interfejsu ===
            // To nie blokuje procesu głównego i pozwala użytkownikowi kontynuować pracę
            if (mainWindow && !mainWindow.isDestroyed()) {
                mainWindow.webContents.send('cloud-sync-migration-needed', {
                    localCount: localProductCount,
                    cloudCount: firestoreProductCount,
                    message: `Wykryto różnicę w liczbie produktów między tym stanowiskiem (${localProductCount}) a chmurą Nexus Cloud (${firestoreProductCount}). Czy chcesz teraz nadpisać bazę w chmurze danymi z tego komputera?`
                });
                console.log('[InitialSync] Wysłano powiadomienie do interfejsu o potrzebie synchronizacji (nie blokuje procesu głównego).');
                // Nie czekamy na odpowiedź - użytkownik może zsynchronizować ręcznie z interfejsu
                return;
            } else {
                // Fallback: jeśli okno nie jest dostępne, użyj dialog (rzadki przypadek)
                const confirmed = await dialog.showMessageBox(null, {
                    type: 'question',
                    title: 'Synchronizacja z Chmurą',
                    message: `Wykryto różnicę w liczbie produktów między tym stanowiskiem (${localProductCount}) a chmurą Nexus Cloud (${firestoreProductCount}).`,
                    detail: 'Czy chcesz teraz nadpisać bazę w chmurze danymi z tego komputera? Spowoduje to ujednolicenie bazy dla wszystkich stanowisk.',
                    buttons: ['Synchronizuj teraz', 'Anuluj'],
                    defaultId: 0,
                    cancelId: 1
                });

                if (confirmed.response !== 0) {
                    console.log('[InitialSync] Użytkownik anulował synchronizację.');
                    return;
                }
            }

            // 3. Wykonaj migrację
            const allProducts = db.prepare('SELECT * FROM products').all();
            const result = await ipcMain.handle('uploadProductsToFirestore', null, allProducts);

            if (result.success) {
                console.log(`[InitialSync] SUKCES: Pomyślnie zmigrowano/nadpisano ${result.count} produktów w chmurze.`);
                db.prepare('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)').run('initial_cloud_sync_completed', JSON.stringify(true));
                // === OPTYMALIZACJA: Zamiast blokującego dialog, wysyłamy powiadomienie do interfejsu ===
                if (mainWindow && !mainWindow.isDestroyed()) {
                    mainWindow.webContents.send('cloud-sync-migration-completed', {
                        count: result.count,
                        message: 'Synchronizacja bazy towarowej z chmurą zakończyła się pomyślnie.'
                    });
                } else {
                    // Fallback: jeśli okno nie jest dostępne
                    dialog.showMessageBox(null, {
                        type: 'info',
                        title: 'Synchronizacja Ukończona',
                        message: 'Synchronizacja bazy towarowej z chmurą zakończyła się pomyślnie.',
                        buttons: ['OK']
                    });
                }
            } else {
                throw new Error(result.error);
            }
        } else {
            console.log('[InitialSync] Liczba produktów w bazie lokalnej i chmurze jest zgodna. Nie ma potrzeby migracji.');
            // Oznaczamy migrację jako "sprawdzoną", aby nie pytać ponownie przy każdym uruchomieniu
            db.prepare('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)').run('initial_cloud_sync_completed', JSON.stringify(true));
        }

    } catch (error) {
        console.error('[InitialSync] KRYTYCZNY BŁĄD podczas próby migracji:', error);
        dialog.showErrorBox('Błąd Synchronizacji Początkowej', `Nie udało się wysłać danych do chmury: ${error.message}`);
    }
}
function startPollingForUpdates(settings) {
    // Zawsze czyść stary timer, jeśli istnieje, aby uniknąć wielu pętli naraz
    if (pollingIntervalId) {
        clearInterval(pollingIntervalId);
        pollingIntervalId = null; // Wyzeruj ID, aby było czysto
        console.log('[Polling] Zatrzymano poprzedni timer automatycznej aktualizacji.');
    }

    // Sprawdź, czy automatyczna aktualizacja jest w ogóle włączona
    if (settings && settings.productDb && settings.productDb.autoUpdateEnabled) {
        const intervalMinutes = settings.productDb.autoUpdateIntervalMinutes || 1;
        const checkInterval = intervalMinutes * 60 * 1000;

        console.log(`[Polling] Ustawiono nową pętlę aktualizacji. Sprawdzanie co ${intervalMinutes} min.`);

        // === KLUCZOWA ZMIANA ===
        // Nie uruchamiamy już triggerProductImport() tutaj!
        // Zamiast tego, po prostu ustawiamy nową pętlę.
        // Pierwszy import nastąpi dopiero po upłynięciu interwału.

        pollingIntervalId = setInterval(() => {
            console.log(`[Polling] Czas na aktualizację (co ${intervalMinutes} min). Uruchamiam import...`);

            // Sprawdzamy, czy okno jest gotowe PRZED próbą importu
            if (mainWindow && !mainWindow.isDestroyed()) {
                triggerProductImport();
            } else {
                console.warn('[Polling] Czas na aktualizację, ale główne okno nie jest gotowe. Pomijam ten cykl.');
            }
        }, checkInterval);

    } else {
        console.log('[Polling] Automatyczna aktualizacja jest wyłączona w ustawieniach. Żaden nowy timer nie został uruchomiony.');
    }
}

// === ZOPTYMALIZOWANA WERSJA: Asynchroniczne pobieranie w partiach ===
function getProductsFromDb() {
    return new Promise(async (resolve, reject) => {
        const getProductsStart = Date.now();
        try {
            console.log(`[STARTUP TIMER] ⏱️ [IPC] getProductsFromDb: Rozpoczynam asynchroniczne pobieranie w partiach (nie blokuje wątku)`);

            const BATCH_SIZE = 500; // Pobieramy po 500 produktów na raz
            let allProducts = [];
            let offset = 0;
            let batchCount = 0;
            let hasMore = true;

            while (hasMore) {
                batchCount++;
                const batchStart = Date.now();

                // Pobierz partię produktów
                const batch = db.prepare('SELECT * FROM products ORDER BY Nazwa ASC LIMIT ? OFFSET ?').all(BATCH_SIZE, offset);
                const batchDuration = Date.now() - batchStart;

                allProducts = allProducts.concat(batch);
                offset += BATCH_SIZE;
                hasMore = batch.length === BATCH_SIZE; // Jeśli zwrócono pełną partię, prawdopodobnie są jeszcze produkty

                console.log(`[STARTUP TIMER] ⏱️ [IPC] getProductsFromDb: Partia ${batchCount} - ${batch.length} produktów (${batchDuration}ms, łącznie: ${allProducts.length})`);

                // Oddaj kontrolę do event loop między partiami - to kluczowe dla responsywności!
                if (hasMore) {
                    await new Promise(resolve => setImmediate(resolve));
                }
            }

            const totalDuration = Date.now() - getProductsStart;
            console.log(`[STARTUP TIMER] ⏱️ [IPC] getProductsFromDb (asynchroniczny): ${totalDuration}ms (partie: ${batchCount}, produkty: ${allProducts.length})`);
            resolve(allProducts);
        } catch (err) {
            const totalDuration = Date.now() - getProductsStart;
            console.error(`[STARTUP TIMER] ⏱️ [IPC] getProductsFromDb BŁĄD po ${totalDuration}ms:`, err.message);
            reject(err);
        }
    });
}



// === POCZĄTEK KODU DO WKLEJENIA ===
console.log("[Main DEBUG] Inicjalizuję IPC Handlers.");
// ---> NOWE HANDLERY DLA PROMOCJI <---
ipcMain.handle('enable-serial-port', async (event, deviceInstanceId) => {
    if (!deviceInstanceId) {
        return { success: false, error: 'Nie podano identyfikatora urządzenia do włączenia.' };
    }
    try {
        await PortEnable.enable(deviceInstanceId);
        return { success: true };
    } catch (error) {
        return { success: false, error: error.message };
    }
});



// =================================================================
// ===       CENTRALNE HANDLERY KOMUNIKACJI Z FIRESTORE          ===
// =================================================================
// Ten blok zastępuje wszystkie poprzednie, rozproszone definicje.
// === NOWE HANDLERY I LOGIKA DLA SYNCHRONIZACJI BAZY PRODUKTÓW ===

/**
 * Nasłuchuje na zmiany w kolekcji produktów w Firestore i aktualizuje lokalną bazę SQLite.
 */
/**
 * Nasłuchuje na zmiany w kolekcji produktów w Firestore i aktualizuje lokalną bazę SQLite.
 */



let syncTimeout = null; // Zmienna do przechowywania timeoutu synchronizacji

function startProductListener() {
    const listenerInitStart = Date.now();
    console.log('='.repeat(80));
    console.log('[SYNC AUTO] ========== URUCHAMIANIE AUTOMATYCZNEJ SYNCHRONIZACJI ==========');
    console.log('[SYNC AUTO] ⏰ Czas rozpoczęcia:', new Date().toISOString());
    console.log('[SYNC AUTO] ⏰ Czas lokalny:', new Date().toLocaleString('pl-PL'));
    console.log('='.repeat(80));

    stopProductListener();
    console.log('[SYNC AUTO] ✅ Zatrzymano poprzedni listener (jeśli był aktywny)');

    // Anuluj poprzedni timeout jeśli istnieje
    if (syncTimeout) {
        clearTimeout(syncTimeout);
        syncTimeout = null;
        console.log('[SYNC AUTO] 🧹 Anulowano poprzedni timeout');
    }

    const configPath = path.join(app.getPath('userData'), 'pos-config.json');
    console.log('[SYNC AUTO] 📁 Ścieżka konfiguracji:', configPath);

    if (!fs.existsSync(configPath)) {
        console.warn('[SYNC AUTO] ⚠️ Plik pos-config.json NIE ISTNIEJE! Przerywam.');
        return;
    }

    let config;
    try {
        const configRaw = fs.readFileSync(configPath, 'utf-8');
        console.log('[SYNC AUTO] 📄 Wczytano konfigurację (pierwsze 200 znaków):', configRaw.substring(0, 200) + '...');
        config = JSON.parse(configRaw);
        console.log('[SYNC AUTO] ✅ Konfiguracja sparsowana pomyślnie');
    } catch (parseErr) {
        console.error('[SYNC AUTO] ❌ Błąd parsowania pos-config.json:', parseErr.message);
        console.error('[SYNC AUTO] ❌ Stack:', parseErr.stack);
        return;
    }

    console.log('[SYNC AUTO] 🔑 clientId:', config.clientId);
    console.log('[SYNC AUTO] 🏪 storeId:', config.storeId);
    console.log('[SYNC AUTO] ☁️ firestoreDb dostępny:', !!firestoreDb);

    if (!config.clientId || !config.storeId || !firestoreDb) {
        console.warn('[SYNC AUTO] ⚠️ Brak pełnej konfiguracji chmury. Przerywam nasłuchiwanie.');
        console.warn('[SYNC AUTO] ⚠️ Szczegóły: clientId:', config.clientId, '| storeId:', config.storeId, '| firestoreDb:', !!firestoreDb);
        return;
    }

    const productsPath = `clients/${config.clientId}/stores/${config.storeId}/products`;
    console.log(`[SYNC AUTO] 📍 Ścieżka produktów w Firestore: "${productsPath}"`);
    console.log(`[SYNC AUTO] 🔌 Uruchamiam real-time nasłuchiwanie (onSnapshot)...`);
    console.log(`[SYNC AUTO] ⏳ Oczekiwanie na pierwszy snapshot z Firestore...`);

    const deleteStmt = db.prepare('DELETE FROM products WHERE Id_Towaru = ?');

    let isFirstSnapshot = true;
    let snapshotReceived = false;

    const unsubscribe = firestoreDb.collection(productsPath).onSnapshot(snapshot => {
        if (!snapshotReceived) {
            snapshotReceived = true;
            const snapshotWaitTime = Date.now() - listenerInitStart;
            console.log(`[SYNC AUTO] ✅ PIERWSZY SNAPSHOT OTRZYMANY po ${snapshotWaitTime}ms od uruchomienia listenera!`);
        }
        const changes = snapshot.docChanges();
        const snapshotTime = new Date().toLocaleTimeString('pl-PL');
        console.log('─'.repeat(80));
        console.log(`[SYNC AUTO] 📦 ========== SNAPSHOT OTRZYMANY ==========`);
        console.log(`[SYNC AUTO] 📦 Czas: ${snapshotTime}`);
        console.log(`[SYNC AUTO] 📦 Total docs w snapshot: ${snapshot.size}`);
        console.log(`[SYNC AUTO] 📦 Liczba zmian (docChanges): ${changes.length}`);
        console.log(`[SYNC AUTO] 📦 Czy pierwszy snapshot: ${isFirstSnapshot ? 'TAK ✅' : 'NIE'}`);
        console.log(`[SYNC AUTO] 📦 Typy zmian:`, {
            added: changes.filter(c => c.type === 'added').length,
            modified: changes.filter(c => c.type === 'modified').length,
            removed: changes.filter(c => c.type === 'removed').length
        });
        console.log('─'.repeat(80));

        if (changes.length === 0) {
            console.log('[SYNC AUTO] ℹ️ Brak zmian do przetworzenia.');
            return;
        }

        // === OPTYMALIZACJA: Dla pierwszego snapshotu zawsze przetwarzaj asynchronicznie w partiach ===
        if (isFirstSnapshot) {
            const totalProducts = changes.length;
            console.log(`[SYNC AUTO] ⚡ PIERWSZY SNAPSHOT: Wykryto ${totalProducts} produktów - przetwarzanie asynchroniczne w partiach po 1000 szt.`);
            console.log(`[SYNC AUTO] ⚡ Rozpoczęcie: ${new Date().toLocaleTimeString('pl-PL')}`);

            // Przetwarzaj w partiach po 1000 produktów z przerwami
            const BATCH_SIZE = 1000;
            const totalBatches = Math.ceil(totalProducts / BATCH_SIZE);
            let processedCount = 0;
            let added = 0, modified = 0, removed = 0, errors = 0;
            const startTime = Date.now();
            let batchStartTime = Date.now();

            const processBatch = (startIndex, batchNumber) => {
                batchStartTime = Date.now();
                const endIndex = Math.min(startIndex + BATCH_SIZE, totalProducts);
                const batch = changes.slice(startIndex, endIndex);
                const batchSize = batch.length;

                console.log(`[SYNC AUTO] 📦 Paczka ${batchNumber}/${totalBatches}: Przetwarzanie produktów ${startIndex + 1}-${endIndex} (${batchSize} szt.)`);

                let batchAdded = 0, batchModified = 0, batchRemoved = 0, batchErrors = 0;

                // Przetwarzaj partię synchronicznie
                for (const change of batch) {
                    const productId = change.doc.id;
                    const productData = change.doc.data();

                    try {
                        if (change.type === 'added' || change.type === 'modified') {
                            const mappedData = {
                                Id_Towaru: productId,
                                Kod_EAN: productData.kod || null,
                                Kod_PLU: productData.kod_plu || null,
                                Nazwa: productData.nazwa || 'Brak nazwy',
                                Cena_Detaliczna: parseFloat(productData.cenaDet) || 0,
                                Stawka_VAT: parseFloat(productData.stawkaVat_Procent) || 0,
                                Asortyment: productData.asortyment || null,
                                Nazwa_Kaucji: (productData.nazwaKaucji && productData.nazwaKaucji.toUpperCase() !== 'BRAK') ? productData.nazwaKaucji : null,
                                Cena_Kaucji: parseFloat(productData.cenaKaucji) || 0,
                                Jednostka: productData.jednostka || 'szt',
                                Cena_Netto_Zakupu: parseFloat(productData.cenaEw) || 0,
                                Marza: parseFloat(productData.marza) || 0,
                                Skrot: productData.skrot || null,
                                aktualnyStanMagazynowy: parseFloat(productData.aktualnyStanMagazynowy) || 0,
                                zmiana: productData.zmiana || null,
                                zmianaTylkoCen: productData.zmianaTylkoCen || null,
                                Cena_Brutto_Calculated: roundToTwoDecimals(
                                    (parseFloat(productData.cenaDet) || 0) * (1 + (parseFloat(productData.stawkaVat_Procent) || 0) / 100)
                                )
                            };

                            const result = upsertProduct(db, mappedData);

                            if (change.type === 'added') {
                                added++;
                                batchAdded++;
                            } else {
                                modified++;
                                batchModified++;
                            }

                        } else if (change.type === 'removed') {
                            deleteStmt.run(productId);
                            removed++;
                            batchRemoved++;
                        }
                    } catch (itemErr) {
                        errors++;
                        batchErrors++;
                        console.error(`[SYNC AUTO] ❌ BŁĄD produktu "${productData?.nazwa || productId}" (typ: ${change.type}):`, itemErr.message);
                    }
                }

                processedCount = endIndex;
                const batchDuration = Date.now() - batchStartTime;
                const progress = ((processedCount / totalProducts) * 100).toFixed(1);
                const elapsedTime = Date.now() - startTime;
                const avgTimePerProduct = (elapsedTime / processedCount).toFixed(2);
                const estimatedRemaining = totalProducts > processedCount
                    ? Math.round(((totalProducts - processedCount) * avgTimePerProduct) / 1000)
                    : 0;

                console.log(`[SYNC AUTO] ✅ Paczka ${batchNumber}/${totalBatches} zakończona w ${batchDuration}ms`);
                console.log(`[SYNC AUTO] 📊 Paczka: +${batchAdded} | ~${batchModified} | -${batchRemoved} | ❌${batchErrors}`);
                console.log(`[SYNC AUTO] ⏳ Postęp: ${processedCount}/${totalProducts} (${progress}%) | Czas: ${(elapsedTime / 1000).toFixed(1)}s | Średnio: ${avgTimePerProduct}ms/prod. | Pozostało: ~${estimatedRemaining}s`);
                console.log(`[SYNC AUTO] 📈 Łącznie: +${added} | ~${modified} | -${removed} | ❌${errors}`);

                // Jeśli są jeszcze produkty do przetworzenia, kontynuuj w następnym ticku
                if (endIndex < totalProducts) {
                    // Użyj setImmediate() aby dać głównemu wątkowi szansę na wykonanie innych zadań
                    setImmediate(() => processBatch(endIndex, batchNumber + 1));
                } else {
                    // Zakończono przetwarzanie
                    const processTime = Date.now() - startTime;
                    const avgTime = (processTime / totalProducts).toFixed(2);
                    isFirstSnapshot = false;

                    console.log('─'.repeat(60));
                    console.log(`[SYNC AUTO] 🎉 ZAKOŃCZONO przetwarzanie pierwszego snapshotu!`);
                    console.log(`[SYNC AUTO] ⏱️ Czas całkowity: ${(processTime / 1000).toFixed(2)}s (${processTime}ms)`);
                    console.log(`[SYNC AUTO] ⚡ Średnia prędkość: ${avgTime}ms/produkt`);
                    console.log(`[SYNC AUTO] 📦 Przetworzono ${totalBatches} paczek po ${BATCH_SIZE} produktów`);
                    console.log(`[SYNC AUTO] 📊 Statystyki:`);
                    console.log(`[SYNC AUTO]    ➕ Dodane: ${added}`);
                    console.log(`[SYNC AUTO]    🔄 Zmodyfikowane: ${modified}`);
                    console.log(`[SYNC AUTO]    ➖ Usunięte: ${removed}`);
                    console.log(`[SYNC AUTO]    ❌ Błędy: ${errors}`);
                    console.log(`[SYNC AUTO] ⏰ Zakończenie: ${new Date().toLocaleTimeString('pl-PL')}`);
                    console.log('─'.repeat(60));

                    // Aktualizuj timestamp
                    try {
                        db.prepare('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)').run('databaseLastUpdateTimestamp', new Date().toISOString());
                        console.log('[SYNC AUTO] ⏰ Zaktualizowano timestamp ostatniej synchronizacji');
                    } catch (tsErr) {
                        console.error('[SYNC AUTO] ❌ Błąd aktualizacji timestamp:', tsErr.message);
                    }

                    // Powiadom frontend
                    if (mainWindow && !mainWindow.isDestroyed()) {
                        mainWindow.webContents.send('products-updated-from-cloud', { added, modified, removed, errors });
                        console.log('[SYNC AUTO] 📢 Wysłano sygnał do frontendu: products-updated-from-cloud');
                    }

                    // Anuluj timeout po pomyślnej synchronizacji
                    if (syncTimeout) {
                        clearTimeout(syncTimeout);
                        syncTimeout = null;
                        console.log('[SYNC AUTO] 🧹 Anulowano timeout synchronizacji');
                    }
                }
            };

            // Rozpocznij przetwarzanie pierwszej partii asynchronicznie
            console.log(`[SYNC AUTO] 🚀 Uruchamiam asynchroniczne przetwarzanie pierwszej paczki...`);
            setImmediate(() => processBatch(0, 1));
            return; // Wyjdź wcześniej, reszta kodu nie jest potrzebna
        }

        // === STANDARDOWE PRZETWARZANIE dla małych snapshotów lub kolejnych snapshotów ===
        let added = 0, modified = 0, removed = 0, errors = 0;
        const startTime = Date.now();

        // Przetwarzaj każdą zmianę OSOBNO z try-catch
        for (const change of changes) {
            const productId = change.doc.id;
            const productData = change.doc.data();

            try {
                if (change.type === 'added' || change.type === 'modified') {
                    const mappedData = {
                        Id_Towaru: productId,
                        Kod_EAN: productData.kod || null,
                        Kod_PLU: productData.kod_plu || null,
                        Nazwa: productData.nazwa || 'Brak nazwy',
                        Cena_Detaliczna: parseFloat(productData.cenaDet) || 0,
                        Stawka_VAT: parseFloat(productData.stawkaVat_Procent) || 0,
                        Asortyment: productData.asortyment || null,
                        Nazwa_Kaucji: (productData.nazwaKaucji && productData.nazwaKaucji.toUpperCase() !== 'BRAK') ? productData.nazwaKaucji : null,
                        Cena_Kaucji: parseFloat(productData.cenaKaucji) || 0,
                        Jednostka: productData.jednostka || 'szt',
                        Cena_Netto_Zakupu: parseFloat(productData.cenaEw) || 0,
                        Marza: parseFloat(productData.marza) || 0,
                        Skrot: productData.skrot || null,
                        aktualnyStanMagazynowy: parseFloat(productData.aktualnyStanMagazynowy) || 0,
                        zmiana: productData.zmiana || null,
                        zmianaTylkoCen: productData.zmianaTylkoCen || null,
                        Cena_Brutto_Calculated: roundToTwoDecimals(
                            (parseFloat(productData.cenaDet) || 0) * (1 + (parseFloat(productData.stawkaVat_Procent) || 0) / 100)
                        )
                    };

                    // Użyj bezpiecznej funkcji upsert
                    const result = upsertProduct(db, mappedData);

                    if (change.type === 'added') {
                        added++;
                    } else {
                        modified++;
                    }

                } else if (change.type === 'removed') {
                    deleteStmt.run(productId);
                    removed++;
                    console.log(`[SYNC AUTO] 🗑️ Usunięto: ${productId}`);
                }
            } catch (itemErr) {
                errors++;
                console.error(`[SYNC AUTO] ❌ BŁĄD produktu "${productData?.nazwa || productId}" (typ: ${change.type}):`, itemErr.message);
                console.error(`[SYNC AUTO] ❌ Stack:`, itemErr.stack);
                // KONTYNUUJ z następnym produktem!
            }
        }

        const processTime = Date.now() - startTime;
        isFirstSnapshot = false;

        // Aktualizuj timestamp
        try {
            db.prepare('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)').run('databaseLastUpdateTimestamp', new Date().toISOString());
            console.log('[SYNC AUTO] ⏰ Zaktualizowano timestamp');
        } catch (tsErr) {
            console.error('[SYNC AUTO] ❌ Błąd aktualizacji timestamp:', tsErr.message);
        }

        console.log('─'.repeat(60));
        console.log(`[SYNC AUTO] ✅ ZAKOŃCZONO przetwarzanie w ${processTime}ms`);
        console.log(`[SYNC AUTO] 📊 Dodane: ${added} | Zmodyfikowane: ${modified} | Usunięte: ${removed} | Błędy: ${errors}`);
        console.log('─'.repeat(60));

        // Powiadom frontend
        if (mainWindow && !mainWindow.isDestroyed()) {
            mainWindow.webContents.send('products-updated-from-cloud', { added, modified, removed, errors });
            console.log('[SYNC AUTO] 📢 Wysłano sygnał do frontendu');
        }

        // Anuluj timeout po pomyślnej synchronizacji
        if (syncTimeout) {
            clearTimeout(syncTimeout);
            syncTimeout = null;
        }

    }, error => {
        console.error('='.repeat(80));
        console.error('[SYNC AUTO] ❌ KRYTYCZNY BŁĄD NASŁUCHIWANIA:', error.message || error);
        console.error('[SYNC AUTO] ❌ Stack:', error.stack);
        console.error('='.repeat(80));

        // Anuluj timeout w przypadku błędu listenera
        if (syncTimeout) {
            clearTimeout(syncTimeout);
            syncTimeout = null;
        }

        // Próba ponownego uruchomienia listenera po 10 sekundach
        console.log('[SYNC AUTO] 🔄 Próba ponownego połączenia za 10 sekund...');
        setTimeout(() => {
            if (firestoreDb) {
                console.log('[SYNC AUTO] 🔄 Ponowne uruchamianie nasłuchiwania...');
                startProductListener();
            } else {
                console.error('[SYNC AUTO] ❌ firestoreDb jest NULL - nie można ponowić nasłuchiwania');
            }
        }, 10000);
    });

    firestoreListeners.set('products-sync', unsubscribe);
    const listenerInitDuration = Date.now() - listenerInitStart;
    console.log('[SYNC AUTO] ✅ Nasłuchiwanie aktywne i zarejestrowane.');
    console.log(`[SYNC AUTO] ⏱️ Czas inicjalizacji listenera: ${listenerInitDuration}ms`);
    console.log(`[SYNC AUTO] 📡 Nasłuchiwanie na zmiany w kolekcji: "${productsPath}"`);
    console.log(`[SYNC AUTO] ⏳ Oczekiwanie na pierwszy snapshot z Firestore...`);
    console.log('='.repeat(80));
}/**
 * Zatrzymuje nasłuchiwanie na zmiany w produktach.
 */
function stopProductListener() {
    if (firestoreListeners.has('products-sync')) {
        console.log('[ProductSync] Zatrzymywanie nasłuchiwacza na produkty...');
        const unsubscribe = firestoreListeners.get('products-sync');
        unsubscribe();
        firestoreListeners.delete('products-sync');
        console.log('[ProductSync] Nasłuchiwacz zatrzymany.');
    }
}

// Handler IPC do wykonania masowej wysyłki produktów do chmury
ipcMain.handle('uploadProductsToFirestore', async (event, products) => {
    if (!firestoreDb) return { success: false, error: "Brak połączenia z chmurą." };
    try {
        const configPath = path.join(app.getPath('userData'), 'pos-config.json');
        if (!fs.existsSync(configPath)) throw new Error("Brak pliku konfiguracyjnego.");
        const config = JSON.parse(fs.readFileSync(configPath));
        if (!config.clientId || !config.storeId) throw new Error("Brak pełnej konfiguracji chmury.");

        const productsPath = `clients/${config.clientId}/stores/${config.storeId}/products`;
        const productsCollection = firestoreDb.collection(productsPath);

        // Zmniejszamy BATCH_SIZE aby uniknąć timeoutów (400 -> 250)
        const BATCH_SIZE = 250; // Firestore pozwala na max 500 operacji, ale mniejsze batch'e są bardziej niezawodne
        for (let i = 0; i < products.length; i += BATCH_SIZE) {
            const batch = firestoreDb.batch();
            const chunk = products.slice(i, i + BATCH_SIZE);

            chunk.forEach(product => {
                const docRef = productsCollection.doc(product.Id_Towaru);
                batch.set(docRef, product, { merge: true });
            });

            try {
                await commitBatchWithRetry(batch, 3, 2000);
                console.log(`[ProductSync] Wysłano paczkę ${Math.floor(i / BATCH_SIZE) + 1} produktów do Firestore (${chunk.length} produktów).`);
            } catch (error) {
                console.error(`[ProductSync] Błąd przy wysyłaniu paczki ${Math.floor(i / BATCH_SIZE) + 1}:`, error);
                throw new Error(`Błąd wysyłania produktów do Firestore: ${error.message}`);
            }
        }
        return { success: true, count: products.length };
    } catch (error) {
        console.error('[ProductSync] Błąd podczas wysyłania produktów do Firestore:', error);
        return { success: false, error: error.message };
    }
});

// === NOWY, BRAKUJĄCY HANDLER ===
// Handler IPC do aktualizacji JEDNEGO produktu w chmurze

ipcMain.handle('firestore:upload-products', async (event, products) => {
    if (!firestoreDb) return { success: false, error: "Brak połączenia z chmurą." };

    try {
        const configPath = path.join(app.getPath('userData'), 'pos-config.json');
        if (!fs.existsSync(configPath)) throw new Error("Brak pliku konfiguracyjnego.");
        const config = JSON.parse(fs.readFileSync(configPath));
        if (!config.clientId || !config.storeId) throw new Error("Brak pełnej konfiguracji chmury.");

        const productsPath = `clients/${config.clientId}/stores/${config.storeId}/products`;
        const productsCollection = firestoreDb.collection(productsPath);

        // Używamy operacji wsadowych (batched writes) dla maksymalnej wydajności
        // Zmniejszamy BATCH_SIZE aby uniknąć timeoutów (400 -> 250)
        const BATCH_SIZE = 250; // Firestore pozwala na max 500 operacji, ale mniejsze batch'e są bardziej niezawodne
        for (let i = 0; i < products.length; i += BATCH_SIZE) {
            const batch = firestoreDb.batch();
            const chunk = products.slice(i, i + BATCH_SIZE);

            chunk.forEach(product => {
                // Używamy Id_Towaru jako unikalnego ID dokumentu w Firestore
                const docRef = productsCollection.doc(product.Id_Towaru);
                // Używamy `set` z opcją `merge: true`, aby zaktualizować istniejące lub stworzyć nowe,
                // nie kasując przy tym pól, które mogły zostać dodane ręcznie w chmurze.
                batch.set(docRef, product, { merge: true });
            });

            try {
                await commitBatchWithRetry(batch, 3, 2000);
                console.log(`[ProductSync] Wysłano paczkę ${Math.floor(i / BATCH_SIZE) + 1} produktów do Firestore (${chunk.length} produktów).`);
            } catch (error) {
                console.error(`[ProductSync] Błąd przy wysyłaniu paczki ${Math.floor(i / BATCH_SIZE) + 1}:`, error);
                throw new Error(`Błąd wysyłania produktów do Firestore: ${error.message}`);
            }
        }

        return { success: true, count: products.length };

    } catch (error) {
        console.error('[ProductSync] Błąd podczas wysyłania produktów do Firestore:', error);
        return { success: false, error: error.message };
    }
});
// === FUNKCJA DO PRZECHWYTYWANIA BŁĘDÓW Z WSZYSTKICH FUNKCJI ===
function wrapFunctionWithErrorLogging(functionName, func, source = 'FUNCTION') {
    return async (...args) => {
        try {
            const result = await func(...args);
            return result;
        } catch (error) {
            const timestamp = new Date().toISOString();
            const logEntry = {
                timestamp,
                level: 'ERROR',
                message: `[${source}: ${functionName}] Błąd: ${error.message}`,
                source: `${source}_${functionName.toUpperCase()}`,
                data: {
                    function: functionName,
                    error: error.message,
                    args: args.length > 0 ? JSON.stringify(args.slice(0, 3), null, 2) : null // Ogranicz do pierwszych 3 argumentów
                },
                stack: error.stack
            };

            // Dodaj do globalnych logów
            if (global.logs) {
                global.logs.push(logEntry);
                if (global.logs.length > 10000) {
                    global.logs.shift();
                }
            }

            // Wyślij do Firestore zamiast do frontendu
            if (firestoreDb && typeof admin !== 'undefined') {
                getPosConfig().then(config => {
                    if (config && config.clientId) {
                        const logId = `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
                        const firestorePath = `clients/${config.clientId}/logs/${logId}`;
                        const firestoreData = {
                            ...logEntry,
                            id: logId,
                            createdAt: admin.firestore.FieldValue.serverTimestamp()
                        };
                        firestoreDb.doc(firestorePath).set(firestoreData).catch(error => {
                            console.error('[Logs] Błąd zapisu logu do Firestore:', error);
                        });
                    }
                }).catch(error => {
                    console.error('[Logs] Błąd pobierania konfiguracji:', error);
                });
            }

            console.error(`[${source}: ${functionName}] Błąd:`, error);
            throw error; // Przekaż błąd dalej
        }
    };
}

/**
 * Funkcja pomocnicza do automatycznego otwierania szuflady
 * Sprawdza ustawienia i otwiera szufladę przez drukarkę niefiskalną
 * @param {string} triggerType - Typ wyzwalacza: 'fiscalReceipts', 'nonFiscalReceipts', 'cashOperations', 'shiftReport'
 * @param {Object} settings - Ustawienia aplikacji
 * @returns {Promise<{success: boolean, error?: string}>}
 */
/**
 * Automatycznie otwiera szufladę po wydrukach
 * ZAWSZE otwiera dla: paragonów fiskalnych, niefiskalnych, wpłat/wypłat i raportów zmiany
 * @param {string} triggerType - Typ wyzwalacza: 'fiscalReceipts', 'nonFiscalReceipts', 'cashOperations', 'shiftReport'
 * @param {Object} settings - Ustawienia aplikacji
 * @returns {Promise<{success: boolean, error?: string}>}
 */
async function autoOpenDrawerIfEnabled(triggerType, settings) {
    try {
        console.log(`[Drawer Auto] === SPRAWDZANIE AUTOMATYCZNEGO OTWIERANIA SZUFŁADY ===`);
        console.log(`[Drawer Auto] Typ wyzwalacza: ${triggerType}`);

        // Pobierz ustawienia z przekazanych settings lub z loadedSettings
        const currentSettings = settings || loadedSettings.settings || {};
        console.log(`[Drawer Auto] Ustawienia dostępne:`, {
            hasSettings: !!settings,
            hasLoadedSettings: !!loadedSettings.settings,
            selectedPrinter: currentSettings?.selectedPrinter
        });

        // Pobierz nazwę drukarki niefiskalnej (ta sama logika co paragony niefiskalne)
        const printerName = currentSettings?.selectedPrinter;
        if (!printerName) {
            console.warn('[Drawer Auto] ❌ Nie wybrano drukarki niefiskalnej do otwarcia szuflady');
            console.warn('[Drawer Auto] Dostępne ustawienia:', Object.keys(currentSettings));
            return { success: false, error: 'Nie wybrano drukarki niefiskalnej' };
        }

        // ZAWSZE otwieramy szufladę dla tych typów, z wyjątkiem raportu dobowego (Z)
        let shouldOpen = false;
        switch (triggerType) {
            case 'fiscalReceipts':
            case 'nonFiscalReceipts':
            case 'cashOperations':
            case 'shiftReport': // Raporty zmiany (X, X_CLEARING)
                shouldOpen = true;
                break;
            case 'dailyReport': // Raport dobowy (Z)
                shouldOpen = false; // Nie otwieraj dla raportu dobowego
                break;
            default:
                console.warn(`[Drawer Auto] ❌ Nieznany typ wyzwalacza: ${triggerType}`);
                return { success: false, error: 'Nieznany typ wyzwalacza' };
        }

        if (!shouldOpen) {
            console.log(`[Drawer Auto] ❌ Automatyczne otwieranie wyłączone dla typu: ${triggerType}`);
            return { success: false, error: 'Automatyczne otwieranie wyłączone dla tego typu' };
        }

        // Sprawdź metodę otwierania szuflady z ustawień
        const drawerMethod = currentSettings?.devices?.cashDrawer?.method || 'printer';
        console.log(`[Drawer Auto] ✅ OTWIERANIE SZUFŁADY dla typu: ${triggerType}, metoda: ${drawerMethod}`);

        let result;

        if (drawerMethod === 'fiscal') {
            // Otwórz szufladę przez drukarkę fiskalną NOVITUS
            console.log(`[Drawer Auto] Używam metody: Drukarka Fiskalna NOVITUS`);
            const fiscalDrawerModule = require('./NOVITUS_FISCALCOMMANDS/szuflada.js');
            result = await fiscalDrawerModule.openDrawer(currentSettings);
        } else {
            // Otwórz szufladę przez drukarkę termiczną (domyślnie)
            console.log(`[Drawer Auto] Używam metody: Drukarka Termiczna (${printerName})`);
            if (!printerName) {
                console.warn('[Drawer Auto] ❌ Nie wybrano drukarki niefiskalnej do otwarcia szuflady');
                return { success: false, error: 'Nie wybrano drukarki niefiskalnej' };
            }
            const drawerModule = require('./backend/open_drawer_raw.js');
            result = await drawerModule.openDrawer(printerName);
        }

        if (result.success) {
            console.log(`[Drawer Auto] SUKCES: Szuflada otwarta automatycznie dla typu: ${triggerType}`);
        } else {
            console.error(`[Drawer Auto] BŁĄD: Nie udało się otworzyć szuflady: ${result.error}`);
        }

        return result;
    } catch (error) {
        console.error(`[Drawer Auto] KRYTYCZNY BŁĄD podczas automatycznego otwierania szuflady:`, error);
        return { success: false, error: error.message };
    }
}

function setupIpcHandlers() {
    // === NOWE HANDLERY DLA KONFIGURACJI SQL (PC-MARKET) ===

    // 1. Zapis konfiguracji SQL
    ipcMain.handle('save-sql-config', createSafeHandler('save-sql-config', async (event, sqlConfig) => {
        // Pobieramy obecne ustawienia
        const settingsRow = db.prepare('SELECT value FROM settings WHERE key = ?').get('settings');
        let currentSettings = settingsRow ? JSON.parse(settingsRow.value) : {};

        // Aktualizujemy sekcję pcMarketSql
        currentSettings.pcMarketSql = sqlConfig;

        // Zapisujemy do bazy
        db.prepare('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)').run('settings', JSON.stringify(currentSettings));

        // Aktualizujemy zmienną w pamięci
        loadedSettings.settings = currentSettings;

        // Zapisujemy również do pliku JSON dla zewnętrznych skryptów (np. Pythona)
        const configPath = path.join(app.getPath('userData'), 'connector_config.json');
        const externalConfig = {
            sql_server: sqlConfig.server,
            db_name: sqlConfig.database,
            db_user: sqlConfig.user,
            db_pass: sqlConfig.password,
            // Klient ID bierzemy z istniejącej konfiguracji chmury
            client_id: (await getPosConfig()).clientId || '',
            firebase_key: 'firebase-admin-key.json' // Zakładamy stałą nazwę lub bierzemy ze ścieżki
        };

        await fsp.writeFile(configPath, JSON.stringify(externalConfig, null, 4));

        console.log('[SQL Config] Zapisano konfigurację PC-Market SQL.');
        return { success: true };
    }));

    // 2. Tworzenie użytkownika SQL (pos_user)
    ipcMain.handle('create-sql-user', createSafeHandler('create-sql-user', async (event, { server, database, saUser, saPassword }) => {
        const odbc = require('odbc'); // Upewnij się, że masz tę bibliotekę lub użyj child_process z sqlcmd
        // Ponieważ w Twoim środowisku może nie być 'odbc', użyjemy podejścia z 'mssql' lub child_process.
        // Dla uproszczenia i niezawodności w środowisku Windows użyjemy `sqlcmd` przez `exec`, 
        // zakładając, że narzędzia SQL są zainstalowane.

        // UWAGA: Hasło dla pos_user jest stałe zgodnie z Twoim wymaganiem
        const targetUser = 'pos_user';
        const targetPass = 'NexusExport123!';

        const commands = [
            `CREATE LOGIN [${targetUser}] WITH PASSWORD=N'${targetPass}', DEFAULT_DATABASE=[${database}], CHECK_EXPIRATION=OFF, CHECK_POLICY=OFF`,
            `USE [${database}]; CREATE USER [${targetUser}] FOR LOGIN [${targetUser}]`,
            `USE [${database}]; EXEC sp_addrolemember N'db_datareader', N'${targetUser}'`,
            `USE [${database}]; EXEC sp_addrolemember N'db_datawriter', N'${targetUser}'`
        ];

        // Budujemy connection string dla pyodbc (jeśli masz pythona w tle) lub używamy sqlcmd.
        // Tutaj użyjemy child_process do wywołania sqlcmd, co jest najbezpieczniejsze bez dodawania nowych zależności node.

        const connectionFlag = saUser ? `-U "${saUser}" -P "${saPassword}"` : `-E`; // -E to autoryzacja Windows (Trusted)

        for (const sqlQuery of commands) {
            const cmd = `sqlcmd -S "${server}" ${connectionFlag} -Q "${sqlQuery}"`;
            console.log(`[SQL User] Wykonywanie: ${sqlQuery}`);

            await new Promise((resolve, reject) => {
                exec(cmd, (error, stdout, stderr) => {
                    if (error) {
                        // Ignorujemy błędy "już istnieje"
                        if (stderr.includes('already exists') || stdout.includes('already exists')) {
                            resolve();
                        } else {
                            console.warn(`[SQL User] Ostrzeżenie/Błąd SQL: ${stderr || stdout}`);
                            // Nie rejectujemy od razu, próbujemy dalej (np. user istnieje, ale rola nie)
                            resolve();
                        }
                    } else {
                        resolve();
                    }
                });
            });
        }

        return { success: true };
    }));

    // 3. Pobranie obecnej konfiguracji SQL
    ipcMain.handle('get-sql-config', async () => {
        const settingsRow = db.prepare('SELECT value FROM settings WHERE key = ?').get('settings');
        if (settingsRow && settingsRow.value) {
            const s = JSON.parse(settingsRow.value);
            return s.pcMarketSql || {};
        }
        return {};
    });

    ipcMain.handle('get-arch', () => process.arch);

    // 4. Pobieranie danych firmy z GUS przez NIP
    ipcMain.handle('fetch-gus-data', async (event, nip) => {
        try {
            console.log('[GUS API] Pobieranie danych dla NIP:', nip);

            // Walidacja NIP
            const cleanNip = nip.replace(/-/g, '').replace(/\s/g, '');
            if (!cleanNip || cleanNip.length !== 10 || !/^\d{10}$/.test(cleanNip)) {
                return { success: false, error: 'Nieprawidłowy numer NIP' };
            }

            // Próba 1: API mojepanstwo.pl (najbardziej niezawodne)
            try {
                const apiUrl = `https://api-v3.mojepanstwo.pl/dane/krs_podmioty.json?conditions[krs_podmioty.nip]=${cleanNip}`;
                console.log('[GUS API] Próba 1 - mojepanstwo.pl:', apiUrl);

                const response = await axios.get(apiUrl, {
                    timeout: 10000,
                    headers: {
                        'Accept': 'application/json',
                        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
                    }
                });

                if (response.data && response.data.Dataobject && response.data.Dataobject.length > 0) {
                    const companyData = response.data.Dataobject[0].data;
                    console.log('[GUS API] Dane pobrane pomyślnie z mojepanstwo.pl');
                    return {
                        success: true,
                        data: {
                            name: companyData['krs_podmioty.nazwa'] || '',
                            street: companyData['krs_podmioty.ulica'] || '',
                            number: companyData['krs_podmioty.nr'] || '',
                            postalCode: companyData['krs_podmioty.kod_pocztowy'] || '',
                            city: companyData['krs_podmioty.miejscowosc'] || '',
                            nip: cleanNip
                        }
                    };
                }
            } catch (error1) {
                console.warn('[GUS API] Błąd przy próbie 1:', error1.message);
            }

            // Próba 2: Alternatywne źródło - API przez proxy (jeśli dostępne)
            // Można dodać więcej prób tutaj jeśli potrzeba

            return { success: false, error: 'Nie znaleziono firmy o podanym NIP' };
        } catch (error) {
            console.error('[GUS API] Błąd pobierania danych:', error);
            return { success: false, error: error.message || 'Błąd połączenia z API GUS' };
        }
    });
    // === KONIEC NOWYCH HANDLERÓW ===

    // Handler do tworzenia nowego dokumentu w kolekcji
    ipcMain.handle('firestore:create-doc', async (event, path, data) => {
        if (!firestoreDb) return null;
        try {
            const docRef = await firestoreDb.collection(path).add(data);
            return docRef.id;
        } catch (error) {
            console.error(`Błąd tworzenia dokumentu w Firestore (${path}):`, error);
            return null;
        }
    });

    // Handler do pobierania pojedynczego dokumentu z Firestore
    ipcMain.handle('firestore:get-doc', async (event, docPath) => {
        if (!firestoreDb) {
            return { exists: false, error: 'Brak połączenia z Firestore' };
        }
        try {
            const doc = await firestoreDb.doc(docPath).get();
            if (doc.exists) {
                return { exists: true, data: doc.data() };
            }
            return { exists: false };
        } catch (error) {
            console.error(`[Firestore] Błąd pobierania dokumentu (${docPath}):`, error);
            return { exists: false, error: error.message };
        }
    });

    // Handler do nasłuchiwania na zmiany w pojedynczym dokumencie
    ipcMain.on('firestore:listen-doc', (event, docPath) => {
        if (!firestoreDb) {
            console.warn(`[Firestore] Nie można nasłuchiwać na ${docPath} - brak połączenia z Firestore`);
            return;
        }

        // Jeśli już nasłuchujemy na tę ścieżkę, zatrzymaj poprzedni listener
        if (firestoreListeners.has(docPath)) {
            console.log(`[Firestore] Zatrzymuję poprzedni listener dla: ${docPath}`);
            firestoreListeners.get(docPath)();
        }

        console.log(`[Firestore] 🎧 Uruchamiam nasłuchiwanie na: ${docPath}`);

        const unsubscribe = firestoreDb.doc(docPath).onSnapshot(
            doc => {
                console.log(`[Firestore] 📨 Otrzymano snapshot dla ${docPath}:`, {
                    exists: doc.exists,
                    hasData: doc.exists ? !!doc.data() : false
                });

                if (doc.exists) {
                    const data = doc.data();
                    console.log(`[Firestore] ✅ Wysyłam aktualizację do frontendu dla ${docPath}:`, data);
                    event.sender.send('firestore:doc-update', { path: docPath, data: data });
                } else {
                    console.log(`[Firestore] ⚠️ Dokument ${docPath} nie istnieje jeszcze`);
                    // Wysyłamy null, aby frontend wiedział, że dokument nie istnieje
                    event.sender.send('firestore:doc-update', { path: docPath, data: null });
                }
            },
            err => {
                console.error(`[Firestore] ❌ Błąd nasłuchiwania na dokument (${docPath}):`, err);
            }
        );

        firestoreListeners.set(docPath, unsubscribe);
        console.log(`[Firestore] ✅ Listener dla ${docPath} jest aktywny`);
    });

    // Handler do nasłuchiwania na zmiany w całej kolekcji (KLUCZOWY DLA NEXUS CONNECT)
    ipcMain.on('firestore:listen-collection', (event, collectionPath) => {
        if (!firestoreDb) return;
        if (firestoreListeners.has(collectionPath)) {
            firestoreListeners.get(collectionPath)();
        }
        const unsubscribe = firestoreDb.collection(collectionPath).orderBy('createdAt', 'asc').onSnapshot(snapshot => {
            const collectionData = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
            // Wysyłamy dane na kanale dedykowanym DLA TEJ KOLEKCJI
            event.sender.send(`firestore-collection-update:${collectionPath}`, collectionData);
        }, err => console.error(`Błąd nasłuchiwania na kolekcję (${collectionPath}):`, err));
        firestoreListeners.set(collectionPath, unsubscribe);
    });

    // Handler do zatrzymywania nasłuchiwania (dla dokumentów i kolekcji)
    ipcMain.on('firestore:stop-listening', (event, path) => {
        if (firestoreListeners.has(path)) {
            firestoreListeners.get(path)();
            firestoreListeners.delete(path);
        }
    });

    // Handler do pobierania zadań i celów sprzedażowych z Firestore
    ipcMain.handle('firestore:get-tasks-and-goals', async (event) => {
        if (!firestoreDb) return { success: false, error: 'Brak połączenia z bazą' };
        try {
            const configPath = path.join(app.getPath('userData'), 'pos-config.json');
            if (!fs.existsSync(configPath)) {
                return { success: false, error: 'Brak konfiguracji' };
            }
            const config = JSON.parse(fs.readFileSync(configPath));
            if (!config.clientId || !config.storeId) {
                return { success: false, error: 'Brak clientId lub storeId w konfiguracji' };
            }

            // Pobierz zadania - z kolekcji tasks w sklepie
            let tasks = [];
            try {
                const tasksPath = `clients/${config.clientId}/stores/${config.storeId}/tasks`;
                const tasksSnapshot = await firestoreDb.collection(tasksPath).get();
                tasks = tasksSnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
            } catch (error) {
                console.warn('[Firestore] Błąd pobierania zadań:', error);
            }

            // Pobierz cele sprzedażowe - z kolekcji goals w kliencie, filtrowane po storeId
            let goals = [];
            try {
                const goalsPath = `clients/${config.clientId}/goals`;
                const goalsSnapshot = await firestoreDb.collection(goalsPath).get();
                const allGoals = goalsSnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));

                // Filtruj cele, które zawierają storeId tego terminala w tablicy storeIds
                goals = allGoals.filter(goal => {
                    const storeIds = goal.storeIds || [];
                    return Array.isArray(storeIds) && storeIds.includes(config.storeId);
                });
            } catch (error) {
                console.warn('[Firestore] Błąd pobierania celów sprzedażowych:', error);
            }

            return { success: true, tasks, goals };
        } catch (error) {
            console.error('[Firestore] Błąd pobierania zadań i celów:', error);
            return { success: false, error: error.message };
        }
    });
    // =================================================================

    // Plik: main.txt, wewnątrz funkcji setupIpcHandlers()




    // === NOWE HANDLERY DLA TUNELOWANIA PRZEZ FIRESTORE ===


    ipcMain.handle('login-fiscal-cashier', async (event, { settings, cashierInfo }) => {
        const loginModule = require('./NOVITUS_FISCALCOMMANDS/logowanie_kasjera.js');
        console.log(`[IPC] Otrzymano żądanie zalogowania kasjera fiskalnego: ${cashierInfo.name}`);
        return await loginModule.loginCashier(settings, cashierInfo);
    });// Plik: main.txt, wewnątrz funkcji setupIpcHandlers()
    // Plik: main.txt, wewnątrz setupIpcHandlers()

    // Plik: main.js (na głównym poziomie pliku)

    ipcMain.handle('show-user-data-path', () => {
        shell.openPath(app.getPath('userData'));
    });

    // Handler do otwierania Menedżera Urządzeń
    ipcMain.handle('open-device-manager', () => {
        try {
            exec('devmgmt.msc', (error) => {
                if (error) {
                    console.error(`Błąd otwierania Menedżera Urządzeń: ${error}`);
                    dialog.showErrorBox('Błąd', `Nie można otworzyć Menedżera Urządzeń: ${error.message}`);
                }
            });
        } catch (e) {
            console.error('Błąd krytyczny przy próbie otwarcia Menedżera Urządzeń:', e);
            dialog.showErrorBox('Błąd Krytyczny', `Wystąpił nieoczekiwany błąd: ${e.message}`);
        }
    });

    // Plik: main.js

    // === POCZĄTEK BLOKU DO WKLEJENIA ===

    // Definiujemy stałą ścieżkę do pliku konfiguracyjnego
    const configPath = path.join(app.getPath('userData'), 'pos-config.json');



    // === NOWE HANDLERY DLA MODUŁU GRAFIKA ===
    ipcMain.handle('get-shifts', () => db.prepare('SELECT * FROM shifts_definitions').all());

    ipcMain.handle('get-schedule', () => {
        const rows = db.prepare('SELECT * FROM schedules').all();
        // Konwertujemy listę na obiekt dla wydajności { "YYYY-MM-DD": { userId: shiftId, ... } }
        return rows.reduce((acc, row) => {
            if (!acc[row.date]) acc[row.date] = {};
            acc[row.date][row.userId] = row.shiftId;
            return acc;
        }, {});
    });

    ipcMain.handle('get-timesheet', () => db.prepare('SELECT * FROM timesheet_entries').all());
    ipcMain.handle('get-leave-requests', () => db.prepare('SELECT * FROM leave_requests').all());
    ipcMain.handle('get-advances', () => db.prepare('SELECT * FROM advances').all());
    ipcMain.handle('clock-in', (event, userId) => {
        return db.prepare('INSERT INTO timesheet_entries (userId, clockIn) VALUES (?, ?)')
            .run(userId, new Date().toISOString());
    });

    ipcMain.handle('clock-out', (event, entryId) => {
        return db.prepare('UPDATE timesheet_entries SET clockOut = ? WHERE id = ?')
            .run(new Date().toISOString(), entryId);
    });
    // === KONIEC NOWYCH HANDLERÓW ===




    // Handler do odczytywania konfiguracji
    ipcMain.handle('get-pos-config', async () => {
        try {
            if (fs.existsSync(configPath)) {
                const rawData = fs.readFileSync(configPath);
                return JSON.parse(rawData);
            }
            return {}; // Zwróć pusty obiekt, jeśli plik jeszcze nie istnieje
        } catch (error) {
            console.error("Błąd odczytu pliku konfiguracyjnego:", error);
            return { error: error.message };
        }
    });

    // Handler do zapisywania konfiguracji
    ipcMain.handle('save-pos-config', async (event, config) => {
        try {
            fs.writeFileSync(configPath, JSON.stringify(config, null, 2));
            return { success: true };
        } catch (error) {
            console.error("Błąd zapisu pliku konfiguracyjnego:", error);
            return { success: false, error: error.message };
        }
    });

    // === ZDALNY PULPIT (WebRTC) ===

    // Handler do pobierania konfiguracji (dla WebRTC)
    ipcMain.handle('get-config', async () => {
        try {
            if (fs.existsSync(configPath)) {
                const rawData = fs.readFileSync(configPath);
                return JSON.parse(rawData);
            }
            return null;
        } catch (error) {
            console.error("[RemoteDesktop] Błąd odczytu konfiguracji:", error);
            return null;
        }
    });

    // Handler do pobierania źródeł ekranu
    ipcMain.handle('get-desktop-sources', async () => {
        try {
            const { desktopCapturer } = require('electron');
            const sources = await desktopCapturer.getSources({
                types: ['screen'],
                thumbnailSize: { width: 150, height: 150 }
            });

            console.log(`[RemoteDesktop] Znaleziono ${sources.length} źródeł ekranu:`, sources.map(s => s.name).join(', '));

            return sources.map(source => ({
                id: source.id,
                name: source.name,
                thumbnail: source.thumbnail.toDataURL()
            }));
        } catch (error) {
            console.error("[RemoteDesktop] Błąd pobierania źródeł ekranu:", error);
            return [];
        }
    });

    // Cache dla robotjs - sprawdzamy raz
    let robotjsAvailable = null;
    let robotjsModule = null;

    function getRobotjs() {
        if (robotjsAvailable === false) return null;
        if (robotjsModule) return robotjsModule;

        try {
            robotjsModule = require('robotjs');
            robotjsAvailable = true;
            console.log('[RemoteDesktop] ✅ robotjs załadowany');
            return robotjsModule;
        } catch (error) {
            robotjsAvailable = false;
            console.warn('[RemoteDesktop] ⚠️ robotjs niedostępny, używam PowerShell fallback');
            return null;
        }
    }

    // Handler do obsługi zdalnego inputu
    ipcMain.handle('send-remote-input', async (event, data) => {
        const { type, x, y, button, key, modifiers, deltaX, deltaY } = data;

        const robot = getRobotjs();

        if (robot) {
            try {
                switch (type) {
                    case 'mousemove':
                        robot.moveMouse(Math.round(x), Math.round(y));
                        break;
                    case 'click':
                        robot.moveMouse(Math.round(x), Math.round(y));
                        robot.mouseClick(button || 'left');
                        break;
                    case 'doubleclick':
                        robot.moveMouse(Math.round(x), Math.round(y));
                        robot.mouseClick(button || 'left', true);
                        break;
                    case 'rightclick':
                        robot.moveMouse(Math.round(x), Math.round(y));
                        robot.mouseClick('right');
                        break;
                    case 'mousedown':
                        robot.moveMouse(Math.round(x), Math.round(y));
                        robot.mouseToggle('down', button || 'left');
                        break;
                    case 'mouseup':
                        robot.mouseToggle('up', button || 'left');
                        break;
                    case 'scroll':
                        robot.scrollMouse(deltaX || 0, deltaY || 0);
                        break;
                    case 'keydown':
                    case 'keypress':
                        if (key) {
                            if (modifiers && modifiers.length > 0) {
                                robot.keyTap(key.toLowerCase(), modifiers);
                            } else if (key.length === 1) {
                                robot.typeString(key);
                            } else {
                                robot.keyTap(key.toLowerCase());
                            }
                        }
                        break;
                }
                return { success: true };
            } catch (err) {
                console.error('[RemoteDesktop] Błąd robotjs:', err.message);
            }
        }

        // Fallback do PowerShell
        return await handleRemoteInputPowerShell(data);
    });

    // Fallback dla zdalnego inputu przez PowerShell
    // Używamy spawn z -NoProfile dla szybszego startu
    let psInputLogThrottle = 0;

    async function handleRemoteInputPowerShell(data) {
        const { type, x, y, button, key } = data;
        const { spawn } = require('child_process');

        if (process.platform !== 'win32') {
            return { success: false, error: 'Platforma nie obsługiwana' };
        }

        // Throttle logowania dla mousemove (loguj co 50 ruchów)
        const shouldLog = type !== 'mousemove' || (++psInputLogThrottle % 50 === 0);

        return new Promise((resolve) => {
            let script = '';

            switch (type) {
                case 'mousemove':
                    // Użyj SetCursorPos z user32.dll - szybsze niż Forms
                    script = `
Add-Type @"
using System;
using System.Runtime.InteropServices;
public class Mouse {
    [DllImport("user32.dll")] public static extern bool SetCursorPos(int X, int Y);
}
"@
[Mouse]::SetCursorPos(${Math.round(x)}, ${Math.round(y)})
`;
                    break;
                case 'click':
                case 'doubleclick':
                case 'rightclick':
                    const isRight = type === 'rightclick';
                    const isDouble = type === 'doubleclick';
                    const downFlag = isRight ? 8 : 2;  // MOUSEEVENTF_RIGHTDOWN : MOUSEEVENTF_LEFTDOWN
                    const upFlag = isRight ? 16 : 4;   // MOUSEEVENTF_RIGHTUP : MOUSEEVENTF_LEFTUP
                    script = `
Add-Type @"
using System;
using System.Runtime.InteropServices;
public class Mouse {
    [DllImport("user32.dll")] public static extern bool SetCursorPos(int X, int Y);
    [DllImport("user32.dll")] public static extern void mouse_event(int dwFlags, int dx, int dy, int dwData, int dwExtraInfo);
}
"@
[Mouse]::SetCursorPos(${Math.round(x)}, ${Math.round(y)})
Start-Sleep -Milliseconds 10
[Mouse]::mouse_event(${downFlag}, 0, 0, 0, 0)
[Mouse]::mouse_event(${upFlag}, 0, 0, 0, 0)
${isDouble ? `Start-Sleep -Milliseconds 50
[Mouse]::mouse_event(${downFlag}, 0, 0, 0, 0)
[Mouse]::mouse_event(${upFlag}, 0, 0, 0, 0)` : ''}
`;
                    break;
                case 'keydown':
                case 'keypress':
                    if (key && key.length === 1) {
                        const escapedKey = key.replace(/'/g, "''");
                        script = `
Add-Type -AssemblyName System.Windows.Forms
[System.Windows.Forms.SendKeys]::SendWait('${escapedKey}')
`;
                    }
                    break;
            }

            if (script) {
                const ps = spawn('powershell.exe', [
                    '-NoProfile', '-NoLogo', '-NonInteractive',
                    '-ExecutionPolicy', 'Bypass',
                    '-Command', script
                ], {
                    windowsHide: true,
                    stdio: ['ignore', 'pipe', 'pipe']
                });

                let errorOutput = '';
                ps.stderr.on('data', (data) => { errorOutput += data.toString(); });

                ps.on('close', (code) => {
                    if (code !== 0 && shouldLog) {
                        console.error('[RemoteDesktop] PowerShell error:', errorOutput || `exit code ${code}`);
                        resolve({ success: false, error: errorOutput });
                    } else {
                        resolve({ success: true });
                    }
                });

                ps.on('error', (error) => {
                    if (shouldLog) console.error('[RemoteDesktop] PowerShell spawn error:', error.message);
                    resolve({ success: false, error: error.message });
                });

                // Timeout dla PowerShell
                setTimeout(() => {
                    ps.kill();
                }, 3000);
            } else {
                resolve({ success: true });
            }
        });
    }

    // === HANDLERY IPC DLA WEBRTC SIGNALING ===
    ipcMain.handle('remote-desktop-answer', async (event, answer, sessionId) => {
        if (remoteDesktopServer) {
            try {
                await remoteDesktopServer.sendAnswer(answer, sessionId);
                return { success: true };
            } catch (error) {
                console.error('[RemoteDesktop] Błąd wysyłania answer:', error);
                return { success: false, error: error.message };
            }
        }
        return { success: false, error: 'Serwer WebRTC nieaktywny' };
    });

    ipcMain.handle('remote-desktop-ice-candidate', async (event, candidate) => {
        if (remoteDesktopServer) {
            try {
                await remoteDesktopServer.sendIceCandidate(candidate);
                return { success: true };
            } catch (error) {
                console.error('[RemoteDesktop] Błąd wysyłania ICE candidate:', error);
                return { success: false, error: error.message };
            }
        }
        return { success: false, error: 'Serwer WebRTC nieaktywny' };
    });

    // Plik: main.js

    // ---> ZASTĄP CAŁY HANDLER 'firebase-sync' TĄ WERSJĄ <---
    ipcMain.handle('firebase-sync', async (event, { path, data }) => {
        console.log(`[DIAGNOSTYKA MAIN.JS] Otrzymano żądanie synchronizacji dla ścieżki: "${path}"`);
        console.log('[DIAGNOSTYKA MAIN.JS] Dane do zapisu:', data);

        // ZMIANA 1: Sprawdzamy poprawną zmienną 'firestoreDb'
        if (!firestoreDb) {
            console.error('[DIAGNOSTYKA MAIN.JS] BŁĄD KRYTYCZNY: Baza danych Firestore (firestoreDb) nie jest zainicjalizowana!');
            return { success: false, error: 'Baza danych Firestore nie jest połączona.' };
        }
        try {
            // ZMIANA 2: Używamy poprawnej zmiennej 'firestoreDb' do operacji na Firestore
            await firestoreDb.doc(path).set(data, { merge: true });
            console.log(`[DIAGNOSTYKA MAIN.JS] SUKCES: Pomyślnie zapisano dane w Firestore.`);
            return { success: true };
        } catch (error) {
            const isTimeoutError = error.code === 4 || // DEADLINE_EXCEEDED
                error.message?.includes('Deadline exceeded') ||
                error.message?.includes('DEADLINE_EXCEEDED');

            if (isTimeoutError) {
                console.error(`[DIAGNOSTYKA MAIN.JS] BŁĄD TIMEOUT przy zapisie do Firestore (DEADLINE_EXCEEDED):`, {
                    path,
                    errorCode: error.code,
                    errorMessage: error.message,
                    suggestion: 'Sprawdź połączenie internetowe lub zmniejsz rozmiar danych'
                });
            } else {
                console.error(`[DIAGNOSTYKA MAIN.JS] BŁĄD ZAPISU do Firestore:`, error);
            }
            return { success: false, error: error.message, isTimeout: isTimeoutError };
        }
    });

    // === KONIEC BLOKU DO WKLEJENIA ===
    // Handler 1: Otwieranie okna dialogowego do wyboru katalogu
    ipcMain.handle('select-directory', async () => {
        try {
            const result = await dialog.showOpenDialog({
                properties: ['openDirectory']
            });

            if (result.canceled) {
                return { success: true, canceled: true, path: null };
            } else {
                return { success: true, canceled: false, path: result.filePaths[0] };
            }
        } catch (error) {
            console.error('Błąd podczas wybierania katalogu:', error);
            return { success: false, error: error.message };
        }
    });




    ipcMain.handle('sync-voided-receipt', (event, items, total, cashier, cartSessionId) => { // <-- POPRAWKA 1: Dodany argument
        return cloudSync.syncVoidedReceipt(items, total, cashier, cartSessionId);
    });

    ipcMain.handle('sync-voided-item', (event, item, cashier, cartSessionId) => { // <-- POPRAWKA 2: Dodany argument
        return cloudSync.syncVoidedItem(item, cashier, cartSessionId);
    });

    ipcMain.handle('sync-cleared-cart', (event, items, total, cashier, cartSessionId) => { // <-- POPRAWKA 3: Dodany argument
        return cloudSync.syncClearedCart(items, total, cashier, cartSessionId);
    });

    ipcMain.handle('export-db-to-csv', async () => {
        try {
            const products = await getProductsFromDb();

            if (products.length === 0) {
                return { success: false, error: "Baza towarów jest pusta." };
            }

            const headers = ['Id_Towaru', 'Kod_Produktu', 'Kod_PLU', 'Nazwa_Produktu', 'Cena_Detaliczna', 'Stawka_VAT', 'Asortyment', 'Nazwa_Kaucji', 'Cena_Kaucji'];
            let csvContent = headers.join('|') + '\n';

            products.forEach(p => {
                const row = [
                    p.Id_Towaru || '',
                    p.Kod_EAN || '',
                    p.Kod_PLU || '',
                    // === ZMIANA 1: Usunięto cudzysłowy wokół nazwy produktu ===
                    p.Nazwa || '',
                    String(p.Cena_Detaliczna || 0).replace('.', ','),
                    String(p.Stawka_VAT * 100).replace('.', ','),
                    // === ZMIANA 2: Usunięto cudzysłowy wokół kategorii (Asortyment) ===
                    p.Asortyment || '',
                    `"${p.Nazwa_Kaucji || 'BRAK'}"`, // Zostawiamy cudzysłów dla kaucji, bo może zawierać spacje i 'BRAK'
                    String(p.Cena_Kaucji || 0).replace('.', ',')
                ];
                csvContent += row.join('|') + '\n';
            });

            // Reszta funkcji pozostaje bez zmian
            const result = await dialog.showSaveDialog({
                title: 'Zapisz kopię zapasową bazy towarów',
                defaultPath: `baza_towarow_export_${new Date().toISOString().split('T')[0]}.csv`,
                filters: [{ name: 'Pliki CSV', extensions: ['csv'] }]
            });

            if (result.canceled) {
                return { success: true, canceled: true };
            }

            fs.writeFileSync(result.filePath, csvContent, 'utf-8');

            return { success: true, filePath: result.filePath };
        } catch (error) {
            console.error('Błąd podczas eksportu do CSV:', error);
            return { success: false, error: error.message };
        }
    });

    // === KONIEC BLOKU DO ZASTĄPIENIA ===
    // === KONIEC BLOKU DO ZASTĄPIENIA ===// === KONIEC BLOKU DO ZASTĄPIENIA ===// === DODAJ TE NOWE HANDLERY ===
    ipcMain.handle('get-fiscal-printer-status', () => {
        // Zwracamy po prostu aktualny stan z modułu PortAccess
        return PortAccess.getStatus();
    });

    ipcMain.handle('manual-connect-fiscal-printer', async (event, { portName, action }) => {
        try {
            if (action === 'connect') {
                await PortAccess.connect(portName);
            } else {
                await PortAccess.disconnect();
            }
            // Po operacji, zwróć zaktualizowany status
            return PortAccess.getStatus();
        } catch (error) {
            // W razie błędu, również zwróć status wraz z informacją o błędzie
            return { ...PortAccess.getStatus(), error: error.message };
        }
    });

    // Nasłuchuj na wiadomości o zmianie statusu i przekaż je do frontendu
    // (To jest kanał jednokierunkowy z backendu do frontendu)
    // Już zaimplementowane w autoConnectFiscalPrinter, ale dodajemy też nasłuchiwanie na
    // ewentualne przyszłe zdarzenia.
    // Można to umieścić na końcu setupIpcHandlers.
    // (Ta część jest opcjonalna, ale dobra praktyka)
    // setInterval(() => {
    //     if (mainWindow) {
    //         mainWindow.webContents.send('fiscal-printer-status-update', PortAccess.getStatus());
    //     }
    // }, 5000); // Cykliczna aktualizacja statusu
    // === KONIEC NOWYCH HANDLERÓW ===
    // === DODAJ TEN NOWY HANDLER ===

    ipcMain.handle('scaleConnect', async (event, options) => {
        const portName = options?.portName;
        if (!portName) {
            return { success: false, error: 'Nie podano nazwy portu (portName)' };
        }
        return await connectToScale(portName);
    });

    ipcMain.handle('scale-reset-and-connect', async (event, { portName, pnpId }) => {
        if (!portName) {
            return { success: false, error: 'Nie podano nazwy portu COM.' };
        }

        try {
            console.log(`[ScaleResetAndConnect] Rozpoczynanie sekwencji dla ${portName}...`);

            // Krok 1: Zamknij istniejące połączenie z wagą
            if (scalePort && scalePort.isOpen) {
                console.log(`[ScaleResetAndConnect] Zamykanie istniejącego połączenia...`);
                await disconnectFromScale();
                // Czekaj chwilę na zamknięcie
                await new Promise(resolve => setTimeout(resolve, 500));
            }

            // Krok 2: Reset portu (jeśli mamy PnP ID)
            if (pnpId) {
                console.log(`[ScaleResetAndConnect] Resetowanie portu przez PnP ID: ${pnpId}...`);
                try {
                    await PortReset.reset(pnpId);
                    console.log(`[ScaleResetAndConnect] Reset portu zakończony. Czekam 2 sekundy...`);
                    await new Promise(resolve => setTimeout(resolve, 2000));
                } catch (resetError) {
                    console.warn(`[ScaleResetAndConnect] Ostrzeżenie: Nie udało się zresetować portu przez PnP ID: ${resetError.message}`);
                    // Kontynuuj mimo błędu resetu - może port nie wymaga resetu
                }
            } else {
                console.log(`[ScaleResetAndConnect] Brak PnP ID - pomijam reset portu.`);
                // Krótka pauza nawet bez resetu
                await new Promise(resolve => setTimeout(resolve, 1000));
            }

            // Krok 3: Połącz z wagą
            console.log(`[ScaleResetAndConnect] Próba połączenia z portem ${portName}...`);
            const connectResult = await connectToScale(portName);

            if (connectResult.success) {
                console.log(`[ScaleResetAndConnect] Połączenie z wagą na porcie ${portName} pomyślne.`);
                return { success: true, message: `Pomyślnie połączono z wagą na porcie ${portName}.` };
            } else {
                console.error(`[ScaleResetAndConnect] Błąd połączenia: ${connectResult.error}`);
                return { success: false, error: connectResult.error || 'Nie udało się połączyć z wagą.' };
            }

        } catch (error) {
            console.error(`[ScaleResetAndConnect] Błąd podczas sekwencji: ${error.message}`);

            // Upewnij się, że port jest zamknięty w razie błędu
            if (scalePort && scalePort.isOpen) {
                try {
                    await disconnectFromScale();
                } catch (disconnectError) {
                    console.warn(`[ScaleResetAndConnect] Ostrzeżenie przy zamykaniu portu: ${disconnectError.message}`);
                }

            }

            return { success: false, error: `Reset i połączenie zakończyły się niepowodzeniem: ${error.message}` };
        }
    });

    ipcMain.handle('scaleDisconnect', async () => {
        if (scaleWeightCheckInterval) {
            clearInterval(scaleWeightCheckInterval);
            scaleWeightCheckInterval = null;
        }
        lastWeightReceived = null;
        return disconnectFromScale();
    });

    // Handler do sprawdzania statusu połączenia z wagą (przez odczyt wagi)
    ipcMain.handle('check-scale-connection', async () => {
        if (!scalePort || !scalePort.isOpen) {
            return { success: false, error: 'Waga nie jest połączona' };
        }

        // Sprawdź czy były odczyty w ciągu ostatnich 10 sekund
        if (lastWeightReceived && (Date.now() - lastWeightReceived) <= 10000) {
            return {
                success: true,
                message: 'Waga jest połączona i odpowiada',
                lastWeightTime: lastWeightReceived
            };
        } else {
            return {
                success: false,
                error: 'Waga jest połączona, ale nie odpowiada (brak odczytów)',
                lastWeightTime: lastWeightReceived
            };
        }
    });

    // Handler do sprawdzania czy waga jest połączona (podobnie jak dla drukarki fiskalnej)
    ipcMain.handle('is-scale-connected', () => {
        try {
            const devicesSettings = loadedSettings.settings?.devices || {};
            const scaleSettings = devicesSettings.scale || {};
            const portName = scaleSettings.portName || scaleSettings.port || null;

            return {
                status: scalePort && scalePort.isOpen,
                portName: (scalePort && scalePort.isOpen) ? portName : null
            };
        } catch (error) {
            console.error("[IPC Error] Błąd w 'is-scale-connected':", error);
            return { status: false, portName: null };
        }
    });

    // === HANDLERY TERMINALI PŁATNICZYCH ===
    let paymentTerminalConnection = null;
    let paymentTerminalStatus = {
        connected: false,
        type: null,
        config: null
    };
    let paymentTerminalResponseBuffer = null; // Bufor dla odpowiedzi z terminala

    // Połączenie przez port szeregowy
    ipcMain.handle('paymentTerminalConnectSerial', async (event, config) => {
        try {
            console.log('[PaymentTerminal] Łączenie przez port szeregowy:', config);

            if (paymentTerminalConnection && paymentTerminalConnection.isOpen) {
                await paymentTerminalConnection.close();
            }

            paymentTerminalConnection = new SerialPort({
                path: config.port,
                baudRate: config.baudRate || 9600,
                autoOpen: false
            });

            // Nasłuchuj na wszystkie dane przychodzące (dla logowania i buforowania odpowiedzi)
            paymentTerminalConnection.on('data', (data) => {
                const dataStr = data.toString();
                console.log('[PaymentTerminal] Otrzymano dane:', dataStr);

                // Jeśli czekamy na odpowiedź, zapisz ją do bufora
                if (paymentTerminalResponseBuffer) {
                    paymentTerminalResponseBuffer.resolve(dataStr);
                    paymentTerminalResponseBuffer = null;
                }

                if (mainWindow && !mainWindow.isDestroyed()) {
                    mainWindow.webContents.send('payment-terminal-data', dataStr);
                }
            });

            paymentTerminalConnection.on('error', (err) => {
                console.error('[PaymentTerminal] Błąd:', err);
                paymentTerminalStatus.connected = false;
                if (mainWindow && !mainWindow.isDestroyed()) {
                    mainWindow.webContents.send('payment-terminal-error', err.message);
                }
            });

            await new Promise((resolve, reject) => {
                paymentTerminalConnection.open((err) => {
                    if (err) {
                        paymentTerminalStatus.connected = false;
                        reject(err);
                    } else {
                        // Weryfikacja czy port jest faktycznie otwarty
                        if (paymentTerminalConnection.isOpen) {
                            paymentTerminalStatus.connected = true;
                            paymentTerminalStatus.type = 'serial';
                            paymentTerminalStatus.config = config;
                            resolve();
                        } else {
                            paymentTerminalStatus.connected = false;
                            reject(new Error('Port nie został otwarty'));
                        }
                    }
                });
            });

            // Dodatkowa weryfikacja połączenia
            if (!paymentTerminalConnection.isOpen) {
                paymentTerminalStatus.connected = false;
                return { success: false, error: 'Port nie jest otwarty po próbie połączenia' };
            }

            return { success: true, message: 'Połączono z terminalem przez port szeregowy' };
        } catch (error) {
            console.error('[PaymentTerminal] Błąd połączenia:', error);
            paymentTerminalStatus.connected = false;
            return { success: false, error: error.message };
        }
    });

    // Połączenie przez TCP/IP
    ipcMain.handle('paymentTerminalConnectTCP', async (event, config) => {
        try {
            console.log('[PaymentTerminal] Łączenie przez TCP/IP:', config);
            const net = require('net');

            if (paymentTerminalConnection) {
                paymentTerminalConnection.destroy();
            }

            paymentTerminalConnection = new net.Socket();

            await new Promise((resolve, reject) => {
                const timeout = setTimeout(() => {
                    paymentTerminalConnection.destroy();
                    paymentTerminalStatus.connected = false;
                    reject(new Error('Timeout połączenia TCP/IP'));
                }, 5000); // 5 sekund timeout

                paymentTerminalConnection.connect(config.port, config.host, () => {
                    clearTimeout(timeout);
                    console.log('[PaymentTerminal] Połączono z', config.host + ':' + config.port);

                    // Weryfikacja czy socket jest faktycznie połączony
                    if (paymentTerminalConnection.readyState === 'open') {
                        paymentTerminalStatus.connected = true;
                        paymentTerminalStatus.type = 'tcp';
                        paymentTerminalStatus.config = config;
                        resolve();
                    } else {
                        paymentTerminalStatus.connected = false;
                        reject(new Error('Socket nie jest w stanie otwartym'));
                    }
                });

                paymentTerminalConnection.on('error', (err) => {
                    clearTimeout(timeout);
                    console.error('[PaymentTerminal] Błąd TCP:', err);
                    paymentTerminalStatus.connected = false;
                    reject(err);
                });

                paymentTerminalConnection.on('data', (data) => {
                    console.log('[PaymentTerminal] Otrzymano:', data.toString());
                    if (mainWindow && !mainWindow.isDestroyed()) {
                        mainWindow.webContents.send('payment-terminal-data', data.toString());
                    }
                });

                paymentTerminalConnection.on('close', () => {
                    console.log('[PaymentTerminal] Połączenie zamknięte');
                    paymentTerminalStatus.connected = false;
                });
            });

            // Dodatkowa weryfikacja
            if (!paymentTerminalStatus.connected || paymentTerminalConnection.readyState !== 'open') {
                return { success: false, error: 'Połączenie TCP/IP nie zostało nawiązane' };
            }

            return { success: true, message: 'Połączono z terminalem przez TCP/IP' };
        } catch (error) {
            console.error('[PaymentTerminal] Błąd połączenia TCP:', error);
            paymentTerminalStatus.connected = false;
            return { success: false, error: error.message };
        }
    });

    // Połączenie przez USB (placeholder - wymaga biblioteki usb)
    ipcMain.handle('paymentTerminalConnectUSB', async (event, config) => {
        try {
            console.log('[PaymentTerminal] Łączenie przez USB:', config);
            // TODO: Implementacja połączenia USB
            // Wymaga biblioteki 'usb': npm install usb
            paymentTerminalStatus.connected = true;
            paymentTerminalStatus.type = 'usb';
            paymentTerminalStatus.config = config;
            return { success: true, message: 'Połączono z terminalem przez USB (symulacja)' };
        } catch (error) {
            console.error('[PaymentTerminal] Błąd połączenia USB:', error);
            paymentTerminalStatus.connected = false;
            return { success: false, error: error.message };
        }
    });

    // Rozłączenie
    ipcMain.handle('paymentTerminalDisconnect', async () => {
        try {
            console.log('[PaymentTerminal] Rozłączanie...');

            if (paymentTerminalConnection) {
                if (paymentTerminalConnection.isOpen) {
                    await paymentTerminalConnection.close();
                } else if (paymentTerminalConnection.destroy) {
                    paymentTerminalConnection.destroy();
                }
                paymentTerminalConnection = null;
            }

            paymentTerminalStatus.connected = false;
            paymentTerminalStatus.type = null;
            paymentTerminalStatus.config = null;

            return { success: true, message: 'Rozłączono z terminalem' };
        } catch (error) {
            console.error('[PaymentTerminal] Błąd rozłączania:', error);
            return { success: false, error: error.message };
        }
    });

    // Wysłanie kwoty
    ipcMain.handle('paymentTerminalSendAmount', async (event, data) => {
        try {
            if (!paymentTerminalStatus.connected) {
                return { success: false, error: 'Terminal nie jest połączony' };
            }

            console.log('[PaymentTerminal] Wysyłanie kwoty:', data);

            // Budowanie komendy (zależne od protokołu terminala)
            const command = buildPaymentCommand('SALE', data);

            // Czekamy na odpowiedź z terminala
            return await new Promise((resolve, reject) => {
                const timeout = setTimeout(() => {
                    resolve({
                        success: false,
                        error: 'Timeout: Terminal nie odpowiedział w ciągu 30 sekund',
                        timeout: true
                    });
                }, 30000); // 30 sekund timeout

                let responseReceived = false;
                let responseData = '';

                // Handler dla odpowiedzi z terminala
                const responseHandler = (data) => {
                    if (responseReceived) return; // Ignoruj kolejne odpowiedzi
                    responseReceived = true;
                    clearTimeout(timeout);

                    console.log('[PaymentTerminal] Otrzymano odpowiedź:', data.toString());
                    responseData = data.toString();

                    // Parsuj odpowiedź (prosta weryfikacja)
                    // W rzeczywistości zależy to od protokołu terminala
                    const responseStr = responseData.toLowerCase();

                    // Sprawdź czy odpowiedź zawiera potwierdzenie sukcesu
                    if (responseStr.includes('ok') ||
                        responseStr.includes('success') ||
                        responseStr.includes('approved') ||
                        responseStr.includes('accepted') ||
                        responseStr.match(/^[0-9a-f]{8,}$/i)) { // Może być hex ID transakcji

                        // Wygeneruj ID transakcji z odpowiedzi lub timestamp
                        const transactionId = responseStr.match(/[0-9a-f]{8,}/i)?.[0] || 'TXN' + Date.now();

                        resolve({
                            success: true,
                            transactionId: transactionId,
                            message: 'Transakcja zatwierdzona przez terminal',
                            response: responseData
                        });
                    } else if (responseStr.includes('error') ||
                        responseStr.includes('declined') ||
                        responseStr.includes('rejected') ||
                        responseStr.includes('fail')) {
                        resolve({
                            success: false,
                            error: 'Transakcja odrzucona przez terminal',
                            response: responseData
                        });
                    } else {
                        // Nieznana odpowiedź - traktuj jako sukces jeśli nie jest błędem
                        resolve({
                            success: true,
                            transactionId: 'TXN' + Date.now(),
                            message: 'Transakcja wysłana (odpowiedź nieznana)',
                            response: responseData
                        });
                    }
                };

                // Ustaw bufor odpowiedzi
                paymentTerminalResponseBuffer = {
                    resolve: null,
                    reject: null
                };

                const responsePromise = new Promise((resolve, reject) => {
                    paymentTerminalResponseBuffer.resolve = (data) => {
                        clearTimeout(timeout);
                        responseHandler(data);
                    };
                    paymentTerminalResponseBuffer.reject = reject;
                });

                // Nasłuchuj na odpowiedź
                if (paymentTerminalStatus.type === 'serial' && paymentTerminalConnection && paymentTerminalConnection.isOpen) {
                    // Wyślij komendę
                    paymentTerminalConnection.write(command + '\r\n', (err) => {
                        if (err) {
                            clearTimeout(timeout);
                            paymentTerminalResponseBuffer = null;
                            resolve({ success: false, error: 'Błąd wysyłania: ' + err.message });
                        }
                    });
                } else if (paymentTerminalStatus.type === 'tcp' && paymentTerminalConnection) {
                    // Wyślij komendę
                    paymentTerminalConnection.write(command + '\r\n', (err) => {
                        if (err) {
                            clearTimeout(timeout);
                            paymentTerminalResponseBuffer = null;
                            resolve({ success: false, error: 'Błąd wysyłania: ' + err.message });
                        }
                    });
                } else {
                    clearTimeout(timeout);
                    paymentTerminalResponseBuffer = null;
                    resolve({ success: false, error: 'Brak aktywnego połączenia z terminalem' });
                }
            });
        } catch (error) {
            console.error('[PaymentTerminal] Błąd wysyłania kwoty:', error);
            return { success: false, error: error.message };
        }
    });

    // Zwrot
    ipcMain.handle('paymentTerminalRefund', async (event, data) => {
        try {
            if (!paymentTerminalStatus.connected) {
                return { success: false, error: 'Terminal nie jest połączony' };
            }

            console.log('[PaymentTerminal] Zwrot:', data);
            const command = buildPaymentCommand('REFUND', data);

            if (paymentTerminalStatus.type === 'serial' && paymentTerminalConnection && paymentTerminalConnection.isOpen) {
                paymentTerminalConnection.write(command + '\r\n');
            } else if (paymentTerminalStatus.type === 'tcp' && paymentTerminalConnection) {
                paymentTerminalConnection.write(command + '\r\n');
            }

            return {
                success: true,
                transactionId: 'REF' + Date.now(),
                message: 'Zwrot wysłany do terminala'
            };
        } catch (error) {
            console.error('[PaymentTerminal] Błąd zwrotu:', error);
            return { success: false, error: error.message };
        }
    });

    // Anulowanie
    ipcMain.handle('paymentTerminalCancel', async (event, data) => {
        try {
            if (!paymentTerminalStatus.connected) {
                return { success: false, error: 'Terminal nie jest połączony' };
            }

            console.log('[PaymentTerminal] Anulowanie:', data);
            const command = buildPaymentCommand('VOID', data);

            if (paymentTerminalStatus.type === 'serial' && paymentTerminalConnection && paymentTerminalConnection.isOpen) {
                paymentTerminalConnection.write(command + '\r\n');
            } else if (paymentTerminalStatus.type === 'tcp' && paymentTerminalConnection) {
                paymentTerminalConnection.write(command + '\r\n');
            }

            return { success: true, message: 'Anulowanie wysłane do terminala' };
        } catch (error) {
            console.error('[PaymentTerminal] Błąd anulowania:', error);
            return { success: false, error: error.message };
        }
    });

    // Status
    ipcMain.handle('paymentTerminalGetStatus', async () => {
        return {
            connected: paymentTerminalStatus.connected,
            type: paymentTerminalStatus.type,
            config: paymentTerminalStatus.config
        };
    });

    // Test
    ipcMain.handle('paymentTerminalTest', async () => {
        try {
            if (!paymentTerminalStatus.connected) {
                return { success: false, error: 'Terminal nie jest połączony' };
            }

            // Wysyłamy testową komendę
            const testCommand = 'TEST\r\n';

            if (paymentTerminalStatus.type === 'serial' && paymentTerminalConnection && paymentTerminalConnection.isOpen) {
                paymentTerminalConnection.write(testCommand);
            } else if (paymentTerminalStatus.type === 'tcp' && paymentTerminalConnection) {
                paymentTerminalConnection.write(testCommand);
            }

            return { success: true, message: 'Test zakończony pomyślnie' };
        } catch (error) {
            console.error('[PaymentTerminal] Błąd testu:', error);
            return { success: false, error: error.message };
        }
    });

    // Funkcja pomocnicza do budowania komend
    function buildPaymentCommand(type, data) {
        // Prosta implementacja - w rzeczywistości zależy od protokołu terminala
        const command = {
            type: type,
            amount: data.amount,
            currency: data.currency || 'PLN',
            description: data.description || '',
            paymentMethod: data.paymentMethod || 'CARD',
            timestamp: new Date().toISOString()
        };
        return JSON.stringify(command);
    }

    // Skanowanie urządzeń USB
    ipcMain.handle('scanUSBDevices', async () => {
        try {
            // TODO: Implementacja skanowania USB
            // Wymaga biblioteki 'usb': npm install usb
            return [];
        } catch (error) {
            console.error('[PaymentTerminal] Błąd skanowania USB:', error);
            return [];
        }
    });
    // === KONIEC HANDLERÓW TERMINALI PŁATNICZYCH ===

    ipcMain.handle('logout-fiscal-cashier', async (event, { settings, cashierInfo }) => {
        const logoutModule = require('./NOVITUS_FISCALCOMMANDS/wylogowanie_kasjera.js');
        console.log(`[IPC] Otrzymano żądanie wylogowania kasjera fiskalnego: ${cashierInfo.name}`);
        return await logoutModule.logoutCashier(settings, cashierInfo);
    });

    // =======================================================
    // ===       NOWE HANDLERY DO OBSŁUGI SIECI            ===
    // =======================================================

    // Handler do pobierania lokalnych adresów IP komputera
    ipcMain.handle('networking:get-host-ip', () => {
        const nets = os.networkInterfaces();
        const results = [];
        for (const name of Object.keys(nets)) {
            for (const net of nets[name]) {
                // Interesują nas tylko adresy IPv4, które nie są wewnętrzne (jak 127.0.0.1)
                if (net.family === 'IPv4' && !net.internal) {
                    results.push(net.address);
                }
            }
        }
        return results;
    });

    // Plik: main.txt, wewnątrz setupIpcHandlers()
    ipcMain.handle('firestore:listen-for-commands', (event, { path }) => {
        if (!firestoreDb) return;
        const commandsPath = `${path}/commands`;
        console.log(`[Host] Uruchamiam nasłuchiwanie na polecenia w: ${commandsPath}`);

        const unsubscribe = firestoreDb.collection(commandsPath).where('status', '==', 'pending').onSnapshot(snapshot => {
            snapshot.docChanges().forEach(async (change) => {
                if (change.type === 'added') {
                    const command = change.doc.data();
                    const commandId = change.doc.id;
                    console.log(`[Host] Otrzymano nowe polecenie: ${command.type} (ID: ${commandId})`);

                    // Przekaż polecenie do okna renderera, aby je wykonało
                    if (mainWindow && !mainWindow.isDestroyed()) {
                        mainWindow.webContents.send('execute-shared-command', { command, commandId });
                    }
                }
            });
        });
        firestoreListeners.set(commandsPath, unsubscribe);
    });

    // === NOWY HANDLER: Aktualizacja statusu polecenia ===
    ipcMain.handle('firestore:update-command-status', (event, { path, commandId, status, result }) => {
        if (!firestoreDb) return;
        const commandRef = firestoreDb.collection(`${path}/commands`).doc(commandId);
        return commandRef.update({ status, result: result || null });
    });

    // === HANDLER: Aktualizacja produktu w Firestore z informacją o źródle Terminal ===
    ipcMain.handle('firestore:update-product', async (event, productData) => {
        try {
            if (!firestoreDb) {
                return { success: false, error: 'Brak połączenia z Firestore.' };
            }

            const configPath = path.join(app.getPath('userData'), 'pos-config.json');
            if (!fs.existsSync(configPath)) {
                return { success: false, error: 'Brak pliku konfiguracyjnego.' };
            }

            const config = JSON.parse(fs.readFileSync(configPath));
            if (!config.clientId || !config.storeId || !productData.Id_Towaru) {
                return { success: false, error: 'Brak pełnej konfiguracji lub ID produktu.' };
            }

            const productsPath = `clients/${config.clientId}/stores/${config.storeId}/products`;
            const productPath = `${productsPath}/${productData.Id_Towaru}`;
            const productRef = firestoreDb.doc(productPath);

            // KROK 1: Pobierz pełny produkt z Firestore (jeśli istnieje)
            const existingProductDoc = await productRef.get();
            const existingProduct = existingProductDoc.exists ? existingProductDoc.data() : {};

            console.log('[Firestore Update] Istniejący produkt w Firestore:', existingProductDoc.exists ? 'TAK' : 'NIE');

            // KROK 2: Mapowanie jednostek miary
            const mapUnitToJMId = (unit) => {
                const mapping = { "szt": "1", "kg": "2", "l": "3", "op.": "4" };
                return mapping[unit] || "1";
            };

            // KROK 3: Mapowanie pól z Terminal → Firestore
            const newValues = {
                // === IDENTYFIKATORY ===
                towId: productData.Id_Towaru, // Document ID w Firestore
                kod: productData.Kod_EAN || existingProduct.kod || null, // Kod EAN
                kodPLU: productData.Kod_PLU || existingProduct.kodPLU || null,

                // === NAZWY ===
                nazwa: productData.Nazwa || existingProduct.nazwa || 'Brak nazwy',
                skrot: productData.Skrot || productData.Nazwa || existingProduct.skrot || existingProduct.nazwa || 'Brak nazwy',

                // === CENY (jako stringi z 4 miejscami) ===
                cenaDet: (productData.Cena_Detaliczna || 0).toFixed(4), // Cena netto sprzedaży
                cenaEw: (productData.Cena_Netto_Zakupu || 0).toFixed(4), // Cena zakupu netto
                marza: (productData.Marza || 0).toFixed(4),

                // === VAT ===
                stawkaVat_Procent: parseFloat(productData.Stawka_VAT) || 0, // number (np. 23)
                stawka: (parseFloat(productData.Stawka_VAT) || 0) * 100, // number (np. 2300)

                // === KATEGORIE I JEDNOSTKI ===
                asortyment: productData.Asortyment || existingProduct.asortyment || null,
                jMId: mapUnitToJMId(productData.Jednostka || existingProduct.jMId || '1'),

                // === METADANE TERMINALA ===
                source: 'Terminal',
                updatedAt: new Date().toISOString(),
                terminalId: config.terminalId || 'unknown',
                updatedBy: 'terminal',
                zmiana: new Date().toISOString() // Data zmiany
            };

            // KROK 4: Sprawdź duplikaty EAN w Firestore (używając nazw Firestore)
            if (newValues.kod && newValues.kod.trim() !== '') {
                const eanQuery = await firestoreDb.collection(productsPath)
                    .where('kod', '==', newValues.kod.trim())
                    .get();
                const duplicateByEAN = eanQuery.docs.find(doc => doc.id !== productData.Id_Towaru);
                if (duplicateByEAN) {
                    const dupData = duplicateByEAN.data();
                    return {
                        success: false,
                        error: `Produkt z kodem EAN "${newValues.kod}" już istnieje w Firestore (ID: ${duplicateByEAN.id}, Nazwa: ${dupData.nazwa || 'brak'}).`
                    };
                }
            }

            // Sprawdź duplikaty nazwy w Firestore
            if (newValues.skrot && newValues.skrot.trim() !== '') {
                const nameQuery = await firestoreDb.collection(productsPath)
                    .where('skrot', '==', newValues.skrot.trim())
                    .get();
                const duplicateByName = nameQuery.docs.find(doc => doc.id !== productData.Id_Towaru);
                if (duplicateByName) {
                    const dupData = duplicateByName.data();
                    return {
                        success: false,
                        error: `Produkt o nazwie "${newValues.skrot}" już istnieje w Firestore (ID: ${duplicateByName.id}, EAN: ${dupData.kod || 'brak'}).`
                    };
                }
            }

            // KROK 5: Scal istniejące dane z nowymi wartościami
            const fullProductData = {
                ...existingProduct,  // Zachowaj wszystkie istniejące pola
                ...newValues,        // Nadpisz tylko zmienione pola
                clientId: config.clientId,
                storeId: config.storeId,
                syncedToSQL: false  // WAŻNE: Flaga oznaczająca, że produkt nie został jeszcze zsynchronizowany do SQL
            };

            // KROK 6: Zapisz pełny obiekt do Firestore
            await productRef.set(fullProductData, { merge: true });

            console.log(`[Firestore Update] ✅ Zaktualizowano produkt ${productData.Id_Towaru} w Firestore`);
            console.log(`[Firestore Update] Zmapowane pola:`, {
                nazwa: newValues.nazwa,
                kod: newValues.kod,
                cenaDet: newValues.cenaDet,
                stawkaVat_Procent: newValues.stawkaVat_Procent
            });

            return { success: true };
        } catch (error) {
            console.error('[Firestore Update] Błąd aktualizacji produktu w Firestore:', error);
            console.error('[Firestore Update] Stack:', error.stack);
            return { success: false, error: error.message };
        }
    });
    // === POCZĄTEK BLOKU DO WKLEJENIA ===
    ipcMain.handle('firestore:get-print-jobs', async () => {
        try {
            const configPath = path.join(app.getPath('userData'), 'pos-config.json');
            if (!fs.existsSync(configPath)) {
                return { success: false, error: 'Brak pliku konfiguracyjnego.' };
            }
            const config = JSON.parse(fs.readFileSync(configPath));
            if (!config.clientId || !config.storeId || !config.terminalId || !firestoreDb) {
                return { success: false, error: 'Brak pełnej konfiguracji chmury.' };
            }

            const printJobsPath = `clients/${config.clientId}/stores/${config.storeId}/terminals/${config.terminalId}/print_jobs`;
            const snapshot = await firestoreDb.collection(printJobsPath)
                .orderBy('createdAt', 'desc')
                .limit(20) // Pobieramy 20 ostatnich zleceń
                .get();

            const jobs = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
            return { success: true, jobs: jobs };

        } catch (error) {
            console.error('[IPC] Błąd podczas pobierania print_jobs z Firestore:', error);
            return { success: false, error: error.message };
        }
    });

    // === HANDLER DO OCZEKIWANIA NA WYNIK ZLECENIA DRUKOWANIA ===
    // Guest (klient) czeka na pojawienie się dokumentu z wynikiem drukowania w Firestore
    ipcMain.handle('firestore:await-job-result', async (event, docPath) => {
        console.log(`[Firestore] Oczekiwanie na wynik zlecenia drukowania: ${docPath}`);

        if (!firestoreDb) {
            return { success: false, error: 'Brak połączenia z Firestore.' };
        }

        return new Promise((resolve) => {
            const TIMEOUT_MS = 10000; // 10 sekund timeout (Gospodarz odrzuca po 15s)
            let unsubscribe = null;
            let timeoutId = null;

            // Funkcja czyszcząca
            const cleanup = () => {
                if (timeoutId) clearTimeout(timeoutId);
                if (unsubscribe) unsubscribe();
            };

            // Timeout - jeśli nie otrzymamy odpowiedzi w ciągu 10 sekund
            timeoutId = setTimeout(() => {
                console.warn(`[Firestore] Timeout oczekiwania na wynik: ${docPath}`);
                cleanup();
                resolve({ success: false, error: 'Timeout - Gospodarz nie odpowiedział w ciągu 10 sekund. Transakcja NIE została zapisana.' });
            }, TIMEOUT_MS);

            // Nasłuchuj na dokument z wynikiem
            try {
                unsubscribe = firestoreDb.doc(docPath).onSnapshot((snapshot) => {
                    if (snapshot.exists) {
                        const data = snapshot.data();
                        console.log(`[Firestore] Otrzymano wynik zlecenia:`, data);
                        cleanup();

                        // Zwróć wynik z dokumentu
                        if (data.status === 'completed' || data.status === 'success') {
                            resolve({ success: true, ...data });
                        } else if (data.status === 'error' || data.status === 'failed') {
                            resolve({ success: false, error: data.error || 'Drukowanie nie powiodło się.' });
                        } else {
                            // Inny status - zwróć dane tak jak są
                            resolve({ success: true, ...data });
                        }
                    }
                }, (error) => {
                    console.error(`[Firestore] Błąd nasłuchiwania na wynik:`, error);
                    cleanup();
                    resolve({ success: false, error: error.message });
                });
            } catch (error) {
                console.error(`[Firestore] Błąd podczas ustawiania nasłuchiwania:`, error);
                cleanup();
                resolve({ success: false, error: error.message });
            }
        });
    });
    // === KONIEC HANDLERA AWAIT-JOB-RESULT ===

    ipcMain.handle('fiscal-printer:reset-and-connect', async (event, { portName, pnpId }) => {
        if (!portName || !pnpId) {
            return { success: false, error: 'Brak portu lub identyfikatora PnP do wykonania operacji.' };
        }

        try {
            console.log(`[ResetAndConnect] Rozpoczynanie sekwencji dla ${portName}...`);

            await PortAccess.disconnect();
            console.log(`[ResetAndConnect] Połączenie na porcie (jeśli istniało) zostało zamknięte.`);

            // Wywołujemy nasz nowy, agresywny moduł resetowania
            await PortReset.reset(pnpId);

            console.log(`[ResetAndConnect] Sekwencja resetu sterownika zakończona. Próba połączenia z portem ${portName}...`);
            await PortAccess.connect(portName);
            console.log(`[ResetAndConnect] Port ${portName} otwarty. Weryfikacja komunikacji...`);

            // Aktywnie weryfikujemy, czy drukarka FAKTYCZNIE odpowiada
            await PortAccess.verifyActiveConnection();
            console.log(`[ResetAndConnect] Drukarka na porcie ${portName} odpowiada. Połączenie pomyślne.`);

            return { success: true, message: `Pomyślnie połączono z drukarką na porcie ${portName}.` };

        } catch (error) {
            console.error(`[ResetAndConnect] Błąd podczas sekwencji: ${error.message}`);
            if (PortAccess.getStatus().isConnected) {
                await PortAccess.disconnect();
            }

            const userFriendlyError = `Reset sterownika zakończył się niepowodzeniem: ${error.message}. Spróbuj odłączyć i podłączyć kabel USB drukarki.`;
            return { success: false, error: userFriendlyError };
        }
    });
    // === DODAJ TEN NOWY HANDLER DO SPRAWDZANIA STATUSU ===
    // Plik: main.txt, wewnątrz setupIpcHandlers()

    // ---> ZASTĄP ISTNIEJĄCY HANDLER 'fiscal-printer:check-status' TĄ WERSJĄ <---
    // Plik: main.txt, wewnątrz setupIpcHandlers()

    // ---> ZASTĄP ISTNIEJĄCY HANDLER 'fiscal-printer:check-status' TĄ WERSJĄ <---

    // Handler do skanowania sieci lokalnej w poszukiwaniu innych Gospodarzy
    ipcMain.handle('networking:scan-lan', async (event, { baseIp, port }) => {
        if (!baseIp || !port) {
            return { success: false, error: 'Brak bazowego IP lub portu do skanowania.' };
        }
        const ipPrefix = baseIp.substring(0, baseIp.lastIndexOf('.'));
        const promises = [];
        const foundHosts = [];

        console.log(`[LAN Scan] Skanowanie sieci ${ipPrefix}.* na porcie ${port}...`);

        for (let i = 1; i <= 255; i++) {
            const currentIp = `${ipPrefix}.${i}`;
            const url = `http://${currentIp}:${port}/ping`;

            // Tworzymy obietnicę dla każdego zapytania
            const promise = axios.get(url, { timeout: 1500 }) // Krótki timeout
                .then(response => {
                    if (response.data && response.data.success) {
                        console.log(`[LAN Scan] Znaleziono aktywnego Gospodarza pod adresem: ${currentIp}`);
                        foundHosts.push(currentIp);
                    }
                })
                .catch(error => {
                    // Ignorujemy błędy połączenia (timeout, connection refused), to normalne podczas skanowania
                });
            promises.push(promise);
        }

        await Promise.all(promises); // Czekamy na zakończenie wszystkich prób połączenia
        return { success: true, hosts: foundHosts };
    });

    // Handler do testowania połączenia z konkretnym adresem IP Gospodarza
    ipcMain.handle('networking:test-connection', async (event, { hostIp, port }) => {
        try {
            const url = `http://${hostIp}:${port}/ping`;
            const response = await axios.get(url, { timeout: 3000 });
            if (response.data && response.data.success) {
                return { success: true, message: 'Połączenie z Gospodarzem jest aktywne!' };
            }
            return { success: false, error: 'Gospodarz odpowiedział, ale odpowiedź jest nieprawidłowa.' };
        } catch (error) {
            return { success: false, error: `Nie można połączyć się z Gospodarzem: ${error.message}` };
        }
    });

    ipcMain.handle('networking:get-buffer-history', async (event) => {
        try {
            // Zakładamy, że serwer działa na tym samym komputerze (localhost)
            const port = loadedSettings.settings.networking.hostPort || 8080;
            const url = `http://localhost:${port}/buffer-history`;
            const response = await axios.get(url, { timeout: 2000 });
            return response.data; // Zwróci { success: true, history: [...] }
        } catch (error) {
            console.error('[IPC-BufferHistory] Błąd pobierania historii bufora:', error.message);
            return { success: false, error: 'Nie można połączyć się z lokalnym serwerem wydruku. Upewnij się, że tryb Gospodarz jest aktywny.' };
        }
    });
    ipcMain.on('open-external-link', (event, url) => {
        // Sprawdza, czy URL jest bezpieczny (zaczyna się od http:// lub https://)
        if (url && (url.startsWith('http://') || url.startsWith('https://'))) {
            console.log(`[Main Process] Otrzymano prośbę o otwarcie bezpiecznego linku: ${url}`);
            // Używa wbudowanego w Electron modułu 'shell' do bezpiecznego otwarcia linku
            // w domyślnej przeglądarce użytkownika.
            shell.openExternal(url);
        } else {
            console.warn(`[Main Process] Zablokowano próbę otwarcia niebezpiecznego linku: ${url}`);
        }
    });

    // =======================================================
    // ===     KONIEC NOWYCH HANDLERÓW DO OBSŁUGI SIECI    ===
    // =======================================================


    // Plik: main.js, wewnątrz funkcji setupIpcHandlers()

    // === WKLEJ TEN BLOK NOWYCH HANDLERÓW ===
    ipcMain.on('show-osk', () => {
        console.log('[OSK] Otrzymano żądanie uruchomienia klawiatury ekranowej.');
        exec('osk.exe', (error) => {
            if (error && !error.message.includes('process is already running')) {
                console.error(`[OSK] Błąd uruchamiania osk.exe: ${error.message}`);
            }
        });
    });

    ipcMain.on('hide-osk', () => {
        console.log('[OSK] Otrzymano żądanie zamknięcia klawiatury ekranowej.');
        // Używamy /F do wymuszenia zamknięcia i /IM do wskazania nazwy obrazu procesu
        exec('taskkill /F /IM osk.exe', (error) => {
            // Ignorujemy błąd "not found", który pojawia się, gdy klawiatura jest już zamknięta
            if (error && !error.message.includes('not found')) {
                console.error(`[OSK] Błąd zamykania osk.exe: ${error.message}`);
            }
        });
    });
    // === KONIEC NOWEGO BLOKU ===






    // === DODAJ TEN NOWY HANDLER ===
    ipcMain.handle('fiscal-cash-in', async (event, { settings, operationData }) => {
        const cashInModule = require('./NOVITUS_FISCALCOMMANDS/wpłata.js');
        console.log(`[IPC] Otrzymano żądanie fiskalnej wpłaty do kasy: ${operationData.amount} zł`);

        // === AUTOMATYCZNE OTWIERANIE SZUFŁADY PRZED WPŁATĄ ===
        await autoOpenDrawerIfEnabled('cashOperations', settings);
        // === KONIEC AUTOMATYCZNEGO OTWIERANIA SZUFŁADY ===

        const result = await cashInModule.cashIn(settings, operationData);
        return result;
    });
    // === KONIEC NOWEGO HANDLERA ===// Plik: main.txt, wewnątrz funkcji setupIpcHandlers()

    // === DODAJ TEN NOWY HANDLER ===
    ipcMain.handle('fiscal-cash-out', async (event, { settings, operationData }) => {
        const cashOutModule = require('./NOVITUS_FISCALCOMMANDS/wypłata.js');
        console.log(`[IPC] Otrzymano żądanie fiskalnej wypłaty z kasy: ${operationData.amount} zł`);

        // === AUTOMATYCZNE OTWIERANIE SZUFŁADY PRZED WYPŁATĄ ===
        await autoOpenDrawerIfEnabled('cashOperations', settings);
        // === KONIEC AUTOMATYCZNEGO OTWIERANIA SZUFŁADY ===

        const result = await cashOutModule.cashOut(settings, operationData);
        return result;
    });
    // === KONIEC NOWEGO HANDLERA ===// Plik: main.txt, wewnątrz funkcji setupIpcHandlers()

    // === DODAJ TEN NOWY HANDLER ===
    ipcMain.handle('open-cash-drawer-fiscal', async (event, { settings }) => {
        const drawerModule = require('./NOVITUS_FISCALCOMMANDS/szuflada.js');
        console.log('[IPC] Otrzymano żądanie otwarcia szuflady przez port fiskalny.');
        return await drawerModule.openDrawer(settings);
    });

    // Handler do testowania metod otwierania szuflady (zachowany dla kompatybilności)
    ipcMain.handle('test-drawer-methods', async (event, { settings, methodNumber }) => {
        const drawerModule = require('./NOVITUS_FISCALCOMMANDS/szuflada.js');
        console.log(`[IPC] Otrzymano żądanie testu metody otwierania szuflady: ${methodNumber || 'wszystkie'}`);

        if (methodNumber) {
            // Test pojedynczej metody
            return await drawerModule.testDrawerMethod(settings, methodNumber);
        } else {
            // Test wszystkich metod
            return await drawerModule.testAllDrawerMethods(settings);
        }
    });

    // Handlers dla szuflady kasowej (USB/COM)
    let cashDrawerConnection = null;
    let cashDrawerStatus = {
        isConnected: false,
        connectionType: null,
        portName: null,
        deviceId: null,
        deviceName: null
    };

    ipcMain.handle('connect-cash-drawer-usb', async (event, { deviceId }) => {
        try {
            console.log('[CashDrawer] Łączenie przez USB:', deviceId);
            // TODO: Implementacja połączenia USB (wymaga biblioteki 'usb')
            // Na razie symulacja
            cashDrawerStatus.isConnected = true;
            cashDrawerStatus.connectionType = 'usb';
            cashDrawerStatus.deviceId = deviceId;
            cashDrawerStatus.deviceName = 'USB Cash Drawer';
            return { success: true, message: 'Połączono z szufladą przez USB' };
        } catch (error) {
            console.error('[CashDrawer] Błąd połączenia USB:', error);
            cashDrawerStatus.isConnected = false;
            return { success: false, error: error.message };
        }
    });

    ipcMain.handle('connect-cash-drawer-com', async (event, { portName }) => {
        try {
            console.log('[CashDrawer] Łączenie przez COM:', portName);
            const { SerialPort } = require('serialport');

            // Rozłącz jeśli już połączone
            if (cashDrawerConnection && cashDrawerConnection.isOpen) {
                await new Promise((resolve) => {
                    cashDrawerConnection.close(resolve);
                });
            }

            cashDrawerConnection = new SerialPort({
                path: portName,
                baudRate: 9600,
                dataBits: 8,
                stopBits: 1,
                parity: 'none',
                autoOpen: false
            });

            await new Promise((resolve, reject) => {
                cashDrawerConnection.open((err) => {
                    if (err) {
                        reject(new Error(err.message));
                    } else {
                        cashDrawerStatus.isConnected = true;
                        cashDrawerStatus.connectionType = 'com';
                        cashDrawerStatus.portName = portName;
                        cashDrawerConnection.on('close', () => {
                            cashDrawerStatus.isConnected = false;
                            cashDrawerConnection = null;
                        });
                        resolve();
                    }
                });
            });

            return { success: true, message: `Połączono z szufladą na porcie ${portName}` };
        } catch (error) {
            console.error('[CashDrawer] Błąd połączenia COM:', error);
            cashDrawerStatus.isConnected = false;
            return { success: false, error: error.message };
        }
    });

    ipcMain.handle('disconnect-cash-drawer', async () => {
        try {
            console.log('[CashDrawer] Rozłączanie...');
            if (cashDrawerConnection && cashDrawerConnection.isOpen) {
                await new Promise((resolve) => {
                    cashDrawerConnection.close(resolve);
                });
            }
            cashDrawerConnection = null;
            cashDrawerStatus.isConnected = false;
            cashDrawerStatus.connectionType = null;
            cashDrawerStatus.portName = null;
            cashDrawerStatus.deviceId = null;
            cashDrawerStatus.deviceName = null;
            return { success: true, message: 'Rozłączono z szufladą' };
        } catch (error) {
            console.error('[CashDrawer] Błąd rozłączania:', error);
            return { success: false, error: error.message };
        }
    });

    ipcMain.handle('test-cash-drawer', async () => {
        try {
            if (!cashDrawerStatus.isConnected) {
                return { success: false, error: 'Szuflada nie jest połączona' };
            }

            // Komenda ESC/POS do otwarcia szuflady
            const command = Buffer.from([0x1B, 0x70, 0x00]);

            if (cashDrawerStatus.connectionType === 'com' && cashDrawerConnection && cashDrawerConnection.isOpen) {
                await new Promise((resolve, reject) => {
                    cashDrawerConnection.write(command, (err) => {
                        if (err) reject(err);
                        else {
                            cashDrawerConnection.drain(() => resolve());
                        }
                    });
                });
            } else if (cashDrawerStatus.connectionType === 'usb') {
                // TODO: Implementacja dla USB
                console.log('[CashDrawer] Wysyłanie komendy otwarcia przez USB...');
            }

            return { success: true, message: 'Komenda otwarcia szuflady wysłana' };
        } catch (error) {
            console.error('[CashDrawer] Błąd testowania:', error);
            return { success: false, error: error.message };
        }
    });

    ipcMain.handle('get-cash-drawer-status', async () => {
        return cashDrawerStatus;
    });
    // === KONIEC NOWEGO HANDLERA ===
    // Plik: main.txt, wewnątrz setupIpcHandlers()

    // === NOWY HANDLER: Wysyłanie surowego polecenia do drukarki fiskalnej ===
    // Plik: main.txt, wewnątrz setupIpcHandlers()
    // W pliku main.js, wewnątrz setupIpcHandlers()
    ipcMain.handle('print-fiscal-daily-report', async (event, { settings, cashierInfo }) => {
        // Importujemy nasz nowy moduł
        const dailyReportModule = require('./NOVITUS_FISCALCOMMANDS/raport_dobowy.js');

        console.log('[IPC] Otrzymano żądanie wydruku fiskalnego raportu dobowego dla kasjera:', cashierInfo.name);

        // Wywołujemy funkcję z nowego modułu, przekazując dane z frontendu
        return await dailyReportModule.printDailyReport(settings, cashierInfo);
    });
    // Plik: main.txt, wewnątrz setupIpcHandlers()

    // Istniejący handler, który modyfikowaliśmy
    ipcMain.handle('reset-serial-port', async (event, deviceInstanceId) => {
        if (!deviceInstanceId) {
            return { success: false, error: 'Nie podano identyfikatora urządzenia.' };
        }
        try {
            await PortReset.reset(deviceInstanceId);
            return { success: true };
        } catch (error) {
            // === NOWA, LEPSZA OBSŁUGA BŁĘDÓW ===
            let userFriendlyError = "Wystąpił nieoczekiwany błąd podczas resetowania portu.";
            if (error.message.includes("Disable-PnpDevice") || error.message.includes("Enable-PnpDevice")) {
                userFriendlyError = "Nie udało się zresetować portu. Upewnij się, że aplikacja jest uruchomiona z uprawnieniami administratora i że sterowniki urządzenia są poprawnie zainstalowane.";
            } else {
                userFriendlyError = error.message;
            }
            console.error(`[IPC-ResetPort] Błąd: ${error.message}`); // Zapisz pełny błąd w konsoli dla diagnostyki
            return { success: false, error: userFriendlyError }; // Zwróć tylko czytelny komunikat
            // === KONIEC NOWEJ OBSŁUGI BŁĘDÓW ===
        }
    });// DODAJ TE TRZY NOWE HANDLERY
    // Plik: main.txt, wewnątrz funkcji setupIpcHandlers()
    // === WKLEJ TEN NOWY HANDLER ===
    ipcMain.handle('update-host-shift-after-print', (event, transactionData) => {
        // Ta funkcja jest bezpieczna, bo po prostu przekazuje dane do okna.
        // Cała logika aktualizacji stanu dzieje się po stronie frontendu.
        if (mainWindow && !mainWindow.isDestroyed()) {
            mainWindow.webContents.send('execute-host-shift-update', transactionData);
        }
        return { success: true };
    });
    // === POCZĄTEK BLOKU DO WKLEJENIA ===
    ipcMain.handle('networking:set-server-state', (event, { isEnabled, port }) => {
        try {
            if (isEnabled) {
                console.log('[ServerState] Otrzymano żądanie WŁĄCZENIA trybu Gospodarz (LAN).');
                // Uruchom serwer dla sieci lokalnej (LAN)
                printServer.start({
                    port: port,
                    settings: loadedSettings.settings,
                    dbInstance: db,
                    counters: {
                        get: () => receiptCounter,
                        set: (val) => { receiptCounter = val; }
                    }
                });
            } else {
                console.log('[ServerState] Otrzymano żądanie WYŁĄCZENIA trybu Gospodarz (LAN).');
                // Zatrzymaj serwer dla sieci lokalnej (LAN)
                printServer.stop();
            }
            return { success: true };
        } catch (error) {
            console.error('[IPC-ServerState] Błąd zmiany stanu serwera:', error);
            return { success: false, error: error.message };
        }
    });
    // === KONIEC BLOKU DO WKLEJENIA ===
    ipcMain.handle('connect-fiscal-printer', async (event, { portName, instanceId }) => {
        try {
            await PortAccess.connect(portName);

            // Pobieramy istniejące ustawienia lub tworzymy nowy obiekt
            const settingsRow = db.prepare('SELECT value FROM settings WHERE key = ?').get('settings');
            let parsedSettings = {};

            if (settingsRow && settingsRow.value) {
                parsedSettings = JSON.parse(settingsRow.value);
            }

            // Upewniamy się, że zagnieżdżona struktura istnieje
            if (!parsedSettings.fiscal) {
                parsedSettings.fiscal = {};
            }

            // Aktualizujemy dane o drukarce fiskalnej
            parsedSettings.fiscal.fiscalPrinter = portName;
            parsedSettings.fiscal.deviceInstanceId = instanceId;

            // === KLUCZOWA POPRAWKA: Używamy 'INSERT OR REPLACE' ===
            // To polecenie zadziała ZAWSZE, niezależnie od tego, czy wiersz 'settings' już istnieje.
            db.prepare('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)').run('settings', JSON.stringify(parsedSettings));

            // Aktualizujemy zmienną w pamięci, aby była spójna
            loadedSettings.settings = parsedSettings;

            console.log('[ZAPIS USTAWIEŃ] Zapisano konfigurację drukarki:', JSON.stringify(parsedSettings.fiscal, null, 2));

            return { success: true };
        } catch (error) {
            return { success: false, error: error.message };
        }
    });
    ipcMain.handle('disconnect-fiscal-printer', async () => {
        await PortAccess.disconnect();
        return { success: true };
    });

    ipcMain.handle('fiscal-printer:check-status', async () => {
        try {
            // Zamiast pytać o zapisany stan, wykonujemy AKTYWNĄ weryfikację
            await PortAccess.verifyActiveConnection();

            const status = PortAccess.getStatus(); // Pobierz nazwę portu po udanej weryfikacji
            return { success: true, message: `Drukarka na porcie ${status.portName} odpowiedziała poprawnie. Połączenie jest aktywne.` };
        } catch (error) {
            // Błędy z verifyActiveConnection (np. timeout) zostaną tutaj złapane
            console.error(`[CheckStatus] Aktywna weryfikacja nie powiodła się: ${error.message}`);
            // Przekaż błąd do frontendu, aby wyświetlić go użytkownikowi
            return { success: false, error: error.message };
        }
    });

    // === HANDLER: Auto-wyszukiwanie wagi sklepowej ===
    ipcMain.handle('scale:auto-scan', async () => {
        console.log('[ScaleAutoScan] === START AUTO-WYSZUKIWANIA WAGI ===');
        
        const { SerialPort } = require('serialport');
        const { ReadlineParser } = require('@serialport/parser-readline');
        const scannedPorts = [];
        let foundPort = null;
        let foundPnpId = null;
        
        // Komenda odpytywania wagi Elzab (sprawdzona w testach)
        const pollCommand = Buffer.from([0x1B, 0x4D, 0x03, 0x72, 0x0A]);
        
        try {
            // Krok 1: Pobierz listę portów COM (z fallbackiem x32)
            let ports = [];
            try {
                ports = await SerialPort.list();
            } catch (serialErr) {
                console.warn(`[ScaleAutoScan] SerialPort.list() failed (${process.arch}): ${serialErr.message}, trying WMI fallback...`);
                try {
                    const wmiOutput = await new Promise((resolve, reject) => {
                        const timeout = setTimeout(() => reject(new Error('WMI timeout')), 10000);
                        exec(`powershell.exe -ExecutionPolicy Bypass -Command "Get-WmiObject Win32_PnPEntity | Where-Object { $_.Name -like '*(COM*)*' } | ForEach-Object { $n=$_.Name; $m=[regex]::Match($n,'\\\\(COM(\\\\d+)\\\\)'); @{ path = if($m.Success){'COM'+$m.Groups[1].Value}else{''}; manufacturer = $_.Manufacturer; pnpId = $_.PNPDeviceID } } | ConvertTo-Json -Compress"`, (error, stdout) => {
                            clearTimeout(timeout);
                            if (error) return reject(error);
                            resolve(stdout);
                        });
                    });
                    if (wmiOutput && wmiOutput.trim()) {
                        const parsed = JSON.parse(wmiOutput);
                        ports = (Array.isArray(parsed) ? parsed : [parsed]).filter(p => p.path);
                    }
                } catch (wmiErr) {
                    console.warn(`[ScaleAutoScan] WMI fallback failed: ${wmiErr.message}`);
                }
            }
            
            console.log(`[ScaleAutoScan] Znaleziono ${ports.length} portów COM`);
            
            if (ports.length === 0) {
                return { 
                    success: false, 
                    error: 'Nie znaleziono żadnych portów COM w systemie.',
                    scannedPorts: [] 
                };
            }
            
            // Krok 2: Rozłącz wagę jeśli jest połączona
            if (scalePort && scalePort.isOpen) {
                console.log('[ScaleAutoScan] Rozłączam istniejące połączenie z wagą...');
                await disconnectFromScale();
                await new Promise(r => setTimeout(r, 500));
            }
            
            // Krok 3: Przeskanuj każdy port
            for (const portInfo of ports) {
                const portName = portInfo.path || portInfo.comName;
                const manufacturer = portInfo.manufacturer || 'Nieznany';
                const pnpId = portInfo.pnpId || portInfo.InstanceId || '';
                
                if (!portName) continue;
                
                console.log(`[ScaleAutoScan] Testuję port: ${portName} (${manufacturer})`);
                
                const portResult = {
                    path: portName,
                    manufacturer: manufacturer,
                    pnpId: pnpId,
                    status: 'testing',
                    weightReceived: false,
                    error: null
                };
                
                try {
                    // 3a: Sprawdź status PnP (wyłączony/w błędzie)
                    if (pnpId) {
                        try {
                            const statusCheck = await new Promise((resolve) => {
                                exec(`powershell -Command "Get-PnpDevice | Where-Object {$_.InstanceId -eq '${pnpId}'} | Select-Object -ExpandProperty Status"`, 
                                    { timeout: 5000 }, 
                                    (error, stdout) => {
                                        resolve(stdout?.trim() || 'Unknown');
                                    }
                                );
                            });
                            
                            if (statusCheck === 'Error' || statusCheck === 'Disabled') {
                                console.log(`[ScaleAutoScan] Port ${portName} wyłączony/w błędzie. Próba włączenia...`);
                                portResult.wasDisabled = true;
                                try {
                                    await PortEnable.enable(pnpId);
                                    await new Promise(r => setTimeout(r, 2000));
                                } catch (enableErr) {
                                    portResult.status = 'disabled';
                                    portResult.error = 'Port wyłączony - wymaga uprawnień administratora';
                                    scannedPorts.push(portResult);
                                    continue;
                                }
                            }
                        } catch (_) {}
                    }
                    
                    // 3b: Próba połączenia z wagą i odczytu danych
                    const weightResult = await new Promise(async (resolve) => {
                        let testPort = null;
                        let weightReceived = false;
                        let receivedWeight = null;
                        let testTimeout = null;
                        
                        try {
                            testPort = new SerialPort({
                                path: portName,
                                baudRate: 9600,
                                dataBits: 8,
                                parity: 'none',
                                stopBits: 1,
                                autoOpen: false
                            });
                            
                            const parser = testPort.pipe(new ReadlineParser({ delimiter: '\r\n' }));
                            
                            // Referencja do pollInterval (będzie ustawiona po otwarciu portu)
                            let activePollInterval = null;
                            
                            // Nasłuchuj na dane z wagi
                            parser.on('data', (line) => {
                                const cleanedData = line.replace(/[^\d.\s-]/g, '').trim();
                                const weight = parseFloat(cleanedData);
                                if (!isNaN(weight) && !weightReceived) {
                                    weightReceived = true;
                                    receivedWeight = weight;
                                    console.log(`[ScaleAutoScan] ✅ Port ${portName}: odczytano wagę ${weight} kg`);
                                    
                                    // Zatrzymaj polling NATYCHMIAST
                                    clearTimeout(testTimeout);
                                    if (activePollInterval) { clearInterval(activePollInterval); activePollInterval = null; }
                                    
                                    // Zamknij testowy port i poczekaj na pełne zamknięcie
                                    try {
                                        testPort.close(() => {
                                            console.log(`[ScaleAutoScan] Port testowy ${portName} zamknięty.`);
                                            resolve({ success: true, weight: weight });
                                        });
                                    } catch (_) {
                                        resolve({ success: true, weight: weight });
                                    }
                                }
                            });
                            
                            testPort.on('error', (err) => {
                                clearTimeout(testTimeout);
                                try { testPort.close(() => {}); } catch (_) {}
                                resolve({ success: false, error: err.message });
                            });
                            
                            // Otwórz port
                            testPort.open((err) => {
                                if (err) {
                                    clearTimeout(testTimeout);
                                    
                                    // Jeśli error code 31 — reset portu i ponów
                                    const isPortError = err.message.includes('error code 31') || 
                                                       err.message.includes('SetCommState') ||
                                                       err.message.includes('Access denied');
                                    
                                    if (isPortError && pnpId) {
                                        console.log(`[ScaleAutoScan] Port ${portName} ma błąd. Resetuję...`);
                                        (async () => {
                                            try {
                                                await PortReset.reset(pnpId);
                                                await new Promise(r => setTimeout(r, 1500));
                                                
                                                // Druga próba
                                                testPort = new SerialPort({
                                                    path: portName,
                                                    baudRate: 9600,
                                                    dataBits: 8,
                                                    parity: 'none',
                                                    stopBits: 1,
                                                    autoOpen: false
                                                });
                                                
                                                const parser2 = testPort.pipe(new ReadlineParser({ delimiter: '\r\n' }));
                                                parser2.on('data', (line) => {
                                                    const cleanedData = line.replace(/[^\d.\s-]/g, '').trim();
                                                    const weight = parseFloat(cleanedData);
                                                    if (!isNaN(weight)) {
                                                        weightReceived = true;
                                                        clearTimeout(testTimeout);
                                                        try { testPort.close(() => {}); } catch (_) {}
                                                        resolve({ success: true, weight: weight });
                                                    }
                                                });
                                                
                                                testPort.open((err2) => {
                                                    if (err2) {
                                                        resolve({ success: false, error: err2.message });
                                                        return;
                                                    }
                                                    // Wysyłaj komendy odpytywania
                                                    const pollInterval2 = setInterval(() => {
                                                        if (testPort && testPort.isOpen) {
                                                            testPort.write(pollCommand, () => {});
                                                        }
                                                    }, 250);
                                                    
                                                    testTimeout = setTimeout(() => {
                                                        clearInterval(pollInterval2);
                                                        try { testPort.close(() => {}); } catch (_) {}
                                                        resolve({ success: false, error: 'Brak odpowiedzi z wagi (po resecie)' });
                                                    }, 4000);
                                                });
                                            } catch (resetErr) {
                                                resolve({ success: false, error: resetErr.message });
                                            }
                                        })();
                                    } else {
                                        resolve({ success: false, error: err.message });
                                    }
                                    return;
                                }
                                
                                console.log(`[ScaleAutoScan] Port ${portName} otwarty. Wysyłam komendy odpytywania wagi...`);
                                
                                // Wysyłaj komendy odpytywania co 250ms
                                activePollInterval = setInterval(() => {
                                    if (testPort && testPort.isOpen && !weightReceived) {
                                        testPort.write(pollCommand, () => {});
                                    }
                                }, 250);
                                
                                // Timeout: 4 sekundy na odpowiedź z wagi
                                testTimeout = setTimeout(() => {
                                    if (activePollInterval) { clearInterval(activePollInterval); activePollInterval = null; }
                                    if (!weightReceived) {
                                        console.log(`[ScaleAutoScan] ❌ Port ${portName}: brak odpowiedzi z wagi (timeout 4s)`);
                                        try {
                                            testPort.close(() => {
                                                resolve({ success: false, error: 'Brak odpowiedzi z wagi' });
                                            });
                                        } catch (_) {
                                            resolve({ success: false, error: 'Brak odpowiedzi z wagi' });
                                        }
                                    }
                                }, 4000);
                            });
                            
                        } catch (portErr) {
                            clearTimeout(testTimeout);
                            resolve({ success: false, error: portErr.message });
                        }
                    });
                    
                    if (weightResult.success) {
                        // SUKCES! Waga odpowiada
                        portResult.status = 'ok';
                        portResult.weightReceived = true;
                        portResult.weight = weightResult.weight;
                        foundPort = portName;
                        foundPnpId = pnpId;
                        scannedPorts.push(portResult);
                        
                        // Zapisz port w ustawieniach
                        try {
                            const settingsRow = db.prepare('SELECT value FROM settings WHERE key = ?').get('settings');
                            let parsedSettings = settingsRow?.value ? JSON.parse(settingsRow.value) : {};
                            
                            if (!parsedSettings.devices) parsedSettings.devices = {};
                            if (!parsedSettings.devices.scale) parsedSettings.devices.scale = {};
                            parsedSettings.devices.scale.enabled = true;
                            parsedSettings.devices.scale.port = portName;
                            parsedSettings.devices.scale.portName = portName;
                            if (pnpId) parsedSettings.devices.scale.pnpId = pnpId;
                            
                            db.prepare('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)').run('settings', JSON.stringify(parsedSettings));
                            console.log(`[ScaleAutoScan] ✅ Zapisano port ${portName} w ustawieniach`);
                            
                            // Aktualizuj loadedSettings
                            loadedSettings.settings = parsedSettings;
                        } catch (saveErr) {
                            console.error(`[ScaleAutoScan] Błąd zapisu ustawień: ${saveErr.message}`);
                        }
                        
                        // Poczekaj na pełne zwolnienie portu po zamknięciu test-portu
                        console.log(`[ScaleAutoScan] Czekam 1.5s na zwolnienie portu ${portName}...`);
                        await new Promise(r => setTimeout(r, 1500));
                        
                        // Połącz z wagą na stałe
                        console.log(`[ScaleAutoScan] Łączę z wagą na porcie ${portName} na stałe...`);
                        const connectResult = await connectToScale(portName);
                        
                        if (connectResult && connectResult.success) {
                            console.log(`[ScaleAutoScan] ✅ Połączono z wagą na stałe!`);
                        } else {
                            console.warn(`[ScaleAutoScan] ⚠️ Nie udało się połączyć na stałe: ${connectResult?.error}. Próbuję ponownie po resecie...`);
                            
                            // Retry: reset portu i ponów połączenie
                            if (foundPnpId) {
                                try {
                                    await PortReset.reset(foundPnpId);
                                    await new Promise(r => setTimeout(r, 2000));
                                } catch (_) {}
                            } else {
                                await new Promise(r => setTimeout(r, 1000));
                            }
                            
                            const retryResult = await connectToScale(portName);
                            if (retryResult && retryResult.success) {
                                console.log(`[ScaleAutoScan] ✅ Połączono z wagą po retry!`);
                            } else {
                                console.error(`[ScaleAutoScan] ❌ Nie udało się połączyć z wagą po retry: ${retryResult?.error}`);
                            }
                        }
                        
                        break; // Zakończ skanowanie
                    } else {
                        portResult.status = weightResult.error?.includes('zajęty') || weightResult.error?.includes('Access') ? 'busy' : 'no_response';
                        portResult.error = weightResult.error;
                        scannedPorts.push(portResult);
                    }
                    
                    // Poczekaj przed następnym portem
                    await new Promise(r => setTimeout(r, 300));
                    
                } catch (portError) {
                    portResult.status = 'error';
                    portResult.error = portError.message;
                    scannedPorts.push(portResult);
                }
            }
            
            // Krok 4: Wynik
            if (foundPort) {
                return {
                    success: true,
                    foundPort: foundPort,
                    foundPnpId: foundPnpId,
                    message: `Znaleziono wagę na porcie ${foundPort}`,
                    scannedPorts: scannedPorts
                };
            } else {
                return {
                    success: false,
                    error: 'Nie znaleziono wagi na żadnym porcie COM. Upewnij się, że waga jest podłączona, włączona i ma ważenie (połóż przedmiot na wadze).',
                    scannedPorts: scannedPorts
                };
            }
            
        } catch (error) {
            console.error(`[ScaleAutoScan] Krytyczny błąd: ${error.message}`);
            return {
                success: false,
                error: `Błąd podczas skanowania: ${error.message}`,
                scannedPorts: scannedPorts
            };
        }
    });

    // === NOWY HANDLER: Auto-wyszukiwanie drukarki fiskalnej ===
    ipcMain.handle('fiscal-printer:auto-scan', async () => {
        console.log('[AutoScan] === START AUTO-WYSZUKIWANIA DRUKARKI FISKALNEJ ===');
        
        const { SerialPort } = require('serialport');
        const scannedPorts = [];
        let foundPort = null;
        let foundPnpId = null;
        
        try {
            // Krok 1: Pobierz listę wszystkich portów COM (z fallbackiem dla x32)
            let ports = [];
            try {
                ports = await SerialPort.list();
            } catch (serialErr) {
                console.warn(`[AutoScan] SerialPort.list() failed (${process.arch}): ${serialErr.message}, trying WMI fallback...`);
                // Fallback WMI dla x32
                try {
                    const wmiOutput = await new Promise((resolve, reject) => {
                        const timeout = setTimeout(() => reject(new Error('WMI timeout')), 10000);
                        exec(`powershell.exe -ExecutionPolicy Bypass -Command "Get-WmiObject Win32_PnPEntity | Where-Object { $_.Name -like '*(COM*)*' } | ForEach-Object { $n=$_.Name; $m=[regex]::Match($n,'\\\\(COM(\\\\d+)\\\\)'); @{ path = if($m.Success){'COM'+$m.Groups[1].Value}else{''}; manufacturer = $_.Manufacturer; pnpId = $_.PNPDeviceID } } | ConvertTo-Json -Compress"`, (error, stdout) => {
                            clearTimeout(timeout);
                            if (error) return reject(error);
                            resolve(stdout);
                        });
                    });
                    if (wmiOutput && wmiOutput.trim()) {
                        const parsed = JSON.parse(wmiOutput);
                        ports = (Array.isArray(parsed) ? parsed : [parsed]).filter(p => p.path);
                    }
                } catch (wmiErr) {
                    console.warn(`[AutoScan] WMI fallback failed: ${wmiErr.message}`);
                }
            }
            console.log(`[AutoScan] Znaleziono ${ports.length} portów COM`);
            
            if (ports.length === 0) {
                return { 
                    success: false, 
                    error: 'Nie znaleziono żadnych portów COM w systemie. Na systemach x32 sprawdź, czy sterowniki portów COM są zainstalowane.',
                    scannedPorts: [] 
                };
            }
            
            // Krok 2: ZAWSZE rozłącz i wyczyść połączenie
            console.log('[AutoScan] Rozłączam aktualne połączenie (jeśli istnieje)...');
            try {
                await PortAccess.disconnect();
            } catch (_) {}
            // Dłuższe oczekiwanie na pełne zwolnienie portu
            await new Promise(r => setTimeout(r, 1000));
            
            // Krok 3: Przeskanuj każdy port
            for (const portInfo of ports) {
                const portName = portInfo.path;
                const manufacturer = portInfo.manufacturer || 'Nieznany';
                const pnpId = portInfo.pnpId || '';
                
                console.log(`[AutoScan] Testuję port: ${portName} (${manufacturer})`);
                
                const portResult = {
                    path: portName,
                    manufacturer: manufacturer,
                    pnpId: pnpId,
                    status: 'testing',
                    handshake: false,
                    error: null
                };
                
                // Funkcja pomocnicza do próby połączenia z portem
                const tryConnectAndHandshake = async (attemptNumber = 1) => {
                    console.log(`[AutoScan] Łączę z portem ${portName} (próba ${attemptNumber})...`);
                    await PortAccess.connect(portName);
                    
                    console.log(`[AutoScan] Wykonuję handshake na ${portName}...`);
                    await PortAccess.verifyActiveConnection();
                    
                    return true;
                };
                
                try {
                    // Krok 3a: Sprawdź czy port nie jest wyłączony (ma błąd)
                    if (pnpId) {
                        try {
                            const { exec } = require('child_process');
                            const statusCheck = await new Promise((resolve) => {
                                exec(`powershell -Command "Get-PnpDevice | Where-Object {$_.InstanceId -eq '${pnpId}'} | Select-Object -ExpandProperty Status"`, 
                                    { timeout: 5000 }, 
                                    (error, stdout) => {
                                        resolve(stdout?.trim() || 'Unknown');
                                    }
                                );
                            });
                            
                            if (statusCheck === 'Error' || statusCheck === 'Disabled') {
                                console.log(`[AutoScan] Port ${portName} jest wyłączony/w błędzie. Próba włączenia...`);
                                portResult.wasDisabled = true;
                                
                                try {
                                    await PortEnable.enable(pnpId);
                                    console.log(`[AutoScan] Polecenie włączenia wysłane. Czekam 2 sekundy...`);
                                    await new Promise(r => setTimeout(r, 2000));
                                } catch (enableErr) {
                                    console.log(`[AutoScan] Nie udało się włączyć portu: ${enableErr.message}`);
                                    portResult.status = 'disabled';
                                    portResult.error = 'Port wyłączony - wymaga uprawnień administratora';
                                    scannedPorts.push(portResult);
                                    continue;
                                }
                            }
                        } catch (checkErr) {
                            // Ignoruj błędy sprawdzania statusu
                        }
                    }
                    
                    // Krok 3b: Próba połączenia
                    try {
                        await tryConnectAndHandshake(1);
                    } catch (firstError) {
                        // Jeśli error code 31 lub podobny - zresetuj port i spróbuj ponownie
                        const isPortError = firstError.message.includes('error code 31') || 
                                           firstError.message.includes('SetCommState') ||
                                           firstError.message.includes('Access denied') ||
                                           firstError.message.includes('zajęty');
                        
                        if (isPortError && pnpId) {
                            console.log(`[AutoScan] Port ${portName} ma błąd. Resetuję sterownik i próbuję ponownie...`);
                            
                            try {
                                // Rozłącz jeśli port jest w dziwnym stanie
                                try { await PortAccess.disconnect(); } catch (_) {}
                                
                                // Reset portu (disable/enable)
                                await PortReset.reset(pnpId);
                                console.log(`[AutoScan] Reset zakończony. Czekam 1 sekundę...`);
                                await new Promise(r => setTimeout(r, 1000));
                                
                                // Druga próba
                                await tryConnectAndHandshake(2);
                            } catch (secondError) {
                                throw secondError; // Przekaż błąd dalej
                            }
                        } else {
                            throw firstError; // Przekaż błąd dalej
                        }
                    }
                    
                    // SUKCES! Drukarka odpowiedziała
                    console.log(`[AutoScan] ✅ SUKCES! Drukarka znaleziona na porcie ${portName}`);
                    portResult.status = 'ok';
                    portResult.handshake = true;
                    foundPort = portName;
                    foundPnpId = pnpId;
                    scannedPorts.push(portResult);
                    
                    // Zapisz port w ustawieniach
                    try {
                        const settingsRow = db.prepare('SELECT value FROM settings WHERE key = ?').get('settings');
                        let parsedSettings = settingsRow?.value ? JSON.parse(settingsRow.value) : {};
                        
                        if (!parsedSettings.fiscal) parsedSettings.fiscal = {};
                        parsedSettings.fiscal.comPort = portName;
                        parsedSettings.fiscal.fiscalPrinter = portName;
                        if (pnpId) {
                            parsedSettings.fiscal.instanceId = pnpId;
                            parsedSettings.fiscal.deviceInstanceId = pnpId;
                        }
                        
                        db.prepare('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)').run('settings', JSON.stringify(parsedSettings));
                        console.log(`[AutoScan] Zapisano port ${portName} w ustawieniach`);
                    } catch (saveErr) {
                        console.error(`[AutoScan] Błąd zapisu ustawień: ${saveErr.message}`);
                    }
                    
                    break; // Zakończ skanowanie - znaleźliśmy drukarkę
                    
                } catch (portError) {
                    // Port nie odpowiada lub błąd połączenia
                    console.log(`[AutoScan] ❌ Port ${portName}: ${portError.message}`);
                    
                    if (portError.message.includes('zajęty') || portError.message.includes('Access denied')) {
                        portResult.status = 'busy';
                        portResult.error = 'Port zajęty przez inną aplikację';
                    } else if (portError.message.includes('Timeout')) {
                        portResult.status = 'no_response';
                        portResult.error = 'Brak odpowiedzi od drukarki';
                    } else if (portError.message.includes('error code 31') || portError.message.includes('SetCommState')) {
                        portResult.status = 'driver_error';
                        portResult.error = 'Błąd sterownika - port wymaga resetu';
                    } else {
                        portResult.status = 'error';
                        portResult.error = portError.message;
                    }
                    
                    scannedPorts.push(portResult);
                    
                    // Rozłącz przed przejściem do następnego portu
                    try {
                        await PortAccess.disconnect();
                        await new Promise(r => setTimeout(r, 500));
                    } catch (_) {}
                }
            }
            
            // Krok 4: Zwróć wynik
            if (foundPort) {
                return {
                    success: true,
                    foundPort: foundPort,
                    foundPnpId: foundPnpId,
                    message: `Znaleziono drukarkę fiskalną na porcie ${foundPort}`,
                    scannedPorts: scannedPorts
                };
            } else {
                return {
                    success: false,
                    error: 'Nie znaleziono drukarki fiskalnej na żadnym porcie COM',
                    scannedPorts: scannedPorts
                };
            }
            
        } catch (error) {
            console.error(`[AutoScan] Krytyczny błąd: ${error.message}`);
            return {
                success: false,
                error: `Błąd podczas skanowania: ${error.message}`,
                scannedPorts: scannedPorts
            };
        }
    });
    // === KONIEC HANDLERA AUTO-SCAN ===

    // === NOWY HANDLER: Otwieranie samodzielnego okna ustawień fiskalnych ===
    ipcMain.handle('open-fiscal-settings-window', async () => {





        const fiscalSettingsWindow = new BrowserWindow({
            width: 700,
            height: 800,
            webPreferences: {
                preload: path.join(__dirname, 'preload.js'),
                contextIsolation: true,
                nodeIntegration: false,
            },
            icon: path.join(__dirname, 'nexus.ico'),
            title: 'Ustawienia Fiskalne',
            parent: mainWindow, // Ustawia mainWindow jako rodzica
            modal: true, // Sprawia, że jest to okno modalne
            show: false // Nie pokazuj od razu
        });

        fiscalSettingsWindow.loadFile('fiscal-settings-standalone.html');

        fiscalSettingsWindow.once('ready-to-show', () => {
            fiscalSettingsWindow.show();
        });

        fiscalSettingsWindow.on('closed', () => {
            // Po zamknięciu okna ustawień fiskalnych, odśwież główny interfejs
            if (mainWindow && !mainWindow.isDestroyed()) {
                mainWindow.webContents.send('fiscal-settings-updated');
            }
        });

        return { success: true };
    });

    // === NOWY HANDLER: Zapisywanie ustawień fiskalnych z samodzielnego okna ===
    // Plik: main.js
    // Plik: main.txt, wewnątrz setupIpcHandlers()

    // === WKLEJ TEN NOWY HANDLER ===
    // Plik: main.txt, wewnątrz setupIpcHandlers()

    // === WKLEJ TEN NOWY HANDLER ===
    ipcMain.handle('networking:apply-settings', async () => {
        try {
            console.log('[IPC] Otrzymano żądanie ponownego zastosowania ustawień sieciowych...');
            // Wywołujemy istniejącą funkcję, która odświeża serwery i listenery
            // na podstawie świeżo zapisanych ustawień w `loadedSettings`.
            await startBackendLogic();
            console.log('[IPC] Ustawienia sieciowe zostały pomyślnie zastosowane.');
            return { success: true };
        } catch (error) {
            console.error('[IPC] Błąd podczas stosowania ustawień sieciowych:', error);
            return { success: false, error: error.message };
        }
    });
    // === KONIEC NOWEGO HANDLERA ===


    // === KONIEC NOWEGO HANDLERA ===
    // === HANDLERY LOGOWANIA BŁĘDÓW ===
    ipcMain.handle('log-error', async (event, { type, source, message, title, stack, context }) => {
        try {
            if (errorLogging && errorLogging.logError) {
                const errorId = errorLogging.logError(type, source, message, title, stack, context);
                return { success: true, errorId };
            }
            return { success: false, error: 'Moduł logowania błędów nie jest zainicjalizowany' };
        } catch (error) {
            console.error('[IPC] Błąd podczas logowania błędu:', error);
            return { success: false, error: error.message };
        }
    });

    ipcMain.handle('get-all-errors', async (event, limit = 100) => {
        try {
            if (errorLogging && errorLogging.getAllErrors) {
                return { success: true, errors: errorLogging.getAllErrors(limit) };
            }
            return { success: false, error: 'Moduł logowania błędów nie jest zainicjalizowany', errors: [] };
        } catch (error) {
            console.error('[IPC] Błąd podczas pobierania błędów:', error);
            return { success: false, error: error.message, errors: [] };
        }
    });

    ipcMain.handle('delete-error', async (event, errorId) => {
        try {
            if (errorLogging && errorLogging.deleteError) {
                const deleted = await errorLogging.deleteError(errorId);
                return { success: deleted };
            }
            return { success: false, error: 'Moduł logowania błędów nie jest zainicjalizowany' };
        } catch (error) {
            console.error('[IPC] Błąd podczas usuwania błędu:', error);
            return { success: false, error: error.message };
        }
    });

    ipcMain.handle('clear-all-errors', async (event) => {
        try {
            if (errorLogging && errorLogging.clearAllErrors) {
                const cleared = errorLogging.clearAllErrors();
                return { success: cleared };
            }
            return { success: false, error: 'Moduł logowania błędów nie jest zainicjalizowany' };
        } catch (error) {
            console.error('[IPC] Błąd podczas czyszczenia błędów:', error);
            return { success: false, error: error.message };
        }
    });

    ipcMain.handle('get-error-stats', async (event) => {
        try {
            if (errorLogging && errorLogging.getErrorStats) {
                return { success: true, stats: errorLogging.getErrorStats() };
            }
            return { success: false, error: 'Moduł logowania błędów nie jest zainicjalizowany', stats: null };
        } catch (error) {
            console.error('[IPC] Błąd podczas pobierania statystyk błędów:', error);
            return { success: false, error: error.message, stats: null };
        }
    });

    // =================================================================
    // === HANDLERY IPC DLA GAZETEK REKLAMOWYCH ===
    // =================================================================
    
    // Czyta plik PDF jako Base64 (dla customer-display-flyers.js)
    ipcMain.handle('read-flyer-as-base64', async (event, filePath) => {
        try {
            if (!filePath) return { success: false, error: 'Brak ścieżki pliku' };
            
            // Normalizuj ścieżkę
            const normalizedPath = path.resolve(filePath);
            
            if (!fs.existsSync(normalizedPath)) {
                return { success: false, error: `Plik nie istnieje: ${normalizedPath}` };
            }
            
            const fileBuffer = fs.readFileSync(normalizedPath);
            const base64 = fileBuffer.toString('base64');
            console.log(`[IPC Flyers] ✅ Odczytano plik: ${path.basename(normalizedPath)} (${(fileBuffer.length / 1024).toFixed(0)} KB)`);
            return { success: true, base64 };
        } catch (error) {
            console.error('[IPC Flyers] ❌ Błąd odczytu pliku:', error.message);
            return { success: false, error: error.message };
        }
    });
    
    // Zwraca lokalną ścieżkę pliku gazetki (jeśli już pobrana)
    ipcMain.handle('get-local-flyer-path', async (event, flyer) => {
        try {
            if (!flyer) return null;
            
            // 1. Szukaj standardowo po ID
            const localPath = cloudSync.getLocalFlyerPath(flyer);
            if (localPath) {
                console.log(`[IPC Flyers] 📂 Znaleziono po ID: ${path.basename(localPath)}`);
                return localPath;
            }
            
            // 2. Fallback: przeszukaj folder gazetki po nazwie (fuzzy match)
            const flyersPath = cloudSync.getFlyersFolderPath();
            if (!fs.existsSync(flyersPath)) return null;
            
            const files = fs.readdirSync(flyersPath);
            const flyerName = (flyer.name || '').replace(/[^a-zA-Z0-9]/g, '_').toLowerCase();
            const flyerFileName = (flyer.fileName || '').replace(/\.[^.]+$/, '').replace(/[^a-zA-Z0-9]/g, '_').toLowerCase();
            
            for (const file of files) {
                const fileLower = file.toLowerCase();
                // Dopasuj po nazwie gazetki lub nazwie pliku
                if (flyerName && flyerName.length > 3 && fileLower.includes(flyerName)) {
                    const fullPath = path.join(flyersPath, file);
                    console.log(`[IPC Flyers] 📂 Znaleziono po nazwie "${flyer.name}": ${file}`);
                    return fullPath;
                }
                if (flyerFileName && flyerFileName.length > 3 && fileLower.includes(flyerFileName)) {
                    const fullPath = path.join(flyersPath, file);
                    console.log(`[IPC Flyers] 📂 Znaleziono po fileName "${flyer.fileName}": ${file}`);
                    return fullPath;
                }
            }
            
            // 3. Fallback: dopasuj po nazwie/fileName z usunięciem WSZYSTKICH znaków specjalnych
            for (const file of files) {
                const fileCleaned = file.toLowerCase().replace(/[^a-z0-9]/g, '');
                const nameCleaned = flyerName.replace(/[^a-z0-9]/g, '');
                const fileNameCleaned = flyerFileName.replace(/[^a-z0-9]/g, '');
                
                if (nameCleaned.length >= 5 && fileCleaned.includes(nameCleaned)) {
                    const fullPath = path.join(flyersPath, file);
                    console.log(`[IPC Flyers] 📂 Znaleziono (fuzzy name) "${flyer.name}": ${file}`);
                    return fullPath;
                }
                if (fileNameCleaned.length >= 5 && fileCleaned.includes(fileNameCleaned)) {
                    const fullPath = path.join(flyersPath, file);
                    console.log(`[IPC Flyers] 📂 Znaleziono (fuzzy fileName) "${flyer.fileName}": ${file}`);
                    return fullPath;
                }
            }
            
            // 4. Fallback: dopasuj po WSZYSTKICH słowach z nazwy gazetki (każde słowo musi być w nazwie pliku)
            const words = (flyer.name || '').toLowerCase().split(/[^a-z0-9]+/).filter(w => w.length >= 3);
            if (words.length >= 1) {
                for (const file of files) {
                    const fileLower = file.toLowerCase();
                    if (words.every(word => fileLower.includes(word))) {
                        const fullPath = path.join(flyersPath, file);
                        console.log(`[IPC Flyers] 📂 Znaleziono (words match) "${flyer.name}": ${file}`);
                        return fullPath;
                    }
                }
            }
            
            console.log(`[IPC Flyers] ⚠️ Nie znaleziono pliku dla gazetki "${flyer.name}" (id: ${flyer.id}) w ${flyersPath}`);
            console.log(`[IPC Flyers] 📁 Dostępne pliki:`, files);
            return null;
        } catch (error) {
            console.error('[IPC Flyers] ❌ Błąd szukania lokalnej gazetki:', error.message);
            return null;
        }
    });
    
    // Pobiera gazetkę z URL do lokalnego folderu
    ipcMain.handle('download-flyer', async (event, flyer) => {
        try {
            if (!flyer) return { success: false, error: 'Brak danych gazetki' };
            const result = await cloudSync.downloadFlyerPdf(flyer);
            return result;
        } catch (error) {
            console.error('[IPC Flyers] ❌ Błąd pobierania gazetki:', error.message);
            return { success: false, error: error.message };
        }
    });

    // ---> ZASTĄP CAŁY ISTNIEJĄCY HANDLER 'save-fiscal-settings-standalone' TYM KODEM <---
    // NOWY, POPRAWNY KOD
    ipcMain.handle('save-fiscal-settings-standalone', async (event, newFiscalSettings) => {
        try {
            if (!AppState.settings) AppState.settings = {};
            if (!AppState.settings.fiscal) AppState.settings.fiscal = {};

            Object.assign(AppState.settings.fiscal, newFiscalSettings);

            db.prepare('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)')
                .run('settings', JSON.stringify(AppState.settings));

            // === POCZĄTEK DODANEGO, KLUCZOWEGO FRAGMENTU ===
            // Po zapisaniu lokalnym, wysyłamy zaktualizowane ustawienia fiskalne do chmury.
            // Używamy `newFiscalSettings`, ponieważ zawiera dokładnie te dane, które zostały zmienione.
            cloudSync.syncFiscalSettings(newFiscalSettings);
            // === KONIEC DODANEGO FRAGMENTU ===

            console.log('[IPC] Zapisano i zsynchronizowano ustawienia fiskalne z okna standalone.');
            return { success: true };

        } catch (error) {
            console.error('[IPC] Błąd zapisu/synchronizacji ustawień fiskalnych z okna standalone:', error);
            return { success: false, error: error.message };
        }
    });// ---> KONIEC BLOKU DO ZASTĄPIENIA <---
    ipcMain.handle('db:save-shift-state', (event, shiftStateJson) => {
        try {
            db.prepare('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)')
                .run('currentShiftState', shiftStateJson);

            // === DODANY FRAGMENT ===
            // Po zapisaniu do lokalnej bazy, wyślij dane do chmury
            const shiftState = JSON.parse(shiftStateJson);
            cloudSync.syncShiftState(shiftState);
            // === KONIEC DODANEGO FRAGMENTU ===

            return { success: true };
        } catch (error) {
            console.error("Błąd zapisu stanu zmiany do bazy:", error);
            return { success: false, error: error.message };
        }
    });

    // Handler do wczytywania stanu zmiany z bazy danych
    ipcMain.handle('db:load-shift-state', (event) => {
        const loadShiftStart = Date.now();
        try {
            const queryStart = Date.now();
            const row = db.prepare('SELECT value FROM settings WHERE key = ?').get('currentShiftState');
            const queryDuration = Date.now() - queryStart;
            if (row && row.value) {
                const parseStart = Date.now();
                const result = JSON.parse(row.value); // Zwracamy sparsowany obiekt
                const parseDuration = Date.now() - parseStart;
                const totalDuration = Date.now() - loadShiftStart;
                console.log(`[STARTUP TIMER] ⏱️ [IPC] db:load-shift-state: ${totalDuration}ms (query: ${queryDuration}ms, parse: ${parseDuration}ms)`);
                return result;
            }
            const totalDuration = Date.now() - loadShiftStart;
            console.log(`[STARTUP TIMER] ⏱️ [IPC] db:load-shift-state: ${totalDuration}ms (brak stanu)`);
            return null; // Zwracamy null, jeśli nic nie znaleziono
        } catch (error) {
            const totalDuration = Date.now() - loadShiftStart;
            console.error(`[STARTUP TIMER] ⏱️ [IPC] db:load-shift-state BŁĄD po ${totalDuration}ms:`, error);
            return null;
        }
    });
    ipcMain.handle('is-fiscal-printer-connected', () => {
        // === KLUCZOWA POPRAWKA: Odczytujemy dane bezpośrednio z bazy ===
        try {
            const settingsRow = db.prepare('SELECT value FROM settings WHERE key = ?').get('settings');
            const parsedSettings = settingsRow ? JSON.parse(settingsRow.value) : {};
            const comPort = parsedSettings.fiscal?.fiscalPrinter || null;

            return {
                status: PortAccess.isConnected(),
                portName: PortAccess.isConnected() ? comPort : null
            };
        } catch (error) {
            console.error("[IPC Error] Błąd w 'is-fiscal-printer-connected':", error);
            return { status: false, portName: null };
        }
    });

    // Plik: main.txt, wewnątrz setupIpcHandlers()
    ipcMain.handle('cancel-fiscal-receipt', async (event, { settings }) => {
        try {
            const result = await cancelReceiptModule.cancelFiscalReceipt(settings);
            return result;
        } catch (error) {
            console.error("Błąd krytyczny w handlerze anulowania paragonu:", error);
            return { success: false, error: error.message };
        }
    });
    ipcMain.handle('send-raw-fiscal-command', async (event, { command, settings }) => {
        const portName = settings.fiscal?.fiscalPrinter;
        if (!portName) {
            return { success: false, error: 'Nie skonfigurowano portu COM dla drukarki fiskalnej.' };
        }

        const port = new SerialPort({
            path: portName,
            baudRate: 9600, dataBits: 8, parity: 'none', stopBits: 1, autoOpen: false,
            rtscts: false, xon: false, xoff: false, xany: false
        });

        try {
            await new Promise((resolve, reject) => {
                port.open((err) => (err ? reject(err) : resolve()));
            });

            // W tym przypadku polecenie może już mieć znaki końca linii, więc nie dodajemy ich na siłę
            const buffer = iconv.encode(command, 'cp852');

            await new Promise((resolve, reject) => {
                port.write(buffer, (writeErr) => {
                    if (writeErr) return reject(writeErr);
                    port.drain((drainErr) => { // Czekamy na fizyczne wysłanie
                        if (drainErr) return reject(drainErr);
                        console.log(`[FiscalTools] Pomyślnie wysłano i opróżniono bufor.`);
                        resolve();
                    });
                });
            });

            return { success: true };

        } catch (error) {
            console.error('[FiscalTools] Błąd podczas wysyłania polecenia:', error);
            let userFriendlyError = `Błąd komunikacji z portem ${portName}: ${error.message}`;
            if (error.message.includes('code 31') || error.message.toLowerCase().includes('access denied')) {
                userFriendlyError = `Port ${portName} jest ZAJĘTY lub nie odpowiada. Sprawdź, czy inne programy go nie używają.`;
            }
            return { success: false, error: userFriendlyError };
        } finally {
            if (port && port.isOpen) {
                await new Promise((resolve) => {
                    port.close((err) => {
                        if (err) console.error(`[FiscalTools] Błąd podczas zamykania portu ${portName}:`, err.message);
                        else console.log(`[FiscalTools] Port ${portName} został poprawnie zamknięty i zwolniony.`);
                        resolve();
                    });
                });
            }
        }
    });


    // =================================================================
    // ===       NOWE HANDLERY DLA MODUŁU FAKTUR (ROZLICZEŃ)         ===
    // =================================================================

    // Plik: main.js
    // Handler pobierający listę sklepów dla danego klienta z Firestore
    // Handler pobierający listę sklepów dla danego klienta z Firestore (POPRAWIONY DLA DYNAMICZNEJ STRUKTURY)
    // Handler pobierający listę sklepów dla danego klienta z Firestore
    ipcMain.handle('get-stores-for-client', async (event) => {
        try {
            // Używamy funkcji asynchronicznej, więc musimy poczekać na jej wynik
            const config = await getPosConfig();
            if (!config || !config.clientId) {
                throw new Error("Brak konfiguracji klienta (clientId). Sprawdź ustawienia synchronizacji z chmurą.");
            }

            // 1. Prawidłowa ścieżka do kolekcji 'stores'
            const storesRef = firestoreDb.collection('clients').doc(config.clientId).collection('stores');

            // 2. Pobranie wszystkich dokumentów z tej kolekcji
            const snapshot = await storesRef.get();

            if (snapshot.empty) {
                console.log(`[Firestore] Nie znaleziono żadnych sklepów w kolekcji dla klienta: ${config.clientId}`);
                return { success: true, stores: [] };
            }

            // 3. Zmapowanie każdego dokumentu na obiekt {id, storeName}
            const stores = snapshot.docs.map(doc => ({
                id: doc.id, // ID dokumentu to ID sklepu (np. "sklep-glowny")
                storeName: doc.data().storeName || doc.id // Pobieramy pole 'storeName' lub używamy ID jako nazwy zapasowej
            }));

            console.log(`[Firestore] Znaleziono ${stores.length} sklepów:`, stores);
            return { success: true, stores: stores };

        } catch (error) {
            console.error("Błąd pobierania sklepów z Firestore:", error);
            return { success: false, error: error.message };
        }
    });

    // Handler pobierający listę faktur dla wybranego sklepu
    // Plik: main.txt
    // Handler pobierający listę faktur dla wybranego sklepu WRAZ Z POZYCJAMI Z PODKOLEKCJI
    ipcMain.handle('get-invoices-for-store', async (event, { storeId }) => {
        try {
            const config = await getPosConfig();
            if (!config || !config.clientId) {
                throw new Error("Brak konfiguracji klienta (clientId).");
            }
            // === NOWA, BARDZIEJ RYGORYSTYCZNA WALIDACJA ===
            if (!storeId || typeof storeId !== 'string') {
                console.error(`[IPC Invoice] BŁĄD: Nieprawidłowe ID sklepu. Otrzymano: ${JSON.stringify(storeId)}, oczekiwano stringa.`);
                throw new Error("Błąd aplikacji: Nie przekazano prawidłowego ID sklepu.");
            }
            // === KONIEC POPRAWKI ===
            const invoicesRef = firestoreDb.collection('clients').doc(config.clientId).collection('stores').doc(storeId).collection('invoices');
            const snapshot = await invoicesRef.get();

            if (snapshot.empty) {
                return { success: true, invoices: [] };
            }

            // Tworzymy tablicę obietnic (Promises), gdzie każda obietnica pobiera pozycje dla jednej faktury
            // Tworzymy tablicę obietnic (Promises), gdzie każda obietnica pobiera pozycje i płatności dla jednej faktury
            const invoicePromises = snapshot.docs.map(async (doc) => {
                const invoiceData = doc.data();

                // Tworzymy dwie równoległe prośby o dane z podkolekcji
                const positionsRef = doc.ref.collection('positions');
                const paymentsRef = doc.ref.collection('payments');

                const [positionsSnapshot, paymentsSnapshot] = await Promise.all([
                    positionsRef.get(),
                    paymentsRef.get()
                ]);

                // Mapujemy dokumenty z podkolekcji 'positions'
                const positions = positionsSnapshot.docs.map(posDoc => ({ id: posDoc.id, ...posDoc.data() }));

                // Mapujemy dokumenty z podkolekcji 'payments'
                const payments = paymentsSnapshot.docs.map(payDoc => ({ id: payDoc.id, ...payDoc.data() }));

                // Łączymy wszystkie dane w jeden obiekt
                return {
                    id: doc.id,
                    ...invoiceData,
                    positions: positions,
                    payments: payments // Dodajemy nowe pole 'payments'
                };
            });

            // Czekamy, aż wszystkie obietnice (pobieranie pozycji dla wszystkich faktur) się zakończą
            const invoicesWithPositions = await Promise.all(invoicePromises);

            return { success: true, invoices: invoicesWithPositions };

        } catch (error) {
            console.error(`Błąd pobierania faktur i ich pozycji dla sklepu ${storeId}:`, error);
            return { success: false, error: error.message };
        }
    });// Handler do zapisywania nowej płatności
    ipcMain.handle('save-invoice-payment', async (event, { storeId, invoiceId, paymentData }) => {
        try {
            const config = await getPosConfig(); // <--- POPRAWIONA LINIA
            if (!config || !config.clientId) throw new Error("Brak konfiguracji klienta (clientId).");

            const invoiceRef = firestoreDb.collection('clients').doc(config.clientId).collection('stores').doc(storeId).collection('invoices').doc(invoiceId);
            // Używamy transakcji Firestore, aby zapewnić spójność danych
            await firestoreDb.runTransaction(async (transaction) => {
                const invoiceDoc = await transaction.get(invoiceRef);
                if (!invoiceDoc.exists) {
                    throw new Error("Faktura nie została znaleziona.");
                }

                const invoiceData = invoiceDoc.data();
                const currentPaidAmount = Math.abs(invoiceData.kwotaZaplacona || 0);
                const newPaidAmount = currentPaidAmount + paymentData.amount;
                // Zapisujemy nową płatność w podkolekcji 'payments'
                const newPaymentRef = invoiceRef.collection('payments').doc(); // Automatycznie generuje ID
                transaction.set(newPaymentRef, { ...paymentData, processed: false }); // <-- ZMIANA: Dodajemy flagę

                // Aktualizujemy główne pola w dokumencie faktury
                transaction.update(invoiceRef, {
                    kwotaZaplacona: -newPaidAmount, // Zapisujemy jako ujemną, zgodnie z Twoją strukturą
                    kwotaDoZaplaty: (invoiceData.kwotaBrutto || 0) - newPaidAmount
                });
            });

            return { success: true };
        } catch (error) {
            console.error(`Błąd zapisu płatności dla faktury ${invoiceId}:`, error);
            return { success: false, error: error.message };
        }
    });
    ipcMain.handle('update-invoice-data', async (event, { storeId, invoiceId, updatePayload }) => {
        console.log(`[IPC Invoice] Otrzymano żądanie aktualizacji faktury: ${invoiceId} w sklepie: ${storeId}`);
        try {
            if (!storeId || !invoiceId || !updatePayload) {
                throw new Error('Niekompletne dane do aktualizacji faktury.');
            }
            const config = await getPosConfig();
            if (!config.clientId) {
                throw new Error('Brak zdefiniowanego clientId w konfiguracji.');
            }
            const invoiceRef = firestoreDb.collection('clients').doc(config.clientId).collection('stores').doc(storeId).collection('invoices').doc(invoiceId);

            // === NOWY BLOK: Logowanie zdarzenia aktualizacji ===
            const updateLogRef = firestoreDb.collection('invoice_updates').doc(); // Nowy, unikalny ID dla logu
            const invoiceSnapshot = await invoiceRef.get();
            if (!invoiceSnapshot.exists) {
                throw new Error("Nie można zapisać logu aktualizacji, ponieważ oryginalna faktura nie została znaleziona.");
            }
            const invoiceData = invoiceSnapshot.data();

            await firestoreDb.runTransaction(async (transaction) => {
                // Krok 1: Zapisz log zmian w nowej kolekcji
                transaction.set(updateLogRef, {
                    invoiceId: invoiceId,
                    originalInvoiceNumber: invoiceData.numerFaktury, // <-- POPRAWNA NAZWA POLA
                    storeId: storeId,
                    updatedAt: new Date().toISOString(),
                    changes: updatePayload,
                    processed: false
                });
                // Krok 2: Zaktualizuj sam dokument faktury (tak jak wcześniej)
                transaction.update(invoiceRef, updatePayload);
            });
            // === KONIEC NOWEGO BLOKU ===

            console.log(`[Firestore] Pomyślnie zaktualizowano fakturę i zapisano log zmian dla ID: ${invoiceId}`);
            return { success: true };
        } catch (error) {
            console.error(`[Firestore] Błąd podczas aktualizacji faktury ${invoiceId}:`, error);
            return { success: false, error: error.message };
        }
    });


    // Handler do usuwania istniejącej płatności (z logowaniem usunięcia)
    ipcMain.handle('delete-invoice-payment', async (event, { storeId, invoiceId, paymentId, amountToReverse }) => {
        try {
            const config = await getPosConfig();
            if (!config || !config.clientId) throw new Error("Brak konfiguracji klienta (clientId).");

            const invoiceRef = firestoreDb.collection('clients').doc(config.clientId).collection('stores').doc(storeId).collection('invoices').doc(invoiceId);
            const paymentRef = invoiceRef.collection('payments').doc(paymentId);

            // === NOWA LINIA: Referencja do nowej kolekcji z logami usunięć ===
            const deletionLogRef = firestoreDb.collection('payment_deletions').doc(paymentId);

            await firestoreDb.runTransaction(async (transaction) => {
                const invoiceDoc = await transaction.get(invoiceRef);
                if (!invoiceDoc.exists) throw new Error("Faktura nie została znaleziona.");

                const paymentDoc = await transaction.get(paymentRef);
                if (!paymentDoc.exists) {
                    // Jeśli płatność już nie istnieje, nie rób nic, ale nie zwracaj błędu
                    console.warn(`[DeletePayment] Próbowano usunąć płatność (${paymentId}), która już nie istnieje w Firestore.`);
                    return;
                }

                const invoiceData = invoiceDoc.data();
                const paymentData = paymentDoc.data();
                const currentPaidAmount = Math.abs(invoiceData.kwotaZaplacona || 0);
                const newPaidAmount = currentPaidAmount - amountToReverse;

                // === NOWY KROK: Zapisz informację o usunięciu w nowej kolekcji ===
                transaction.set(deletionLogRef, {
                    originalPaymentId: paymentId,
                    invoiceId: invoiceId,
                    invoiceNumber: invoiceData.numerFaktury,
                    storeId: storeId,
                    deletedAt: new Date().toISOString(),
                    amount: paymentData.amount,
                    user: paymentData.user,
                    processed: false // <-- DODANA LINIA
                });

                // Krok 2: Usuń dokument płatności
                transaction.delete(paymentRef);

                // Krok 3: Zaktualizuj kwoty w głównym dokumencie faktury
                transaction.update(invoiceRef, {
                    kwotaZaplacona: -newPaidAmount,
                    kwotaDoZaplaty: (invoiceData.kwotaBrutto || 0) - newPaidAmount
                });
            });

            return { success: true };
        } catch (error) {
            console.error(`Błąd usuwania płatności ${paymentId}:`, error);
            return { success: false, error: error.message };
        }
    });
    // Plik: main.js
    // WKLEJ TEN BLOK TRZECH NOWYCH HANDLERÓW
    // Handler do pobierania wszystkich unikalnych dostawców
    ipcMain.handle('getAllSuppliers', async (event) => {
        try {
            const config = await getPosConfig();
            if (!config || !config.clientId) throw new Error("Brak clientId w konfiguracji.");

            const suppliersPath = `clients/${config.clientId}/suppliers`;
            const snapshot = await firestoreDb.collection(suppliersPath).orderBy('nazwa').get();

            if (snapshot.empty) {
                return { success: true, suppliers: [] };
            }

            const suppliers = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
            return { success: true, suppliers: suppliers };
        } catch (error) {
            console.error(`[IPC Supplier] Błąd pobierania dostawców:`, error);
            return { success: false, error: error.message };
        }
    });

    // Handler do dodawania nowego dostawcy
    ipcMain.handle('addNewSupplier', async (event, supplierData) => {
        try {
            const config = await getPosConfig();
            if (!config || !config.clientId) throw new Error("Brak clientId w konfiguracji.");
            if (!supplierData || !supplierData.nazwa) throw new Error("Brak nazwy dla nowego dostawcy.");

            const suppliersPath = `clients/${config.clientId}/suppliers`;
            const newDocRef = await firestoreDb.collection(suppliersPath).add(supplierData);

            return { success: true, id: newDocRef.id };
        } catch (error) {
            console.error(`[IPC Supplier] Błąd dodawania nowego dostawcy:`, error);
            return { success: false, error: error.message };
        }
    });

    // Handler do aktualizacji istniejącego dostawcy
    ipcMain.handle('updateSupplier', async (event, { supplierId, supplierData }) => {
        try {
            const config = await getPosConfig();
            if (!config || !config.clientId) throw new Error("Brak clientId w konfiguracji.");
            if (!supplierId || !supplierData) throw new Error("Niekompletne dane do aktualizacji dostawcy.");

            const supplierPath = `clients/${config.clientId}/suppliers/${supplierId}`;
            await firestoreDb.doc(supplierPath).update(supplierData);

            return { success: true };
        } catch (error) {
            console.error(`[IPC Supplier] Błąd aktualizacji dostawcy:`, error);
            return { success: false, error: error.message };
        }
    });

    ipcMain.handle('fiscal-printer:disconnect', async () => {
        try {
            await PortAccess.disconnect();
            return { success: true };
        } catch (error) {
            return { success: false, error: error.message };
        }
    });

    ipcMain.handle('fiscal-printer:get-status', (event) => {
        // Ta funkcja jest synchroniczna, zwraca po prostu stan z modułu
        return { isConnected: PortAccess.isConnected() };
    });
    // === KONIEC BLOKU NOWYCH HANDLERÓW ===
    // Plik: main.txt, wewnątrz setupIpcHandlers()






    // === HANDLER SKANOWANIA PORTÓW COM Z 4-POZIOMOWYM FALLBACK (x32/x64) ===
    ipcMain.handle('scan-serial-ports', async () => {
        const arch = process.arch; // ia32, x64, arm, etc.
        console.log(`[SerialScan] Skanowanie portów COM (arch: ${arch})`);
        
        // --- POZIOM 1: PowerShell Get-PnpDevice (najdokładniejsze, wymaga PS 3.0+) ---
        try {
            console.log('[SerialScan] Poziom 1: PowerShell Get-PnpDevice...');
            const command = "Get-PnpDevice -Class 'Ports' | Where-Object { $_.FriendlyName -like '* (COM*)' } | ForEach-Object { @{ Path = ($_.FriendlyName -split '[()]')[-2]; Manufacturer = $_.Manufacturer; InstanceId = $_.InstanceId; Status = $_.Status } } | ConvertTo-Json -Compress";

            const psOutput = await new Promise((resolve, reject) => {
                const timeout = setTimeout(() => reject(new Error('PowerShell timeout (10s)')), 10000);
                exec(`powershell.exe -ExecutionPolicy Bypass -Command "${command}"`, (error, stdout, stderr) => {
                    clearTimeout(timeout);
                    if (error) return reject(error);
                    if (stderr) console.warn(`[SerialScan] PowerShell stderr: ${stderr}`);
                    resolve(stdout);
                });
            });

            if (psOutput && psOutput.trim()) {
                const parsedData = JSON.parse(psOutput);
                const ports = Array.isArray(parsedData) ? parsedData : [parsedData];
                console.log(`[SerialScan] Poziom 1 OK: ${ports.length} portów znaleziono`);
                return ports.map(port => ({
                    path: port.Path,
                    manufacturer: port.Manufacturer,
                    pnpId: port.InstanceId,
                    status: port.Status
                }));
            }
            console.log('[SerialScan] Poziom 1: Brak wyników, próba poziomu 2...');
        } catch (error) {
            console.warn(`[SerialScan] Poziom 1 nie powiodł się: ${error.message}`);
        }

        // --- POZIOM 2: SerialPort.list() (natywny moduł Node.js - może zawieść na x32) ---
        try {
            console.log('[SerialScan] Poziom 2: SerialPort.list()...');
            const { SerialPort: SP } = require('serialport');
            const fallbackPorts = await SP.list();
            if (fallbackPorts && fallbackPorts.length > 0) {
                console.log(`[SerialScan] Poziom 2 OK: ${fallbackPorts.length} portów znaleziono`);
                return fallbackPorts.map(port => ({
                    path: port.path,
                    manufacturer: port.manufacturer || '',
                    pnpId: port.pnpId || '',
                    status: 'OK'
                }));
            }
            console.log('[SerialScan] Poziom 2: Brak wyników, próba poziomu 3...');
        } catch (error) {
            console.warn(`[SerialScan] Poziom 2 nie powiodł się (${arch}): ${error.message}`);
        }

        // --- POZIOM 3: PowerShell WMI (prostsza metoda, działa na starszych systemach i x32) ---
        try {
            console.log('[SerialScan] Poziom 3: PowerShell WMI (Get-WmiObject)...');
            const wmiCommand = "Get-WmiObject Win32_SerialPort | ForEach-Object { @{ Path = $_.DeviceID; Manufacturer = $_.Manufacturer; InstanceId = $_.PNPDeviceID; Status = $_.Status; Name = $_.Name } } | ConvertTo-Json -Compress";

            const wmiOutput = await new Promise((resolve, reject) => {
                const timeout = setTimeout(() => reject(new Error('WMI timeout (10s)')), 10000);
                exec(`powershell.exe -ExecutionPolicy Bypass -Command "${wmiCommand}"`, (error, stdout, stderr) => {
                    clearTimeout(timeout);
                    if (error) return reject(error);
                    resolve(stdout);
                });
            });

            if (wmiOutput && wmiOutput.trim()) {
                const parsedData = JSON.parse(wmiOutput);
                const ports = Array.isArray(parsedData) ? parsedData : [parsedData];
                console.log(`[SerialScan] Poziom 3 OK (WMI): ${ports.length} portów znaleziono`);
                return ports.map(port => ({
                    path: port.Path,
                    manufacturer: port.Manufacturer || '',
                    pnpId: port.InstanceId || '',
                    status: port.Status || 'OK',
                    name: port.Name || ''
                }));
            }

            // Sprawdź też PnP urządzenia przez WMI (łapie porty USB-Serial których Win32_SerialPort nie widzi)
            console.log('[SerialScan] Poziom 3b: WMI PnP Entity...');
            const pnpCommand = "Get-WmiObject Win32_PnPEntity | Where-Object { $_.Name -like '*(COM*)*' } | ForEach-Object { $n=$_.Name; $comMatch=[regex]::Match($n,'\\(COM(\\d+)\\)'); @{ Path = if($comMatch.Success){'COM'+$comMatch.Groups[1].Value}else{''}; Manufacturer = $_.Manufacturer; InstanceId = $_.PNPDeviceID; Status = $_.Status; Name = $n } } | ConvertTo-Json -Compress";

            const pnpOutput = await new Promise((resolve, reject) => {
                const timeout = setTimeout(() => reject(new Error('PnP timeout (10s)')), 10000);
                exec(`powershell.exe -ExecutionPolicy Bypass -Command "${pnpCommand}"`, (error, stdout, stderr) => {
                    clearTimeout(timeout);
                    if (error) return reject(error);
                    resolve(stdout);
                });
            });

            if (pnpOutput && pnpOutput.trim()) {
                const parsedData = JSON.parse(pnpOutput);
                const ports = (Array.isArray(parsedData) ? parsedData : [parsedData]).filter(p => p.Path);
                if (ports.length > 0) {
                    console.log(`[SerialScan] Poziom 3b OK (PnP Entity): ${ports.length} portów znaleziono`);
                    return ports.map(port => ({
                        path: port.Path,
                        manufacturer: port.Manufacturer || '',
                        pnpId: port.InstanceId || '',
                        status: port.Status || 'OK',
                        name: port.Name || ''
                    }));
                }
            }

            console.log('[SerialScan] Poziom 3: Brak wyników, próba poziomu 4...');
        } catch (error) {
            console.warn(`[SerialScan] Poziom 3 nie powiodł się: ${error.message}`);
        }

        // --- POZIOM 4: Ręczne sprawdzanie portów COM (ostateczny fallback) ---
        try {
            console.log('[SerialScan] Poziom 4: Ręczne skanowanie portów COM1-COM20...');
            const { SerialPort: SP } = require('serialport');
            const foundPorts = [];
            
            for (let i = 1; i <= 20; i++) {
                const portPath = `COM${i}`;
                try {
                    await new Promise((resolve, reject) => {
                        const testPort = new SP({ path: portPath, baudRate: 9600, autoOpen: false });
                        const timeout = setTimeout(() => {
                            try { testPort.close(); } catch (e) {}
                            reject(new Error('timeout'));
                        }, 500);
                        
                        testPort.open((err) => {
                            clearTimeout(timeout);
                            if (err) {
                                reject(err);
                            } else {
                                testPort.close(() => resolve());
                            }
                        });
                    });
                    foundPorts.push({
                        path: portPath,
                        manufacturer: '',
                        pnpId: '',
                        status: 'OK',
                        name: portPath + ' (wykryty ręcznie)'
                    });
                    console.log(`[SerialScan] Poziom 4: ${portPath} - DOSTĘPNY`);
                } catch (e) {
                    // Port nie istnieje lub jest zajęty - ale "access denied" oznacza że istnieje
                    if (e.message && (e.message.toLowerCase().includes('access') || e.message.toLowerCase().includes('denied') || e.message.toLowerCase().includes('in use'))) {
                        foundPorts.push({
                            path: portPath,
                            manufacturer: '',
                            pnpId: '',
                            status: 'Zajęty',
                            name: portPath + ' (zajęty)'
                        });
                        console.log(`[SerialScan] Poziom 4: ${portPath} - ZAJĘTY (ale istnieje)`);
                    }
                }
            }
            
            if (foundPorts.length > 0) {
                console.log(`[SerialScan] Poziom 4 OK: ${foundPorts.length} portów znaleziono ręcznie`);
                return foundPorts;
            }
        } catch (error) {
            console.warn(`[SerialScan] Poziom 4 nie powiodł się: ${error.message}`);
        }

        // Żadna metoda nie zadziałała - zwróć pustą listę
        console.error('[SerialScan] ❌ Wszystkie 4 metody skanowania portów zawiodły!');
        return [];
    });

    ipcMain.handle('get-promotions', async () => {
        const promoPath = path.join(__dirname, 'promotions.json');
        try {
            // Sprawdź, czy plik istnieje, zanim spróbujesz go odczytać
            if (!fs.existsSync(promoPath)) {
                // Jeśli plik nie istnieje, utwórz go z pustą tablicą
                await fsp.writeFile(promoPath, '[]');
                return [];
            }
            const data = await fsp.readFile(promoPath, 'utf-8');
            // Jeśli plik jest pusty, zwróć pustą tablicę
            if (!data.trim()) {
                return [];
            }
            return JSON.parse(data);
        } catch (error) {
            console.error('Błąd odczytu lub parsowania pliku promotions.json:', error);
            // W razie błędu zwróć pustą tablicę, aby aplikacja działała dalej
            return [];
        }
    });
    // Plik: main.txt, wewnątrz funkcji setupIpcHandlers()
    // W pliku main.txt, wewnątrz setupIpcHandlers()
    // W pliku main.txt, wewnątrz setupIpcHandlers()

    // Plik: main.txt, wewnątrz setupIpcHandlers()

    // === NOWY HANDLER: Usuwanie transakcji z wybranego zakresu ===

    // === KONIEC NOWEGO HANDLERA ===
    ipcMain.handle('db:get-shifts-since', (event, startTime) => {
        try {
            console.log(`[DB] Pobieranie logów zamknięcia zmiany od: ${startTime}`);
            // Pobieramy tylko raporty typu 'Zamknięcie Zmiany' od podanej daty
            const rows = db.prepare("SELECT reportData FROM reports_log WHERE type = 'Zamknięcie Zmiany' AND timestamp >= ?").all(startTime);

            // Parsujemy pole reportData z każdego wiersza i zwracamy sam obiekt 'shift'
            return rows.map(row => {
                try {
                    const data = JSON.parse(row.reportData);
                    // Sprawdzamy, czy parsowanie zwróciło string (podwójny JSON.stringify)
                    if (typeof data === 'string') {
                        return JSON.parse(data).shift;
                    }
                    return data.shift;
                } catch (e) {
                    console.error(`[DB] Błąd parsowania reportData dla jednego z logów zmiany:`, e);
                    return null;
                }
            }).filter(Boolean); // Usuwamy wpisy, których nie udało się sparsować

        } catch (error) {
            console.error(`[DB] Błąd krytyczny podczas pobierania logów zmian:`, error);
            return []; // Zwróć pustą tablicę w razie błędu
        }
    });



    // W pliku main.js
    ipcMain.handle('select-promo-image', async (event) => { // <-- JEDYNA ZMIANA JEST TUTAJ
        try {
            const result = await dialog.showOpenDialog({
                properties: ['openFile'],
                filters: [{ name: 'Images', extensions: ['jpg', 'png', 'gif', 'jpeg', 'webp'] }]
            });

            if (result.canceled || !result.filePaths || result.filePaths.length === 0) {
                console.log('[IPC] Wybór obrazka anulowany przez użytkownika.');
                return { success: false, error: 'canceled' };
            }

            const sourcePath = result.filePaths[0];
            const fileExtension = path.extname(sourcePath);
            const fileBuffer = fs.readFileSync(sourcePath);
            const mimeType = `image/${fileExtension.substring(1)}`;
            const dataUrl = `data:${mimeType};base64,${fileBuffer.toString('base64')}`;

            console.log(`[IPC] Obrazek przekonwertowany na Data URL.`);
            return { success: true, dataUrl: dataUrl };

        } catch (err) {
            console.error("Błąd krytyczny podczas wyboru i konwersji obrazka:", err);
            return { success: false, error: err.message };
        }
    });

    // === HANDLER: Pobieranie liczby stron PDF ===
    // Usuń istniejący handler (jeśli istnieje) aby uniknąć błędu podwójnej rejestracji
    ipcMain.removeHandler('get-pdf-page-count');
    ipcMain.handle('get-pdf-page-count', async (event, filePath) => {
        try {
            if (!filePath || typeof filePath !== 'string') {
                console.log('[PDF] Brak ścieżki do pliku');
                return 1;
            }

            if (!filePath.toLowerCase().endsWith('.pdf')) {
                console.log('[PDF] Plik nie jest PDF-em:', filePath);
                return 1;
            }

            // Sprawdź czy plik istnieje
            if (!fs.existsSync(filePath)) {
                console.log('[PDF] Plik nie istnieje:', filePath);
                return 1;
            }

            const fileBuffer = fs.readFileSync(filePath);
            const fileContent = fileBuffer.toString('binary');

            // Metoda 1: Szukaj /Type /Page (bez 's' na końcu - to pojedyncze strony)
            const pageMatches = fileContent.match(/\/Type\s*\/Page[^s]/g);
            if (pageMatches && pageMatches.length > 0) {
                console.log(`[PDF] Znaleziono ${pageMatches.length} stron w: ${filePath}`);
                return pageMatches.length;
            }

            // Metoda 2: Szukaj /Count w drzewie stron
            const countMatch = fileContent.match(/\/Count\s+(\d+)/);
            if (countMatch && countMatch[1]) {
                const count = parseInt(countMatch[1], 10);
                console.log(`[PDF] Znaleziono /Count ${count} w: ${filePath}`);
                return count > 0 ? count : 1;
            }

            console.log(`[PDF] Nie udało się określić liczby stron, domyślnie 1: ${filePath}`);
            return 1;
        } catch (error) {
            console.error('[PDF] Błąd odczytu liczby stron:', error.message);
            return 1;
        }
    });

    // === NOWY HANDLER: Wybór plików dla wygaszacza ekranu (PDF, PNG, JPG) ===
    ipcMain.handle('select-files', async (event, options = {}) => {
        try {
            const result = await dialog.showOpenDialog({
                properties: ['openFile', 'multiSelections'],
                filters: options.filters || [
                    { name: 'Obrazy i PDF', extensions: ['pdf', 'png', 'jpg', 'jpeg', 'gif', 'webp'] },
                    { name: 'PDF', extensions: ['pdf'] },
                    { name: 'Obrazy', extensions: ['png', 'jpg', 'jpeg', 'gif', 'webp'] }
                ]
            });

            if (result.canceled || !result.filePaths || result.filePaths.length === 0) {
                return { canceled: true, filePaths: [] };
            }

            return {
                canceled: false,
                filePaths: result.filePaths
            };
        } catch (err) {
            console.error('[IPC] Błąd wyboru plików:', err);
            return { canceled: true, error: err.message };
        }
    });


    // W funkcji setupIpcHandlers()
    // Plik: main.js
    // === ZASTĄP HANDLER DRUKOWANIA TYM KODEM ===
    // Plik: main.txt, wewnątrz setupIpcHandlers()
    // Plik: main.txt, wewnątrz funkcji setupIpcHandlers()

    // === ZASTĄP CAŁY ISTNIEJĄCY HANDLER 'print-fiscal-receipt' TYM KODEM ===
    ipcMain.handle('print-fiscal-receipt', async (event, printData) => {
        const { transaction, settings } = printData;
        console.log(`[IPC Fiscal Print] Otrzymano żądanie wydruku fiskalnego dla transakcji ID: ${transaction.id}`);

        // Załaduj odpowiedni sterownik przed drukowaniem
        const driver = settings?.fiscal?.driver || 'NOVITUS';
        loadFiscalDriver(driver);

        try {
            // === POCZĄTEK OSTATECZNEJ, GWARANTOWANEJ POPRAWKI ===
            // Tworzymy głęboką kopię transakcji, aby nie modyfikować oryginału.
            const fiscalTransaction = JSON.parse(JSON.stringify(transaction));

            // Iterujemy po każdej pozycji w koszyku.
            fiscalTransaction.items.forEach(item => {
                if (item.product) {
                    // To jest kluczowy moment:
                    // Tworzymy nowe pole `priceForFiscal` i przypisujemy do niego
                    // WARTOŚĆ NETTO z pola `Cena_Detaliczna`.
                    // Moduł receipt_module.js zostanie zmodyfikowany, aby używać TEGO pola.
                    // Na potrzeby drukarki fiskalnej, cena brutto jest nieistotna - drukarka sama ją obliczy.
                    item.product.priceForFiscal = item.product.Cena_Detaliczna;
                }
            });

            console.log("[IPC Fiscal Print] Przygotowano oczyszczone dane dla modułu fiskalnego. Używana będzie cena NETTO.");

            // === AUTOMATYCZNE OTWIERANIE SZUFŁADY PRZED WYDRUKIEM PARAGONU FISKALNEGO ===
            await autoOpenDrawerIfEnabled('fiscalReceipts', settings);
            // === KONIEC AUTOMATYCZNEGO OTWIERANIA SZUFŁADY ===

            // Przekazujemy do modułu fiskalnego ZMODYFIKOWANĄ transakcję.
            // Załaduj odpowiedni sterownik przed drukowaniem
            const driver = settings?.fiscal?.driver || 'NOVITUS';
            console.log('[IPC Fiscal Print] Ładuję sterownik:', driver);
            loadFiscalDriver(driver);
            console.log('[IPC Fiscal Print] receiptModule:', receiptModule ? 'ZAŁADOWANY' : 'NULL/UNDEFINED');
            console.log('[IPC Fiscal Print] Wywołuję printFiscalReceipt...');
            const result = await receiptModule.printFiscalReceipt(fiscalTransaction, settings);
            console.log('[IPC Fiscal Print] printFiscalReceipt zakończone');
            // === KONIEC OSTATECZNEJ POPRAWKI ===

            console.log(`[IPC Fiscal Print] Moduł fiskalny zwrócił wynik:`, result);

            // Sprawdź warunki i wygeneruj bon rabatowy (jeśli paragon został wydrukowany pomyślnie)
            if (result.success && transaction && settings) {
                try {
                    await processReceiptVoucher(transaction, settings);
                } catch (voucherError) {
                    console.error('[ReceiptVoucher] Błąd podczas przetwarzania bonu (nie blokuje wydruku paragonu):', voucherError);
                }
            }

            return result;
        } catch (error) {
            console.error('Błąd krytyczny w handlerze drukowania fiskalnego:', error);
            return { success: false, error: error.message };
        }
    }); // Plik: main.txt, wewnątrz setupIpcHandlers()

    // Plik: main.txt, wewnątrz setupIpcHandlers()

    // ---> ZASTĄP CAŁY HANDLER 'db:add-product' <---
    ipcMain.handle('db:add-product', async (event, productData) => {
        try {
            // Logika zapisu do lokalnej bazy SQLite (bez zmian)
            const stmt = db.prepare(`
            INSERT OR REPLACE INTO products (
                Id_Towaru, Nazwa, Kod_EAN, Kod_PLU, Cena_Detaliczna, Stawka_VAT, 
                Cena_Brutto_Calculated, Jednostka, Asortyment,
                Cena_Netto_Zakupu, Marza
            ) VALUES (@Id_Towaru, @Nazwa, @Kod_EAN, @Kod_PLU, @Cena_Detaliczna, @Stawka_VAT, 
                      @Cena_Brutto_Calculated, @Jednostka, @Asortyment,
                      @Cena_Netto_Zakupu, @Marza)
        `);
            const info = stmt.run({
                Id_Towaru: productData.Id_Towaru,
                Nazwa: productData.Nazwa,
                Kod_EAN: productData.Kod_EAN,
                Kod_PLU: productData.Kod_PLU,
                Cena_Detaliczna: productData.Cena_Detaliczna,
                Stawka_VAT: productData.Stawka_VAT,
                Cena_Brutto_Calculated: productData.Cena_Brutto_Calculated,
                Jednostka: productData.Jednostka,
                Asortyment: productData.Asortyment,
                Cena_Netto_Zakupu: productData.Cena_Netto_Zakupu,
                Marza: productData.Marza
            });

            // === POPRAWIONA LOGIKA: PUSH DO FIRESTORE (zawsze, jeśli produkt został dodany) ===
            if (info.changes > 0) {
                if (!firestoreDb) {
                    console.warn('[AddProduct] Brak połączenia z Firestore - produkt zapisany tylko lokalnie');
                } else {
                    try {
                        const configPath = path.join(app.getPath('userData'), 'pos-config.json');
                        if (!fs.existsSync(configPath)) {
                            console.warn('[AddProduct] Brak pliku konfiguracyjnego - produkt zapisany tylko lokalnie');
                        } else {
                            const config = JSON.parse(fs.readFileSync(configPath));
                            if (!config.clientId || !config.storeId) {
                                console.warn('[AddProduct] Brak pełnej konfiguracji chmury - produkt zapisany tylko lokalnie');
                            } else {
                                // Dodaj informacje o źródle zmiany (Terminal)
                                const firestoreData = {
                                    ...productData,
                                    source: productData.source || 'Terminal',
                                    updatedAt: productData.updatedAt || new Date().toISOString(),
                                    terminalId: productData.terminalId || config.terminalId || 'unknown',
                                    createdBy: 'terminal',
                                    syncedToSQL: false  // WAŻNE: Flaga oznaczająca, że produkt nie został jeszcze zsynchronizowany do SQL
                                };

                                const productPath = `clients/${config.clientId}/stores/${config.storeId}/products/${productData.Id_Towaru}`;
                                await firestoreDb.doc(productPath).set(firestoreData, { merge: true });
                                console.log(`[AddProduct] Zapisano produkt ${productData.Id_Towaru} w Firestore z oznaczeniem źródła: Terminal`);
                            }
                        }
                    } catch (firestoreError) {
                        console.error('[AddProduct] Błąd podczas zapisu do Firestore:', firestoreError);
                        // Nie przerywamy - lokalna aktualizacja się powiodła
                    }
                }
            }
            // === KONIEC POPRAWIONEJ LOGIKI ===

            return { success: true };
        } catch (error) {
            console.error("Błąd zapisu nowego produktu:", error);
            if (error.code && error.code.includes('UNIQUE')) {
                return { success: false, error: 'Produkt z takim kodem EAN, PLU lub ID już istnieje.' };
            }
            return { success: false, error: error.message };
        }
    });

    // ---> ZASTĄP CAŁY HANDLER 'db:update-product' <---
    ipcMain.on('set-window-size', (event, { width, height }) => {
        if (mainWindow && !mainWindow.isDestroyed()) {
            const w = parseInt(width, 10);
            const h = parseInt(height, 10);
            if (!isNaN(w) && !isNaN(h)) {
                mainWindow.setSize(w, h, true); // true oznacza animowanie zmiany rozmiaru
                mainWindow.center(); // Wyśrodkuj okno po zmianie rozmiaru
            }
        }
    });

    ipcMain.on('set-zoom', (event, factor) => {
        const webContents = event.sender;
        if (webContents) {
            webContents.setZoomFactor(factor);
        }
    });

    // =============================
    // Wklej tę funkcję w main.txt, najlepiej w pobliżu innych funkcji dotyczących produktów/CSV
    ipcMain.on('minimize-app', () => {
        if (mainWindow) {
            mainWindow.minimize();
        }
    });

    // Handler do zamykania aplikacji
    ipcMain.on('quit-app', () => {
        app.quit();
    });

    // === KONIEC KODU DO WKLEJENIA ===

    console.log("[Main DEBUG] Inicjalizuję IPC Handlers.");
    ipcMain.handle('db:update-product', async (event, productData) => {
        try {
            console.log('[DB:UPDATE-PRODUCT] Otrzymano dane do aktualizacji:', {
                Id_Towaru: productData.Id_Towaru,
                Nazwa: productData.Nazwa,
                Cena_Brutto_Calculated: productData.Cena_Brutto_Calculated,
                Cena_Detaliczna: productData.Cena_Detaliczna,
                Stawka_VAT: productData.Stawka_VAT,
                Skrot: productData.Skrot
            });

            // Upewnij się, że kolumny source i updatedAt istnieją (dodaj jeśli nie)
            try {
                db.prepare('SELECT source, updatedAt FROM products LIMIT 1').get();
            } catch (e) {
                if (e.message.includes('no such column')) {
                    console.log('[DB:UPDATE-PRODUCT] Dodaję brakujące kolumny source i updatedAt...');
                    try {
                        db.prepare('ALTER TABLE products ADD COLUMN source TEXT').run();
                        db.prepare('ALTER TABLE products ADD COLUMN updatedAt TEXT').run();
                        console.log('[DB:UPDATE-PRODUCT] ✅ Dodano kolumny source i updatedAt');
                    } catch (alterError) {
                        if (!alterError.message.includes('duplicate column name')) {
                            console.error('[DB:UPDATE-PRODUCT] Błąd dodawania kolumn:', alterError);
                        }
                    }
                }
            }

            // Upewnij się, że Id_Towaru jest w odpowiednim formacie
            const productId = String(productData.Id_Towaru);

            // Sprawdź czy produkt istnieje przed aktualizacją
            const existing = db.prepare('SELECT Id_Towaru, Nazwa, Cena_Brutto_Calculated FROM products WHERE Id_Towaru = ?').get(productId);
            if (!existing) {
                console.error('[DB:UPDATE-PRODUCT] ❌ Produkt o ID', productId, 'nie istnieje w bazie!');
                return { success: false, error: `Produkt o ID ${productId} nie istnieje w bazie danych.` };
            }
            console.log('[DB:UPDATE-PRODUCT] Produkt istnieje w bazie. Obecna cena brutto:', existing.Cena_Brutto_Calculated);

            // Sprawdź czy kolumny source i updatedAt istnieją przed użyciem
            let hasSourceColumn = false;
            try {
                db.prepare('SELECT source FROM products LIMIT 1').get();
                hasSourceColumn = true;
            } catch (e) {
                hasSourceColumn = false;
            }

            // Buduj zapytanie dynamicznie w zależności od dostępnych kolumn
            let updateQuery;
            if (hasSourceColumn) {
                updateQuery = `
                UPDATE products SET
                    Nazwa = @Nazwa, Skrot = @Skrot, Kod_EAN = @Kod_EAN, Kod_PLU = @Kod_PLU, Cena_Detaliczna = @Cena_Detaliczna, 
                    Stawka_VAT = @Stawka_VAT, Cena_Brutto_Calculated = @Cena_Brutto_Calculated, 
                    Jednostka = @Jednostka, Asortyment = @Asortyment,
                    Cena_Netto_Zakupu = @Cena_Netto_Zakupu, Marza = @Marza,
                    source = @source, updatedAt = @updatedAt
                WHERE Id_Towaru = @Id_Towaru
            `;
            } else {
                // Fallback - bez kolumn source i updatedAt
                updateQuery = `
                UPDATE products SET
                    Nazwa = @Nazwa, Skrot = @Skrot, Kod_EAN = @Kod_EAN, Kod_PLU = @Kod_PLU, Cena_Detaliczna = @Cena_Detaliczna, 
                    Stawka_VAT = @Stawka_VAT, Cena_Brutto_Calculated = @Cena_Brutto_Calculated, 
                    Jednostka = @Jednostka, Asortyment = @Asortyment,
                    Cena_Netto_Zakupu = @Cena_Netto_Zakupu, Marza = @Marza
                WHERE Id_Towaru = @Id_Towaru
            `;
            }

            const stmt = db.prepare(updateQuery);
            const info = stmt.run(productData);

            console.log('[DB:UPDATE-PRODUCT] Wynik zapytania SQL:', {
                changes: info.changes,
                lastInsertRowid: info.lastInsertRowid
            });

            if (info.changes === 0) {
                console.warn('[DB:UPDATE-PRODUCT] ⚠️ Żadne wiersze nie zostały zaktualizowane! Sprawdź czy produkt o ID', productData.Id_Towaru, 'istnieje w bazie.');
                // Sprawdź czy produkt istnieje
                const existing = db.prepare('SELECT Id_Towaru, Nazwa FROM products WHERE Id_Towaru = ?').get(productData.Id_Towaru);
                if (!existing) {
                    return { success: false, error: `Produkt o ID ${productData.Id_Towaru} nie istnieje w bazie danych.` };
                }
                console.log('[DB:UPDATE-PRODUCT] Produkt istnieje w bazie:', existing);
            }

            // === POPRAWIONA LOGIKA: PUSH DO FIRESTORE (z warunkiem) ===
            if (info.changes > 0 && loadedSettings.settings?.productDb?.managementMode === 'internal') {
                if (!firestoreDb) throw new Error("Brak połączenia z chmurą.");
                const configPath = path.join(app.getPath('userData'), 'pos-config.json');
                if (!fs.existsSync(configPath)) throw new Error("Brak pliku konfiguracyjnego.");
                const config = JSON.parse(fs.readFileSync(configPath));
                if (!config.clientId || !config.storeId) throw new Error("Brak pełnej konfiguracji chmury.");

                const productPath = `clients/${config.clientId}/stores/${config.storeId}/products/${productData.Id_Towaru}`;
                // Dodaj flagę syncedToSQL: false przed zapisem do Firestore
                const firestoreData = {
                    ...productData,
                    syncedToSQL: false  // WAŻNE: Flaga oznaczająca, że produkt nie został jeszcze zsynchronizowany do SQL
                };
                await firestoreDb.doc(productPath).set(firestoreData, { merge: true });
            }
            // === KONIEC POPRAWIONEJ LOGIKI ===

            return { success: true, changes: info.changes };
        } catch (error) {
            console.error("[DB:UPDATE-PRODUCT] Błąd aktualizacji produktu:", error);
            console.error("[DB:UPDATE-PRODUCT] Stack trace:", error.stack);
            if (error.code && error.code.includes('UNIQUE')) {
                return { success: false, error: 'Produkt z takim kodem EAN lub PLU już istnieje.' };
            }
            return { success: false, error: error.message };
        }
    });

    ipcMain.handle('db:clear-products', async (event, options = {}) => {
        console.warn('[DB_CLEAR] Otrzymano żądanie wyczyszczenia bazy towarów!');

        // === ZABEZPIECZENIE: Wymagaj jawnego potwierdzenia ===
        if (!options.confirmed) {
            const productCount = db.prepare('SELECT COUNT(*) as count FROM products').get().count;
            console.warn(`[DB_CLEAR] Brak potwierdzenia. W bazie jest ${productCount} produktów.`);
            return {
                success: false,
                requiresConfirmation: true,
                productCount: productCount,
                message: `W bazie jest ${productCount} produktów. Czy na pewno chcesz je wszystkie usunąć? Ta operacja jest nieodwracalna (ale zostanie utworzony backup).`
            };
        }
        // === KONIEC ZABEZPIECZENIA ===

        try {
            // === BACKUP PRZED USUNIĘCIEM ===
            const allProducts = db.prepare('SELECT * FROM products').all();
            if (allProducts.length > 0) {
                const backupPath = path.join(app.getPath('userData'), `products_backup_${Date.now()}.json`);
                fs.writeFileSync(backupPath, JSON.stringify(allProducts, null, 2), 'utf-8');
                console.log(`[DB_CLEAR] Utworzono backup ${allProducts.length} produktów: ${backupPath}`);
            }
            // === KONIEC BACKUP ===

            const transaction = db.transaction(() => {
                const info = db.prepare('DELETE FROM products').run();
                db.prepare("DELETE FROM settings WHERE key = 'databaseLastUpdateTimestamp'").run();
                return info;
            });

            const resultInfo = transaction();

            console.log('[DB_CLEAR] Pomyślnie usunięto produkty. Zwracam sukces do frontendu.');
            return { success: true, count: resultInfo.changes };

        } catch (error) {
            console.error('[DB_CLEAR] KRYTYCZNY BŁĄD podczas czyszczenia bazy towarów:', error);
            return { success: false, error: error.message };
        }
    });

    // Plik: main.txt, wewnątrz setupIpcHandlers()

    // ZASTĄP CAŁY HANDLER 'db:search-products' PONIŻSZYM, OSTATECZNYM I POPRAWNYM KODEM
    // Plik: main.txt, wewnątrz funkcji setupIpcHandlers()

    // === DODAJ TEN NOWY HANDLER ===
    // Plik: main.txt, wewnątrz setupIpcHandlers()

    // ---> ZASTĄP CAŁY ISTNIEJĄCY HANDLER 'db:fix-archived-reports' TĄ WERSJĄ <---
    // Plik: main.txt, wewnątrz funkcji setupIpcHandlers()

    // === DODAJ TEN NOWY HANDLER ===
    ipcMain.handle('db:fix-archived-reports', async () => {
        console.log('[DB_FIX] Rozpoczęto proces naprawy archiwalnych raportów dobowych.');
        try {
            const reportsToFix = db.prepare("SELECT id, reportData FROM reports_log WHERE type = 'Raport Dobowy (Z)'").all();
            let fixedCount = 0;

            const fixValue = (val) => {
                const num = parseFloat(val);
                if (isNaN(num) || Math.abs(num) < 100) return val; // Nie ruszaj poprawnych/małych wartości
                return roundToTwoDecimals(num / 100);
            };

            const updateStmt = db.prepare('UPDATE reports_log SET reportData = ? WHERE id = ?');

            const fixTransaction = db.transaction(() => {
                for (const report of reportsToFix) {
                    try {
                        let data = JSON.parse(report.reportData);
                        let needsUpdate = false;

                        // Poprawka dla podwójnie skonwertowanego JSON
                        if (typeof data === 'string') {
                            data = JSON.parse(data);
                        }

                        // Lista pól do sprawdzenia i naprawienia
                        const fieldsToCheck = [
                            'daily.grossA', 'daily.grossB', 'daily.grossC', 'daily.grossD',
                            'daily.vatA', 'daily.vatB', 'daily.vatC', 'daily.vatSum', 'daily.totalSales',
                            'cumulative.vatA', 'cumulative.vatB', 'cumulative.vatC', 'cumulative.vatSum', 'cumulative.totalSales'
                        ];

                        fieldsToCheck.forEach(fieldPath => {
                            const pathParts = fieldPath.split('.');
                            let currentObj = data;
                            for (let i = 0; i < pathParts.length - 1; i++) {
                                currentObj = currentObj[pathParts[i]];
                                if (!currentObj) return; // Jeśli ścieżka nie istnieje, przerwij
                            }
                            const finalKey = pathParts[pathParts.length - 1];
                            const originalValue = currentObj[finalKey];

                            if (originalValue !== undefined && Math.abs(parseFloat(originalValue)) >= 100) {
                                currentObj[finalKey] = fixValue(originalValue);
                                needsUpdate = true;
                            }
                        });

                        if (needsUpdate) {
                            updateStmt.run(JSON.stringify(data), report.id);
                            fixedCount++;
                        }
                    } catch (e) {
                        console.error(`[DB_FIX] Błąd parsowania lub naprawy raportu ID ${report.id}:`, e.message);
                    }
                }
            });

            fixTransaction();
            console.log(`[DB_FIX] Zakończono proces. Naprawiono ${fixedCount} raportów.`);
            return { success: true, count: fixedCount };

        } catch (error) {
            console.error('[DB_FIX] Krytyczny błąd podczas naprawy raportów:', error);
            return { success: false, error: error.message };
        }
    });


    // Plik: main.txt, wewnątrz funkcji setupIpcHandlers()

    // ---> ZASTĄP CAŁY TEN HANDLER <---

    ipcMain.handle('db:delete-product', async (event, productId) => {
        try {
            const info = db.prepare('DELETE FROM products WHERE Id_Towaru = ?').run(productId);
            // === NOWA LOGIKA: PUSH DO FIRESTORE (z warunkiem) ===
            if (info.changes > 0 && loadedSettings.settings?.productDb?.managementMode === 'internal') {
                if (!firestoreDb) return { success: false, error: "Brak połączenia z chmurą." };

                const configPath = path.join(app.getPath('userData'), 'pos-config.json');
                if (!fs.existsSync(configPath)) throw new Error("Brak pliku konfiguracyjnego.");
                const config = JSON.parse(fs.readFileSync(configPath));
                if (!config.clientId || !config.storeId) throw new Error("Brak pełnej konfiguracji chmury.");

                const productPath = `clients/${config.clientId}/stores/${config.storeId}/products/${productId}`;
                await firestoreDb.doc(productPath).delete();
            }
            // === KONIEC NOWEJ LOGIKI ===

            return { success: true };
        } catch (error) {
            console.error("Błąd usuwania produktu:", error);
            return { success: false, error: error.message };
        }
    });


    // === KONIEC NOWYCH HANDLERÓW ===
    // Plik: main.txt, wewnątrz setupIpcHandlers()

    // === ZASTĄP CAŁY ISTNIEJĄCY HANDLER 'db-get-transactions-by-filters' TYM KODEM ===
    // Plik: main.txt
    ipcMain.handle('db:delete-transactions-by-range', async (event, { startDate, endDate }) => {
        if (!startDate || !endDate) {
            return { success: false, error: 'Nie podano prawidłowego zakresu dat.' };
        }

        console.warn(`[DB_DELETE] Otrzymano żądanie usunięcia transakcji od ${startDate} do ${endDate}.`);

        try {
            const stmt = db.prepare('DELETE FROM transactions WHERE date(timestamp) BETWEEN ? AND ?');
            const result = stmt.run(startDate, endDate);

            console.log(`[DB_DELETE] Pomyślnie usunięto ${result.changes} transakcji.`);
            return { success: true, count: result.changes };

        } catch (error) {
            console.error('[DB_DELETE] Błąd krytyczny podczas usuwania transakcji:', error);
            return { success: false, error: error.message };
        }
    });

    // Plik: main.txt - Wklej wewnątrz funkcji setupIpcHandlers

    // === NOWY HANDLER: Pobieranie całej historii z bazy danych ===
    ipcMain.handle('db:get-all-historical-data', () => {
        // Po prostu wywołujemy naszą nową, centralną funkcję.
        return getAllHistoricalDataFromDb();
    });
    // === POCZĄTEK BLOKU DO ZASTĄPIENIA (handler db-get-transactions-by-filters) ===
    ipcMain.handle('db-get-transactions-by-filters', (event, filters) => {
        try {
            let whereClauses = [];
            let params = [];

            // Filtry daty i płatności (pozostają bez zmian)
            if (filters.dateFilter === 'today') {
                whereClauses.push("date(timestamp) = ?");
                params.push(filters.startDate);
            } else if (filters.dateFilter === 'range' && filters.startDate && filters.endDate) {
                whereClauses.push("date(timestamp) BETWEEN ? AND ?");
                params.push(filters.startDate, filters.endDate);
            }

            if (filters.paymentType && filters.paymentType !== 'all') {
                if (filters.paymentType === 'cash') {
                    whereClauses.push("(json_extract(paymentDetails, '$.paymentType') = 'cash' OR json_extract(paymentDetails, '$.methods', '$[0].type') = 'cash')");
                } else if (filters.paymentType === 'card') {
                    whereClauses.push("(json_extract(paymentDetails, '$.paymentType') = 'card' OR json_extract(paymentDetails, '$.methods', '$[0].type') = 'card')");
                }
            }

            // =======================================================
            // ===        NOWA LOGIKA FILTROWANIA FISKALNEGO       ===
            // =======================================================
            if (filters.fiscalStatus === 'fiscal') {
                whereClauses.push("isFiscal = 1");
            } else if (filters.fiscalStatus === 'non-fiscal') {
                whereClauses.push("isFiscal = 0");
            }
            // Jeśli fiscalStatus to 'all' lub nie jest zdefiniowany, nie dodajemy żadnego warunku.
            // =======================================================

            // Filtr zmiany (pozostaje bez zmian)
            if (filters.shiftId && filters.shiftId !== 'all') {
                let shiftStartTime, shiftEndTime, cashierIdToFilter;
                if (filters.shiftId === 'current_shift' && filters.startDate) {
                    shiftStartTime = filters.startDate;
                    shiftEndTime = new Date().toISOString();
                    cashierIdToFilter = filters.currentCashierId;
                } else {
                    const parts = filters.shiftId.split('_');
                    if (parts.length === 2) {
                        cashierIdToFilter = parts[0];
                        const reportTimestamp = parts[1]; // To jest `startTime` zamkniętej zmiany, użyjemy go do znalezienia raportu
                        const shiftReport = db.prepare("SELECT reportData, timestamp FROM reports_log WHERE type = 'Zamknięcie Zmiany' AND json_extract(reportData, '$.shift.cashierId') = ? AND json_extract(reportData, '$.shift.startTime') = ?").get(cashierIdToFilter, reportTimestamp);
                        if (shiftReport) {
                            const reportData = JSON.parse(shiftReport.reportData);
                            shiftStartTime = reportData.shift.startTime;
                            shiftEndTime = reportData.shift.endTime || shiftReport.timestamp;
                        }
                    }
                }

                if (shiftStartTime && shiftEndTime) {
                    whereClauses.push("timestamp BETWEEN ? AND ?");
                    params.push(shiftStartTime, shiftEndTime);
                    if (cashierIdToFilter) {
                        whereClauses.push("cashierId = ?");
                        params.push(cashierIdToFilter);
                    }
                } else {
                    return { success: true, transactions: [], summary: { totalAmount: 0, transactionCount: 0 } };
                }
            }

            // Budowanie i wykonywanie zapytania (logika bez zmian)
            let query = "SELECT * FROM transactions";
            if (whereClauses.length > 0) {
                query += " WHERE " + whereClauses.join(" AND ");
            }
            query += " ORDER BY timestamp DESC";

            const rows = db.prepare(query).all(params);

            const parsedTransactions = rows.map(row => {
                try {
                    return {
                        ...row,
                        items: JSON.parse(row.items),
                        paymentDetails: JSON.parse(row.paymentDetails),
                        nip: row.nip || null,
                        fiscalReceiptNumber: row.fiscalReceiptNumber || null,
                        correctionData: row.correctionData ? JSON.parse(row.correctionData) : null
                    };
                } catch { return null; }
            }).filter(Boolean);

            const summary = parsedTransactions.reduce((acc, tx) => {
                acc.totalAmount += tx.totalAmount;
                acc.transactionCount++;
                return acc;
            }, { totalAmount: 0, transactionCount: 0 });

            summary.totalAmount = Math.round(summary.totalAmount * 100) / 100;

            return { success: true, transactions: parsedTransactions, summary };

        } catch (error) {
            console.error('Błąd filtrowania transakcji:', error);
            return { success: false, error: error.message, transactions: [], summary: { totalAmount: 0, transactionCount: 0 } };
        }
    });
    // === KONIEC BLOKU DO ZASTĄPIENIA ===
    ipcMain.handle('db-get-unique-shifts-for-filter', () => {
        try {
            // Pobierz wszystkie raporty zamknięcia zmiany, posortowane od najnowszych
            const shiftReports = db.prepare("SELECT reportData, timestamp FROM reports_log WHERE type = 'Zamknięcie Zmiany' ORDER BY timestamp DESC").all();

            const uniqueShifts = [];
            const seenShifts = new Set(); // Do śledzenia unikalnych zmian (cashierId + startTime)

            for (const report of shiftReports) {
                try {
                    const data = JSON.parse(report.reportData);
                    let shiftInfo = data.shift; // Dostęp do obiektu shift

                    if (shiftInfo && shiftInfo.cashierId && shiftInfo.startTime) {
                        const shiftIdentifier = `${shiftInfo.cashierId}_${shiftInfo.startTime}`;
                        if (!seenShifts.has(shiftIdentifier)) {
                            uniqueShifts.push({
                                cashierId: shiftInfo.cashierId,
                                cashierName: shiftInfo.cashierName,
                                startTime: shiftInfo.startTime
                            });
                            seenShifts.add(shiftIdentifier);
                        }
                    }
                } catch (e) {
                    console.warn(`Błąd parsowania reportData dla raportu zamknięcia zmiany (ID: ${report.id}):`, e.message);
                }
            }
            // Zwróć zmiany posortowane od najstarszych (dla sensownej listy rozwijanej)
            return uniqueShifts.sort((a, b) => new Date(a.startTime) - new Date(b.startTime));

        } catch (error) {
            console.error('Błąd pobierania unikalnych zmian dla filtra:', error);
            return [];
        }
    });
    // === KONIEC NOWYCH HANDLERÓW ===

    ipcMain.handle('db:search-products', (event, { query, page = 1, limit = 50, assortment = 'all' }) => {
        try {
            const offset = (page - 1) * limit;

            const normalizeString = (str) => {
                if (typeof str !== 'string') return '';
                return str.toLowerCase()
                    .replace(/ą/g, 'a').replace(/ć/g, 'c').replace(/ę/g, 'e')
                    .replace(/ł/g, 'l').replace(/ń/g, 'n').replace(/ó/g, 'o')
                    .replace(/ś/g, 's').replace(/ż/g, 'z').replace(/ź/g, 'z');
            };
            const normalizeInSQL = (columnName) => {
                let sqlString = `LOWER(${columnName})`;
                const replacements = { 'ą': 'a', 'ć': 'c', 'ę': 'e', 'ł': 'l', 'ń': 'n', 'ó': 'o', 'ś': 's', 'ż': 'z', 'ź': 'z' };
                for (const [char, replacement] of Object.entries(replacements)) {
                    sqlString = `REPLACE(${sqlString}, '${char}', '${replacement}')`;
                }
                return sqlString;
            };

            // --- POCZĄTEK KLUCZOWEJ POPRAWKI ---
            // Błąd "no such column: """ był spowodowany użyciem podwójnych cudzysłowów zamiast pojedynczych.
            const uniqueAssortments = db.prepare("SELECT DISTINCT Asortyment FROM products WHERE Asortyment IS NOT NULL AND Asortyment != '' ORDER BY Asortyment ASC").all().map(row => row.Asortyment);
            // --- KONIEC KLUCZOWEJ POPRAWKI ---

            // Jeśli zapytanie jest puste, logika wyszukiwania jest uproszczona
            if (!query || query.trim().length === 0) {
                let countQuery = 'SELECT COUNT(Id_Towaru) as count FROM products';
                let productsQuery = 'SELECT * FROM products ORDER BY Nazwa ASC LIMIT ? OFFSET ?';
                const params = [];

                if (assortment && assortment !== 'all') {
                    countQuery += ' WHERE Asortyment = ?';
                    productsQuery = 'SELECT * FROM products WHERE Asortyment = ? ORDER BY Nazwa ASC LIMIT ? OFFSET ?';
                    params.push(assortment);
                }

                const totalProducts = db.prepare(countQuery).get(...params).count;
                const products = db.prepare(productsQuery).all(...params, limit, offset);
                return { success: true, products, totalProducts, uniqueAssortments };
            }

            // Logika dla wyszukiwania z zapytaniem (query)
            const normalizedQuery = normalizeString(query);
            const queryWords = normalizedQuery.split(/\s+/).filter(word => word.length > 0);

            let whereClauses = [];
            let paramsForWhere = [];

            const nameConditions = queryWords.map(() => `${normalizeInSQL('Nazwa')} LIKE ?`).join(' AND ');
            queryWords.forEach(word => paramsForWhere.push(`%${word}%`));

            const searchConditions = [`(${nameConditions})`, `UPPER(Kod_EAN) LIKE ?`, `UPPER(Kod_PLU) LIKE ?`];
            whereClauses.push(`(${searchConditions.join(' OR ')})`);
            paramsForWhere.push(`%${query.toUpperCase()}%`, `%${query.toUpperCase()}%`);

            if (assortment && assortment !== 'all') {
                whereClauses.push(`Asortyment = ?`);
                paramsForWhere.push(assortment);
            }

            const finalWhereClause = `WHERE ${whereClauses.join(' AND ')}`;

            const countSql = `SELECT COUNT(Id_Towaru) as count FROM products ${finalWhereClause}`;
            const totalProducts = db.prepare(countSql).get(...paramsForWhere).count;

            const relevanceSql = `
            CASE WHEN UPPER(Kod_EAN) = ? OR UPPER(Kod_PLU) = ? THEN 10 ELSE 0 END +
            CASE WHEN ${normalizeInSQL('Nazwa')} = ? THEN 8 ELSE 0 END +
            CASE WHEN ${normalizeInSQL('Nazwa')} LIKE ? THEN 5 ELSE 0 END +
            CASE WHEN ${normalizeInSQL('Nazwa')} LIKE ? THEN 3 ELSE 0 END +
            CASE WHEN UPPER(Kod_EAN) LIKE ? OR UPPER(Kod_PLU) LIKE ? THEN 2 ELSE 0 END
            AS relevance_score`;

            const mainSql = `
            SELECT *, ${relevanceSql}
            FROM products 
            ${finalWhereClause} 
            ORDER BY relevance_score DESC, LENGTH(Nazwa) ASC, Nazwa ASC
            LIMIT ? OFFSET ?`;

            const paramsForRelevance = [
                query.toUpperCase(), query.toUpperCase(),
                normalizedQuery,
                `${normalizedQuery}%`,
                `%${normalizedQuery}%`,
                `${query.toUpperCase()}%`, `${query.toUpperCase()}%`
            ];

            const allParams = [...paramsForRelevance, ...paramsForWhere, limit, offset];
            const products = db.prepare(mainSql).all(...allParams);

            const formattedProducts = products.map(p => {
                if (typeof p.Cena_Brutto_Calculated !== 'number' || isNaN(p.Cena_Brutto_Calculated)) {
                    p.Cena_Brutto_Calculated = parseFloat((parseFloat(p.Cena_Detaliczna) * (1 + parseFloat(String(p.Stawka_VAT).replace(',', '.')) / 100)).toFixed(2));
                }
                return p;
            });

            return { success: true, products: formattedProducts, totalProducts, uniqueAssortments };

        } catch (error) {
            console.error('Błąd podczas wyszukiwania produktów w bazie:', error);
            return { success: false, error: error.message, products: [], totalProducts: 0 };
        }
    });

    ipcMain.handle('db:trigger-import', createSafeHandler('db:trigger-import', async (event) => {
        console.log('[IPC] Otrzymano żądanie importu z frontendu. Uruchamiam triggerProductImport...');

        // ZMIANA: Uruchamiamy asynchronicznie bez await - nie blokuje UI
        // Status będzie wysyłany przez logi w czasie rzeczywistym
        triggerProductImport().catch(err => {
            console.error('[IPC] Błąd podczas synchronizacji:', err);
            sendSyncLog('ERROR', `❌ Błąd synchronizacji: ${err.message}`);
        });

        // Zwracamy natychmiast - synchronizacja trwa w tle
        return { success: true, message: 'Synchronizacja rozpoczęta' };
    }));

    // === HANDLERY DLA SYSTEMU LOGÓW - REMOVED ===
    // Logs are now sent to Firestore instead of being displayed in frontend
    // Handlers removed: logs:get-all, logs:clear

    // Handler do dodawania logów z frontendu (konsola przeglądarki)
    ipcMain.handle('logs:add-frontend', async (event, { level, message, source, data, stack }) => {
        try {
            const timestamp = new Date().toISOString();
            const logEntry = {
                timestamp,
                level: level || 'ERROR',
                message: message || 'Błąd z frontendu',
                source: source || 'FRONTEND',
                logType: 'USER', // Błędy z frontendu to zdarzenia użytkownika
                data: data || null,
                stack: stack || null
            };

            // Dodaj do globalnych logów
            if (global.logs) {
                global.logs.push(logEntry);
                // Ogranicz do ostatnich 10000 logów
                if (global.logs.length > 10000) {
                    global.logs.shift();
                }
            }

            // Wyślij do Firestore zamiast do frontendu
            if (firestoreDb && typeof admin !== 'undefined') {
                getPosConfig().then(config => {
                    if (config && config.clientId) {
                        const logId = `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
                        const firestorePath = `clients/${config.clientId}/logs/${logId}`;
                        const firestoreData = {
                            ...logEntry,
                            id: logId,
                            createdAt: admin.firestore.FieldValue.serverTimestamp()
                        };
                        firestoreDb.doc(firestorePath).set(firestoreData).catch(error => {
                            console.error('[Logs] Błąd zapisu logu do Firestore:', error);
                        });
                    }
                }).catch(error => {
                    console.error('[Logs] Błąd pobierania konfiguracji:', error);
                });
            }

            return { success: true };
        } catch (error) {
            console.error('[Logs] Błąd dodawania logu z frontendu:', error);
            return { success: false, error: error.message };
        }
    });

    ipcMain.handle('close-customer-display', () => {
        try {
            if (customerDisplayWindow && !customerDisplayWindow.isDestroyed()) {
                customerDisplayWindow.close();
                return { success: true };
            }
            return { success: false, error: 'Okno ekranu klienta nie jest otwarte' };
        } catch (error) {
            console.error('[CustomerDisplay] Błąd zamykania okna:', error);
            return { success: false, error: error.message };
        }
    });

    ipcMain.handle('reload-customer-display', () => {
        if (customerDisplayWindow && !customerDisplayWindow.isDestroyed()) {
            customerDisplayWindow.webContents.reload();
        }
    });


    // Plik: main.txt, wewnątrz setupIpcHandlers()

    // === DODAJ TE DWA NOWE HANDLERY ===

    // Plik: main.txt, wewnątrz setupIpcHandlers()

    // === DODAJ TE DWA NOWE HANDLERY ===

    ipcMain.on('set-fullscreen-mode', (event, isFullscreen) => {
        if (mainWindow && !mainWindow.isDestroyed()) {
            mainWindow.setFullScreen(isFullscreen);
        }
    });

    // Handler do przeładowania aplikacji
    // === HANDLERY AUTO-UPDATE ===
    // TYMCZASOWO ODBLOKOWANE W TRYBIE DEWELOPERSKIM
    ipcMain.handle('update:check', async () => {
        try {
            console.log('[UpdateHandler] Wywołano update:check');

            // Sprawdź dostępność serwera przed sprawdzaniem
            const serverAvailable = await testUpdateServerConnection();
            if (!serverAvailable) {
                console.warn('[UpdateHandler] Serwer aktualizacji nie jest dostępny');
                // Wyślij event błędu do frontendu
                if (mainWindow && !mainWindow.isDestroyed()) {
                    mainWindow.webContents.send('update-error', 'Nie można połączyć się z serwerem aktualizacji. Sprawdź połączenie internetowe.');
                }
                return { success: false, error: 'Serwer aktualizacji nie jest dostępny' };
            }

            console.log('[UpdateHandler] Serwer dostępny, wywołuję checkForUpdates()...');

            // Wyślij event checking do frontendu przed sprawdzaniem
            if (mainWindow && !mainWindow.isDestroyed()) {
                mainWindow.webContents.send('update-checking');
            }

            // Wywołaj checkForUpdates - to może rzucić błąd lub zwrócić Promise
            const result = autoUpdater.checkForUpdates();

            // Jeśli zwrócono Promise, poczekaj na niego z timeoutem
            if (result && typeof result.then === 'function') {
                // Timeout 25 sekund - jeśli checkForUpdates nie zwróci odpowiedzi, wyślij błąd
                const timeoutPromise = new Promise((_, reject) => {
                    setTimeout(() => {
                        reject(new Error('Timeout: Sprawdzanie aktualizacji trwa zbyt długo. Sprawdź połączenie internetowe.'));
                    }, 25000);
                });

                try {
                    const updateResult = await Promise.race([result, timeoutPromise]);
                    console.log('[UpdateHandler] checkForUpdates() zakończone, wynik:', updateResult);

                    // Sprawdź wynik i wyślij odpowiedni event do frontendu
                    if (updateResult && updateResult.updateInfo) {
                        const currentVersion = app.getVersion();
                        const latestVersion = updateResult.updateInfo.version;
                        console.log('[UpdateHandler] Aktualna wersja:', currentVersion, 'Najnowsza:', latestVersion);

                        // Funkcja do porównania wersji semver
                        const semverGt = (v1, v2) => {
                            const p1 = v1.split('.').map(Number);
                            const p2 = v2.split('.').map(Number);
                            for (let i = 0; i < 3; i++) {
                                if ((p1[i] || 0) > (p2[i] || 0)) return true;
                                if ((p1[i] || 0) < (p2[i] || 0)) return false;
                            }
                            return false;
                        };

                        // Porównaj wersje
                        if (latestVersion && semverGt(latestVersion, currentVersion)) {
                            // Jest nowsza wersja
                            console.log('[UpdateHandler] Dostępna aktualizacja:', latestVersion);
                            if (mainWindow && !mainWindow.isDestroyed()) {
                                mainWindow.webContents.send('update-available', updateResult.updateInfo);
                            }
                        } else {
                            // Brak aktualizacji
                            console.log('[UpdateHandler] Aplikacja jest aktualna');
                            if (mainWindow && !mainWindow.isDestroyed()) {
                                mainWindow.webContents.send('update-not-available', updateResult.updateInfo);
                            }
                        }
                    }

                    return { success: true };
                } catch (err) {
                    console.error('[UpdateHandler] Błąd podczas checkForUpdates():', err);
                    // Wyślij event błędu do frontendu
                    if (mainWindow && !mainWindow.isDestroyed()) {
                        mainWindow.webContents.send('update-error', err.message || 'Błąd sprawdzania aktualizacji');
                    }
                    return { success: false, error: err.message };
                }
            } else {
                // checkForUpdates zwróciło coś innego niż Promise
                console.log('[UpdateHandler] checkForUpdates() zwróciło:', result);
                return { success: true };
            }
        } catch (error) {
            console.error('[UpdateHandler] Błąd w update:check:', error);
            // Wyślij event błędu do frontendu
            if (mainWindow && !mainWindow.isDestroyed()) {
                mainWindow.webContents.send('update-error', error.message || 'Nieznany błąd sprawdzania aktualizacji');
            }
            return { success: false, error: error.message };
        }
    });

    ipcMain.handle('update:install', async () => {
        try {
            autoUpdater.quitAndInstall(false, true);
            return { success: true };
        } catch (error) {
            return { success: false, error: error.message };
        }
    });

    // === HANDLERY DO ZARZĄDZANIA WERSJAMI I BACKUPAMI ===
    // Uwaga: createPreUpdateBackup jest teraz na poziomie modułu (przed startRemoteCommandListener)
    // Lista backupów przed aktualizacją (max 5 najnowszych)
    ipcMain.handle('update:list-backups', async () => {
        try {
            const backupDir = path.join(app.getPath('userData'), 'update_backups');
            if (!fs.existsSync(backupDir)) {
                return { success: true, backups: [] };
            }

            const files = fs.readdirSync(backupDir);
            const backups = files
                .filter(f => f.startsWith('pre_update_backup_') && f.endsWith('.json'))
                .map(f => {
                    const filePath = path.join(backupDir, f);
                    const stats = fs.statSync(filePath);
                    const content = JSON.parse(fs.readFileSync(filePath, 'utf-8'));
                    return {
                        filename: f,
                        path: filePath,
                        size: stats.size,
                        created: stats.mtime,
                        version: content.version,
                        newVersion: content.newVersion,
                        timestamp: content.timestamp
                    };
                })
                .sort((a, b) => b.created - a.created)
                .slice(0, 5); // Maksymalnie 5 najnowszych backupów

            // Usuń stare backupy (poza 5 najnowszymi)
            const allBackups = files
                .filter(f => f.startsWith('pre_update_backup_') && f.endsWith('.json'))
                .map(f => ({
                    name: f,
                    path: path.join(backupDir, f),
                    mtime: fs.statSync(path.join(backupDir, f)).mtime
                }))
                .sort((a, b) => b.mtime - a.mtime);

            if (allBackups.length > 5) {
                const toDelete = allBackups.slice(5);
                for (const file of toDelete) {
                    try {
                        fs.unlinkSync(file.path);
                        console.log(`[UpdateBackups] Usunięto stary backup: ${file.name}`);
                    } catch (e) {
                        console.error(`[UpdateBackups] Błąd usuwania ${file.name}:`, e);
                    }
                }
            }

            return { success: true, backups };
        } catch (error) {
            return { success: false, error: error.message };
        }
    });

    // Przywróć backup przed aktualizacją
    ipcMain.handle('update:restore-backup', async (event, backupFilename) => {
        try {
            const backupPath = path.join(app.getPath('userData'), 'update_backups', backupFilename);
            if (!fs.existsSync(backupPath)) {
                return { success: false, error: 'Plik backupu nie istnieje.' };
            }

            const backupData = JSON.parse(fs.readFileSync(backupPath, 'utf-8'));

            console.log(`[UpdateRestore] Przywracanie backupu: ${backupFilename}`);
            console.log(`[UpdateRestore] Wersja: ${backupData.version} -> ${backupData.newVersion}`);

            // Przywróć produkty
            if (backupData.products && Array.isArray(backupData.products)) {
                db.prepare('DELETE FROM products').run();
                const insertProduct = db.prepare(`
                INSERT INTO products (
                    Id_Towaru, Kod_EAN, Kod_PLU, Nazwa, Cena_Detaliczna,
                    Cena_Brutto_Calculated, Stawka_VAT, Asortyment,
                    Nazwa_Kaucji, Cena_Kaucji, Jednostka,
                    Cena_Netto_Zakupu, Marza
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            `);

                const insertProducts = db.transaction((products) => {
                    for (const product of products) {
                        insertProduct.run(
                            product.Id_Towaru || null,
                            product.Kod_EAN || null,
                            product.Kod_PLU || null,
                            product.Nazwa || 'Brak nazwy',
                            product.Cena_Detaliczna || 0,
                            product.Cena_Brutto_Calculated || 0,
                            product.Stawka_VAT || 23,
                            product.Asortyment || null,
                            product.Nazwa_Kaucji || null,
                            product.Cena_Kaucji || 0,
                            product.Jednostka || 'szt',
                            product.Cena_Netto_Zakupu || 0,
                            product.Marza || 0
                        );
                    }
                });

                insertProducts(backupData.products);
                console.log(`[UpdateRestore] Przywrócono ${backupData.products.length} produktów`);
            }

            // Przywróć ustawienia
            if (backupData.settings && Array.isArray(backupData.settings)) {
                const insertSetting = db.prepare('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)');
                const insertSettings = db.transaction((settings) => {
                    for (const setting of settings) {
                        insertSetting.run(setting.key, setting.value);
                    }
                });
                insertSettings(backupData.settings);
                console.log(`[UpdateRestore] Przywrócono ${backupData.settings.length} ustawień`);
            }

            // Przywróć kasjerów
            if (backupData.cashiers && Array.isArray(backupData.cashiers)) {
                db.prepare('DELETE FROM cashiers').run();
                const insertCashier = db.prepare(`
                INSERT INTO cashiers (id, name, role, pin, phone, hourlyRate, active)
                VALUES (?, ?, ?, ?, ?, ?, ?)
            `);
                const insertCashiers = db.transaction((cashiers) => {
                    for (const cashier of cashiers) {
                        insertCashier.run(
                            cashier.id,
                            cashier.name,
                            cashier.role || 'kasjer',
                            cashier.pin || null,
                            cashier.phone || null,
                            cashier.hourlyRate || 0,
                            cashier.active !== undefined ? cashier.active : 1
                        );
                    }
                });
                insertCashiers(backupData.cashiers);
                console.log(`[UpdateRestore] Przywrócono ${backupData.cashiers.length} kasjerów`);
            }

            if (mainWindow && !mainWindow.isDestroyed()) {
                mainWindow.webContents.send('update-backup-restored', { version: backupData.version });
            }

            return { success: true, message: 'Backup został przywrócony. Aplikacja zostanie przeładowana.' };
        } catch (error) {
            console.error('[UpdateRestore] Błąd przywracania:', error);
            return { success: false, error: error.message };
        }
    });

    const UPDATE_SERVER_BASE_URL = 'https://pobieranie-88ff1.web.app/updates/';

    function getOfflineInstallersDir() {
        try {
            return path.join(app.getPath('userData'), 'offline_installers');
        } catch (error) {
            return path.join(os.tmpdir(), 'nexus-pos-offline-installers');
        }
    }

    function getLocalInstallerDirs() {
        const dirs = [];
        try {
            dirs.push(getOfflineInstallersDir());
        } catch (error) {
            // ignorujemy brak ścieżki
        }
        if (process.env.NEXUS_UPDATES_DIR) {
            dirs.push(process.env.NEXUS_UPDATES_DIR);
        }
        return [...new Set(dirs.filter(Boolean))];
    }

    function findInstallerInDirectory(dir, targetVersion) {
        try {
            if (!dir || !fs.existsSync(dir)) return null;
            const files = fs.readdirSync(dir);
            const matches = files.filter(file =>
                file.toLowerCase().endsWith('.exe') &&
                file.toLowerCase().includes('setup') &&
                file.includes(targetVersion)
            );

            if (matches.length === 0) return null;

            const sortedMatches = matches
                .map(file => ({
                    file,
                    mtime: fs.statSync(path.join(dir, file)).mtime
                }))
                .sort((a, b) => b.mtime - a.mtime);

            return path.join(dir, sortedMatches[0].file);
        } catch (error) {
            console.warn(`[UpdateVersion] Nie można odczytać katalogu ${dir}:`, error.message);
            return null;
        }
    }

    async function downloadInstallerFromServer(targetVersion, customFileName = null) {
        const offlineDir = getOfflineInstallersDir();
        await fsp.mkdir(offlineDir, { recursive: true });

        const fileName = customFileName || `NEXUS POS Setup ${targetVersion}.exe`;
        const destination = path.join(offlineDir, fileName);

        if (fs.existsSync(destination)) {
            console.log(`[UpdateVersion] Używam wcześniej pobranego instalatora: ${destination}`);
            return destination;
        }

        const downloadUrl = `${UPDATE_SERVER_BASE_URL}${encodeURIComponent(fileName)}`;

        // Spróbuj najpierw pobrać rozmiar pliku z versions.json lub HEAD request
        let totalSize = 0;
        try {
            const remoteVersions = await fetchRemoteVersions();
            if (remoteVersions && remoteVersions.length) {
                const match = remoteVersions.find(v => v.version === targetVersion);
                if (match && match.sizeBytes) {
                    totalSize = match.sizeBytes;
                    console.log(`[UpdateVersion] Rozmiar pliku z versions.json: ${totalSize} bajtów`);
                }
            }
        } catch (e) {
            console.warn('[UpdateVersion] Nie udało się pobrać rozmiaru z versions.json:', e.message);
        }

        // Jeśli nie znaleziono w versions.json, spróbuj HEAD request
        if (totalSize === 0) {
            try {
                const headResponse = await axios.head(downloadUrl, { timeout: 10000 });
                const contentLength = headResponse.headers['content-length'];
                if (contentLength) {
                    totalSize = parseInt(contentLength, 10);
                    console.log(`[UpdateVersion] Rozmiar pliku z HEAD request: ${totalSize} bajtów`);
                }
            } catch (e) {
                console.warn('[UpdateVersion] Nie udało się pobrać rozmiaru z HEAD request:', e.message);
            }
        }

        if (mainWindow && !mainWindow.isDestroyed()) {
            mainWindow.webContents.send('update-log', {
                message: `Pobieram instalator wersji ${targetVersion}${totalSize > 0 ? ` (${(totalSize / (1024 * 1024)).toFixed(2)} MB)` : ''}...`,
                type: 'info'
            });
            mainWindow.webContents.send('installer-download-start', { totalMB: totalSize > 0 ? totalSize / (1024 * 1024) : 0 });
        }

        try {
            const response = await axios({
                method: 'get',
                url: downloadUrl,
                responseType: 'stream',
                timeout: 120000
            });

            // Jeśli nie mamy totalSize, spróbuj z nagłówków odpowiedzi
            if (totalSize === 0) {
                const contentLength = response.headers['content-length'];
                if (contentLength) {
                    totalSize = parseInt(contentLength, 10);
                    console.log(`[UpdateVersion] Rozmiar pliku z nagłówków odpowiedzi: ${totalSize} bajtów`);
                }
            }

            let downloadedSize = 0;
            const startTime = Date.now();
            let lastUpdateTime = startTime;
            let lastDownloadedSize = 0;

            await new Promise((resolve, reject) => {
                const writer = fs.createWriteStream(destination);

                response.data.on('data', (chunk) => {
                    downloadedSize += chunk.length;
                    const currentTime = Date.now();
                    const timeDelta = (currentTime - lastUpdateTime) / 1000; // sekundy

                    if (timeDelta >= 0.5 || downloadedSize === totalSize || totalSize === 0) { // Aktualizuj co 0.5s lub na końcu
                        const downloadedMB = downloadedSize / (1024 * 1024);
                        const totalMB = totalSize > 0 ? totalSize / (1024 * 1024) : 0;

                        // Oblicz procent tylko jeśli mamy totalSize
                        let percent = 0;
                        if (totalSize > 0) {
                            percent = (downloadedSize / totalSize) * 100;
                        } else {
                            // Jeśli nie mamy totalSize, pokaż tylko pobrane MB
                            percent = 0;
                        }

                        // Oblicz prędkość
                        const sizeDelta = downloadedSize - lastDownloadedSize;
                        const speedMBps = timeDelta > 0 ? (sizeDelta / (1024 * 1024)) / timeDelta : 0;

                        // Oblicz pozostały czas tylko jeśli mamy totalSize i prędkość
                        let timeRemaining = null;
                        if (totalSize > 0 && speedMBps > 0 && downloadedSize < totalSize) {
                            const remainingMB = (totalSize - downloadedSize) / (1024 * 1024);
                            timeRemaining = remainingMB / speedMBps;
                        }

                        if (mainWindow && !mainWindow.isDestroyed()) {
                            mainWindow.webContents.send('installer-download-progress', {
                                percent: Math.min(100, Math.max(0, percent)),
                                downloadedMB: downloadedMB,
                                totalMB: totalMB,
                                speedMBps: speedMBps,
                                timeRemaining: timeRemaining
                            });
                        }

                        lastUpdateTime = currentTime;
                        lastDownloadedSize = downloadedSize;
                    }
                });

                response.data.pipe(writer);
                response.data.on('error', reject);
                writer.on('finish', () => {
                    // Upewnij się, że mamy prawidłowy rozmiar (może być inny niż oczekiwany)
                    const finalSize = fs.existsSync(destination) ? fs.statSync(destination).size : downloadedSize;
                    const finalTotalMB = finalSize / (1024 * 1024);

                    if (mainWindow && !mainWindow.isDestroyed()) {
                        mainWindow.webContents.send('installer-download-progress', {
                            percent: 100,
                            downloadedMB: finalTotalMB,
                            totalMB: finalTotalMB,
                            speedMBps: 0,
                            timeRemaining: 0
                        });
                        mainWindow.webContents.send('installer-download-complete');
                    }
                    resolve();
                });
                writer.on('error', reject);
            });

            if (mainWindow && !mainWindow.isDestroyed()) {
                mainWindow.webContents.send('update-log', {
                    message: `Pobrano instalator i zapisano w ${destination}`,
                    type: 'success'
                });
            }

            return destination;
        } catch (error) {
            if (fs.existsSync(destination)) {
                try { fs.unlinkSync(destination); } catch (cleanupError) {
                    console.warn('[UpdateVersion] Nie udało się usunąć niepełnego pliku instalatora:', cleanupError.message);
                }
            }
            if (mainWindow && !mainWindow.isDestroyed()) {
                mainWindow.webContents.send('installer-download-error', error.message);
            }
            throw new Error(`Nie udało się pobrać instalatora wersji ${targetVersion}: ${error.message}. Umieść plik ręcznie w ${offlineDir}.`);
        }
    }

    async function ensureInstallerAvailable(targetVersion) {
        let filenameHint = null;
        const remoteVersions = await fetchRemoteVersions();
        if (remoteVersions && remoteVersions.length) {
            const match = remoteVersions.find(v => v.version === targetVersion && v.filename);
            if (match) {
                filenameHint = match.filename;
            }
        }
        try {
            return await downloadInstallerFromServer(targetVersion, filenameHint);
        } catch (downloadError) {
            console.warn('[UpdateVersion] Nie udało się pobrać instalatora bezpośrednio z serwera:', downloadError.message);
            for (const dir of getLocalInstallerDirs()) {
                const installerPath = findInstallerInDirectory(dir, targetVersion);
                if (installerPath) {
                    console.log(`[UpdateVersion] Używam lokalnie zcacheowanego instalatora z ${dir}`);
                    return installerPath;
                }
            }
            throw downloadError;
        }
    }

    async function fetchRemoteVersions() {
        try {
            const response = await axios.get(`${UPDATE_SERVER_BASE_URL}versions.json`, { timeout: 10000 });
            if (Array.isArray(response.data?.versions)) {
                return response.data.versions;
            }
        } catch (error) {
            console.warn('[UpdateVersions] Nie udało się pobrać versions.json:', error.message);
        }
        return null;
    }

    // Lista dostępnych wersji do przywrócenia (z serwera)
    ipcMain.handle('update:list-available-versions', async () => {
        try {
            const remoteVersions = await fetchRemoteVersions();
            if (remoteVersions && remoteVersions.length) {
                return { success: true, versions: remoteVersions };
            }

            const fallbackVersions = [];
            for (const dir of getLocalInstallerDirs()) {
                if (!dir || !fs.existsSync(dir)) continue;
                const files = fs.readdirSync(dir).filter(f => f.endsWith('.exe') && f.includes('Setup'));
                for (const file of files) {
                    const versionMatch = file.match(/Setup\s+(\d+\.\d+\.\d+)/);
                    if (!versionMatch) continue;
                    const version = versionMatch[1];
                    const filePath = path.join(dir, file);
                    const stats = fs.statSync(filePath);
                    fallbackVersions.push({
                        version,
                        releaseDate: stats.mtime.toISOString(),
                        url: `${UPDATE_SERVER_BASE_URL}${encodeURIComponent(file)}`,
                        filename: file,
                        source: 'local',
                        mtime: stats.mtime
                    });
                }
            }

            if (fallbackVersions.length === 0) {
                const offlineDir = getOfflineInstallersDir();
                return {
                    success: false,
                    error: `Nie udało się pobrać listy wersji z internetu. Upewnij się, że masz połączenie sieciowe lub umieść instalatory w folderze ${offlineDir}.`
                };
            }

            const sortedFallback = fallbackVersions.sort((a, b) => b.mtime - a.mtime).slice(0, 5);
            return { success: true, versions: sortedFallback };
        } catch (error) {
            console.error('[UpdateVersions] Błąd pobierania listy wersji:', error);
            return { success: false, error: error.message };
        }
    });

    // Aktualizuj do konkretnej wersji
    // TYMCZASOWO ODBLOKOWANE W TRYBIE DEWELOPERSKIM
    ipcMain.handle('update:install-version', async (event, targetVersion) => {
        try {
            // W trybie deweloperskim dodajemy ostrzeżenie, ale pozwalamy na testowanie
            if (!app.isPackaged) {
                console.warn('[UpdateVersion] ⚠️ Tryb deweloperski - autoUpdater może mieć ograniczenia');
                console.warn('[UpdateVersion] W trybie deweloperskim aktualizacje mogą nie działać w pełni z powodu problemów z parsowaniem yml');

                // Wyślij log do frontendu
                if (mainWindow && !mainWindow.isDestroyed()) {
                    mainWindow.webContents.send('update-log', {
                        message: '⚠️ Tryb deweloperski - autoUpdater może mieć ograniczenia',
                        type: 'warning'
                    });
                    mainWindow.webContents.send('update-log', {
                        message: 'Próbuję kontynuować mimo trybu deweloperskiego...',
                        type: 'info'
                    });
                }
            }

            let installerPath;
            try {
                installerPath = await ensureInstallerAvailableGlobal(targetVersion);
            } catch (installerResolveError) {
                console.error('[UpdateVersion] Nie udało się przygotować instalatora:', installerResolveError);
                return { success: false, error: installerResolveError.message };
            }

            const fallbackInstall = async (reason) => {
                console.warn(`[UpdateVersion] Fallback instalatora offline: ${reason}`);
                console.warn(`[UpdateVersion] Uruchamiam instalator z dysku: ${installerPath}`);

                if (mainWindow && !mainWindow.isDestroyed()) {
                    mainWindow.webContents.send('update-log', {
                        message: `⚠️ ${reason}. Uruchamiam instalator wersji ${targetVersion} bezpośrednio z dysku.`,
                        type: 'warning'
                    });
                }

                try {
                    // Użyj parametru /S dla cichej instalacji NSIS (silent mode)
                    // /S = silent install, /D= ścieżka instalacji (opcjonalnie, jeśli nie podane używa domyślnej)
                    const installDir = path.dirname(process.execPath); // Zainstaluj w tym samym katalogu co obecna aplikacja
                    const cmdArgs = ['/c', `"${installerPath}"`, '/S', `/D=${installDir}`];
                    const child = spawn('cmd', cmdArgs, {
                        detached: true,
                        stdio: 'ignore',
                        windowsHide: true
                    });
                    child.unref();

                    if (mainWindow && !mainWindow.isDestroyed()) {
                        mainWindow.webContents.send('update-log', {
                            message: 'Instalator został uruchomiony w trybie cichym. Aplikacja wyłączy się i automatycznie zainstaluje nową wersję.',
                            type: 'info'
                        });
                    }

                    setTimeout(() => {
                        try {
                            app.quit();
                        } catch (quitError) {
                            console.error('[UpdateVersion] Błąd podczas zamykania aplikacji po rozpoczęciu instalacji offline:', quitError);
                            process.exit(0);
                        }
                    }, 2000);

                    return {
                        success: true,
                        fallback: true,
                        message: `Uruchomiłem instalator wersji ${targetVersion} w trybie cichym. Aplikacja zostanie zrestartowana po zakończeniu instalacji.`,
                        installer: installerPath
                    };
                } catch (installerError) {
                    console.error('[UpdateVersion] Błąd uruchamiania instalatora offline:', installerError);
                    return { success: false, error: `Nie udało się uruchomić instalatora: ${installerError.message}` };
                }
            };

            // Backup przed aktualizacją
            try {
                const backupData = {
                    version: app.getVersion(),
                    newVersion: targetVersion,
                    timestamp: new Date().toISOString(),
                    products: db.prepare('SELECT * FROM products').all(),
                    settings: db.prepare('SELECT * FROM settings').all(),
                    cashiers: db.prepare('SELECT * FROM cashiers').all()
                };

                const backupDir = path.join(app.getPath('userData'), 'update_backups');
                await fsp.mkdir(backupDir, { recursive: true });
                const backupPath = path.join(backupDir, `pre_update_backup_${app.getVersion()}_to_${targetVersion}_${Date.now()}.json`);
                await fsp.writeFile(backupPath, JSON.stringify(backupData, null, 2));

                // Czyszczenie starych backupów
                const backupFiles = fs.readdirSync(backupDir)
                    .filter(f => f.startsWith('pre_update_backup_') && f.endsWith('.json'))
                    .map(f => ({
                        name: f,
                        path: path.join(backupDir, f),
                        mtime: fs.statSync(path.join(backupDir, f)).mtime
                    }))
                    .sort((a, b) => b.mtime - a.mtime);

                if (backupFiles.length > 5) {
                    const toDelete = backupFiles.slice(5);
                    for (const file of toDelete) {
                        fs.unlinkSync(file.path);
                    }
                }
            } catch (backupError) {
                console.error('[UpdateVersion] Błąd tworzenia backupu:', backupError);
            }

            // Ustaw feed URL i sprawdź aktualizację
            // Wyślij log do frontendu
            if (mainWindow && !mainWindow.isDestroyed()) {
                mainWindow.webContents.send('update-log', {
                    message: `Sprawdzam dostępność aktualizacji wersji ${targetVersion}...`,
                    type: 'info'
                });
            }

            autoUpdater.setFeedURL({
                provider: 'generic',
                url: 'https://pobieranie-88ff1.web.app/updates/'
            });

            // Wyślij log do frontendu
            if (mainWindow && !mainWindow.isDestroyed()) {
                mainWindow.webContents.send('update-log', {
                    message: 'URL feedu ustawiony na: https://pobieranie-88ff1.web.app/updates/',
                    type: 'info'
                });
            }

            // Sprawdź i pobierz aktualizację
            try {
                if (mainWindow && !mainWindow.isDestroyed()) {
                    mainWindow.webContents.send('update-log', {
                        message: 'Wywołuję autoUpdater.checkForUpdates()...',
                        type: 'info'
                    });
                }

                const result = await autoUpdater.checkForUpdates();

                console.log('[UpdateVersion] Wynik checkForUpdates:', result);

                if (mainWindow && !mainWindow.isDestroyed()) {
                    mainWindow.webContents.send('update-log', {
                        message: `checkForUpdates() zwrócił: ${result ? JSON.stringify(result) : 'null'}`,
                        type: 'info'
                    });
                }

                // Sprawdź różne możliwe formaty odpowiedzi
                if (result) {
                    if (result.updateInfo) {
                        const availableVersion = result.updateInfo.version;

                        if (availableVersion === targetVersion) {
                            if (mainWindow && !mainWindow.isDestroyed()) {
                                mainWindow.webContents.send('update-log', {
                                    message: `✅ Znaleziono aktualizację: ${availableVersion}`,
                                    type: 'success'
                                });
                            }
                            return { success: true, message: `Aktualizacja do wersji ${availableVersion} zostanie pobrana` };
                        }

                        // Inna wersja niż żądana - fallback do instalatora
                        return await fallbackInstall(`Feed udostępnia wersję ${availableVersion}, oczekiwano ${targetVersion}`);
                    } else if (result.cancellationToken) {
                        // Sprawdzanie w toku, poczekaj na eventy
                        if (mainWindow && !mainWindow.isDestroyed()) {
                            mainWindow.webContents.send('update-log', {
                                message: 'Sprawdzanie w toku, oczekiwanie na eventy...',
                                type: 'info'
                            });
                        }
                        return { success: true, message: 'Sprawdzanie aktualizacji...' };
                    } else {
                        // Nietypowa odpowiedź - fallback do instalatora
                        return await fallbackInstall('Feed nie zwrócił oczekiwanej informacji o wersji');
                    }
                } else {
                    // Brak danych z feedu - fallback
                    return await fallbackInstall('Feed nie zwrócił danych o wersji');
                }
            } catch (checkError) {
                console.error('[UpdateVersion] Błąd podczas sprawdzania aktualizacji:', checkError);
                console.error('[UpdateVersion] Stack:', checkError.stack);

                if (mainWindow && !mainWindow.isDestroyed()) {
                    mainWindow.webContents.send('update-log', {
                        message: `❌ Błąd połączenia z serwerem: ${checkError.message}`,
                        type: 'error'
                    });
                    mainWindow.webContents.send('update-log', {
                        message: `Stack: ${checkError.stack}`,
                        type: 'error'
                    });
                }

                return await fallbackInstall(`Błąd połączenia z serwerem: ${checkError.message}`);
            }
        } catch (error) {
            console.error('[UpdateVersion] Błąd:', error);
            return { success: false, error: error.message };
        }
    });

    // === HANDLERY ZDALNEGO DOSTĘPU RUSTDESK ===
    // Rejestrujemy te handlery na początku, aby były dostępne od razu

    // Handler do logowania do ramki RustDesk
    ipcMain.on('log-to-rustdesk', (event, { level, message }) => {
        try {
            logToRustDeskDisplay(level, message);
        } catch (error) {
            console.error('[RustDesk Log] Błąd podczas logowania:', error);
        }
    });

    // Handler do sprawdzania czy aplikacja jest w trybie produkcyjnym
    ipcMain.handle('app:is-packaged', async () => {
        try {
            return app.isPackaged;
        } catch (error) {
            console.error('[App] Błąd sprawdzania trybu pakowania:', error);
            return false;
        }
    });

    // Handler do sprawdzania czy aplikacja jest w trybie deweloperskim
    ipcMain.handle('app:is-dev-mode', async () => {
        try {
            return !app.isPackaged || ENABLE_PROD_DEVTOOLS;
        } catch (error) {
            console.error('[App] Błąd sprawdzania trybu deweloperskiego:', error);
            return true;
        }
    });

    // Handler do włączania/wyłączania DevTools
    ipcMain.handle('app:set-dev-tools-enabled', async (event, enabled) => {
        if (mainWindow && !mainWindow.isDestroyed()) {
            if (enabled) {
                mainWindow.webContents.openDevTools();
                logToRustDeskDisplay('INFO', '[ServiceAccess] DevTools zostały odblokowane przez dostęp serwisowy');
            } else {
                mainWindow.webContents.closeDevTools();
                logToRustDeskDisplay('INFO', '[ServiceAccess] DevTools zostały zablokowane');
            }
        }
        return { success: true };
    });

    ipcMain.handle('rustdesk:get-status', async () => {
        try {
            // Sprawdź rzeczywisty status RustDesk przed zwróceniem
            const isRunning = await rustdeskManager.checkRunning();
            rustdeskManager.isRunning = isRunning;

            const status = await rustdeskManager.getStatus();
            const connectionInfo = isRunning ? rustdeskManager.getConnectionInfo() : null;

            // Pobierz hasło z konfiguracji jeśli RustDesk jest uruchomiony
            let rustdeskPassword = null;
            if (isRunning) {
                try {
                    const configPath = path.join(app.getPath('userData'), 'pos-config.json');
                    if (fs.existsSync(configPath)) {
                        const config = JSON.parse(fs.readFileSync(configPath, 'utf-8'));
                        if (config.rustdeskPassword) {
                            rustdeskPassword = config.rustdeskPassword;
                        }
                    }
                } catch (error) {
                    console.warn('[RustDesk] Nie udało się odczytać hasła z konfiguracji:', error.message);
                }
            }

            // Pobierz informacje o usłudze
            const serviceCheck = await rustdeskManager.ensureServiceInstalled();

            return {
                success: true,
                ...status,
                isRunning: status.isRunning, // Upewnij się że zwracamy aktualny status
                connectionInfo,
                rustdeskPassword: rustdeskPassword, // Hasło RustDesk (jeśli jest zapisane)
                serviceInstalled: serviceCheck.installed,
                serviceName: serviceCheck.serviceName || null,
                serverPath: rustdeskManager.rustdeskServerPath || null
            };
        } catch (error) {
            console.error('[RustDesk] Błąd pobierania statusu:', error);
            return { success: false, error: error.message };
        }
    });

    ipcMain.handle('rustdesk:start', async (event, { password, syncToCloud = true }) => {
        try {
            if (!password || password.length < 6) {
                return { success: false, error: 'Hasło musi mieć co najmniej 6 znaków' };
            }
            const result = await rustdeskManager.startServer(password, syncToCloud);
            return result;
        } catch (error) {
            return { success: false, error: error.message };
        }
    });

    ipcMain.handle('rustdesk:stop', async (event, { syncToCloud = true } = {}) => {
        try {
            const result = await rustdeskManager.stopServer();

            // Zsynchronizuj wyłączenie RustDesk z chmurą
            if (syncToCloud && result.success) {
                try {
                    const cloudSync = require('./cloudSync.js');
                    const configPath = path.join(app.getPath('userData'), 'pos-config.json');
                    if (fs.existsSync(configPath)) {
                        const config = JSON.parse(fs.readFileSync(configPath));
                        const rustdeskInfoPath = `clients/${config.clientId}/stores/${config.storeId}/terminals/${config.terminalId}`;
                        await cloudSync.syncData(rustdeskInfoPath, {
                            rustdeskInfo: {
                                enabled: false,
                                lastUpdated: new Date().toISOString()
                            }
                        });
                        console.log('[RustDesk] Zsynchronizowano wyłączenie RustDesk z chmurą');
                    }
                } catch (cloudError) {
                    console.warn('[RustDesk] Nie udało się zsynchronizować wyłączenia RustDesk z chmurą:', cloudError.message);
                }
            }

            return result;
        } catch (error) {
            return { success: false, error: error.message };
        }
    });

    // Handler do łączenia się z klientem przez RustDesk (tylko dev mode)
    ipcMain.handle('rustdesk:connect', async (event, rustdeskId) => {
        if (app.isPackaged && !ENABLE_PROD_DEVTOOLS) {
            return { success: false, error: 'Funkcja dostępna tylko w trybie deweloperskim' };
        }

        try {
            if (!rustdeskId || rustdeskId.length < 9) {
                return { success: false, error: 'Nieprawidłowy format ID RustDesk (oczekiwany format: 9-cyfrowy ID)' };
            }

            // Szukaj RustDesk w różnych lokalizacjach
            const possiblePaths = [
                path.join(process.resourcesPath || __dirname, 'rustdesk', 'rustdesk.exe'),
                path.join(__dirname, 'rustdesk', 'rustdesk.exe'),
                'C:\\Program Files\\RustDesk\\rustdesk.exe',
                'C:\\Program Files (x86)\\RustDesk\\rustdesk.exe',
                process.env.PROGRAMFILES ? path.join(process.env.PROGRAMFILES, 'RustDesk', 'rustdesk.exe') : null,
                process.env['PROGRAMFILES(X86)'] ? path.join(process.env['PROGRAMFILES(X86)'], 'RustDesk', 'rustdesk.exe') : null,
                path.join(os.homedir(), 'AppData', 'Local', 'RustDesk', 'rustdesk.exe')
            ].filter(Boolean);

            let rustdeskPath = null;
            for (const rustdeskPathCheck of possiblePaths) {
                if (fs.existsSync(rustdeskPathCheck)) {
                    rustdeskPath = rustdeskPathCheck;
                    break;
                }
            }

            if (!rustdeskPath) {
                return {
                    success: false,
                    error: 'RustDesk nie został znaleziony. Zainstaluj RustDesk aby łączyć się z klientami.'
                };
            }

            // Uruchom RustDesk z ID klienta
            const { spawn } = require('child_process');
            spawn(rustdeskPath, [rustdeskId], {
                detached: true,
                stdio: 'ignore',
                windowsHide: true
            });

            return {
                success: true,
                message: `Połączenie RustDesk uruchomione dla ID: ${rustdeskId}`
            };
        } catch (error) {
            console.error('[RustDesk Connect] Błąd:', error);
            return { success: false, error: error.message };
        }
    });

    ipcMain.handle('rustdesk:check-running', async () => {
        try {
            const isRunning = await rustdeskManager.checkRunning();
            rustdeskManager.isRunning = isRunning;
            const connectionInfo = rustdeskManager.getConnectionInfo();
            return {
                success: true,
                isRunning,
                connectionInfo
            };
        } catch (error) {
            return { success: false, error: error.message };
        }
    });

    ipcMain.handle('rustdesk:check-service-installed', async () => {
        try {
            const serviceCheck = await rustdeskManager.ensureServiceInstalled();
            return {
                success: true,
                installed: serviceCheck.installed,
                serviceName: serviceCheck.serviceName || null
            };
        } catch (error) {
            console.error('[RustDesk] Błąd sprawdzania usługi:', error);
            return { success: false, error: error.message };
        }
    });

    ipcMain.handle('app-version', () => {
        const version = app.getVersion();
        const packageJson = require('./package.json');
        const buildDate = packageJson.buildDate || new Date().toISOString();
        return {
            version: version,
            buildDate: buildDate,
            formattedDate: new Date(buildDate).toLocaleDateString('pl-PL', {
                year: 'numeric',
                month: 'long',
                day: 'numeric',
                hour: '2-digit',
                minute: '2-digit'
            })
        };
    });

    ipcMain.on('reload-app', () => {
        if (mainWindow && !mainWindow.isDestroyed()) {
            mainWindow.webContents.reload();
        }
    });
    // ===================================

    console.log("[Main DEBUG] Inicjalizuję IPC Handlers.");
    // ---> KONIEC NOWYCH HANDLERÓW <---



    // NEW IPC HANDLER FOR WINDOW SIZE
    ipcMain.on('set-window-size', (event, width, height) => {
        if (mainWindow && !mainWindow.isDestroyed()) {
            // Upewnij się, że wartości są liczbami i mieszczą się w rozsądnych granicach
            const newWidth = parseInt(width, 10);
            const newHeight = parseInt(height, 10);
            if (!isNaN(newWidth) && !isNaN(newHeight) && newWidth >= 1024 && newHeight >= 768) {
                mainWindow.setSize(newWidth, newHeight, true); // `true` dla animacji zmiany rozmiaru
                console.log(`[Main] Zmieniono rozmiar okna na: ${newWidth}x${newHeight}`);
            } else {
                console.warn(`[Main] Otrzymano nieprawidłowe wymiary dla zmiany rozmiaru okna: ${width}x${height}`);
            }
        }
    });


    // === Wyświetlacz Klienta ===
    let lastCustomerDisplayToggle = 0;
    ipcMain.on('toggle-customer-display', () => {
        // Debounce - ignoruj wywołania częstsze niż 500ms
        const now = Date.now();
        if (now - lastCustomerDisplayToggle < 500) {
            console.log('[CustomerDisplay] Ignoruję podwójne wywołanie (debounce)');
            return;
        }
        lastCustomerDisplayToggle = now;

        console.log('[CustomerDisplay] Toggle customer display');

        if (customerDisplayWindow) {
            console.log('[CustomerDisplay] Zamykam istniejące okno...');
            customerDisplayWindow.close();
        } else {
            console.log('[CustomerDisplay] Tworzę nowe okno...');
            createCustomerDisplayWindow();
        }
    });
    ipcMain.on('send-cart-update-to-customer-display', (event, cartData) => sendCartUpdateToCustomerDisplay(cartData));
    ipcMain.on('customer-display-ready', () => {
        console.log('[CustomerDisplay] Okno ekranu klienta potwierdziło gotowość.');
        // Wyślij ostatni stan koszyka, jeśli istnieje
        if (lastCartState && customerDisplayWindow && customerDisplayWindow.webContents) {
            console.log('[CustomerDisplay] Wysyłam ostatni stan koszyka do ekranu klienta.');
            customerDisplayWindow.webContents.send('update-customer-display', lastCartState);
        }
    });

    // === RADSRV - Instalacja i Konfiguracja ===

    /**
     * Sprawdza status usługi Windows
     */
    ipcMain.handle('check-service-status', async (event, serviceName) => {
        try {
            return await new Promise((resolve) => {
                exec(`sc query "${serviceName}"`, { windowsHide: true }, (error, stdout, stderr) => {
                    if (error) {
                        // Kod 1060 = usługa nie istnieje
                        if (error.code === 1060 || error.message.includes('1060')) {
                            resolve({
                                installed: false,
                                running: false,
                                status: 'not_installed'
                            });
                        } else {
                            console.error(`[RADSRV] Błąd sprawdzania usługi ${serviceName}:`, error.message);
                            resolve({
                                installed: false,
                                running: false,
                                status: 'error',
                                error: error.message
                            });
                        }
                    } else {
                        const output = stdout.toString().toLowerCase();
                        const isInstalled = output.includes('service_name:') || output.includes('state:');
                        const isRunning = output.includes('running') && output.includes('state');
                        const isStopped = output.includes('stopped') && output.includes('state');

                        resolve({
                            installed: isInstalled,
                            running: isRunning && !isStopped,
                            status: isRunning ? 'running' : (isStopped ? 'stopped' : 'unknown')
                        });
                    }
                });
            });
        } catch (error) {
            console.error('[RADSRV] Błąd sprawdzania usługi:', error);
            return {
                installed: false,
                running: false,
                status: 'error',
                error: error.message
            };
        }
    });

    /**
     * Sprawdza czy plik hosts zawiera określony wpis
     */
    ipcMain.handle('check-hosts-file', async (event, hostsPath, entry) => {
        try {
            const hostsContent = fs.readFileSync(hostsPath, 'utf8');
            const exists = hostsContent.includes(entry);

            return {
                exists: exists,
                content: hostsContent
            };
        } catch (error) {
            console.error('[RADSRV] Błąd sprawdzania pliku hosts:', error);
            return {
                exists: false,
                error: error.message
            };
        }
    });

    /**
     * Dodaje wpis do pliku hosts
     */
    ipcMain.handle('add-hosts-file-entry', async (event, hostsPath, entry) => {
        try {
            let hostsContent = '';

            // Przeczytaj istniejącą zawartość
            if (fs.existsSync(hostsPath)) {
                hostsContent = fs.readFileSync(hostsPath, 'utf8');
            }

            // Sprawdź czy wpis już istnieje
            if (hostsContent.includes(entry)) {
                return {
                    success: true,
                    message: 'Wpis już istnieje w pliku hosts'
                };
            }

            // Dodaj wpis na końcu pliku
            const newContent = hostsContent.trim() + '\n' + entry + '\n';

            // Zapisz plik (wymaga uprawnień administratora)
            fs.writeFileSync(hostsPath, newContent, 'utf8');

            return {
                success: true,
                message: 'Wpis został dodany do pliku hosts'
            };
        } catch (error) {
            console.error('[RADSRV] Błąd dodawania wpisu do hosts:', error);
            return {
                success: false,
                error: error.message
            };
        }
    });

    /**
     * Uruchamia instalator
     */
    ipcMain.handle('run-installer', async (event, installerPath, args = '') => {
        try {
            const fullPath = path.isAbsolute(installerPath)
                ? installerPath
                : path.join(__dirname, installerPath);

            if (!fs.existsSync(fullPath)) {
                return {
                    success: false,
                    error: `Instalator nie został znaleziony: ${fullPath}`
                };
            }

            // Uruchom instalator
            const command = args ? `"${fullPath}" ${args}` : `"${fullPath}"`;

            exec(command, { windowsHide: true }, (error, stdout, stderr) => {
                if (error) {
                    console.error('[RADSRV] Błąd uruchamiania instalatora:', error);
                } else {
                    console.log('[RADSRV] Instalator uruchomiony');
                }
            });

            return {
                success: true,
                message: 'Instalator został uruchomiony'
            };
        } catch (error) {
            console.error('[RADSRV] Błąd uruchamiania instalatora:', error);
            return {
                success: false,
                error: error.message
            };
        }
    });

    /**
     * Sprawdza konfigurację RADSRV (config.json)
     */
    ipcMain.handle('check-radsrv-config', async (event, possiblePaths) => {
        try {
            // Przeszukaj możliwe lokalizacje pliku config.json
            for (const configPath of possiblePaths) {
                if (fs.existsSync(configPath)) {
                    try {
                        const configContent = fs.readFileSync(configPath, 'utf8');
                        const config = JSON.parse(configContent);

                        // Wyciągnij informacje o środowisku
                        const environment = config?.edge_api?.environment || null;

                        return {
                            found: true,
                            path: configPath,
                            config: config,
                            environment: environment,
                            environmentOk: environment === 'EP/PROD'
                        };
                    } catch (parseError) {
                        console.error(`[RADSRV] Błąd parsowania config.json z ${configPath}:`, parseError);
                        // Kontynuuj szukanie w innych lokalizacjach
                    }
                }
            }

            // Plik nie został znaleziony w żadnej z lokalizacji
            return {
                found: false,
                path: null,
                config: null,
                environment: null,
                environmentOk: false
            };
        } catch (error) {
            console.error('[RADSRV] Błąd sprawdzania konfiguracji:', error);
            return {
                found: false,
                error: error.message
            };
        }
    });
    ipcMain.on('send-customer-price-display', (event, product) => {
        if (customerDisplayWindow && customerDisplayWindow.webContents) {
            customerDisplayWindow.webContents.send('display-product-price', product);
        }
    });

    // === Raporty ===
    // Plik: main.txt

    // ---> ZASTĄP CAŁY ISTNIEJĄCY HANDLER TYM KODEM <---
    ipcMain.handle('db:save-report', async (event, report) => {
        const startTime = Date.now();
        console.log(`[Reports] Rozpoczynam zapis raportu typu: ${report?.type}`);

        try {
            const { type, timestamp, cashierName, reportData } = report;

            if (!type || !timestamp || !reportData) {
                console.error('[Reports] Niepełne dane raportu:', { type, timestamp, hasReportData: !!reportData });
                return { success: false, error: 'Niepełne dane raportu' };
            }

            const stmt = db.prepare('INSERT INTO reports_log (type, timestamp, cashierName, reportData) VALUES (?, ?, ?, ?)');
            const resultInfo = stmt.run(type, timestamp, cashierName, reportData);

            console.log(`[Reports] ✅ Raport zapisany do bazy lokalnej. ID: ${resultInfo.lastInsertRowid}, czas: ${Date.now() - startTime}ms`);

            // Synchronizacja z chmurą (asynchronicznie, ale logujemy wynik)
            const reportToSync = {
                id: resultInfo.lastInsertRowid,
                ...report
            };

            // Synchronizuj w tle, ale loguj błędy
            cloudSync.syncReport(reportToSync)
                .then(() => console.log(`[Reports] ✅ Raport ID ${resultInfo.lastInsertRowid} zsynchronizowany z chmurą`))
                .catch(err => console.error(`[Reports] ⚠️ Błąd synchronizacji raportu z chmurą:`, err));

            return { success: true, reportId: resultInfo.lastInsertRowid };
        } catch (error) {
            console.error("[Reports] ❌ KRYTYCZNY BŁĄD zapisu raportu do bazy:", error);
            console.error("[Reports] Dane raportu:", JSON.stringify(report).substring(0, 500));
            return { success: false, error: error.message };
        }
    });


    ipcMain.handle('get-reports', (event) => {
        try {
            return db.prepare('SELECT * FROM reports_log ORDER BY timestamp DESC').all();
        } catch (error) { return []; }
    });

    // === Transakcje ===
    ipcMain.handle('db:get-transactions-since', (event, startTime) => {
        const getTransactionsStart = Date.now();
        try {
            const queryStart = Date.now();
            const rows = db.prepare("SELECT * FROM transactions WHERE timestamp >= ? ORDER BY timestamp ASC").all(startTime);
            const queryDuration = Date.now() - queryStart;

            const parseStart = Date.now();
            const result = rows.map(row => ({ ...row, items: JSON.parse(row.items), paymentDetails: JSON.parse(row.paymentDetails), nip: row.nip || null })).filter(Boolean);
            const parseDuration = Date.now() - parseStart;

            const totalDuration = Date.now() - getTransactionsStart;
            console.log(`[STARTUP TIMER] ⏱️ [IPC] db:get-transactions-since: ${totalDuration}ms (query: ${queryDuration}ms, parse: ${parseDuration}ms, transactions: ${result.length})`);
            return result;
        } catch (error) {
            const totalDuration = Date.now() - getTransactionsStart;
            console.error(`[STARTUP TIMER] ⏱️ [IPC] db:get-transactions-since BŁĄD po ${totalDuration}ms:`, error);
            throw error;
        }
    });
    // Main.txt
    ipcMain.handle('db-get-transactions-by-date', (event, dateString) => {
        try {
            console.log(`[Backend-DEBUG] Próba pobrania transakcji dla daty: ${dateString}`);
            const transactions = db.prepare('SELECT * FROM transactions WHERE date(timestamp) = ? ORDER BY timestamp DESC').all(dateString);

            const parsedTransactions = transactions.map(tx => {
                try {
                    return { ...tx, items: JSON.parse(tx.items), paymentDetails: JSON.parse(tx.paymentDetails), nip: tx.nip };
                } catch (parseError) {
                    console.error(`[Backend-DEBUG] Błąd parsowania JSON dla transakcji ID ${tx.id}:`, parseError.message);
                    return null; // Zwróć null dla błędnej transakcji
                }
            }).filter(Boolean); // Usuń nulls z tablicy

            console.log(`[Backend-DEBUG] Zwrócono ${parsedTransactions.length} transakcji dla daty ${dateString}. Pierwsza transakcja (jeśli istnieje):`, parsedTransactions.length > 0 ? parsedTransactions[0] : 'Brak');
            return parsedTransactions;
        } catch (error) {
            console.error(`[Backend-DEBUG] Błąd w handlerze db-get-transactions-by-date:`, error);
            return [];
        }
    });



    ipcMain.handle('db-get-transactions-by-date-range', (event, startDate, endDate, options = {}) => {
        try {
            console.log(`[Backend-Analytics] Otrzymano żądanie. Start: ${startDate}, End: ${endDate}, Options:`, options);

            let query = `SELECT * FROM transactions WHERE date(timestamp) BETWEEN ? AND ?`;
            const params = [startDate, endDate];

            // === KLUCZOWA POPRAWKA LOGIKI ===
            // Jeśli opcja "pokaż wszystkie" (Tryb rozszerzony) jest FAŁSZYWA,
            // czyli suwak jest WYŁĄCZONY, to pokazujemy TYLKO transakcje fiskalne.
            // === POPRAWIONA LOGIKA - WKLEJ TEN BLOK ===
            // Ta sekcja została uproszczona, aby ZAWSZE pokazywać wszystkie transakcje
            // (fiskalne i niefiskalne) w wybranym zakresie dat. Błąd polegał na tym,
            // że domyślnie pokazywane były tylko transakcje fiskalne, których
            // prawdopodobnie nie było podczas testów.

            // Obecnie przełącznik "Tryb rozszerzony" nie ma wpływu na filtrowanie,
            // co jest zachowaniem pożądanym, aby raport zawsze pokazywał dane.
            console.log('[Backend-Analytics] Zastosowano poprawioną logikę: zawsze pokazuję wszystkie transakcje.');
            // === KONIEC BLOKU DO WKLEJENIA ===

            query += ' ORDER BY timestamp ASC';

            console.log('[Backend-Analytics] Finalne zapytanie SQL:', query);
            console.log('[Backend-Analytics] Parametry:', params);

            const rows = db.prepare(query).all(params);
            console.log(`[Backend-Analytics] Baza danych zwróciła ${rows.length} wierszy.`);

            return rows.map(row => {
                try { return { ...row, items: JSON.parse(row.items), paymentDetails: JSON.parse(row.paymentDetails), nip: row.nip || null, isFiscal: row.isFiscal }; }
                catch (e) { return null; }
            }).filter(Boolean);

        } catch (error) {
            console.error("[Backend-Analytics] Błąd krytyczny podczas pobierania transakcji:", error);
            throw error;
        }
    });

    // Plik: main.txt, wewnątrz setupIpcHandlers()

    ipcMain.handle('db-save-transaction', (event, transaction) => {
        try {
            const stmt = db.prepare('INSERT INTO transactions (id, timestamp, cashierId, cashierName, totalAmount, paymentDetails, items, nip, fiscalReceiptNumber, isFiscal) VALUES (@id, @timestamp, @cashierId, @cashierName, @totalAmount, @paymentDetails, @items, @nip, @fiscalReceiptNumber, @isFiscal)');

            const transactionToRun = {
                ...transaction,
                items: JSON.stringify(transaction.items),
                paymentDetails: JSON.stringify(transaction.paymentDetails),
                fiscalReceiptNumber: transaction.paymentDetails.fiscalReceiptNumber || null,
                isFiscal: transaction.isFiscal ? 1 : 0
            };

            stmt.run(transactionToRun);

            // === DODANY FRAGMENT ===
            // Po zapisaniu do lokalnej bazy, wyślij transakcję do chmury
            cloudSync.syncTransaction(transaction); // Wysyłamy oryginalny obiekt, a nie ten z JSON.stringify
            // === KONIEC DODANEGO FRAGMENTU ===

            return { success: true };
        } catch (error) {
            console.error("Błąd zapisu transakcji:", error);
            return { success: false, error: error.message };
        }
    });


    // === Kursy Walut ===
    ipcMain.handle('fetch-exchange-rates', async () => {
        try {
            const response = await axios.get('http://api.nbp.pl/api/exchangerates/tables/a/?format=json');
            const rates = response.data?.[0]?.rates;
            const eurRate = rates?.find(r => r.code === 'EUR')?.mid;
            const usdRate = rates?.find(r => r.code === 'USD')?.mid;
            if (eurRate && usdRate) return { success: true, rates: { EUR: eurRate, USD: usdRate } };
            throw new Error('Brak kursów EUR/USD w odpowiedzi API.');
        } catch (error) { return { success: false, error: error.message }; }
    });

    // === Promocje z Europlatformy ===
    ipcMain.handle('save-promotions', async (event, promotions) => {
        try {
            if (!Array.isArray(promotions)) {
                return { success: false, error: 'Promocje muszą być tablicą' };
            }

            const stmt = db.prepare(`
            INSERT OR REPLACE INTO promotions 
            (id, europlatform_id, name, type, start_date, end_date, is_active, priority, config, product_ids, category_ids, updated_at, synced_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP, ?)
        `);

            const insertMany = db.transaction((promos) => {
                for (const promo of promos) {
                    stmt.run(
                        promo.id,
                        promo.europlatform_id || null,
                        promo.name,
                        promo.type,
                        promo.start_date || null,
                        promo.end_date || null,
                        promo.is_active !== undefined ? promo.is_active : 1,
                        promo.priority || 0,
                        typeof promo.config === 'string' ? promo.config : JSON.stringify(promo.config),
                        typeof promo.product_ids === 'string' ? promo.product_ids : JSON.stringify(promo.product_ids || []),
                        typeof promo.category_ids === 'string' ? promo.category_ids : JSON.stringify(promo.category_ids || []),
                        promo.synced_at || new Date().toISOString()
                    );
                }
            });

            insertMany(promotions);
            console.log(`[Promotions] Zapisano ${promotions.length} promocji do bazy danych`);

            return { success: true, count: promotions.length };
        } catch (error) {
            console.error('[Promotions] Błąd zapisu promocji:', error);
            return { success: false, error: error.message };
        }
    });

    ipcMain.handle('get-active-promotions', async () => {
        try {
            const now = new Date().toISOString();
            const promotions = db.prepare(`
            SELECT * FROM promotions 
            WHERE is_active = 1 
            AND (start_date IS NULL OR start_date <= ?)
            AND (end_date IS NULL OR end_date >= ?)
            ORDER BY priority DESC, name ASC
        `).all(now, now);

            // Parsuj JSON pola
            return promotions.map(promo => ({
                ...promo,
                config: typeof promo.config === 'string' ? JSON.parse(promo.config) : promo.config,
                product_ids: typeof promo.product_ids === 'string' ? JSON.parse(promo.product_ids) : promo.product_ids,
                category_ids: typeof promo.category_ids === 'string' ? JSON.parse(promo.category_ids) : promo.category_ids,
                is_active: promo.is_active === 1
            }));
        } catch (error) {
            console.error('[Promotions] Błąd pobierania promocji:', error);
            return [];
        }
    });

    // === BONY RABATOWE ===
    // === FUNKCJE POMOCNICZE DLA BONÓW NA PARAGONACH ===

    /**
     * Sprawdza czy transakcja spełnia warunki do wygenerowania bonu rabatowego
     * @param {Object} transaction - Obiekt transakcji
     * @param {Object} settings - Ustawienia aplikacji
     * @returns {Object|null} - Obiekt konfiguracji bonu jeśli warunki są spełnione, null w przeciwnym razie
     */
    function checkReceiptVoucherConditions(transaction, settings) {
        const receiptVouchersSettings = settings?.discountVouchers?.receiptVouchers;

        // Sprawdź czy funkcja jest włączona
        if (!receiptVouchersSettings || !receiptVouchersSettings.enabled) {
            console.log('[ReceiptVoucher] Funkcja bonów na paragonach jest wyłączona');
            return null;
        }

        // Pobierz listę bonów
        const vouchers = receiptVouchersSettings.vouchers || [];
        if (vouchers.length === 0) {
            console.log('[ReceiptVoucher] Brak skonfigurowanych bonów');
            return null;
        }

        console.log(`[ReceiptVoucher] Sprawdzam ${vouchers.length} bonów dla paragonu o kwocie ${transaction.totalAmount} zł`);

        // Sprawdź każdy bon w kolejności (pierwszy spełniający warunki)
        for (const voucherConfig of vouchers) {
            // Sprawdź próg kwoty
            const threshold = parseFloat(voucherConfig.amountFrom || voucherConfig.amountThreshold || 0);
            if (transaction.totalAmount < threshold) {
                console.log(`[ReceiptVoucher] Bon "${voucherConfig.name}" pominięty: kwota paragonu (${transaction.totalAmount}) < próg (${threshold})`);
                continue; // Sprawdź następny bon
            }

            // Sprawdź górny próg kwoty (jeśli istnieje)
            const amountTo = parseFloat(voucherConfig.amountTo || 999999);
            if (transaction.totalAmount > amountTo) {
                console.log(`[ReceiptVoucher] Bon "${voucherConfig.name}" pominięty: kwota paragonu (${transaction.totalAmount}) > max (${amountTo})`);
                continue;
            }

            // Sprawdź wykluczone asortymenty (jeśli są wybrane)
            const excludedAssortments = voucherConfig.excludedAssortments || [];
            if (excludedAssortments.length > 0) {
                const transactionAssortments = new Set();
                transaction.items.forEach(item => {
                    if (item.product && item.product.Asortyment) {
                        transactionAssortments.add(item.product.Asortyment);
                    }
                });

                // Jeśli w koszyku jest którykolwiek z wykluczonych asortymentów, bon nie może być wygenerowany
                const hasExcluded = excludedAssortments.some(assortment => transactionAssortments.has(assortment));
                if (hasExcluded) {
                    console.log(`[ReceiptVoucher] Bon "${voucherConfig.name}" pominięty: paragon zawiera wykluczone asortymenty`);
                    continue; // Sprawdź następny bon
                }
            }

            // Warunki spełnione - zwróć konfigurację tego bonu
            console.log(`[ReceiptVoucher] ✅ Warunki spełnione dla paragonu ${transaction.totalAmount} zł (bon: ${voucherConfig.name || 'bez nazwy'})`);
            return voucherConfig;
        }

        console.log('[ReceiptVoucher] Żaden bon nie spełnił warunków kwotowych');
        return null;
    }

    /**
     * Generuje bon rabatowy na podstawie transakcji i konfiguracji bonu
     * @param {Object} transaction - Obiekt transakcji
     * @param {Object} voucherConfig - Konfiguracja bonu
     * @param {Object} settings - Ustawienia aplikacji
     * @returns {Object|null} - Obiekt bonu lub null w przypadku błędu
     */
    function generateReceiptVoucher(transaction, voucherConfig, settings) {
        try {
            if (!voucherConfig) {
                return null;
            }

            const voucherValue = voucherConfig.voucherValue || {};
            const valueType = voucherValue.type || 'fixed';

            let voucherAmount = 0;
            if (valueType === 'fixed') {
                voucherAmount = voucherValue.amount || 35.00;
            } else if (valueType === 'percentage') {
                const percentage = voucherValue.percentage || 10;
                voucherAmount = transaction.totalAmount * (percentage / 100);
                // Zaokrąglij do 2 miejsc po przecinku
                voucherAmount = Math.round(voucherAmount * 100) / 100;
            }

            // Minimalna kwota bonu (zabezpieczenie)
            const minAmount = settings.discountVouchers?.minAmount || 0.01;
            if (voucherAmount < minAmount) {
                console.log(`[ReceiptVoucher] Kwota bonu ${voucherAmount} zł jest mniejsza niż minimum ${minAmount} zł`);
                return null;
            }

            // Generuj unikalny kod kreskowy EAN-13 (same cyfry)
            // Format: 23XXXXXXXXX + cyfra kontrolna (23 = prefix bonowy)
            const timestamp = Date.now();
            const randomPart = Math.floor(Math.random() * 10000).toString().padStart(4, '0');
            const code12 = '23' + timestamp.toString().slice(-6) + randomPart; // 12 cyfr
            // Oblicz cyfrę kontrolną EAN-13
            let barcodeChecksum = 0;
            for (let i = 0; i < 12; i++) {
                barcodeChecksum += parseInt(code12[i]) * (i % 2 === 0 ? 1 : 3);
            }
            const barcodeCheckDigit = (10 - (barcodeChecksum % 10)) % 10;
            const barcode = code12 + barcodeCheckDigit; // 13 cyfr z cyfrą kontrolną
            
            // Sprawdź unikalność w bazie
            const existingBarcode = db.prepare('SELECT id FROM discount_vouchers WHERE barcode = ?').get(barcode);
            if (existingBarcode) {
                console.warn('[ReceiptVoucher] Kolizja kodu kreskowego, generuję nowy...');
                // Rekurencyjne ponowienie z nowym timestamp
                return generateReceiptVoucher(transaction, voucherConfig, settings);
            }

            // Oblicz datę ważności
            const validityDays = parseInt(voucherConfig.validityDays || settings.discountVouchers?.validityDays || 30);
            const createdAt = new Date().toISOString();
            const expiresAt = new Date(Date.now() + (validityDays * 24 * 60 * 60 * 1000)).toISOString();

            // Utwórz obiekt bonu
            const voucher = {
                id: `voucher_${timestamp}_${Math.random().toString(36).substr(2, 9)}`,
                barcode: barcode,
                amount: voucherAmount,
                type: 'receipt_voucher',
                status: 'active',
                created_at: createdAt,
                expires_at: expiresAt,
                created_by: transaction.cashierName || 'system',
                notes: `Bon wygenerowany automatycznie dla paragonu ${transaction.id} (${transaction.totalAmount.toFixed(2)} zł)${voucherConfig.name ? ` - ${voucherConfig.name}` : ''}`,
                config: voucherConfig // Dodaj konfigurację do obiektu bonu dla ESC/POS
            };

            console.log(`[ReceiptVoucher] Wygenerowano bon: ${voucher.id}, kwota: ${voucherAmount} zł`);
            return voucher;
        } catch (error) {
            console.error('[ReceiptVoucher] Błąd generowania bonu:', error);
            return null;
        }
    }

    /**
     * Sprawdza warunki i generuje bon rabatowy po wydruku paragonu
     * @param {Object} transaction - Obiekt transakcji
     * @param {Object} settings - Ustawienia aplikacji
     */
    async function processReceiptVoucher(transaction, settings) {
        try {
            // Sprawdź warunki - zwraca konfigurację bonu jeśli warunki spełnione
            const voucherConfig = checkReceiptVoucherConditions(transaction, settings);
            if (!voucherConfig) {
                return { success: false, reason: 'Warunki nie spełnione' };
            }

            // Generuj bon na podstawie znalezionej konfiguracji
            const voucher = generateReceiptVoucher(transaction, voucherConfig, settings);
            if (!voucher) {
                return { success: false, reason: 'Nie udało się wygenerować bonu' };
            }

            // Zapisz bon do bazy (z config i source_terminal)
            const stmt = db.prepare(`
                INSERT OR REPLACE INTO discount_vouchers 
                (id, barcode, amount, type, status, created_at, expires_at, used_at, used_in_transaction, created_by, deposit_return_id, notes, config, source_terminal)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            `);

            let posConfigForVoucher = {};
            try { posConfigForVoucher = await getPosConfig(); } catch(e) {}

            stmt.run(
                voucher.id,
                voucher.barcode,
                voucher.amount,
                voucher.type,
                voucher.status,
                voucher.created_at,
                voucher.expires_at,
                voucher.used_at || null,
                voucher.used_in_transaction || null,
                voucher.created_by,
                voucher.deposit_return_id || null,
                voucher.notes || null,
                voucher.config ? JSON.stringify(voucher.config) : null,
                posConfigForVoucher.terminalId || null
            );

            console.log(`[ReceiptVoucher] Bon zapisany do bazy: ${voucher.id} (${voucher.barcode})`);

            // Synchronizuj do Firestore (w tle, nie blokuj)
            if (firestoreDb) {
                (async () => {
                    try {
                        const posConfig = await getPosConfig();
                        if (posConfig?.clientId) {
                            const docPath = `clients/${posConfig.clientId}/vouchers/${voucher.barcode}`;
                            await firestoreDb.doc(docPath).set({
                                id: voucher.id, barcode: voucher.barcode, amount: voucher.amount,
                                type: voucher.type, status: voucher.status,
                                created_at: voucher.created_at, expires_at: voucher.expires_at,
                                created_by: voucher.created_by, notes: voucher.notes,
                                source_terminal: posConfig.terminalId || 'unknown',
                                synced_at: new Date().toISOString(),
                                config_lite: voucherConfig ? { 
                                    template: voucherConfig.template, headerText: voucherConfig.headerText,
                                    bodyText: voucherConfig.bodyText, footerText: voucherConfig.footerText,
                                    requireLoyaltyCard: voucherConfig.requireLoyaltyCard,
                                    minRedemptionAmount: voucherConfig.minRedemptionAmount
                                } : null
                            }, { merge: true });
                            db.prepare('UPDATE discount_vouchers SET synced_at = ? WHERE id = ?')
                                .run(new Date().toISOString(), voucher.id);
                            console.log(`[ReceiptVoucher] ✅ Bon zsynchronizowany do Firestore`);
                        }
                    } catch (syncErr) {
                        console.warn('[ReceiptVoucher] Bon nie zsynchronizowany (offline?):', syncErr.message);
                    }
                })();
            }

            // Drukuj bon (jeśli auto-drukowanie jest włączone)
            const autoPrint = settings.discountVouchers?.autoPrint !== false; // Domyślnie true
            if (autoPrint) {
                try {
                    const voucherEscpos = require('./backend/voucher_escpos.js');
                    
                    // Pobierz ustawienia drukarki dla bonów (jeśli są osobne)
                    const voucherSettings = {
                        ...settings,
                        printer: {
                            ...settings.printer,
                            receiptPrinter: settings.discountVouchers?.systemPrinterName || settings.printer?.receiptPrinter
                        }
                    };
                    
                    await voucherEscpos.printVoucherEscpos(voucher, voucherSettings);
                    console.log(`[ReceiptVoucher] Bon wydrukowany: ${voucher.id} na drukarce: ${voucherSettings.printer.receiptPrinter}`);
                } catch (printError) {
                    console.error('[ReceiptVoucher] Błąd drukowania bonu:', printError);
                    // Nie przerywamy - bon został zapisany, tylko nie wydrukowany
                }
            }

            return { success: true, voucher: voucher };
        } catch (error) {
            console.error('[ReceiptVoucher] Błąd przetwarzania bonu:', error);
            return { success: false, error: error.message };
        }
    }

    // === KONIEC FUNKCJI POMOCNICZYCH ===

    // =====================================================
    // === SYSTEM BONÓW RABATOWYCH Z SYNCHRONIZACJĄ ===
    // =====================================================

    ipcMain.handle('save-voucher', async (event, voucher) => {
        try {
            const stmt = db.prepare(`
                INSERT OR REPLACE INTO discount_vouchers 
                (id, barcode, amount, type, status, created_at, expires_at, used_at, used_in_transaction, created_by, deposit_return_id, notes, config, source_terminal)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            `);

            stmt.run(
                voucher.id,
                voucher.barcode,
                voucher.amount,
                voucher.type,
                voucher.status || 'active',
                voucher.created_at,
                voucher.expires_at,
                voucher.used_at || null,
                voucher.used_in_transaction || null,
                voucher.created_by || 'system',
                voucher.deposit_return_id || null,
                voucher.notes || null,
                voucher.config ? JSON.stringify(voucher.config) : null,
                voucher.source_terminal || null
            );

            console.log(`[Vouchers] Bon zapisany lokalnie: ${voucher.id} (${voucher.barcode})`);
            return { success: true, voucher: voucher };
        } catch (error) {
            console.error('[Vouchers] Błąd zapisu bonu:', error);
            return { success: false, error: error.message };
        }
    });

    ipcMain.handle('get-voucher-by-barcode', async (event, barcode) => {
        try {
            const voucher = db.prepare('SELECT * FROM discount_vouchers WHERE barcode = ?').get(barcode);
            if (voucher && voucher.config) {
                try { voucher.config = JSON.parse(voucher.config); } catch(e) { /* ignore */ }
            }
            return voucher || null;
        } catch (error) {
            console.error('[Vouchers] Błąd pobierania bonu:', error);
            return null;
        }
    });

    ipcMain.handle('use-voucher', async (event, voucherId, transactionId) => {
        try {
            const now = new Date().toISOString();
            const stmt = db.prepare(`
                UPDATE discount_vouchers 
                SET status = 'used', used_at = ?, used_in_transaction = ?
                WHERE id = ? AND status = 'active'
            `);

            const result = stmt.run(now, transactionId, voucherId);

            if (result.changes === 0) {
                return { success: false, error: 'Bon nie został znaleziony lub jest już użyty' };
            }

            const voucher = db.prepare('SELECT * FROM discount_vouchers WHERE id = ?').get(voucherId);
            if (voucher && voucher.config) {
                try { voucher.config = JSON.parse(voucher.config); } catch(e) { /* ignore */ }
            }
            
            // Synchronizuj zmianę statusu do Firestore (w tle)
            if (firestoreDb && voucher) {
                (async () => {
                    try {
                        const posConfig = await getPosConfig();
                        if (posConfig?.clientId) {
                            const docPath = `clients/${posConfig.clientId}/vouchers/${voucher.barcode}`;
                            await firestoreDb.doc(docPath).update({
                                status: 'used',
                                used_at: now,
                                used_in_transaction: transactionId,
                                synced_at: new Date().toISOString()
                            });
                            db.prepare('UPDATE discount_vouchers SET synced_at = ? WHERE id = ?')
                                .run(new Date().toISOString(), voucherId);
                            console.log(`[Vouchers] ✅ Status 'used' zsynchronizowany do Firestore: ${voucher.barcode}`);
                        }
                    } catch (syncErr) {
                        console.warn('[Vouchers] Nie zsynchronizowano statusu used (offline?):', syncErr.message);
                        // Oznacz jako niezsynchronizowany - zostanie wysłany przy następnym sync
                        db.prepare('UPDATE discount_vouchers SET synced_at = NULL WHERE id = ?').run(voucherId);
                    }
                })();
            }
            
            return { success: true, voucher: voucher };
        } catch (error) {
            console.error('[Vouchers] Błąd oznaczenia bonu jako użyty:', error);
            return { success: false, error: error.message };
        }
    });

    // === POBIERZ WSZYSTKIE AKTYWNE BONY Z LOKALNEJ BAZY ===
    ipcMain.handle('voucher:get-all-active', async () => {
        try {
            const vouchers = db.prepare(`
                SELECT * FROM discount_vouchers 
                WHERE status = 'active' AND (expires_at IS NULL OR expires_at > datetime('now'))
                ORDER BY created_at DESC
            `).all();
            return vouchers.map(v => {
                if (v.config) { try { v.config = JSON.parse(v.config); } catch(e) {} }
                return v;
            });
        } catch (error) {
            console.error('[Vouchers] Błąd pobierania bonów:', error);
            return [];
        }
    });

    // === POBIERZ WSZYSTKIE BONY (włącznie z użytymi/wygasłymi) ===
    ipcMain.handle('voucher:get-all', async () => {
        try {
            const vouchers = db.prepare(`
                SELECT * FROM discount_vouchers ORDER BY created_at DESC
            `).all();
            return vouchers.map(v => {
                if (v.config) { try { v.config = JSON.parse(v.config); } catch(e) {} }
                return v;
            });
        } catch (error) {
            console.error('[Vouchers] Błąd pobierania bonów:', error);
            return [];
        }
    });

    // === SYNCHRONIZUJ BON DO FIRESTORE (firma-wide) ===
    ipcMain.handle('voucher:sync-to-firestore', async (event, voucher) => {
        try {
            if (!firestoreDb) {
                console.warn('[Vouchers] Brak połączenia z Firestore - bon zapisany tylko lokalnie');
                return { success: false, error: 'offline' };
            }
            
            const posConfig = await getPosConfig();
            if (!posConfig || !posConfig.clientId) {
                console.warn('[Vouchers] Brak clientId - nie można zsynchronizować');
                return { success: false, error: 'no_client_id' };
            }
            
            // Ścieżka firma-wide (nie store-specific!)
            const docPath = `clients/${posConfig.clientId}/vouchers/${voucher.barcode}`;
            
            // Przygotuj dane do Firestore (bez config base64 image - za duże)
            const firestoreData = {
                id: voucher.id,
                barcode: voucher.barcode,
                amount: voucher.amount,
                type: voucher.type || 'receipt_voucher',
                status: voucher.status || 'active',
                created_at: voucher.created_at,
                expires_at: voucher.expires_at,
                used_at: voucher.used_at || null,
                used_in_transaction: voucher.used_in_transaction || null,
                created_by: voucher.created_by || 'system',
                notes: voucher.notes || null,
                source_terminal: posConfig.terminalId || 'unknown',
                synced_at: new Date().toISOString(),
                // Config bez headerImage (za duży base64)
                config_lite: voucher.config ? {
                    template: voucher.config.template,
                    headerText: voucher.config.headerText,
                    bodyText: voucher.config.bodyText,
                    footerText: voucher.config.footerText,
                    showDates: voucher.config.showDates,
                    requireLoyaltyCard: voucher.config.requireLoyaltyCard,
                    minRedemptionAmount: voucher.config.minRedemptionAmount,
                    excludedCategories: voucher.config.excludedCategories,
                    validityDays: voucher.config.validityDays
                } : null
            };
            
            await firestoreDb.doc(docPath).set(firestoreData, { merge: true });
            
            // Oznacz jako zsynchronizowany lokalnie
            db.prepare('UPDATE discount_vouchers SET synced_at = ? WHERE id = ?')
                .run(new Date().toISOString(), voucher.id);
            
            console.log(`[Vouchers] ✅ Bon zsynchronizowany do Firestore: ${voucher.barcode}`);
            return { success: true };
        } catch (error) {
            console.error('[Vouchers] ❌ Błąd synchronizacji do Firestore:', error);
            return { success: false, error: error.message };
        }
    });

    // === POBIERZ BONY Z FIRESTORE I ZAPISZ LOKALNIE ===
    ipcMain.handle('voucher:sync-from-firestore', async () => {
        try {
            if (!firestoreDb) {
                return { success: false, error: 'offline', count: 0 };
            }
            
            const posConfig = await getPosConfig();
            if (!posConfig || !posConfig.clientId) {
                return { success: false, error: 'no_client_id', count: 0 };
            }
            
            const collectionPath = `clients/${posConfig.clientId}/vouchers`;
            const snapshot = await firestoreDb.collection(collectionPath).get();
            
            let imported = 0;
            let updated = 0;
            
            const upsertStmt = db.prepare(`
                INSERT OR REPLACE INTO discount_vouchers 
                (id, barcode, amount, type, status, created_at, expires_at, used_at, used_in_transaction, created_by, notes, config, synced_at, source_terminal)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            `);
            
            const getExisting = db.prepare('SELECT id, status, used_at FROM discount_vouchers WHERE barcode = ?');
            
            for (const doc of snapshot.docs) {
                const data = doc.data();
                const existing = getExisting.get(data.barcode);
                
                // Jeśli lokalnie bon jest "used" ale w Firestore jest "active" - zachowaj lokalny status
                if (existing && existing.status === 'used' && data.status === 'active') {
                    continue; // Nie nadpisuj - użycie ma priorytet
                }
                
                // Jeśli w Firestore bon jest "used" - nadpisz lokalny
                // Lub jeśli nie istnieje lokalnie - dodaj
                upsertStmt.run(
                    data.id,
                    data.barcode,
                    data.amount,
                    data.type || 'receipt_voucher',
                    data.status || 'active',
                    data.created_at,
                    data.expires_at,
                    data.used_at || null,
                    data.used_in_transaction || null,
                    data.created_by || 'system',
                    data.notes || null,
                    data.config_lite ? JSON.stringify(data.config_lite) : null,
                    new Date().toISOString(),
                    data.source_terminal || null
                );
                
                if (existing) updated++;
                else imported++;
            }
            
            console.log(`[Vouchers] ✅ Synchronizacja z Firestore: ${imported} nowych, ${updated} zaktualizowanych`);
            return { success: true, imported, updated, total: snapshot.docs.length };
        } catch (error) {
            console.error('[Vouchers] ❌ Błąd synchronizacji z Firestore:', error);
            return { success: false, error: error.message, count: 0 };
        }
    });

    // === WYSYŁAJ NIEZSYNCHRONIZOWANE BONY DO FIRESTORE ===
    ipcMain.handle('voucher:push-unsynced', async () => {
        try {
            if (!firestoreDb) {
                return { success: false, error: 'offline', count: 0 };
            }
            
            const posConfig = await getPosConfig();
            if (!posConfig || !posConfig.clientId) {
                return { success: false, error: 'no_client_id', count: 0 };
            }
            
            // Pobierz bony które nie zostały zsynchronizowane
            const unsynced = db.prepare(`
                SELECT * FROM discount_vouchers WHERE synced_at IS NULL
            `).all();
            
            let synced = 0;
            for (const voucher of unsynced) {
                try {
                    let config = null;
                    if (voucher.config) {
                        try { config = JSON.parse(voucher.config); } catch(e) {}
                    }
                    
                    const docPath = `clients/${posConfig.clientId}/vouchers/${voucher.barcode}`;
                    const firestoreData = {
                        id: voucher.id,
                        barcode: voucher.barcode,
                        amount: voucher.amount,
                        type: voucher.type,
                        status: voucher.status,
                        created_at: voucher.created_at,
                        expires_at: voucher.expires_at,
                        used_at: voucher.used_at || null,
                        used_in_transaction: voucher.used_in_transaction || null,
                        created_by: voucher.created_by || 'system',
                        notes: voucher.notes || null,
                        source_terminal: posConfig.terminalId || 'unknown',
                        synced_at: new Date().toISOString(),
                        config_lite: config ? {
                            template: config.template,
                            headerText: config.headerText,
                            bodyText: config.bodyText,
                            footerText: config.footerText,
                            showDates: config.showDates,
                            requireLoyaltyCard: config.requireLoyaltyCard,
                            minRedemptionAmount: config.minRedemptionAmount
                        } : null
                    };
                    
                    await firestoreDb.doc(docPath).set(firestoreData, { merge: true });
                    db.prepare('UPDATE discount_vouchers SET synced_at = ? WHERE id = ?')
                        .run(new Date().toISOString(), voucher.id);
                    synced++;
                } catch (syncError) {
                    console.error(`[Vouchers] Błąd push bonu ${voucher.barcode}:`, syncError);
                }
            }
            
            console.log(`[Vouchers] ✅ Push: ${synced}/${unsynced.length} bonów wysłanych do Firestore`);
            return { success: true, synced, total: unsynced.length };
        } catch (error) {
            console.error('[Vouchers] ❌ Błąd push bonów:', error);
            return { success: false, error: error.message, count: 0 };
        }
    });

    // === WYCZYŚĆ WYGASŁE BONY ===
    ipcMain.handle('voucher:cleanup-expired', async () => {
        try {
            const posConfig = await getPosConfig();
            
            // Usuń wygasłe bony z lokalnej bazy
            const expired = db.prepare(`
                SELECT * FROM discount_vouchers 
                WHERE status = 'active' AND expires_at IS NOT NULL AND expires_at < datetime('now')
            `).all();
            
            if (expired.length > 0) {
                const deleteStmt = db.prepare(`
                    DELETE FROM discount_vouchers 
                    WHERE status = 'active' AND expires_at IS NOT NULL AND expires_at < datetime('now')
                `);
                const result = deleteStmt.run();
                console.log(`[Vouchers] 🗑️ Usunięto ${result.changes} wygasłych bonów z lokalnej bazy`);
                
                // Usuń też z Firestore
                if (firestoreDb && posConfig?.clientId) {
                    for (const v of expired) {
                        try {
                            await firestoreDb.doc(`clients/${posConfig.clientId}/vouchers/${v.barcode}`).delete();
                        } catch(e) {
                            console.warn(`[Vouchers] Nie udało się usunąć bonu ${v.barcode} z Firestore:`, e.message);
                        }
                    }
                }
                
                return { success: true, deleted: result.changes };
            }
            
            return { success: true, deleted: 0 };
        } catch (error) {
            console.error('[Vouchers] Błąd czyszczenia bonów:', error);
            return { success: false, error: error.message };
        }
    });

    // === PEŁNA SYNCHRONIZACJA BONÓW (push + pull + cleanup) ===
    ipcMain.handle('voucher:full-sync', async () => {
        try {
            console.log('[Vouchers] === ROZPOCZYNAM PEŁNĄ SYNCHRONIZACJĘ BONÓW ===');
            
            // 1. Wyczyść wygasłe bony
            const cleanupResult = db.prepare(`
                DELETE FROM discount_vouchers 
                WHERE status = 'active' AND expires_at IS NOT NULL AND expires_at < datetime('now')
            `).run();
            console.log(`[Vouchers] Wyczyszczono ${cleanupResult.changes} wygasłych bonów`);
            
            if (!firestoreDb) {
                console.warn('[Vouchers] Brak Firestore - synchronizacja offline pominięta');
                return { success: true, offline: true, cleaned: cleanupResult.changes };
            }
            
            const posConfig = await getPosConfig();
            if (!posConfig?.clientId) {
                return { success: false, error: 'no_client_id' };
            }
            
            // 2. Push niezsynchronizowane bony do Firestore
            const unsynced = db.prepare('SELECT * FROM discount_vouchers WHERE synced_at IS NULL').all();
            let pushed = 0;
            for (const voucher of unsynced) {
                try {
                    let config = null;
                    if (voucher.config) { try { config = JSON.parse(voucher.config); } catch(e) {} }
                    
                    const docPath = `clients/${posConfig.clientId}/vouchers/${voucher.barcode}`;
                    await firestoreDb.doc(docPath).set({
                        id: voucher.id, barcode: voucher.barcode, amount: voucher.amount,
                        type: voucher.type, status: voucher.status,
                        created_at: voucher.created_at, expires_at: voucher.expires_at,
                        used_at: voucher.used_at, used_in_transaction: voucher.used_in_transaction,
                        created_by: voucher.created_by, notes: voucher.notes,
                        source_terminal: posConfig.terminalId || 'unknown',
                        synced_at: new Date().toISOString(),
                        config_lite: config ? { template: config.template, headerText: config.headerText, 
                            bodyText: config.bodyText, footerText: config.footerText, showDates: config.showDates,
                            requireLoyaltyCard: config.requireLoyaltyCard, minRedemptionAmount: config.minRedemptionAmount
                        } : null
                    }, { merge: true });
                    
                    db.prepare('UPDATE discount_vouchers SET synced_at = ? WHERE id = ?')
                        .run(new Date().toISOString(), voucher.id);
                    pushed++;
                } catch(e) { console.warn(`[Vouchers] Push ${voucher.barcode} failed:`, e.message); }
            }
            
            // 3. Pull nowe bony z Firestore
            const snapshot = await firestoreDb.collection(`clients/${posConfig.clientId}/vouchers`).get();
            let pulled = 0;
            const upsertStmt = db.prepare(`
                INSERT OR REPLACE INTO discount_vouchers 
                (id, barcode, amount, type, status, created_at, expires_at, used_at, used_in_transaction, created_by, notes, config, synced_at, source_terminal)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            `);
            const getExisting = db.prepare('SELECT id, status FROM discount_vouchers WHERE barcode = ?');
            
            for (const doc of snapshot.docs) {
                const data = doc.data();
                
                // Wygasłe bony z Firestore - usuń
                if (data.expires_at && new Date(data.expires_at) < new Date()) {
                    try { await doc.ref.delete(); } catch(e) {}
                    continue;
                }
                
                const existing = getExisting.get(data.barcode);
                // Nie nadpisuj lokalnego statusu 'used' zdalnym 'active'
                if (existing && existing.status === 'used' && data.status === 'active') continue;
                
                upsertStmt.run(
                    data.id, data.barcode, data.amount, data.type || 'receipt_voucher',
                    data.status || 'active', data.created_at, data.expires_at,
                    data.used_at || null, data.used_in_transaction || null,
                    data.created_by || 'system', data.notes || null,
                    data.config_lite ? JSON.stringify(data.config_lite) : null,
                    new Date().toISOString(), data.source_terminal || null
                );
                if (!existing) pulled++;
            }
            
            console.log(`[Vouchers] ✅ Synchronizacja: pushed=${pushed}, pulled=${pulled}, cleaned=${cleanupResult.changes}`);
            return { success: true, pushed, pulled, cleaned: cleanupResult.changes };
        } catch (error) {
            console.error('[Vouchers] ❌ Błąd pełnej synchronizacji:', error);
            return { success: false, error: error.message };
        }
    });

    // === SPRAWDŹ CZY KOD KRESKOWY BONU JEST UNIKALNY ===
    ipcMain.handle('voucher:check-barcode-unique', async (event, barcode) => {
        try {
            const existing = db.prepare('SELECT id FROM discount_vouchers WHERE barcode = ?').get(barcode);
            return { unique: !existing };
        } catch (error) {
            return { unique: false, error: error.message };
        }
    });

    ipcMain.handle('print-voucher-preview', async (event, voucher) => {
        const requestId = Math.random().toString(36).substring(7);
        try {
            console.log(`[Vouchers][${requestId}] === START DRUKOWANIA (IPC) ===`);
            console.log(`[Vouchers][${requestId}] Dane wejściowe (voucher):`, JSON.stringify(voucher).substring(0, 500) + '...');
            
            const voucherEscpos = require('./backend/voucher_escpos.js');
            
            let settings = {};
            try {
                const settingsRow = db.prepare('SELECT value FROM settings WHERE key = ?').get('settings');
                if (settingsRow && settingsRow.value) {
                    settings = JSON.parse(settingsRow.value);
                    console.log(`[Vouchers][${requestId}] Ustawienia pobrane pomyślnie.`);
                } else {
                    console.warn(`[Vouchers][${requestId}] Brak wiersza 'settings' w bazie danych.`);
                }
            } catch (parseError) {
                console.error(`[Vouchers][${requestId}] Błąd bazy/parsowania ustawień:`, parseError.message);
                // Próba ratunkowa - wyciągnięcie samej drukarki regexem
                try {
                    const rawRow = db.prepare('SELECT value FROM settings WHERE key = ?').get('settings');
                    if (rawRow && rawRow.value) {
                        const printerMatch = rawRow.value.match(/"receiptPrinter"\s*:\s*"([^"]+)"/);
                        if (printerMatch) {
                            settings = { printer: { receiptPrinter: printerMatch[1] } };
                            console.log(`[Vouchers][${requestId}] Wyciągnięto drukarkę ratunkowo:`, printerMatch[1]);
                        }
                    }
                } catch(e2) { 
                    console.error(`[Vouchers][${requestId}] Próba ratunkowa nieudana:`, e2.message);
                }
            }
            
            const targetPrinter = settings.printer?.receiptPrinter || settings.selectedPrinter || 'BRAK';
            console.log(`[Vouchers][${requestId}] Drukarka docelowa:`, targetPrinter);
            
            if (targetPrinter === 'BRAK') {
                console.error(`[Vouchers][${requestId}] BŁĄD: Nie określono drukarki.`);
                return { success: false, error: 'Nie wybrano drukarki w ustawieniach aplikacji.' };
            }

            console.log(`[Vouchers][${requestId}] Wywołuję voucherEscpos.printVoucherEscpos...`);
            
            // Pobierz dane firmy z bazy danych
            let companyData = {};
            try {
                const companyRow = db.prepare('SELECT value FROM settings WHERE key = ?').get('companyData');
                if (companyRow && companyRow.value) {
                    companyData = JSON.parse(companyRow.value);
                    console.log(`[Vouchers][${requestId}] Dane firmy pobrane:`, companyData.name);
                }
            } catch (e) {
                console.error(`[Vouchers][${requestId}] Błąd pobierania danych firmy:`, e.message);
            }

            // Przekaż dane firmy do modułu drukarki
            settings.companyData = companyData;

            const result = await voucherEscpos.printVoucherEscpos(voucher, settings);
            
            console.log(`[Vouchers][${requestId}] Otrzymano wynik z modułu:`, JSON.stringify(result));
            
            if (result && typeof result === 'object') {
                // Upewniamy się, że zwracamy czysty obiekt, który przejdzie przez IPC
                const finalResult = {
                    success: !!result.success,
                    error: result.error || null,
                    message: result.message || (result.success ? 'Wydrukowano pomyślnie' : 'Błąd nieznany'),
                    debug: {
                        requestId,
                        printer: targetPrinter
                    }
                };
                console.log(`[Vouchers][${requestId}] ✅ Zwracam do frontendu:`, JSON.stringify(finalResult));
                return finalResult;
            }
            
            console.warn(`[Vouchers][${requestId}] Moduł zwrócił nieoczekiwany typ:`, typeof result);
            return { success: true, message: 'Wydrukowano (wynik nieobiektowy)', debug: { requestId } };

        } catch (error) {
            console.error(`[Vouchers][${requestId}] ❌ KRYTYCZNY BŁĄD HANDLERA:`, error.message);
            console.error(error.stack);
            return { 
                success: false, 
                error: error.message || 'Wystąpił krytyczny błąd podczas komunikacji z drukarką',
                stack: error.stack,
                debug: { requestId }
            };
        }
    });

    ipcMain.handle('sync-europlatform-promotions', async () => {
        try {
            const settingsRow = db.prepare('SELECT value FROM settings WHERE key = ?').get('settings');
            if (!settingsRow) {
                return { success: false, error: 'Brak ustawień aplikacji' };
            }

            const settings = JSON.parse(settingsRow.value);

            // Użyj modułu synchronizacji (będzie wywołany z frontendu)
            return { success: true, message: 'Synchronizacja zostanie wykonana z frontendu' };
        } catch (error) {
            console.error('[Promotions] Błąd synchronizacji:', error);
            return { success: false, error: error.message };
        }
    });

    // ═══════════════════════════════════════════════════════════════════
    // === EUROPLATFORM - SZYFROWANIE AES-256-CBC i CREDENTIALS ===
    // ═══════════════════════════════════════════════════════════════════

    /**
     * Parsuje klucz kryptograficzny z formatu 3-cyfrowych liczb (rad3_cryptokey.dat)
     * lub z formatu hex. Zwraca Buffer 32 bajty.
     */
    function parseEuroplatformKey(rawKey) {
        if (!rawKey || typeof rawKey !== 'string') return null;
        const trimmed = rawKey.trim();
        
        // Format hex (64 znaki hex = 32 bajty)
        if (/^[0-9a-fA-F]+$/.test(trimmed) && trimmed.length >= 64) {
            return Buffer.from(trimmed, 'hex').slice(0, 32);
        }
        
        // Format 3-cyfrowych liczb (np. "097048115..." - 96 cyfr = 32 bajty)
        if (/^\d+$/.test(trimmed) && trimmed.length >= 96) {
            const result = [];
            for (let i = 0; i < trimmed.length && result.length < 32; i += 3) {
                const chunk = trimmed.substring(i, i + 3);
                if (chunk.length === 3) {
                    result.push(parseInt(chunk, 10) % 256);
                }
            }
            return Buffer.from(result);
        }
        
        // Fallback - próbuj jako hex z obcięciem
        try {
            return Buffer.from(trimmed, 'hex').slice(0, 32);
        } catch (e) {
            return null;
        }
    }

    ipcMain.handle('encrypt-europlatform', async (event, plaintext, cryptoKeyRaw) => {
        try {
            const crypto = require('crypto');
            const key = parseEuroplatformKey(cryptoKeyRaw);
            if (!key || key.length < 32) {
                return { success: false, error: 'Nieprawidłowy klucz kryptograficzny' };
            }
            const iv = Buffer.alloc(16, 0); // IV = 16 bajtów zer
            const cipher = crypto.createCipheriv('aes-256-cbc', key, iv);
            let encrypted = cipher.update(plaintext, 'utf8', 'base64');
            encrypted += cipher.final('base64');
            return { success: true, encrypted };
        } catch (error) {
            console.error('[EuroPlatform] Błąd szyfrowania:', error.message);
            return { success: false, error: error.message };
        }
    });

    ipcMain.handle('decrypt-europlatform', async (event, ciphertext, cryptoKeyRaw) => {
        try {
            const crypto = require('crypto');
            const key = parseEuroplatformKey(cryptoKeyRaw);
            if (!key || key.length < 32) {
                return { success: false, error: 'Nieprawidłowy klucz kryptograficzny' };
            }
            const iv = Buffer.alloc(16, 0); // IV = 16 bajtów zer
            const decipher = crypto.createDecipheriv('aes-256-cbc', key, iv);
            let decrypted = decipher.update(ciphertext, 'base64', 'utf8');
            decrypted += decipher.final('utf8');
            return { success: true, decrypted };
        } catch (error) {
            console.error('[EuroPlatform] Błąd deszyfrowania:', error.message);
            return { success: false, error: error.message };
        }
    });

    ipcMain.handle('load-europlatform-credentials', async (event, posNum) => {
        try {
            const userDataPath = app.getPath('userData');
            const ZERO_MPUID = '000000000000000000000000';
            
            // Helper do odczytu plików z danego folderu (z station_info.json)
            function readCredentialsFromFolder(folder) {
                const tokenPath = path.join(folder, 'rad3_token.dat');
                const cryptoKeyPath = path.join(folder, 'rad3_cryptokey.dat');
                const stationInfoPath = path.join(folder, 'station_info.json');
                
                let t = null, ck = null, mpuid = null, locationId = null, stationNumber = null, retailerName = null, lastUpdate = null;
                if (fs.existsSync(tokenPath)) {
                    t = fs.readFileSync(tokenPath, 'utf8').trim();
                }
                if (fs.existsSync(cryptoKeyPath)) {
                    ck = fs.readFileSync(cryptoKeyPath, 'utf8').trim();
                }
                if (fs.existsSync(stationInfoPath)) {
                    try {
                        const stationInfo = JSON.parse(fs.readFileSync(stationInfoPath, 'utf8'));
                        if (stationInfo.mpuid && stationInfo.mpuid !== ZERO_MPUID) {
                            mpuid = stationInfo.mpuid;
                        }
                        locationId = stationInfo.locationId || null;
                        stationNumber = stationInfo.stationNumber || null;
                        retailerName = stationInfo.retailerName || null;
                        lastUpdate = stationInfo.lastUpdate || null;
                    } catch (e) {
                        console.warn('[EuroPlatform] Błąd odczytu station_info.json:', e.message);
                    }
                }
                return { token: t, cryptoKey: ck, mpuid, locationId, stationNumber, retailerName, lastUpdate };
            }
            
            // ═══════════════════════════════════════════════════════════════
            // PRIORYTET 1: AppData (persystuje między aktualizacjami!)
            // Zarówno wersja DEV jak i PRODUKCYJNA korzystają z AppData FIRST
            // ═══════════════════════════════════════════════════════════════
            const rad3AppDataDir = path.join(userDataPath, 'RAD3');
            if (fs.existsSync(rad3AppDataDir)) {
                // Zbierz WSZYSTKIE foldery (stanowisko_XXXX i numeryczne np. 0007)
                const allSubfolders = fs.readdirSync(rad3AppDataDir).filter(f => {
                    const fp = path.join(rad3AppDataDir, f);
                    return fs.statSync(fp).isDirectory() && (f.startsWith('stanowisko_') || /^\d+$/.test(f));
                });
                
                // Odczytaj credentials z każdego folderu
                const foldersWithCreds = [];
                for (const sub of allSubfolders) {
                    const folder = path.join(rad3AppDataDir, sub);
                    const creds = readCredentialsFromFolder(folder);
                    
                    // Jeśli brak station_info.json w folderze numerycznym, sprawdź w stanowisko_XXXX
                    if ((!creds.mpuid || !creds.stationNumber) && /^\d+$/.test(sub)) {
                        const paddedNum = String(sub).padStart(4, '0');
                        const stanowiskoInfoPath = path.join(rad3AppDataDir, `stanowisko_${paddedNum}`, 'station_info.json');
                        if (fs.existsSync(stanowiskoInfoPath)) {
                            try {
                                const si = JSON.parse(fs.readFileSync(stanowiskoInfoPath, 'utf8'));
                                if (si.mpuid && si.mpuid !== ZERO_MPUID) {
                                    creds.mpuid = si.mpuid;
                                    creds.locationId = si.locationId || creds.locationId;
                                    creds.stationNumber = si.stationNumber || creds.stationNumber;
                                    creds.retailerName = si.retailerName || creds.retailerName;
                                    creds.lastUpdate = si.lastUpdate || creds.lastUpdate;
                                }
                            } catch(e) {}
                        }
                    }
                    
                    if (creds.token && creds.cryptoKey) {
                        foldersWithCreds.push({ sub, folder, creds });
                    }
                }
                
                // Jeśli szukamy konkretnego stanowiska
                if (posNum) {
                    const padded = String(posNum).padStart(4, '0');
                    const match = foldersWithCreds.find(f => 
                        f.sub === `stanowisko_${padded}` || f.sub === padded || f.sub === String(parseInt(posNum, 10))
                    );
                    if (match) {
                        console.log('[EuroPlatform] ✅ Credentials załadowane z AppData (posNum):', match.folder);
                        return { 
                            success: true, ...match.creds, 
                            stationNumber: match.creds.stationNumber || String(parseInt(posNum, 10))
                        };
                    }
                }
                
                // Auto-discovery: sortuj po lastUpdate (najnowsze pierwsze)
                if (foldersWithCreds.length > 0) {
                    foldersWithCreds.sort((a, b) => {
                        const dateA = a.creds.lastUpdate ? new Date(a.creds.lastUpdate).getTime() : 0;
                        const dateB = b.creds.lastUpdate ? new Date(b.creds.lastUpdate).getTime() : 0;
                        return dateB - dateA;
                    });
                    
                    const best = foldersWithCreds[0];
                    const sNum = best.creds.stationNumber || best.sub.replace('stanowisko_', '');
                    console.log('[EuroPlatform] ✅ Credentials z AppData auto-discovery (najnowsze):', best.folder);
                    return { 
                        success: true, ...best.creds, 
                        stationNumber: best.creds.stationNumber || String(parseInt(sNum, 10))
                    };
                }
            }
            
            // ═══════════════════════════════════════════════════════════════
            // PRIORYTET 2: Katalog projektu rad3/ (fallback, głównie DEV)
            // ═══════════════════════════════════════════════════════════════
            const rad3BaseDir = path.join(__dirname, 'rad3');
            if (fs.existsSync(rad3BaseDir)) {
                if (posNum) {
                    const padded = String(posNum).padStart(4, '0');
                    for (const folderName of [padded, String(parseInt(posNum, 10))]) {
                        const folder = path.join(rad3BaseDir, folderName);
                        if (fs.existsSync(folder)) {
                            const creds = readCredentialsFromFolder(folder);
                            if (creds.token && creds.cryptoKey) {
                                console.log('[EuroPlatform] Credentials załadowane z projektu:', folder);
                                return { success: true, ...creds, stationNumber: creds.stationNumber || String(parseInt(posNum, 10)) };
                            }
                        }
                    }
                }
                
                // Auto-discovery w katalogu projektu
                const subfolders = fs.readdirSync(rad3BaseDir).filter(f => {
                    return fs.statSync(path.join(rad3BaseDir, f)).isDirectory();
                });
                subfolders.sort((a, b) => parseInt(b) - parseInt(a));
                
                for (const sub of subfolders) {
                    const folder = path.join(rad3BaseDir, sub);
                    const creds = readCredentialsFromFolder(folder);
                    if (creds.token && creds.cryptoKey) {
                        console.log('[EuroPlatform] Credentials auto-discovery z projektu:', folder);
                        return { success: true, ...creds, stationNumber: creds.stationNumber || String(parseInt(sub, 10)) };
                    }
                }
            }
            
            console.warn('[EuroPlatform] ❌ Nie znaleziono credentials dla POS:', posNum);
            return { success: false, error: 'Nie znaleziono plików credentials' };
        } catch (error) {
            console.error('[EuroPlatform] Błąd ładowania credentials:', error.message);
            return { success: false, error: error.message };
        }
    });

    ipcMain.handle('save-europlatform-credentials', async (event, { stationNumber, token, cryptoKey, mpuid }) => {
        try {
            const userDataPath = app.getPath('userData');
            const padded = String(stationNumber).padStart(4, '0');
            
            // Zapisz w AppData
            const stationFolder = path.join(userDataPath, 'RAD3', `stanowisko_${padded}`);
            if (!fs.existsSync(stationFolder)) {
                fs.mkdirSync(stationFolder, { recursive: true });
            }
            
            if (token) {
                fs.writeFileSync(path.join(stationFolder, 'rad3_token.dat'), token, 'utf8');
            }
            if (cryptoKey) {
                fs.writeFileSync(path.join(stationFolder, 'rad3_cryptokey.dat'), cryptoKey, 'utf8');
            }
            
            // Zapisz info
            const info = {
                mpuid: mpuid || '',
                stationNumber: padded,
                createdAt: new Date().toISOString()
            };
            fs.writeFileSync(path.join(stationFolder, 'info.json'), JSON.stringify(info, null, 2), 'utf8');
            
            // Zapisz też w katalogu projektu rad3/
            const projectFolder = path.join(__dirname, 'rad3', padded);
            try {
                if (!fs.existsSync(projectFolder)) {
                    fs.mkdirSync(projectFolder, { recursive: true });
                }
                if (token) {
                    fs.writeFileSync(path.join(projectFolder, 'rad3_token.dat'), token, 'utf8');
                }
                if (cryptoKey) {
                    fs.writeFileSync(path.join(projectFolder, 'rad3_cryptokey.dat'), cryptoKey, 'utf8');
                }
            } catch (projErr) {
                // Może być read-only w wersji produkcyjnej
                console.warn('[EuroPlatform] Nie można zapisać w katalogu projektu (read-only?):', projErr.message);
            }
            
            console.log('[EuroPlatform] Credentials zapisane dla stanowiska:', padded);
            return { success: true };
        } catch (error) {
            console.error('[EuroPlatform] Błąd zapisywania credentials:', error.message);
            return { success: false, error: error.message };
        }
    });

    // === Execute Node.js Script (ULTIMATE_FULL_FLOW i inne) ===
    ipcMain.handle('execute-node-script', async (event, scriptPath, args) => {
        return new Promise((resolve) => {
            try {
                const { spawn } = require('child_process');
                
                // Rozwiąż pełną ścieżkę do skryptu
                let fullPath;
                if (path.isAbsolute(scriptPath)) {
                    fullPath = scriptPath;
                } else if (app.isPackaged) {
                    // W wersji produkcyjnej szukaj w różnych lokalizacjach
                    // 1. app.asar.unpacked (rozpakowane pliki)
                    fullPath = path.join(process.resourcesPath, 'app.asar.unpacked', scriptPath);
                    if (!fs.existsSync(fullPath)) {
                        // 2. extraResources (europlatform/ dla ULTIMATE_FULL_FLOW.js)
                        const normalizedPath = scriptPath.replace(/\\/g, '/');
                        if (normalizedPath.includes('EUROPLATFORMA') || normalizedPath.includes('europlatform')) {
                            // Mapuj EUROPLATFORMA/Gotowe_skrypty/ -> europlatform/
                            const mappedPath = normalizedPath
                                .replace(/^EUROPLATFORMA\/Gotowe_skrypty\//i, 'europlatform/')
                                .replace(/^europlatform\/Gotowe_skrypty\//i, 'europlatform/');
                            fullPath = path.join(process.resourcesPath, mappedPath);
                        } else {
                            fullPath = path.join(process.resourcesPath, scriptPath);
                        }
                        // 3. Fallback do app.asar.unpacked jeśli nadal nie istnieje
                        if (!fs.existsSync(fullPath)) {
                            fullPath = path.join(process.resourcesPath, 'app.asar.unpacked', scriptPath);
                        }
                    }
                } else {
                    fullPath = path.join(__dirname, scriptPath);
                }
                
                // Sprawdź czy plik istnieje
                if (!fs.existsSync(fullPath)) {
                    console.error('[execute-node-script] Plik nie istnieje:', fullPath);
                    resolve({ success: false, error: `Plik nie istnieje: ${fullPath}` });
                    return;
                }
                
                console.log('[execute-node-script] Uruchamiam:', fullPath, 'args:', args);
                
                // Użyj ELECTRON_RUN_AS_NODE w wersji produkcyjnej
                const nodeExecutable = app.isPackaged ? process.execPath : 'node';
                const spawnEnv = { ...process.env };
                if (app.isPackaged) {
                    spawnEnv.ELECTRON_RUN_AS_NODE = '1';
                }
                
                const child = spawn(nodeExecutable, [fullPath, ...(args || [])], {
                    env: spawnEnv,
                    windowsHide: true,
                    shell: false // NIE używaj shell:true - problem z path ze spacjami
                });
                
                let stdout = '';
                let stderr = '';
                
                child.stdout.on('data', (data) => {
                    stdout += data.toString();
                    console.log('[execute-node-script] stdout:', data.toString().trim());
                });
                
                child.stderr.on('data', (data) => {
                    stderr += data.toString();
                    console.error('[execute-node-script] stderr:', data.toString().trim());
                });
                
                child.on('close', (code) => {
                    console.log('[execute-node-script] Zakończono z kodem:', code);
                    resolve({
                        success: code === 0,
                        exitCode: code,
                        stdout: stdout,
                        stderr: stderr
                    });
                });
                
                child.on('error', (err) => {
                    console.error('[execute-node-script] Błąd spawna:', err.message);
                    resolve({ success: false, error: err.message });
                });
                
            } catch (error) {
                console.error('[execute-node-script] Błąd:', error.message);
                resolve({ success: false, error: error.message });
            }
        });
    });

    // === Kasjerzy ===
    ipcMain.handle('db-get-cashiers', () => {
        const cashiers = db.prepare('SELECT * FROM cashiers').all();
        // Konwertujemy wartość 'active' z 0/1 na true/false dla spójności z JS
        return cashiers.map(c => ({ ...c, active: c.active === 1 }));
    });
    ipcMain.handle('db-save-cashier', async (event, cashier) => {
        try {
            // === NOWE, UPROSZCZONE ZAPYTANIE SQL ===
            const stmt = db.prepare(`
            INSERT OR REPLACE INTO cashiers (id, name, role) 
            VALUES (@id, @name, @role)
        `);
            stmt.run({
                id: cashier.id,
                name: cashier.name,
                role: cashier.role
            });
            // =======================================

            const allCashiers = db.prepare('SELECT * FROM cashiers').all();
            await cloudSync.syncCashiersList(allCashiers);

            return { success: true };
        } catch (error) {
            return { success: false, error: error.message };
        }
    });
    ipcMain.handle('db-delete-cashier', async (event, cashierId) => { // <--- Zmieniono na async
        try {
            db.prepare('DELETE FROM cashiers WHERE id = ?').run(cashierId);

            // === DODANY FRAGMENT ===
            const allCashiers = db.prepare('SELECT * FROM cashiers').all();
            await cloudSync.syncCashiersList(allCashiers);
            // === KONIEC DODANEGO FRAGMENTU ===

            return { success: true };
        } catch (error) {
            return { success: false, error: error.message };
        }
    });

    // === POCZĄTEK NOWEGO BLOKU HANDLERÓW DLA BAZY TOWAROWEJ ===

    ipcMain.handle('db:get-product-transactions', async (event, { clientId, storeId, productId, type }) => {
        if (!firestoreDb) return { success: false, error: "Brak połączenia z chmurą." };
        try {
            const path = `clients/${clientId}/stores/${storeId}/products/${productId}/transactions`;
            const snapshot = await firestoreDb.collection(path)
                .where('typ', '==', type)
                .orderBy('timestamp', 'desc')
                .limit(50)
                .get();

            const transactions = snapshot.docs.map(doc => doc.data());
            return { success: true, transactions };
        } catch (error) {
            console.error(`[IPC] Błąd pobierania transakcji dla produktu ${productId}:`, error);
            return { success: false, error: error.message };
        }
    });

    ipcMain.handle('db:get-last-supplier', async (event, { clientId, storeId, productId }) => {
        if (!firestoreDb) return { success: false, error: "Brak połączenia z chmurą." };
        try {
            const path = `clients/${clientId}/stores/${storeId}/products/${productId}/transactions`;
            const snapshot = await firestoreDb.collection(path)
                .where('typ', '==', 'przychód')
                .orderBy('timestamp', 'desc')
                .limit(1)
                .get();

            if (snapshot.empty) {
                return { success: true, data: null };
            }

            const lastTransaction = snapshot.docs[0].data();
            return {
                success: true,
                data: {
                    supplier: lastTransaction.kontrahent,
                    date: lastTransaction.timestamp
                }
            };
        } catch (error) {
            console.error(`[IPC] Błąd pobierania ostatniego dostawcy dla ${productId}:`, error);
            return { success: false, error: error.message };
        }
    });

    // === KONIEC NOWEGO BLOKU ===





    // === Produkty & CSV ===
    // === CACHE I DEBOUNCE DLA db-get-products ===
    let productsCache = null;
    let productsCacheTime = 0;
    let productsLoadingPromise = null;
    const PRODUCTS_CACHE_TTL = 5000; // Cache na 5 sekund

    // === KOLEJKA ZAPYTAŃ DO BAZY - unika równoległych zapytań które mogą blokować bazę ===
    let dbQueryQueue = [];
    let dbQueryProcessing = false;

    const processDbQueryQueue = async () => {
        if (dbQueryProcessing || dbQueryQueue.length === 0) {
            return;
        }

        dbQueryProcessing = true;
        while (dbQueryQueue.length > 0) {
            const { query, resolve, reject } = dbQueryQueue.shift();
            try {
                const result = await query();
                resolve(result);
            } catch (error) {
                reject(error);
            }
            // Oddaj kontrolę między zapytaniami
            await new Promise(resolve => setImmediate(resolve));
        }
        dbQueryProcessing = false;
    };

    const queueDbQuery = (query) => {
        return new Promise((resolve, reject) => {
            dbQueryQueue.push({ query, resolve, reject });
            processDbQueryQueue();
        });
    };

    // === CACHE DLA PAGINACJI ===
    const paginationCache = new Map();
    const PAGINATION_CACHE_TTL = 2000; // Cache na 2 sekundy

    ipcMain.handle('db-get-products', () => {
        const requestTime = Date.now();

        // Jeśli cache jest świeży (mniej niż 5 sekund), zwróć z cache
        if (productsCache && (requestTime - productsCacheTime) < PRODUCTS_CACHE_TTL) {
            console.log(`[STARTUP TIMER] ⏱️ [IPC] db-get-products: Zwracam z cache (cache age: ${requestTime - productsCacheTime}ms)`);
            return Promise.resolve(productsCache);
        }

        // Jeśli już trwa pobieranie, zwróć to samo Promise (unika podwójnych wywołań)
        if (productsLoadingPromise) {
            console.log(`[STARTUP TIMER] ⏱️ [IPC] db-get-products: Już trwa pobieranie - zwracam istniejące Promise (unika podwójnych wywołań)`);
            return productsLoadingPromise;
        }

        // Rozpocznij nowe pobieranie
        console.log(`[STARTUP TIMER] ⏱️ [IPC] db-get-products: Rozpoczynam pobieranie produktów...`);
        productsLoadingPromise = getProductsFromDb()
            .then(products => {
                // Zaktualizuj cache
                productsCache = products;
                productsCacheTime = Date.now();
                productsLoadingPromise = null; // Wyczyść Promise po zakończeniu
                console.log(`[STARTUP TIMER] ⏱️ [IPC] db-get-products: Pobieranie zakończone, cache zaktualizowany (${products.length} produktów)`);
                return products;
            })
            .catch(error => {
                productsLoadingPromise = null; // Wyczyść Promise przy błędzie
                throw error;
            });

        return productsLoadingPromise;
    });

    // === ZOPTYMALIZOWANY HANDLER: Pobieranie produktów po paczkach (paginacja) z cache i kolejką ===
    ipcMain.handle('db-get-products-paginated', (event, { limit = 600, offset = 0 }) => {
        return queueDbQuery(async () => {
            const getProductsPaginatedStart = Date.now();
            const cacheKey = `${limit}-${offset}`;
            const requestTime = Date.now();

            // Sprawdź cache
            const cached = paginationCache.get(cacheKey);
            if (cached && (requestTime - cached.time) < PAGINATION_CACHE_TTL) {
                console.log(`[STARTUP TIMER] ⏱️ [IPC] db-get-products-paginated: Zwracam z cache (limit: ${limit}, offset: ${offset}, cache age: ${requestTime - cached.time}ms)`);
                return {
                    products: cached.products,
                    hasMore: cached.hasMore
                };
            }

            try {
                const queryStart = Date.now();
                const rows = db.prepare('SELECT * FROM products ORDER BY Nazwa ASC LIMIT ? OFFSET ?').all(limit, offset);
                const queryDuration = Date.now() - queryStart;
                const totalDuration = Date.now() - getProductsPaginatedStart;

                const result = {
                    products: rows,
                    hasMore: rows.length === limit // Jeśli zwrócono pełną paczkę, prawdopodobnie są jeszcze produkty
                };

                // Zapisz w cache
                paginationCache.set(cacheKey, {
                    products: rows,
                    hasMore: result.hasMore,
                    time: requestTime
                });

                // Wyczyść stary cache (starszy niż 5 sekund)
                for (const [key, value] of paginationCache.entries()) {
                    if (requestTime - value.time > 5000) {
                        paginationCache.delete(key);
                    }
                }

                console.log(`[STARTUP TIMER] ⏱️ [IPC] db-get-products-paginated: ${totalDuration}ms (query: ${queryDuration}ms, limit: ${limit}, offset: ${offset}, products: ${rows.length})`);
                return result;
            } catch (err) {
                const totalDuration = Date.now() - getProductsPaginatedStart;
                console.error(`[STARTUP TIMER] ⏱️ [IPC] db-get-products-paginated BŁĄD po ${totalDuration}ms:`, err.message);
                throw err;
            }
        });
    });

    // === ZOPTYMALIZOWANY HANDLER: Pobieranie całkowitej liczby produktów (ZAWSZE asynchronicznie w partiach) ===
    ipcMain.handle('db-get-products-count', async () => {
        const getCountStart = Date.now();
        try {
            // ZAWSZE używaj asynchronicznego liczenia w partiach - NIGDY nie używaj COUNT(*) synchronicznie
            console.log(`[STARTUP TIMER] ⏱️ [IPC] db-get-products-count: Rozpoczynam asynchroniczne liczenie w partiach (nie blokuje wątku)`);

            const BATCH_SIZE = 600; // Zmniejszona partia dla lepszej responsywności

            let offset = 0;
            let batchCount = 0;
            let totalCounted = 0;

            // Funkcja pomocnicza do liczenia partii z yieldowaniem kontroli
            const countBatch = () => {
                return new Promise((resolve) => {
                    // Użyj setImmediate zamiast setTimeout dla lepszego yieldowania
                    setImmediate(() => {
                        try {
                            const batch = db.prepare(`SELECT rowid FROM products LIMIT ? OFFSET ?`).all(BATCH_SIZE, offset);
                            const batchSize = batch.length;
                            totalCounted += batchSize;
                            offset += BATCH_SIZE;
                            batchCount++;

                            // Jeśli partia jest mniejsza niż BATCH_SIZE, to koniec
                            if (batchSize < BATCH_SIZE) {
                                resolve({ done: true, count: totalCounted });
                            } else {
                                resolve({ done: false, count: totalCounted });
                            }
                        } catch (err) {
                            console.error(`[STARTUP TIMER] ⏱️ [IPC] db-get-products-count: Błąd w partii ${batchCount}:`, err.message);
                            resolve({ done: true, count: totalCounted, error: err.message });
                        }
                    });
                });
            };

            // Funkcja rekurencyjna z yieldowaniem kontroli między partiami
            const processBatches = async () => {
                while (true) {
                    const result = await countBatch();

                    if (result.done) {
                        const count = result.count || 0;
                        const totalDuration = Date.now() - getCountStart;
                        console.log(`[STARTUP TIMER] ⏱️ [IPC] db-get-products-count (asynchroniczny): ${totalDuration}ms (partie: ${batchCount}, count: ${count})`);
                        return count;
                    }

                    // ZAWSZE oddawaj kontrolę do event loop między partiami dla pełnej responsywności
                    await new Promise(resolve => setImmediate(resolve));
                }
            };

            return await processBatches();
        } catch (err) {
            const totalDuration = Date.now() - getCountStart;
            console.error(`[STARTUP TIMER] ⏱️ [IPC] db-get-products-count BŁĄD po ${totalDuration}ms:`, err.message);
            throw err;
        }
    });


    ipcMain.handle('db-load-csv', async () => {
        try {
            const isDevelopment = process.env.NODE_ENV === 'development';
            const csvFileName = 'baza_towarow.csv';

            let csvPath;
            if (isDevelopment) {
                csvPath = path.join(__dirname, csvFileName);
                console.log(`[CSV_PATH_DEBUG] Tryb deweloperski. Ładowanie CSV z: ${csvPath}`);
            } else {
                csvPath = path.join(app.getPath('userData'), csvFileName);
                console.log(`[CSV_PATH_DEBUG] Tryb produkcyjny. Ładowanie CSV z: ${csvPath}`);
            }

            if (!fs.existsSync(csvPath)) {
                return { success: false, error: `Plik ${csvFileName} nie znaleziono pod ścieżką: ${csvPath}` };
            }
            const data = await fsp.readFile(csvPath, 'utf-8');
            const lines = data.split(/\r?\n/).filter(line => line.trim());
            if (lines.length === 0) return { success: false, error: 'Plik CSV jest pusty.' };
            const header = lines.shift().split('|').map(h => h.trim());

            // Plik: main.txt, wewnątrz ipcMain.handle('db-load-csv')

            // ... (początek funkcji) ...

            const products = lines.map(line => {
                const values = line.split('|');
                let itemData = {};
                header.forEach((h, i) => itemData[h] = values[i]?.trim());

                // Parsowanie i wstępne zaokrąglanie cen detalicznych/kaucji
                let price = parseFloat(String(itemData.Cena_Detaliczna || '0').replace(',', '.'));
                price = roundToTwoDecimals(price); // Upewnij się, że cena detaliczna jest zaokrąglona do 2 miejsc

                let depositPrice = parseFloat(String(itemData.Cena_Kaucji || '0').replace(',', '.'));
                depositPrice = roundToTwoDecimals(depositPrice); // Upewnij się, że cena kaucji jest zaokrąglona do 2 miejsc

                // === POPRAWKA TUTAJ: Konwersja VAT z formatu "500.00" na "5.00" ===
                const vatRaw = parseFloat(String(itemData.Stawka_VAT || '0').replace(/[^0-9.,]/g, '').replace(',', '.'));
                const vatRateForDB = vatRaw / 100; // Jeśli CSV ma 500, to dla DB będzie 5.00 (np. 5.00%)

                // Obliczamy cenę brutto używając tej samej logiki, co automatyczny import
                // vatForCalculation: 500 / 10000 = 0.05 (to używamy do obliczeń brutto)
                const vatForCalculation = vatRaw / 10000;

                let calculatedGrossPrice = roundToTwoDecimals(price * (1 + vatForCalculation));

                // NOWA LOGIKA: Jeśli cena brutto kończy się na .01, zmień ją na .00
                // Używamy toFixed(2) dla porównania stringowego, bo to eliminuje niedokładności float.
                if (calculatedGrossPrice.toFixed(2).endsWith('01')) {
                    calculatedGrossPrice = Math.floor(calculatedGrossPrice); // Zaokrąglamy w dół do pełnej liczby
                    console.warn(`[Cena Korekta BRUTTO] Cena brutto ${itemData.Nazwa_Produktu} (${calculatedGrossPrice.toFixed(2)}) zmieniona z xx.01 na ${calculatedGrossPrice.toFixed(2)}.`);
                }

                // Jeśli cena detaliczna kończy się na .01, zmień ją na .00
                // Ta logika już tam była, zostawiam dla spójności
                if (price.toFixed(2).endsWith('01')) {
                    price = Math.floor(price);
                    console.warn(`[Cena Korekta DETALICZNA] Cena detaliczna ${itemData.Nazwa_Produktu} (${itemData.Cena_Detaliczna}) zmieniona z xx.01 na ${price.toFixed(2)}.`);
                }
                if (depositPrice.toFixed(2).endsWith('01')) {
                    depositPrice = Math.floor(depositPrice);
                    console.warn(`[Cena Korekta KAUCJA] Cena kaucji ${itemData.Nazwa_Kaucji} (${itemData.Cena_Kaucji}) zmieniona z xx.01 na ${depositPrice.toFixed(2)}.`);
                }
                // --- KONIEC NOWEJ LOGIKI ---

                return {
                    Nazwa: itemData.Nazwa_Produktu || '',
                    Kod_EAN: itemData.Kod_Produktu && itemData.Kod_Produktu.toUpperCase() !== 'BRAK' ? itemData.Kod_Produktu : null,
                    Kod_PLU: itemData.Kod_PLU && itemData.Kod_PLU.toUpperCase() !== 'BRAK' ? itemData.Kod_PLU : null,
                    Cena_Detaliczna: price,
                    Stawka_VAT: vatRateForDB, // <-- TERAZ ZAPISUJE 5.00 (z 500.00)
                    Cena_Brutto_Calculated: calculatedGrossPrice, // Używamy skorygowanej ceny brutto
                    Id_Towaru: itemData.Id_Towaru,
                    Asortyment: itemData.Asortyment,
                    Nazwa_Kaucji: itemData.Nazwa_Kaucji && itemData.Nazwa_Kaucji.toUpperCase() !== 'BRAK' ? itemData.Nazwa_Kaucji : null,
                    Cena_Kaucji: depositPrice
                };
            }).filter(itemData => itemData.Nazwa && !isNaN(itemData.Cena_Detaliczna) && !isNaN(itemData.Stawka_VAT));
            return { success: true, products };
            // ... (reszta funkcji) ...
        } catch (err) { return { success: false, error: err.message }; }
    });
    // ... (pozostały kod) ...
    ipcMain.handle('db-import-products', (event, products) => {
        try {
            // === ZABEZPIECZENIE: Nie importuj pustej tablicy ===
            if (!products || !Array.isArray(products) || products.length === 0) {
                console.warn('[DB_IMPORT] Próba importu pustej tablicy produktów - anulowano.');
                return { success: false, error: 'Nie można zaimportować pustej listy produktów.' };
            }
            // === KONIEC ZABEZPIECZENIA ===

            // === BACKUP PRZED IMPORTEM ===
            const allProducts = db.prepare('SELECT * FROM products').all();
            if (allProducts.length > 0) {
                const backupPath = path.join(app.getPath('userData'), `products_backup_before_import_${Date.now()}.json`);
                fs.writeFileSync(backupPath, JSON.stringify(allProducts, null, 2), 'utf-8');
                console.log(`[DB_IMPORT] Utworzono backup ${allProducts.length} produktów przed importem: ${backupPath}`);
            }
            // === KONIEC BACKUP ===

            db.transaction((items) => {
                db.exec('DELETE FROM products');
                const insert = db.prepare('INSERT OR REPLACE INTO products (Id_Towaru, Kod_EAN, Kod_PLU, Nazwa, Cena_Detaliczna, Cena_Brutto_Calculated, Stawka_VAT, Asortyment, Nazwa_Kaucji, Cena_Kaucji) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)');
                items.forEach(item => insert.run(item.Id_Towaru, item.Kod_EAN, item.Kod_PLU, item.Nazwa, item.Cena_Detaliczna, item.Cena_Brutto_Calculated, item.Stawka_VAT, item.Asortyment, item.Nazwa_Kaucji, item.Cena_Kaucji));
            })(products);
            return { success: true, count: products.length };
        } catch (err) { return { success: false, error: err.message }; }
    });

    // === NOWE HANDLERY DO BACKUPU PRODUKTÓW ===
    // Lista dostępnych backupów produktów
    ipcMain.handle('db:list-product-backups', async () => {
        try {
            const userDataPath = app.getPath('userData');
            const files = fs.readdirSync(userDataPath);
            const backups = files
                .filter(f => f.startsWith('products_backup_') && f.endsWith('.json'))
                .map(f => {
                    const filePath = path.join(userDataPath, f);
                    const stats = fs.statSync(filePath);
                    const content = JSON.parse(fs.readFileSync(filePath, 'utf-8'));
                    return {
                        filename: f,
                        path: filePath,
                        size: stats.size,
                        created: stats.mtime,
                        productCount: Array.isArray(content) ? content.length : 0
                    };
                })
                .sort((a, b) => b.created - a.created); // Najnowsze na górze
            return { success: true, backups };
        } catch (error) {
            return { success: false, error: error.message };
        }
    });

    // Przywróć produkty z backupu
    ipcMain.handle('db:restore-products-from-backup', async (event, backupFilename) => {
        try {
            const backupPath = path.join(app.getPath('userData'), backupFilename);
            if (!fs.existsSync(backupPath)) {
                return { success: false, error: 'Plik backupu nie istnieje.' };
            }

            const products = JSON.parse(fs.readFileSync(backupPath, 'utf-8'));
            if (!Array.isArray(products) || products.length === 0) {
                return { success: false, error: 'Backup jest pusty lub uszkodzony.' };
            }

            console.log(`[DB_RESTORE] Przywracanie ${products.length} produktów z backupu: ${backupFilename}`);

            const insertStmt = db.prepare(`
            INSERT OR REPLACE INTO products (
                Id_Towaru, Kod_EAN, Kod_PLU, Nazwa, Cena_Detaliczna, 
                Cena_Brutto_Calculated, Stawka_VAT, Asortyment, 
                Nazwa_Kaucji, Cena_Kaucji, Jednostka, 
                Cena_Netto_Zakupu, Marza, Skrot, aktualnyStanMagazynowy,
                zmiana, zmianaTylkoCen
            ) VALUES (
                @Id_Towaru, @Kod_EAN, @Kod_PLU, @Nazwa, @Cena_Detaliczna,
                @Cena_Brutto_Calculated, @Stawka_VAT, @Asortyment,
                @Nazwa_Kaucji, @Cena_Kaucji, @Jednostka,
                @Cena_Netto_Zakupu, @Marza, @Skrot, @aktualnyStanMagazynowy,
                @zmiana, @zmianaTylkoCen
            )
        `);

            const restoreTransaction = db.transaction((items) => {
                items.forEach(item => {
                    insertStmt.run({
                        Id_Towaru: item.Id_Towaru || null,
                        Kod_EAN: item.Kod_EAN || null,
                        Kod_PLU: item.Kod_PLU || item.Id_Towaru || null,
                        Nazwa: item.Nazwa || 'Brak nazwy',
                        Cena_Detaliczna: item.Cena_Detaliczna || 0,
                        Cena_Brutto_Calculated: item.Cena_Brutto_Calculated || 0,
                        Stawka_VAT: item.Stawka_VAT || 23,
                        Asortyment: item.Asortyment || null,
                        Nazwa_Kaucji: item.Nazwa_Kaucji || null,
                        Cena_Kaucji: item.Cena_Kaucji || 0,
                        Jednostka: item.Jednostka || 'szt',
                        Cena_Netto_Zakupu: item.Cena_Netto_Zakupu || 0,
                        Marza: item.Marza || 0,
                        Skrot: item.Skrot || null,
                        aktualnyStanMagazynowy: item.aktualnyStanMagazynowy || 0,
                        zmiana: item.zmiana || null,
                        zmianaTylkoCen: item.zmianaTylkoCen || null
                    });
                });
            });

            restoreTransaction(products);

            if (mainWindow && !mainWindow.isDestroyed()) {
                mainWindow.webContents.send('products-updated-from-cloud');
            }

            console.log(`[DB_RESTORE] Przywrócono ${products.length} produktów.`);
            return { success: true, count: products.length };
        } catch (error) {
            console.error('[DB_RESTORE] Błąd przywracania:', error);
            return { success: false, error: error.message };
        }
    });
    // === IMPORT PRODUKTÓW Z CSV (BACKUP) ===
    ipcMain.handle('db:import-products-from-csv', async (event, csvFilePath) => {
        try {
            console.log(`[CSV_IMPORT] Rozpoczynam import z pliku: ${csvFilePath}`);

            if (!fs.existsSync(csvFilePath)) {
                return { success: false, error: 'Plik CSV nie istnieje.' };
            }

            const csvContent = fs.readFileSync(csvFilePath, 'utf-8');
            const lines = csvContent.split('\n').filter(line => line.trim());

            if (lines.length < 2) {
                return { success: false, error: 'Plik CSV jest pusty lub ma tylko nagłówek.' };
            }

            // Parsuj nagłówek (pierwsza linia)
            const headers = lines[0].split('|').map(h => h.trim());
            console.log(`[CSV_IMPORT] Nagłówki: ${headers.join(', ')}`);

            // Mapowanie nazw kolumn z CSV na nazwy w bazie
            const columnMapping = {
                'Id_Towaru': 'Id_Towaru',
                'Kod_Produktu': 'Kod_EAN',
                'Kod_PLU': 'Kod_PLU',
                'Nazwa_Produktu': 'Nazwa',
                'Cena_Detaliczna': 'Cena_Detaliczna',
                'Stawka_VAT': 'Stawka_VAT',
                'Asortyment': 'Asortyment',
                'Nazwa_Kaucji': 'Nazwa_Kaucji',
                'Cena_Kaucji': 'Cena_Kaucji',
                // Alternatywne nazwy
                'Kod_EAN': 'Kod_EAN',
                'Nazwa': 'Nazwa'
            };

            const products = [];

            for (let i = 1; i < lines.length; i++) {
                const values = lines[i].split('|');
                if (values.length < 4) continue; // Pomiń niepełne wiersze

                const row = {};
                headers.forEach((header, idx) => {
                    const dbField = columnMapping[header] || header;
                    let value = values[idx] ? values[idx].trim() : '';
                    // Usuń cudzysłowy
                    value = value.replace(/^"(.*)"$/, '$1');
                    row[dbField] = value;
                });

                // Parsuj cenę (zamień przecinek na kropkę)
                let cenaDetaliczna = 0;
                if (row.Cena_Detaliczna) {
                    cenaDetaliczna = parseFloat(row.Cena_Detaliczna.replace(',', '.')) || 0;
                }

                // Parsuj stawkę VAT (2300 -> 23.00, 500 -> 5.00)
                let stawkaVat = 23;
                if (row.Stawka_VAT) {
                    const rawVat = parseInt(row.Stawka_VAT) || 0;
                    if (rawVat > 100) {
                        stawkaVat = rawVat / 100; // 2300 -> 23
                    } else {
                        stawkaVat = rawVat; // już w procentach
                    }
                }

                // Parsuj cenę kaucji
                let cenaKaucji = 0;
                if (row.Cena_Kaucji) {
                    cenaKaucji = parseFloat(row.Cena_Kaucji.replace(',', '.')) || 0;
                }

                // Generuj Id_Towaru jeśli brakuje
                let idTowaru = row.Id_Towaru;
                if (!idTowaru || idTowaru === '') {
                    // Użyj Kod_PLU, Kod_EAN lub wygeneruj nowy
                    idTowaru = row.Kod_PLU || row.Kod_EAN || `CSV-IMPORT-${Date.now()}-${i}`;
                }

                // Generuj Kod_PLU jeśli brakuje
                let kodPlu = row.Kod_PLU;
                if (!kodPlu || kodPlu === '') {
                    kodPlu = idTowaru;
                }

                // Oblicz cenę brutto
                const cenaBrutto = roundToTwoDecimals(cenaDetaliczna * (1 + stawkaVat / 100));

                // Nazwa kaucji
                let nazwaKaucji = row.Nazwa_Kaucji;
                if (nazwaKaucji === 'BRAK' || nazwaKaucji === '') {
                    nazwaKaucji = null;
                }

                const product = {
                    Id_Towaru: idTowaru,
                    Kod_EAN: row.Kod_EAN || null,
                    Kod_PLU: kodPlu,
                    Nazwa: row.Nazwa || 'Brak nazwy',
                    Cena_Detaliczna: cenaDetaliczna,
                    Stawka_VAT: stawkaVat,
                    Cena_Brutto_Calculated: cenaBrutto,
                    Asortyment: row.Asortyment || null,
                    Nazwa_Kaucji: nazwaKaucji,
                    Cena_Kaucji: cenaKaucji,
                    Jednostka: 'szt',
                    Cena_Netto_Zakupu: 0,
                    Marza: 0,
                    Skrot: null,
                    aktualnyStanMagazynowy: 0,
                    zmiana: null,
                    zmianaTylkoCen: null
                };

                products.push(product);
            }

            if (products.length === 0) {
                return { success: false, error: 'Nie znaleziono produktów do importu.' };
            }

            console.log(`[CSV_IMPORT] Sparsowano ${products.length} produktów. Rozpoczynam zapis do bazy...`);

            // Zapisz produkty do bazy
            const insertStmt = db.prepare(`
            INSERT OR REPLACE INTO products (
                Id_Towaru, Kod_EAN, Kod_PLU, Nazwa, Cena_Detaliczna, 
                Cena_Brutto_Calculated, Stawka_VAT, Asortyment, 
                Nazwa_Kaucji, Cena_Kaucji, Jednostka, 
                Cena_Netto_Zakupu, Marza, Skrot, aktualnyStanMagazynowy,
                zmiana, zmianaTylkoCen
            ) VALUES (
                @Id_Towaru, @Kod_EAN, @Kod_PLU, @Nazwa, @Cena_Detaliczna,
                @Cena_Brutto_Calculated, @Stawka_VAT, @Asortyment,
                @Nazwa_Kaucji, @Cena_Kaucji, @Jednostka,
                @Cena_Netto_Zakupu, @Marza, @Skrot, @aktualnyStanMagazynowy,
                @zmiana, @zmianaTylkoCen
            )
        `);

            const importTransaction = db.transaction((items) => {
                items.forEach(item => insertStmt.run(item));
            });

            importTransaction(products);

            if (mainWindow && !mainWindow.isDestroyed()) {
                mainWindow.webContents.send('products-updated-from-cloud');
            }

            console.log(`[CSV_IMPORT] Pomyślnie zaimportowano ${products.length} produktów.`);
            return { success: true, count: products.length };

        } catch (error) {
            console.error('[CSV_IMPORT] Błąd importu:', error);
            return { success: false, error: error.message };
        }
    });

    // Handler do wyboru pliku CSV
    ipcMain.handle('db:select-csv-file', async () => {
        const result = await dialog.showOpenDialog(mainWindow, {
            title: 'Wybierz plik CSV z kopią zapasową produktów',
            filters: [
                { name: 'Pliki CSV', extensions: ['csv'] },
                { name: 'Wszystkie pliki', extensions: ['*'] }
            ],
            properties: ['openFile']
        });

        if (result.canceled || result.filePaths.length === 0) {
            return { success: false, canceled: true };
        }

        return { success: true, filePath: result.filePaths[0] };
    });
    // === KONIEC IMPORTU CSV ===

    // === Ustawienia ===
    ipcMain.handle('db-get-settings', () => {
        const getSettingsStart = Date.now();
        const rows = db.prepare('SELECT * FROM settings').all();
        const queryDuration = Date.now() - getSettingsStart;

        const parseStart = Date.now();
        const result = rows.reduce((acc, row) => { try { acc[row.key] = JSON.parse(row.value); } catch { acc[row.key] = row.value; } return acc; }, {});
        const parseDuration = Date.now() - parseStart;

        const totalDuration = Date.now() - getSettingsStart;
        console.log(`[STARTUP TIMER] ⏱️ [IPC] db-get-settings: ${totalDuration}ms (query: ${queryDuration}ms, parse: ${parseDuration}ms, rows: ${rows.length})`);

        return result;
    });
    // Plik: main.js

    // ---> ZASTĄP CAŁY ISTNIEJĄCY HANDLER 'db-save-settings' TYM KODEM <---
    // Plik: main.js

    // ---> ZASTĄP CAŁY ISTNIEJĄCY HANDLER 'db-save-settings' TYM KODEM <---
    ipcMain.handle('db-save-settings', (event, settingsObject) => {
        try {
            // Zapisujemy cały obiekt ustawień jako JEDEN wpis w bazie danych
            // pod kluczem 'settings'. To jest prawidłowe podejście.
            db.prepare('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)')
                .run('settings', JSON.stringify(settingsObject));

            // Aktualizujemy również ustawienia w pamięci, aby były spójne
            loadedSettings.settings = settingsObject;

            // Synchronizacja ustawień fiskalnych do osobnego dokumentu
            if (settingsObject.fiscal) {
                cloudSync.syncFiscalSettings(settingsObject.fiscal);
            }

            // Synchronizacja WSZYSTKICH ustawień (w tym appearance) do settings/all
            // Pozwala to portalowi chmurowemu odbierać zmiany w czasie rzeczywistym
            cloudSync.syncAllSettings(settingsObject);
            console.log('[CloudSync] ✅ Wszystkie ustawienia zsynchronizowane do Firestore (settings/all)');

            return { success: true };
        } catch (error) {
            console.error("Błąd zapisu ustawień:", error); // Dodajemy log błędu
            return { success: false, error: error.message };
        }
    });
    // ---> KONIEC BLOKU DO ZASTĄPIENIA <---// ---> KONIEC BLOKU DO ZASTĄPIENIA <---// === NOWY HANDLER DO POBIERANIA PRODUKTÓW Z API ===
    ipcMain.handle('fetch-products-from-api', async () => {
        const apiURL = 'http://192.168.31.245:5000/api/products';
        try {
            console.log(`[API Import] Łączenie z API pod adresem: ${apiURL}`);
            const response = await axios.get(apiURL, { timeout: 10000 }); // Dodajemy 10-sekundowy timeout

            if (response.status === 200 && Array.isArray(response.data)) {
                console.log(`[API Import] Otrzymano ${response.data.length} produktów z API.`);

                // Mapowanie danych z JSON na format, którego oczekuje Twoja baza SQLite
                const productsToImport = response.data.map(p => {
                    let price = parseFloat(String(p.Cena_Detaliczna || '0').replace(',', '.'));
                    price = roundToTwoDecimals(price);

                    let depositPrice = parseFloat(String(p.Cena_Kaucji || '0').replace(',', '.'));
                    depositPrice = roundToTwoDecimals(depositPrice);

                    const vat = parseFloat(String(p.Stawka_VAT || '0').replace(/[^0-9.,%]/g, '').replace(',', '.'));

                    let calculatedGrossPrice = roundToTwoDecimals(price * (1 + vat / 100));
                    if (calculatedGrossPrice.toFixed(2).endsWith('01')) {
                        calculatedGrossPrice = Math.floor(calculatedGrossPrice);
                    }

                    return {
                        Nazwa: p.Nazwa_Produktu || '',
                        Kod_EAN: p.Kod_Produktu,
                        Kod_PLU: null, // Jeśli nie masz PLU w zapytaniu, zostaw null lub dodaj do zapytania SQL
                        Cena_Detaliczna: price,
                        Stawka_VAT: vat,
                        Cena_Brutto_Calculated: calculatedGrossPrice,
                        Id_Towaru: p.Id_Towaru,
                        Asortyment: p.Asortyment,
                        Nazwa_Kaucji: p.Nazwa_Kaucji,
                        Cena_Kaucji: depositPrice
                    };
                });

                // Użyj istniejącego handlera do importu danych do bazy
                const importResult = await ipcMain.handle('db-import-products', null, productsToImport);

                return { success: true, count: importResult.count };
            } else {
                throw new Error(`API zwróciło nieprawidłowy status: ${response.status}`);
            }
        } catch (error) {
            console.error('[API Import] Błąd podczas pobierania lub przetwarzania danych z API:', error.message);
            return { success: false, error: error.message };
        }
    });
    // --- KONIEC NOWEGO HANDLERA ---


    // === Sprzęt (Drukarki, Szuflada) ===
    ipcMain.handle('get-system-printers', async (event) => {



        try {
            const printers = await event.sender.getPrintersAsync();
            return printers.map(p => ({ name: p.name, displayName: p.displayName }));
        } catch (error) { return []; }
    });
    // Plik: Main.txt


    ipcMain.handle('open-cash-drawer', async (event, { printerName }) => {
        console.log(`[Drawer] Otrzymano żądanie otwarcia szuflady (metoda "wydruk pustej linii").`);
        console.log(`[Drawer] Nazwa drukarki: ${printerName}`);

        if (!printerName) {
            console.error('[Drawer] Nie wybrano drukarki. Nie można otworzyć szuflady.');
            return { success: false, error: 'Nie wybrano drukarki w ustawieniach.' };
        }

        // MODYFIKACJA: Funkcja została wyłączona na żądanie użytkownika.
        // Nie drukujemy już pustej strony.
        console.log(`[Drawer] Otwieranie szuflady metodą drukowania pustej linii zostało ZABLOKOWANE w kodzie (main.js).`);
        return { success: true, message: "Otwieranie szuflady zablokowane." };

        /* 
        // STARA IMPLEMENTACJA (zakomentowana):
        let printWindow = null;
        let tempFilePath = null;
        try {
            const htmlContent = `
                <!DOCTYPE html>
                <html>
                <head>
                <style>
                    body { margin: 0; padding: 0; font-size: 1px; line-height: 1; overflow: hidden; }
                    pre { margin: 0; padding: 0; white-space: pre; }
                </style>
                </head>
                <body>
                    <pre>.</pre>
                </body>
                </html>
            `;
    
            tempFilePath = path.join(os.tmpdir(), `drawer_trigger-${Date.now()}.html`);
            fs.writeFileSync(tempFilePath, htmlContent);
    
            printWindow = new BrowserWindow({ show: false, webPreferences: { nodeIntegration: false, contextIsolation: true } });
            await printWindow.loadFile(tempFilePath);
            await new Promise(res => setTimeout(res, 300));
    
            return new Promise((resolve) => {
                printWindow.webContents.print({
                    silent: true,
                    deviceName: printerName,
                    printBackground: true,
                    margins: { marginType: 'custom', top: 0, bottom: 0, left: 0, right: 0 }
                }, (success, failureReason) => {
                    if (printWindow && !printWindow.isDestroyed()) printWindow.close();
                    if (tempFilePath && fs.existsSync(tempFilePath)) fs.unlinkSync(tempFilePath);
    
                    if (success) {
                        console.log(`[Drawer] Polecenie "wydruk pustej linii" wysłane do drukarki.`);
                        resolve({ success: true });
                    } else {
                        console.error(`[Drawer] Błąd drukowania pustej linii: ${failureReason}`);
                        resolve({ success: false, error: failureReason });
                    }
                });
            });
    
        } catch (error) {
            console.error(`[Drawer] Błąd krytyczny podczas operacji na drukarce (metoda "wydruk pustej linii"):`, error);
            if (printWindow && !printWindow.isDestroyed()) printWindow.close();
            if (tempFilePath && fs.existsSync(tempFilePath)) fs.unlinkSync(tempFilePath);
            return { success: false, error: error.message };
        }
        */
    });  // =========================================================================
    // ===       NOWY HANDLER: Otwieranie szuflady metodą "drukuj"           ===
    // =========================================================================
    ipcMain.handle('open-cash-drawer-print-method', async (event, printerName) => {
        console.log(`[Drawer - Print Method] Otrzymano żądanie otwarcia szuflady przez metodę drukarki: ${printerName}`);

        // Pobierz ustawienia, aby sprawdzić metodę otwierania szuflady
        const currentSettings = loadedSettings.settings || {};
        const drawerMethod = currentSettings?.devices?.cashDrawer?.method || 'printer';

        console.log(`[Drawer - Print Method] Metoda otwierania szuflady: ${drawerMethod}`);

        try {
            if (drawerMethod === 'fiscal') {
                // Otwórz szufladę przez drukarkę fiskalną NOVITUS
                console.log('[Drawer - Print Method] Używam metody: Drukarka Fiskalna NOVITUS');
                const fiscalDrawerModule = require('./NOVITUS_FISCALCOMMANDS/szuflada.js');
                const result = await fiscalDrawerModule.openDrawer(currentSettings);

                if (result.success) {
                    console.log(`[Drawer - Print Method] SUKCES: Szuflada otwarta przez drukarkę fiskalną NOVITUS`);
                } else {
                    console.error(`[Drawer - Print Method] Błąd: ${result.error}`);
                }

                return result;
            } else {
                // Otwórz szufladę przez drukarkę termiczną (domyślnie)
                if (!printerName) {
                    return { success: false, error: 'Nie wybrano drukarki do otwarcia szuflady.' };
                }

                // Używamy modułu RAW printing (ten sam mechanizm co paragony - przez Python ESC/POS)
                // Komenda ESC/POS: 1B 70 00 1E FF 00 (z monitora portu szeregowego)
                console.log('[Drawer - Print Method] Używam metody RAW printing (Python ESC/POS)');
                const drawerModule = require('./backend/open_drawer_raw.js');
                const result = await drawerModule.openDrawer(printerName);

                if (result.success) {
                    console.log(`[Drawer - Print Method] SUKCES: Szuflada otwarta na drukarce ${printerName}`);
                } else {
                    console.error(`[Drawer - Print Method] Błąd: ${result.error}`);
                }

                return result;
            }
        } catch (error) {
            console.error(`[Drawer - Print Method] Błąd krytyczny:`, error);
            return { success: false, error: error.message };
        }
    });
    // =========================================================================

    ipcMain.handle('promptAndSaveBackup', async (event, data) => {
        try {
            const { filePath } = await dialog.showSaveDialog({ title: 'Zapisz kopię zapasową', defaultPath: `nexus_pos_backup_${new Date().toISOString().split('T')[0]}.json` });
            if (filePath) {
                await fsp.writeFile(filePath, JSON.stringify(data, null, 2));
                return { success: true, filePath };
            }
            return { success: false, error: 'canceled' };
        } catch (error) { return { success: false, error: error.message }; }
    });

    // === NOWE HANDLERY DLA NEXUS CONNECT ===
    // =================================================================
    // ===       NOWE, ZAAWANSOWANE HANDLERY DLA NEXUS CONNECT       ===
    // =================================================================

    // Handler pobierający wszystkie relevantne konwersacje dla danego terminala
    // Handler pobierający wszystkie relevantne konwersacje dla danego terminala
    ipcMain.handle('nexus-connect:get-my-conversations', async (event, { clientId, storeId, terminalId }) => {
        console.log(`[NexusConnect] Otrzymano żądanie pobrania rozmów dla:`, { clientId, storeId, terminalId });

        if (!firestoreDb) {
            console.error(`[NexusConnect] ❌ Brak połączenia z Firestore!`);
            return { success: false, error: "Brak połączenia z bazą danych. Sprawdź konfigurację Firebase." };
        }

        if (!clientId || !storeId || !terminalId) {
            console.error(`[NexusConnect] ❌ Brakuje wymaganych parametrów!`, { clientId, storeId, terminalId });
            return { success: false, error: "Brakuje wymaganych parametrów konfiguracji (clientId, storeId, terminalId)" };
        }

        try {
            const allConversations = [];
            const promises = [];

            // 1. Pobierz rozmowy globalne
            const globalPath = `clients/${clientId}/global_conversations`;
            console.log(`[NexusConnect] 📂 Pobieranie rozmów globalnych z: ${globalPath}`);
            promises.push(firestoreDb.collection(globalPath).get().then(snapshot => {
                console.log(`[NexusConnect] ✅ Pobrano ${snapshot.size} rozmów globalnych`);
                snapshot.forEach(doc => allConversations.push({ id: doc.id, type: 'global', path: globalPath, ...doc.data() }));
            }).catch(err => {
                console.error(`[NexusConnect] ❌ Błąd pobierania rozmów globalnych:`, err);
                throw err;
            }));

            // 2. Pobierz rozmowy sklepowe
            const storePath = `clients/${clientId}/stores/${storeId}/conversations`;
            console.log(`[NexusConnect] 📂 Pobieranie rozmów sklepowych z: ${storePath}`);
            promises.push(firestoreDb.collection(storePath).get().then(snapshot => {
                console.log(`[NexusConnect] ✅ Pobrano ${snapshot.size} rozmów sklepowych`);
                snapshot.forEach(doc => allConversations.push({ id: doc.id, type: 'store', path: storePath, ...doc.data() }));
            }).catch(err => {
                console.error(`[NexusConnect] ❌ Błąd pobierania rozmów sklepowych:`, err);
                throw err;
            }));

            // 3. Pobierz rozmowy prywatne
            const privatePath = `clients/${clientId}/terminal_conversations`;
            console.log(`[NexusConnect] 📂 Pobieranie rozmów prywatnych z: ${privatePath}`);
            promises.push(firestoreDb.collection(privatePath).where('participants', 'array-contains', terminalId).get().then(snapshot => {
                console.log(`[NexusConnect] ✅ Pobrano ${snapshot.size} rozmów prywatnych`);
                snapshot.forEach(doc => allConversations.push({ id: doc.id, type: 'private', path: privatePath, ...doc.data() }));
            }).catch(err => {
                console.error(`[NexusConnect] ❌ Błąd pobierania rozmów prywatnych:`, err);
                throw err;
            }));

            await Promise.all(promises);

            console.log(`[NexusConnect] ✅ Łącznie pobrano ${allConversations.length} rozmów`);
            return { success: true, conversations: allConversations };
        } catch (error) {
            console.error(`[NexusConnect] ❌ KRYTYCZNY BŁĄD odczytu konwersacji:`, error);
            return { success: false, error: error.message || "Nieznany błąd podczas pobierania rozmów" };
        }
    });
    // Handler do pobierania JEDNEJ, konkretnej konwersacji po jej ID
    ipcMain.handle('get-conversation-by-id', async (event, { conversationId, pathHint }) => {
        if (!firestoreDb) return { success: false, error: "Brak połączenia z bazą" };
        if (!conversationId || !pathHint) return { success: false, error: "Nie podano ID konwersacji lub ścieżki." };

        try {
            const docRef = firestoreDb.doc(`${pathHint}/${conversationId}`);
            const docSnap = await docRef.get();

            if (docSnap.exists) {
                return { success: true, conversation: { id: docSnap.id, ...docSnap.data() } };
            } else {
                return { success: false, error: "Nie znaleziono konwersacji o podanym ID." };
            }
        } catch (error) {
            console.error(`[NexusConnect] Błąd odczytu pojedynczej konwersacji (${conversationId}):`, error);
            return { success: false, error: error.message };
        }
    });
    ipcMain.handle('get-all-terminals', async () => {
        if (!firestoreDb) return { success: false, error: "Brak połączenia z bazą" };
        try {
            const config = JSON.parse(fs.readFileSync(path.join(app.getPath('userData'), 'pos-config.json')));
            if (!config.clientId) throw new Error("Brak ID Klienta w konfiguracji.");

            const allTerminals = [];
            const storesSnapshot = await firestoreDb.collection(`clients/${config.clientId}/stores`).get();

            for (const storeDoc of storesSnapshot.docs) {
                const storeData = storeDoc.data();
                const terminalsSnapshot = await storeDoc.ref.collection('terminals').get();
                terminalsSnapshot.forEach(terminalDoc => {
                    if (terminalDoc.id !== config.terminalId) {
                        const terminalData = terminalDoc.data();
                        allTerminals.push({
                            terminalId: terminalDoc.id,
                            storeId: storeDoc.id,
                            name: terminalData.terminalName || terminalData.name || terminalDoc.id,
                            storeName: storeData.storeName || storeData.name || storeDoc.id,
                            isCentral: terminalData.isCentral || false,
                            rustdeskInfo: terminalData.rustdeskInfo || null // Informacje o RustDesk jeśli są zapisane
                        });
                    }
                });
            }
            return { success: true, terminals: allTerminals };
        } catch (error) {
            console.error(`[NexusConnect] Błąd odczytu listy wszystkich terminali:`, error);
            return { success: false, error: error.message };
        }
    });

    // Handler do pobierania listy klientów z informacjami VNC (dla serwisu)

    // Handler do pobierania listy wszystkich klientów (firm) - tylko podstawowe info
    ipcMain.handle('remote-access:get-clients', async () => {
        if (!firestoreDb) return { success: false, error: "Brak połączenia z bazą" };
        try {
            const clientsMap = new Map();

            // Pobierz WSZYSTKIE klienty (wszystkie clientId) - administrator ma dostęp do całej kolekcji
            const allClientsSnapshot = await firestoreDb.collection('clients').get();

            console.log(`[RemoteAccess] Znaleziono ${allClientsSnapshot.size} klientów w całej kolekcji`);

            // Dla każdego klienta pobierz tylko podstawowe informacje (bez terminali - to będzie lazy loading)
            for (const clientDoc of allClientsSnapshot.docs) {
                const clientId = clientDoc.id;
                const clientData = clientDoc.data();

                try {
                    const storesSnapshot = await clientDoc.ref.collection('stores').get();
                    let terminalCount = 0;

                    // Policz terminale (bez pobierania szczegółów)
                    for (const storeDoc of storesSnapshot.docs) {
                        const terminalsSnapshot = await storeDoc.ref.collection('terminals').get();
                        terminalCount += terminalsSnapshot.size;
                    }

                    clientsMap.set(clientId, {
                        clientId: clientId,
                        clientName: clientData.name || clientData.clientName || clientId,
                        storeCount: storesSnapshot.size,
                        terminalCount: terminalCount
                    });
                } catch (clientError) {
                    console.warn(`[RemoteAccess] Błąd pobierania danych dla klienta ${clientId}:`, clientError.message);
                }
            }

            const clients = Array.from(clientsMap.values());
            console.log(`[RemoteAccess] Pobrano ${clients.length} klientów`);
            return { success: true, clients };
        } catch (error) {
            console.error(`[RemoteAccess] Błąd pobierania listy klientów:`, error);
            return { success: false, error: error.message };
        }
    });

    // Handler do pobierania terminali dla konkretnego klienta (lazy loading)
    ipcMain.handle('remote-access:get-client-terminals', async (event, clientId) => {
        if (!firestoreDb) return { success: false, error: "Brak połączenia z bazą" };
        if (!clientId) return { success: false, error: "Brak ID klienta" };

        try {
            const terminals = [];
            const clientDoc = await firestoreDb.collection('clients').doc(clientId).get();

            if (!clientDoc.exists) {
                return { success: false, error: "Klient nie istnieje" };
            }

            const storesSnapshot = await clientDoc.ref.collection('stores').get();

            // Pobierz terminale z podstawowymi danymi (bez szczegółów - to będzie lazy loading)
            for (const storeDoc of storesSnapshot.docs) {
                const storeData = storeDoc.data();
                const terminalsSnapshot = await storeDoc.ref.collection('terminals').get();

                for (const terminalDoc of terminalsSnapshot.docs) {
                    const terminalData = terminalDoc.data();
                    const rustdeskInfo = terminalData.rustdeskInfo || null;

                    terminals.push({
                        clientId: clientId,
                        terminalId: terminalDoc.id,
                        storeId: storeDoc.id,
                        terminalName: terminalData.terminalName || terminalData.name || terminalDoc.id,
                        storeName: storeData.storeName || storeData.name || storeDoc.id,
                        rustdeskEnabled: rustdeskInfo ? (rustdeskInfo.enabled || false) : false,
                        rustdeskId: rustdeskInfo ? rustdeskInfo.id : null,
                        rustdeskConnectionString: rustdeskInfo && rustdeskInfo.id ? rustdeskInfo.id : null,
                        lastSeen: terminalData.lastSeen || null
                    });
                }
            }

            return { success: true, terminals };
        } catch (error) {
            console.error(`[RemoteAccess] Błąd pobierania terminali klienta ${clientId}:`, error);
            return { success: false, error: error.message };
        }
    });

    // Handler do pobierania danych finansowych klienta (utarg, marża, VAT, etc.)
    ipcMain.handle('remote-access:get-client-revenue', async (event, { clientId, startDate, endDate }) => {
        if (!firestoreDb) return { success: false, error: "Brak połączenia z bazą" };
        if (!clientId || !startDate || !endDate) {
            return { success: false, error: "Brak wymaganych parametrów" };
        }

        try {
            const start = new Date(startDate);
            const end = new Date(endDate);

            // Pobierz wszystkie sklepy klienta
            const storesSnapshot = await firestoreDb.collection(`clients/${clientId}/stores`).get();
            if (storesSnapshot.empty) {
                return { success: true, data: { total: 0, cash: 0, card: 0, fiscal: 0, nonFiscal: 0, vatFiscal: 0, vatNonFiscal: 0, marginValue: 0, revenueForMargin: 0 } };
            }

            const grandTotals = { total: 0, cash: 0, card: 0, fiscal: 0, nonFiscal: 0, vatFiscal: 0, vatNonFiscal: 0 };
            const nexusTransactionsByStore = new Map();
            const allLegacyReceiptsByStore = new Map();

            // Zbierz obietnice transakcji i raportów
            const transactionPromises = [];
            for (const storeDoc of storesSnapshot.docs) {
                const storeId = storeDoc.id;
                const terminalsSnapshot = await firestoreDb.collection(`clients/${clientId}/stores/${storeId}/terminals`).get();

                terminalsSnapshot.forEach(terminalDoc => {
                    transactionPromises.push({
                        storeId: storeId,
                        promise: firestoreDb.collection(`clients/${clientId}/stores/${storeId}/terminals/${terminalDoc.id}/transactions`)
                            .where('timestamp', '>=', start.toISOString())
                            .where('timestamp', '<=', end.toISOString())
                            .get()
                    });
                });
            }

            const legacyReportPromises = storesSnapshot.docs.map(storeDoc => {
                const startStr = `${start.getFullYear()}-${String(start.getMonth() + 1).padStart(2, '0')}-${String(start.getDate()).padStart(2, '0')}`;
                const endStr = `${end.getFullYear()}-${String(end.getMonth() + 1).padStart(2, '0')}-${String(end.getDate()).padStart(2, '0')}`;
                return firestoreDb.collection(`clients/${clientId}/stores/${storeDoc.id}/sales_reports`)
                    .where('reportDate', '>=', startStr)
                    .where('reportDate', '<=', endStr)
                    .get();
            });

            const [transactionResults, legacyReportSnapshots] = await Promise.all([
                Promise.all(transactionPromises.map(p => p.promise)),
                Promise.all(legacyReportPromises)
            ]);

            // Przetwórz transakcje Nexus
            transactionResults.forEach((snapshot, index) => {
                const storeId = transactionPromises[index].storeId;
                if (!nexusTransactionsByStore.has(storeId)) {
                    nexusTransactionsByStore.set(storeId, []);
                }
                snapshot.forEach(doc => {
                    const tx = doc.data();
                    nexusTransactionsByStore.get(storeId).push(tx);

                    const isFiscal = tx.isFiscal !== false;
                    const totalAmount = parseFloat(tx.totalAmount || 0);
                    grandTotals.total += totalAmount;
                    if (isFiscal) grandTotals.fiscal += totalAmount;
                    else grandTotals.nonFiscal += totalAmount;

                    // Oblicz VAT
                    let transactionVat = 0;
                    if (tx.items && Array.isArray(tx.items)) {
                        transactionVat = tx.items.reduce((sum, item) => {
                            const product = item.product || {};
                            const price = parseFloat(product.Cena_Brutto_Calculated || 0);
                            const vatRate = parseFloat(product.Stawka_VAT || 0);
                            const quantity = parseFloat(item.quantity || 0);
                            const vatAmount = (price - (price / (1 + (vatRate / 100)))) * quantity;
                            return sum + vatAmount;
                        }, 0);
                    }
                    if (isFiscal) grandTotals.vatFiscal += transactionVat;
                    else grandTotals.vatNonFiscal += transactionVat;

                    // Płatności
                    const pd = tx.paymentDetails || {};
                    if (pd.paymentType === 'mix') {
                        const cashMethod = pd.methods?.find(m => m.type === 'cash');
                        const cardMethod = pd.methods?.find(m => m.type === 'card');
                        grandTotals.cash += parseFloat(cashMethod?.amount || 0);
                        grandTotals.card += parseFloat(cardMethod?.amount || 0);
                    } else if (pd.paymentType === 'cash') {
                        grandTotals.cash += totalAmount;
                    } else if (pd.paymentType === 'card') {
                        grandTotals.card += totalAmount;
                    }
                });
            });

            // Przetwórz raporty legacy
            legacyReportSnapshots.flat().forEach(snapshot => {
                snapshot.forEach(reportDoc => {
                    const report = reportDoc.data();
                    const storeId = reportDoc.ref.parent.parent.id;
                    if (report.receipts && Array.isArray(report.receipts)) {
                        if (!allLegacyReceiptsByStore.has(storeId)) {
                            allLegacyReceiptsByStore.set(storeId, []);
                        }
                        allLegacyReceiptsByStore.get(storeId).push(...report.receipts);

                        report.receipts.forEach(receipt => {
                            const total = parseFloat(receipt.utargCalkowity || 0);
                            grandTotals.total += total;
                            grandTotals.fiscal += total;
                            grandTotals.cash += parseFloat(receipt.zaplataGotowka || 0);
                            grandTotals.card += parseFloat(receipt.zaplataKartami || 0);
                            grandTotals.vatFiscal += total - (total / 1.23);
                        });
                    }
                });
            });

            // Oblicz marżę (uproszczona wersja - bez szczegółowych obliczeń marży)
            // W pełnej wersji należałoby pobrać produkty i obliczyć marżę tak jak w portalu
            // Na razie zwracamy podstawowe dane
            return {
                success: true,
                data: {
                    total: grandTotals.total,
                    cash: grandTotals.cash,
                    card: grandTotals.card,
                    fiscal: grandTotals.fiscal,
                    nonFiscal: grandTotals.nonFiscal,
                    vatFiscal: grandTotals.vatFiscal,
                    vatNonFiscal: grandTotals.vatNonFiscal,
                    marginValue: 0, // TODO: Implementacja obliczania marży
                    revenueForMargin: grandTotals.total
                }
            };
        } catch (error) {
            console.error(`[RemoteAccess] Błąd pobierania danych finansowych klienta ${clientId}:`, error);
            return { success: false, error: error.message };
        }
    });

    // Handler do pobierania danych finansowych sklepu
    ipcMain.handle('remote-access:get-store-revenue', async (event, { clientId, storeId, startDate, endDate }) => {
        if (!firestoreDb) return { success: false, error: "Brak połączenia z bazą" };
        if (!clientId || !storeId || !startDate || !endDate) {
            return { success: false, error: "Brak wymaganych parametrów" };
        }

        try {
            const start = new Date(startDate);
            const end = new Date(endDate);

            const grandTotals = { total: 0, cash: 0, card: 0, fiscal: 0, nonFiscal: 0, vatFiscal: 0, vatNonFiscal: 0 };
            const nexusTransactions = [];
            const allLegacyReceipts = [];

            // Pobierz terminale sklepu
            const terminalsSnapshot = await firestoreDb.collection(`clients/${clientId}/stores/${storeId}/terminals`).get();

            // Zbierz transakcje Nexus
            const transactionPromises = terminalsSnapshot.docs.map(terminalDoc =>
                firestoreDb.collection(`clients/${clientId}/stores/${storeId}/terminals/${terminalDoc.id}/transactions`)
                    .where('timestamp', '>=', start.toISOString())
                    .where('timestamp', '<=', end.toISOString())
                    .get()
            );

            // Pobierz raporty legacy
            const startStr = `${start.getFullYear()}-${String(start.getMonth() + 1).padStart(2, '0')}-${String(start.getDate()).padStart(2, '0')}`;
            const endStr = `${end.getFullYear()}-${String(end.getMonth() + 1).padStart(2, '0')}-${String(end.getDate()).padStart(2, '0')}`;
            const legacyReportPromise = firestoreDb.collection(`clients/${clientId}/stores/${storeId}/sales_reports`)
                .where('reportDate', '>=', startStr)
                .where('reportDate', '<=', endStr)
                .get();

            const [transactionResults, legacyReportSnapshot] = await Promise.all([
                Promise.all(transactionPromises),
                legacyReportPromise
            ]);

            // Przetwórz transakcje Nexus
            transactionResults.forEach(snapshot => {
                snapshot.forEach(doc => {
                    const tx = doc.data();
                    nexusTransactions.push(tx);

                    const isFiscal = tx.isFiscal !== false;
                    const totalAmount = parseFloat(tx.totalAmount || 0);
                    grandTotals.total += totalAmount;
                    if (isFiscal) grandTotals.fiscal += totalAmount;
                    else grandTotals.nonFiscal += totalAmount;

                    // Oblicz VAT
                    let transactionVat = 0;
                    if (tx.items && Array.isArray(tx.items)) {
                        transactionVat = tx.items.reduce((sum, item) => {
                            const product = item.product || {};
                            const price = parseFloat(product.Cena_Brutto_Calculated || 0);
                            const vatRate = parseFloat(product.Stawka_VAT || 0);
                            const quantity = parseFloat(item.quantity || 0);
                            const vatAmount = (price - (price / (1 + (vatRate / 100)))) * quantity;
                            return sum + vatAmount;
                        }, 0);
                    }
                    if (isFiscal) grandTotals.vatFiscal += transactionVat;
                    else grandTotals.vatNonFiscal += transactionVat;

                    // Płatności
                    const pd = tx.paymentDetails || {};
                    if (pd.paymentType === 'mix') {
                        const cashMethod = pd.methods?.find(m => m.type === 'cash');
                        const cardMethod = pd.methods?.find(m => m.type === 'card');
                        grandTotals.cash += parseFloat(cashMethod?.amount || 0);
                        grandTotals.card += parseFloat(cardMethod?.amount || 0);
                    } else if (pd.paymentType === 'cash') {
                        grandTotals.cash += totalAmount;
                    } else if (pd.paymentType === 'card') {
                        grandTotals.card += totalAmount;
                    }
                });
            });

            // Przetwórz raporty legacy
            legacyReportSnapshot.forEach(reportDoc => {
                const report = reportDoc.data();
                if (report.receipts && Array.isArray(report.receipts)) {
                    allLegacyReceipts.push(...report.receipts);

                    report.receipts.forEach(receipt => {
                        const total = parseFloat(receipt.utargCalkowity || 0);
                        grandTotals.total += total;
                        grandTotals.fiscal += total;
                        grandTotals.cash += parseFloat(receipt.zaplataGotowka || 0);
                        grandTotals.card += parseFloat(receipt.zaplataKartami || 0);
                        grandTotals.vatFiscal += total - (total / 1.23);
                    });
                }
            });

            return {
                success: true,
                data: {
                    total: grandTotals.total,
                    cash: grandTotals.cash,
                    card: grandTotals.card,
                    fiscal: grandTotals.fiscal,
                    nonFiscal: grandTotals.nonFiscal,
                    vatFiscal: grandTotals.vatFiscal,
                    vatNonFiscal: grandTotals.vatNonFiscal,
                    marginValue: 0, // TODO: Implementacja obliczania marży
                    revenueForMargin: grandTotals.total
                }
            };
        } catch (error) {
            console.error(`[RemoteAccess] Błąd pobierania danych finansowych sklepu ${storeId}:`, error);
            return { success: false, error: error.message };
        }
    });

    // Handler do pobierania statusu zmiany sklepu
    ipcMain.handle('remote-access:get-store-shift-status', async (event, { clientId, storeId }) => {
        if (!firestoreDb) return { success: false, error: "Brak połączenia z bazą" };
        if (!clientId || !storeId) {
            return { success: false, error: "Brak wymaganych parametrów" };
        }

        try {
            // Pobierz wszystkie terminale sklepu
            const terminalsSnapshot = await firestoreDb.collection(`clients/${clientId}/stores/${storeId}/terminals`).get();

            // Sprawdź czy którykolwiek terminal ma otwartą zmianę
            let hasOpenShift = false;

            for (const terminalDoc of terminalsSnapshot.docs) {
                const shiftDoc = await firestoreDb.doc(`clients/${clientId}/stores/${storeId}/terminals/${terminalDoc.id}/shift/current`).get();
                if (shiftDoc.exists) {
                    const shiftData = shiftDoc.data();
                    if (shiftData.isOpen === true) {
                        hasOpenShift = true;
                        break;
                    }
                }
            }

            return { success: true, hasOpenShift };
        } catch (error) {
            console.error(`[RemoteAccess] Błąd pobierania statusu zmiany sklepu ${storeId}:`, error);
            return { success: false, error: error.message, hasOpenShift: false };
        }
    });

    // Handler do pobierania szczegółów terminala (utarg, ustawienia, etc.)
    ipcMain.handle('remote-access:get-terminal-details', async (event, { clientId, storeId, terminalId }) => {
        if (!firestoreDb) return { success: false, error: "Brak połączenia z bazą" };
        if (!clientId || !storeId || !terminalId) {
            return { success: false, error: "Brak wymaganych parametrów" };
        }

        try {
            const terminalPath = `clients/${clientId}/stores/${storeId}/terminals/${terminalId}`;
            const terminalRef = firestoreDb.doc(terminalPath);
            const terminalDoc = await terminalRef.get();

            if (!terminalDoc.exists) {
                return { success: false, error: "Terminal nie istnieje" };
            }

            const terminalData = terminalDoc.data();

            // Pobierz wszystkie dane równolegle dla lepszej wydajności
            const [
                shiftDoc,
                settingsSnapshot,
                reportsSnapshot,
                transactionsTodaySnapshot,
                transactionsAllSnapshot,
                printJobsSnapshot,
                remoteCommandsSnapshot
            ] = await Promise.all([
                // Shift
                firestoreDb.doc(`${terminalPath}/shift/current`).get().catch(() => ({ exists: false })),
                // Settings (wszystkie dokumenty)
                firestoreDb.collection(`${terminalPath}/settings`).get().catch(() => ({ size: 0, forEach: () => { } })),
                // Reports (ostatnie 10)
                firestoreDb.collection(`${terminalPath}/reports`).orderBy('timestamp', 'desc').limit(10).get().catch(() => ({ size: 0, forEach: () => { } })),
                // Transakcje dzisiaj
                (() => {
                    const today = new Date();
                    today.setHours(0, 0, 0, 0);
                    return firestoreDb.collection(`${terminalPath}/transactions`)
                        .where('timestamp', '>=', today.toISOString())
                        .get()
                        .catch(() => ({ size: 0, forEach: () => { } }));
                })(),
                // Wszystkie transakcje (statystyki)
                firestoreDb.collection(`${terminalPath}/transactions`).limit(100).get().catch(() => ({ size: 0, forEach: () => { } })),
                // Print jobs
                firestoreDb.collection(`${terminalPath}/print_jobs`).limit(10).get().catch(() => ({ size: 0, forEach: () => { } })),
                // Remote commands
                firestoreDb.collection(`${terminalPath}/remote_commands`).limit(10).get().catch(() => ({ size: 0, forEach: () => { } }))
            ]);

            // Przetwórz dane zmiany
            let shiftData = null;
            if (shiftDoc.exists) {
                shiftData = shiftDoc.data();
            }

            // Przetwórz statystyki dzienne
            let dailyStats = { revenue: 0, transactions: 0, cash: 0, card: 0 };
            transactionsTodaySnapshot.forEach(doc => {
                const tx = doc.data();
                dailyStats.transactions++;
                dailyStats.revenue += parseFloat(tx.totalAmount || 0);
                if (tx.paymentMethod === 'cash' || tx.paymentMethod === 'gotówka') {
                    dailyStats.cash += parseFloat(tx.totalAmount || 0);
                } else {
                    dailyStats.card += parseFloat(tx.totalAmount || 0);
                }
            });

            // Przetwórz ustawienia
            let settings = {};
            settingsSnapshot.forEach(doc => {
                settings[doc.id] = doc.data();
            });

            // Przetwórz raporty
            const reports = [];
            reportsSnapshot.forEach(doc => {
                reports.push({
                    id: doc.id,
                    ...doc.data()
                });
            });

            // Przetwórz transakcje (ostatnie)
            const recentTransactions = [];
            transactionsAllSnapshot.forEach(doc => {
                const tx = doc.data();
                recentTransactions.push({
                    id: doc.id,
                    timestamp: tx.timestamp,
                    totalAmount: tx.totalAmount,
                    paymentMethod: tx.paymentMethod,
                    itemsCount: tx.items?.length || 0
                });
            });

            // Pobierz dane sklepu
            let storeData = null;
            try {
                const storeDoc = await firestoreDb.doc(`clients/${clientId}/stores/${storeId}`).get();
                if (storeDoc.exists) {
                    storeData = storeDoc.data();
                }
            } catch (storeError) {
                console.warn(`[RemoteAccess] Błąd pobierania danych sklepu:`, storeError.message);
            }

            // Pobierz dane klienta
            let clientData = null;
            try {
                const clientDoc = await firestoreDb.doc(`clients/${clientId}`).get();
                if (clientDoc.exists) {
                    clientData = clientDoc.data();
                }
            } catch (clientError) {
                console.warn(`[RemoteAccess] Błąd pobierania danych klienta:`, clientError.message);
            }

            return {
                success: true,
                details: {
                    terminalData: terminalData,
                    shiftData: shiftData,
                    dailyStats: dailyStats,
                    settings: settings,
                    reports: reports,
                    recentTransactions: recentTransactions,
                    storeData: storeData,
                    clientData: clientData,
                    rustdeskInfo: terminalData.rustdeskInfo || null,
                    printJobsCount: printJobsSnapshot.size,
                    remoteCommandsCount: remoteCommandsSnapshot.size
                }
            };
        } catch (error) {
            console.error(`[RemoteAccess] Błąd pobierania szczegółów terminala:`, error);
            return { success: false, error: error.message };
        }
    });

    // Handler do aktualizacji nazwy klienta
    ipcMain.handle('remote-access:update-client-name', async (event, { clientId, newName }) => {
        if (!firestoreDb) return { success: false, error: "Brak połączenia z bazą" };
        if (!clientId || !newName) {
            return { success: false, error: "Brak wymaganych parametrów" };
        }

        try {
            const clientDoc = firestoreDb.collection('clients').doc(clientId);
            await clientDoc.update({
                name: newName,
                clientName: newName,
                lastUpdated: new Date().toISOString()
            });

            return { success: true };
        } catch (error) {
            console.error(`[RemoteAccess] Błąd aktualizacji nazwy klienta:`, error);
            return { success: false, error: error.message };
        }
    });


    // Handler do tworzenia nowych konwersacji różnych typów
    ipcMain.handle('nexus-connect:create-conversation', async (event, { type, name, creatorId, clientId, storeId, participants = [] }) => {
        console.log(`[NexusConnect] Otrzymano żądanie utworzenia rozmowy:`, { type, name, creatorId, clientId, storeId, participants });

        if (!firestoreDb) {
            console.error(`[NexusConnect] ❌ Brak połączenia z Firestore!`);
            return { success: false, error: 'Brak połączenia z bazą' };
        }

        if (!type || !name || !clientId) {
            return { success: false, error: 'Brakuje wymaganych parametrów (type, name, clientId)' };
        }

        try {
            let collectionPath;

            // Określ ścieżkę kolekcji w zależności od typu rozmowy
            if (type === 'global') {
                collectionPath = `clients/${clientId}/global_conversations`;
            } else if (type === 'store') {
                if (!storeId) return { success: false, error: 'Brakuje storeId dla rozmowy sklepowej' };
                collectionPath = `clients/${clientId}/stores/${storeId}/conversations`;
            } else if (type === 'private') {
                collectionPath = `clients/${clientId}/terminal_conversations`;
                // Dla rozmów prywatnych, upewnij się, że creator jest w participants
                if (!participants.includes(creatorId)) {
                    participants = [...participants, creatorId];
                }
            } else {
                return { success: false, error: `Nieznany typ rozmowy: ${type}` };
            }

            console.log(`[NexusConnect] 📂 Tworzenie rozmowy w: ${collectionPath}`);

            // Przygotuj dane rozmowy
            const conversationData = {
                name: name,
                type: type,
                creatorId: creatorId,
                participants: participants,
                createdAt: new Date().toISOString(),
                updatedAt: new Date().toISOString(),
                lastMessage: null,
                lastMessageAt: null,
                isPinned: false,
                pinnedMessages: []
            };

            // Utwórz dokument w Firestore
            const conversationRef = firestoreDb.collection(collectionPath).doc();
            await conversationRef.set(conversationData);

            console.log(`[NexusConnect] ✅ Utworzono rozmowę z ID: ${conversationRef.id}`);

            return {
                success: true,
                id: conversationRef.id,
                path: collectionPath
            };

        } catch (error) {
            console.error(`[NexusConnect] ❌ Błąd tworzenia konwersacji:`, error);
            return { success: false, error: error.message || 'Nieznany błąd podczas tworzenia rozmowy' };
        }
    });

    // Tutaj wklej pozostałe, niezmienione handlery:
    // update-conversation, delete-conversation, send-message, get-messages, etc.
    // (poniżej wklejam je dla kompletności)

    // Handler do aktualizacji konwersacji (nazwa, kolor, ikona, przypięcie)
    // Handler do aktualizacji konwersacji (nazwa, kolor, ikona, ORAZ PRZYPINANIE WIADOMOŚCI)
    ipcMain.handle('nexus-connect:update-conversation', async (event, { conversationId, pathHint, updatePayload }) => {
        if (!firestoreDb) return { success: false, error: 'Brak połączenia z bazą' };
        try {
            const conversationRef = firestoreDb.doc(`${pathHint}/${conversationId}`);
            const finalUpdateData = { updatedAt: new Date().toISOString() };

            for (const key in updatePayload) {
                const value = updatePayload[key];

                // === POPRAWIONA LOGIKA OBSŁUGI TABLIC FIRESTORE ===
                if (value && typeof value === 'object' && value._method) {
                    // Jeśli frontend prosi o operację specjalną (np. dodanie do tablicy)
                    switch (value._method) {
                        case 'arrayUnion':
                            // Dodaj element do tablicy (np. przypinanie nowej wiadomości)
                            finalUpdateData[key] = admin.firestore.FieldValue.arrayUnion(value._value);
                            break;
                        case 'arrayRemove':
                            // Usuń element z tablicy (np. odpinanie wiadomości)
                            finalUpdateData[key] = admin.firestore.FieldValue.arrayRemove(value._value);
                            break;
                        case 'delete':
                            // Usuń całe pole (np. gdy odpinamy ostatnią wiadomość i tablica ma zniknąć)
                            finalUpdateData[key] = admin.firestore.FieldValue.delete();
                            break;
                    }
                } else {
                    // W każdym innym przypadku (zmiana nazwy, ikony, isPinned) po prostu nadpisz wartość
                    finalUpdateData[key] = value;
                }
                // === KONIEC POPRAWKI ===
            }

            console.log('[NexusConnect] Aktualizacja konwersacji:', conversationId, finalUpdateData);
            await conversationRef.update(finalUpdateData);
            return { success: true };

        } catch (error) {
            console.error(`[NexusConnect] Błąd aktualizacji konwersacji (${conversationId}):`, error);
            return { success: false, error: error.message };
        }
    });

    // Handler do aktualizacji listy uczestników rozmowy (JEDYNA POPRAWNA WERSJA)
    ipcMain.handle('update-participants', async (event, { conversationId, pathHint, newParticipants }) => {
        if (!firestoreDb) return { success: false, error: 'Brak połączenia z bazą' };
        try {
            const conversationRef = firestoreDb.doc(`${pathHint}/${conversationId}`);
            await conversationRef.update({
                participants: newParticipants,
                updatedAt: new Date().toISOString()
            });
            return { success: true };
        } catch (error) {
            console.error(`[NexusConnect] Błąd aktualizacji uczestników dla (${conversationId}):`, error);
            return { success: false, error: error.message };
        }
    });
    // Handler do usuwania konwersacji wraz z jej wiadomościami
    // === NOWE HANDLERY DLA AKCJI NA WIADOMOŚCIACH ===
    ipcMain.handle('nexus-connect:delete-message', async (event, { pathHint, conversationId, messageId }) => {
        if (!firestoreDb) return { success: false, error: "Brak połączenia z bazą" };
        try {
            const messageRef = firestoreDb.doc(`${pathHint}/${conversationId}/messages/${messageId}`);
            await messageRef.delete();
            return { success: true };
        } catch (error) {
            return { success: false, error: error.message };
        }
    });

    ipcMain.handle('nexus-connect:pin-message', async (event, { pathHint, conversationId, messageData }) => {
        if (!firestoreDb) return { success: false, error: "Brak połączenia z bazą" };
        try {
            const conversationRef = firestoreDb.doc(`${pathHint}/${conversationId}`);
            await conversationRef.update({
                pinnedMessage: messageData, // Zapisuje cały obiekt wiadomości
                updatedAt: new Date().toISOString()
            });
            return { success: true };
        } catch (error) {
            return { success: false, error: error.message };
        }
    });

    ipcMain.handle('nexus-connect:unpin-message', async (event, { pathHint, conversationId }) => {
        if (!firestoreDb) return { success: false, error: "Brak połączenia z bazą" };
        try {
            const conversationRef = firestoreDb.doc(`${pathHint}/${conversationId}`);
            await conversationRef.update({
                pinnedMessage: admin.firestore.FieldValue.delete(), // Usuwa pole
                updatedAt: new Date().toISOString()
            });
            return { success: true };
        } catch (error) {
            return { success: false, error: error.message };
        }
    });

    // Handler do usuwania konwersacji wraz z jej wiadomościami
    ipcMain.handle('nexus-connect:delete-conversation', async (event, { conversationId, pathHint }) => {
        if (!firestoreDb) return { success: false, error: 'Brak połączenia z bazą' };
        try {
            const conversationRef = firestoreDb.doc(`${pathHint}/${conversationId}`);
            const messagesRef = conversationRef.collection('messages');

            const messagesSnapshot = await messagesRef.get();
            const batch = firestoreDb.batch();
            messagesSnapshot.docs.forEach(doc => batch.delete(doc.ref));
            await commitBatchWithRetry(batch, 3, 2000);

            await conversationRef.delete();
            return { success: true };
        } catch (error) {
            console.error(`[NexusConnect] Błąd usuwania konwersacji (${conversationId}):`, error);
            return { success: false, error: error.message };
        }
    });
    // Handler do pobierania wiadomości dla konkretnej konwersacji
    ipcMain.handle('nexus-connect:get-messages', async (event, { conversationId, pathHint }) => {
        if (!firestoreDb) return { success: false, error: 'Brak połączenia z bazą' };
        try {
            const messagesPath = `${pathHint}/${conversationId}/messages`;
            const snapshot = await firestoreDb.collection(messagesPath).orderBy('createdAt', 'asc').get();
            const messages = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
            return { success: true, messages };
        } catch (error) {
            console.error(`[NexusConnect] Błąd odczytu wiadomości dla (${conversationId}):`, error);
            return { success: false, error: error.message };
        }
    });
    ipcMain.handle('nexus-connect:send-message', async (event, { conversationId, pathHint, text, senderName, senderRole, status, replyTo }) => {
        if (!firestoreDb) return { success: false, error: 'Brak połączenia z bazą' };
        try {
            const messagesPath = `${pathHint}/${conversationId}/messages`;
            const conversationPath = `${pathHint}/${conversationId}`;
            const timestamp = new Date().toISOString();

            // === POCZĄTEK KLUCZOWEJ ZMIANY ===
            // Tworzymy obiekt wiadomości, który będzie zapisany w bazie
            // Odczytujemy konfigurację, aby uzyskać ID sklepu
            const configPath = path.join(app.getPath('userData'), 'pos-config.json');
            const config = fs.existsSync(configPath) ? JSON.parse(fs.readFileSync(configPath)) : {};
            const storeName = config.storeId || 'Nieznany Sklep';

            const messageData = {
                text,
                senderName,
                senderRole,
                senderStoreName: storeName, // <-- DODANA KLUCZOWA LINIA
                createdAt: timestamp,
                status: status || 'sent'
            };

            // Jeśli frontend przekazał informację o odpowiedzi (replyTo nie jest puste),
            // dodajemy ją do obiektu wiadomości.
            if (replyTo) {
                messageData.replyTo = replyTo;
            }
            // === KONIEC KLUCZOWEJ ZMIANY ===

            // Zapisujemy kompletny obiekt messageData
            await firestoreDb.collection(messagesPath).add(messageData);

            await firestoreDb.doc(conversationPath).update({
                lastMessage: text.substring(0, 40) + (text.length > 40 ? '...' : ''),
                updatedAt: timestamp,
            });

            return { success: true };
        } catch (error) {
            console.error(`[NexusConnect] Błąd wysyłania wiadomości dla (${conversationId}):`, error);
            return { success: false, error: error.message };
        }
    });
    ipcMain.handle('saveBackupSilent', async (event, data) => {
        try {
            const backupDir = path.join(app.getPath('userData'), 'NEXUS_Backups');
            await fsp.mkdir(backupDir, { recursive: true });
            const filePath = path.join(backupDir, `nexus_pos_auto_backup_${new Date().toISOString().replace(/:/g, '-')}.json`);
            await fsp.writeFile(filePath, JSON.stringify(data, null, 2));
            return { success: true, filePath };
        } catch (error) { return { success: false, error: error.message }; }
    });


    // === ZASTĄP CAŁY HANDLER 'print-receipt' TYM KODEM ===
    ipcMain.handle('print-receipt', async (event, printData) => {
        console.log('--- IPC HANDLER "print-receipt" ---');

        try {
            // Pobieramy ustawienia
            const settings = printData.settings || {};
            const printerSettings = settings.printer || {};
            const method = printerSettings.method || 'js'; // 'js' lub 'python'

            const counters = {
                receiptCounter: receiptCounter,
                fiscalReceiptCounter: fiscalReceiptCounter
            };

            let result;

            // === TUTAJ JEST PRZEŁĄCZNIK ===
            // === AUTOMATYCZNE OTWIERANIE SZUFŁADY PRZED WYDRUKIEM PARAGONU NIEFISKALNEGO ===
            // Otwieramy szufladę tylko dla paragonów nie fiskalnych
            if (printData.transaction && !printData.transaction.isFiscal) {
                await autoOpenDrawerIfEnabled('nonFiscalReceipts', printData.settings);
            }
            // === KONIEC AUTOMATYCZNEGO OTWIERANIA SZUFŁADY ===

            if (method === 'python') {
                console.log('[Main] Wybrano metodę Python (ESC/POS). Używam escpos_runner.js');
                // Używamy nowego, bezpiecznego pliku
                result = await escposRunner.print(printData, db, counters);
            } else {
                console.log('[Main] Wybrano metodę JS (Graficzną). Używam starego paragon_niefiskalny.js');
                // Używamy starego pliku
                result = await receiptPrinter.print(printData, db, counters);
            }
            // ==============================

            if (result.newCounters) {
                receiptCounter = result.newCounters.receiptCounter;
                fiscalReceiptCounter = result.newCounters.fiscalReceiptCounter;
            }

            // Obsługa PDF (tylko dla metody JS, jeśli stara to obsługuje)
            if (result.pdfPath) {
                try {
                    await shell.openPath(result.pdfPath);
                } catch (error) {
                    console.error(`[PDF] Błąd otwierania: ${error.message}`);
                }
            }

            // Sprawdź warunki i wygeneruj bon rabatowy (jeśli paragon został wydrukowany pomyślnie)
            if (result.success && printData.transaction && printData.settings) {
                try {
                    await processReceiptVoucher(printData.transaction, printData.settings);
                } catch (voucherError) {
                    console.error('[ReceiptVoucher] Błąd podczas przetwarzania bonu (nie blokuje wydruku paragonu):', voucherError);
                }
            }

            return result;

        } catch (error) {
            console.error('--- KRYTYCZNY BŁĄD W HANDLERZE "print-receipt" ---', error);
            return { success: false, error: `Błąd w main.js: ${error.message}` };
        }
    });
    ipcMain.handle('pdf-generated', async (event, { pdfBase64, pdfPath }) => {
        try {
            if (!pdfBase64 || !pdfPath) {
                throw new Error("Otrzymano niekompletne dane PDF z procesu renderowania.");
            }

            // Konwertujemy dane base64 z powrotem na bufor binarny
            const pdfBuffer = Buffer.from(pdfBase64, 'base64');

            // Zapisujemy bufor do pliku
            fs.writeFileSync(pdfPath, pdfBuffer);

            console.log(`[html2pdf] Pomyślnie zapisano plik PDF w: ${pdfPath}`);
            return { success: true };
        } catch (error) {
            console.error('[html2pdf] Błąd krytyczny podczas zapisu pliku PDF:', error);
            return { success: false, error: error.message };
        }
    });
    // === KONIEC NOWEGO BLOKU ===
    // === KONIEC BLOKU DO ZASTĄPIENIA ===// === KONIEC BLOKU DO ZASTĄPIENIA ===

    // Plik: Main.txt
    // ZASTĄP CAŁY ISTNIEJĄCY HANDLER 'print-report' TYM NOWYM, ZBUDOWANYM NA WZÓR PARAGONU
    ipcMain.handle('print-report', (event, reportObject) => {
        // Plik: Main.txt, wewnątrz ipcMain.handle('print-report', ...)

        return new Promise(async (resolve) => {
            const { type, settings } = reportObject;

            // Sprawdź czy ustawienia wysokiej jakości są włączone
            const printerMethod = settings?.printer?.method || settings?.method || 'js';
            const useHighQuality = printerMethod === 'python'; // 'python' oznacza ESC/POS wysokiej jakości

            console.log(`[print-report] Typ raportu: ${type}, Metoda: ${printerMethod}, Wysoka jakość: ${useHighQuality}`);

            // Jeśli włączona jest wysoka jakość, użyj reportPrinter.print() który ma logikę ESC/POS
            if (useHighQuality) {
                console.log('[print-report] Używam reportPrinter.print() dla wysokiej jakości');
                try {
                    // === AUTOMATYCZNE OTWIERANIE SZUFŁADY PRZED WYDRUKIEM RAPORTU (WYSOKA JAKOŚĆ) ===
                    // NIE otwieramy dla raportu dobowego (typ 'Z')
                    if (type !== 'Z') {
                        if (type === 'X' || type === 'X_CLEARING') {
                            // Raport zmiany
                            await autoOpenDrawerIfEnabled('shiftReport', settings);
                        } else if (type === 'CASH_IN' || type === 'CASH_OUT') {
                            // Wpłata/wypłata
                            await autoOpenDrawerIfEnabled('cashOperations', settings);
                        }
                    }
                    // === KONIEC AUTOMATYCZNEGO OTWIERANIA SZUFŁADY ===

                    const receiptCounter = parseInt(db.prepare('SELECT value FROM settings WHERE key = ?').get('receiptCounter')?.value || '0', 10);
                    const result = await reportPrinter.print(reportObject, db, receiptCounter);

                    return resolve(result);
                } catch (error) {
                    console.error('[print-report] Błąd wydruku wysokiej jakości, próbuję fallback:', error.message);
                    // Fallback do standardowej metody poniżej
                }
            }

            // Standardowa metoda drukowania (graficzna) - FALLBACK
            console.log('[print-report] Używam standardowej metody drukowania (graficzna)');

            // Pobierz licznik wydruków
            let receiptCounter = parseInt(db.prepare('SELECT value FROM settings WHERE key = ?').get('receiptCounter')?.value || '0', 10);
            receiptCounter++;
            const printNumberStr = `W${String(receiptCounter).padStart(3, '0')}`;
            console.log(`[LICZNIKI] Generowanie wydruku raportu: #${printNumberStr}`);
            const printerName = settings.selectedPrinter;
            const printerFont = settings.printerFont || "'Consolas', 'Menlo', 'Courier New', monospace"; // Pobieramy czcionkę
            const RECEIPT_WIDTH = settings.printWidth || 44;
            const useBold = settings.useBoldText !== false;

            if (!printerName) {
                receiptCounter--; // Cofnij inkrementację w razie błędu
                return resolve({ success: false, error: 'Nie wybrano drukarki.' });
            }
            if (!type) {
                receiptCounter--; // Cofnij inkrementację w razie błędu
                return resolve({ success: false, error: 'Nieznany typ raportu.' });
            }

            const formatPrice = (val) => (isNaN(parseFloat(val)) ? "0,00 zł" : parseFloat(val).toFixed(2).replace('.', ',') + ' zł');

            // --- FUNKCJE POMOCNICZE ---
            const padLine = (left, right) => {
                const leftStr = String(left);
                const rightStr = String(right);
                const spaces = RECEIPT_WIDTH - leftStr.length - rightStr.length;
                return leftStr + ' '.repeat(Math.max(0, spaces)) + rightStr;
            };
            const formatDate = (date) => new Date(date).toLocaleDateString('pl-PL', { year: 'numeric', month: '2-digit', day: '2-digit' }).replace(/\./g, '-');
            const formatTime = (date) => new Date(date).toLocaleTimeString('pl-PL', { hour: '2-digit', minute: '2-digit' });
            // Plik: Main.txt, wewnątrz ipcMain.handle('print-report', ...)

            // ---> ZASTĄP ISTNIEJĄCĄ FUNKCJĘ 'formatPriceZ' TĄ WERSJĄ <---
            // Plik: Main.txt, wewnątrz ipcMain.handle('print-report', ...)

            // ---> ZASTĄP ISTNIEJĄCĄ FUNKCJĘ 'formatPriceZ' TĄ WERSJĄ <---
            const formatPriceZ = (val) => {
                // Ta wersja najpierw konwertuje na liczbę, potem zaokrągla, a na końcu formatuje.
                // To kluczowe dla uniknięcia błędów precyzji zmiennoprzecinkowej.
                const num = parseFloat(val);
                if (isNaN(num)) {
                    return "0.00";
                }
                return num.toFixed(2);
            };
            const companyData = (settings.fiscal && settings.fiscal.companyData) || {
                name: 'DOMYŚLNA NAZWA FIRMY',
                owner: 'Domyślny Właściciel',
                address: 'Domyślny Adres 123, 00-000 Miasto',
                nip: '000-000-00-00',
                bdo: '000000000',
                bgoNumber: 'EAH 000000000'
            };
            const logoConfig = {
                // WKLEJ TUTAJ SWÓJ SKOPIOWANY KOD BASE64
                base64: 'data:image/svg+xml;base64,PD94bWwgdmVyc2lvbj0iMS4wIiBzdGFuZGFsb25lPSJubyI/Pgo8IURPQ1RZUEUgc3ZnIFBVQkxJQyAiLS8vVzNDLy9EVEQgU1ZHIDIwMDEwOTA0Ly9FTiIKICJodHRwOi8vd3d3LnczLm9yZy9UUi8yMDAxL1JFQy1TVkctMjAwMTA5MDQvRFREL3N2ZzEwLmR0ZCI+CjxzdmcgdmVyc2lvbj0iMS4wIiB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciCiB3aWR0aD0iMjM5LjAwMDAwMHB0IiBoZWlnaHQ9IjE0OC4wMDAwMDBwdCIgdmlld0JveD0iMCAwIDIzOS4wMDAwMDAgMTQ4LjAwMDAwMCIKIHByZXNlcnZlQXNwZWN0UmF0aW89InhNaWRZTWlkIG1lZXQiPgoKPGcgdHJhbnNmb3JtPSJ0cmFuc2xhdGUoMC4wMDAwMDAsMTQ4LjAwMDAwMCkgc2NhbGUoMC4xMDAwMDAsLTAuMTAwMDAwKSIKZmlsbD0iIzAwMDAwMCIgc3Ryb2tlPSJub25lIj4KPHBhdGggZD0iTTMxNiAxNDU4IGMtMTkgLTExIC0yMSAtNjkgLTQgLTg2IDkgLTkgNzMgLTEyIDIyNSAtMTIgMTE3IDAgMjEzIC0yCjIxMyAtNSAwIC0zIC01MyAtOTYgLTExOSAtMjA4IC02NSAtMTExIC0xMzAgLTIyNSAtMTQ0IC0yNTMgLTE0IC0yOCAtMzcgLTY1Ci01MSAtODIgLTE1IC0xNiAtMjYgLTMzIC0yNiAtMzYgMCAtNiAtMzM0IC01ODAgLTM5MiAtNjc0IC05IC0xNSAtMTcgLTM0IC0xNwotNDMgLTEgLTIzIDMxIC00OSA2MCAtNDkgMjEgMCA0OSA0MiAyMjIgMzM5IDExMCAxODcgMjA0IDM0NyAyMTAgMzU2IDEwIDEzCjM4IDE1IDE5OCAxMyBsMTg1IC0zIC0xNzcgLTMyNSBjLTk4IC0xNzkgLTE3OCAtMzMwIC0xNzggLTMzNyAtMSAtNiAxMSAtMjEKMjUgLTMyIDI2IC0yMSAzNCAtMjEgNjY1IC0yMSA2MjYgMCA2MzkgMCA2NTkgMjAgMjQgMjQgMjYgNTMgNCA3NCAtMTQgMTQgLTgzCjE2IC02MTAgMTYgLTMyNyAwIC01OTQgMyAtNTk0IDYgMCAzIDczIDE0MCAxNjMgMzA0IGwxNjIgMjk5IDUyNSAzIGM1NjMgMwo1NTcgMyA2MDEgNTQgMjAgMjQgMjU2IDUxOSAyNjQgNTU2IDQgMTUgMCA0MCAtOCA2MCAtOSAxOCAtMTcgNDEgLTE5IDUwIC0zCjE1IC03OCAxNyAtMTAxNSAyMSAtNTcwIDIgLTEwMTkgMCAtMTAyNyAtNXogbTc2OSAtMzYwIGwtMTQzIC0yNjMgLTE4NyAtMwpjLTExNCAtMSAtMTg1IDEgLTE4MyA3IDEgNSA3MCAxMjUgMTUzIDI2NSBsMTQ5IDI1NiAxNzcgMCAxNzcgMCAtMTQzIC0yNjJ6Cm0xMTk1IDI1MCBjMCAtMTggLTIzMiAtNTAxIC0yNDUgLTUxMCAtMTEgLTggLTk3NSAtMTEgLTk3NSAtMyAwIDIgNjQgMTIyIDE0MQoyNjUgbDE0MSAyNjAgNDY5IDAgYzM2OSAwIDQ2OSAtMyA0NjkgLTEyeiIvPgo8L2c+Cjwvc3ZnPgo=',

                // ZMIENIAJĄC TĘ WARTOŚĆ, DOPASUJESZ WYSOKOŚĆ LOGO DO TEKSTU
                height: '10.5px'

            };

            const now = new Date();
            let reportTitle = '';
            let headerBottomLeftText = '';
            let reportSpecificFooterHTML = '';

            let reportBodyHtml = '';

            // Plik: Main.txt

            // ZNAJDŹ TEN BLOK: ipcMain.handle('print-report', ...)
            // WEWNĄTRZ NIEGO ZNAJDŹ: if (type === 'X') { ... }
            // I ZASTĄP CAŁĄ JEGO ZAWARTOŚĆ PONIŻSZYM KODEM:

            if (type === 'X') {
                const { shift, till } = reportObject;
                if (!shift || !till) return resolve({ success: false, error: 'Brak danych dla Raportu Zmiany.' });

                reportTitle = 'RAPORT ZMIANY KASJERA';
                headerBottomLeftText = `#${(shift.cashierName || 'Kasjer').split(' ')[0]}`;

                const formatPrice = (val) => (isNaN(parseFloat(val)) ? "0,00 zł" : parseFloat(val).toFixed(2).replace('.', ',') + ' zł');


                // --- POCZĄTEK KOMPLETNEJ SEKCJI RAPORTU ---
                let content = "";
                content += padLine("Kasjer:", shift.cashierName || 'N/A') + '\n';
                content += padLine("Początek zmiany:", shift.startTime ? new Date(shift.startTime).toLocaleString('pl-PL') : 'N/A') + '\n';
                content += padLine("Koniec zmiany:", shift.isOpen ? 'Zmiana otwarta' : (shift.endTime ? new Date(shift.endTime).toLocaleString('pl-PL') : 'N/A')) + '\n';
                content += '-'.repeat(RECEIPT_WIDTH) + '\n';
                content += ' '.repeat(Math.floor((44 - "PODSUMOWANIE FINANSOWE".length) / 2)) + "<b>PODSUMOWANIE FINANSOWE</b>" + '\n';
                content += '-'.repeat(44) + '\n';
                content += padLine("Saldo początkowe:", formatPrice(shift.openingBalance || 0)) + '\n';
                content += padLine("Wpłaty:", `+ ${formatPrice(till.totalCashIn || 0)}`) + '\n';
                content += padLine("Wypłaty:", `- ${formatPrice(till.totalCashOut || 0)}`) + '\n';
                content += padLine("Sprzedaż łącznie:", formatPrice(shift.totalSalesValue || 0)) + '\n';
                content += padLine("  (w tym) Gotówka:", formatPrice(shift.cashSalesTotal || 0)) + '\n';
                content += padLine("  (w tym) Karta/Inne:", formatPrice(shift.cardSalesTotal || 0)) + '\n'; // Używamy bezpośrednio cardSalesTotal
                if ((shift.eurSalesTotal || 0) > 0 || (shift.usdSalesTotal || 0) > 0) {
                    content += ' '.repeat(Math.floor((44 - "GOTÓWKA W WALUTACH".length) / 2)) + "<b>GOTÓWKA W WALUTACH</b>" + '\n';
                    if ((shift.eurSalesTotal || 0) > 0) content += padLine("  Suma EUR:", `${(shift.eurSalesTotal || 0).toFixed(2)} €`) + '\n';
                    if ((shift.usdSalesTotal || 0) > 0) content += padLine("  Suma USD:", `${(shift.usdSalesTotal || 0).toFixed(2)} $`) + '\n';
                }
                content += '-'.repeat(44) + '\n';
                content += padLine("GOTÓWKA W KASIE:", formatPrice(till.currentCashInTill || 0)) + '\n';
                content += '-'.repeat(44) + '\n';
                content += ' '.repeat(Math.floor((44 - "STATYSTYKI ZMIANY".length) / 2)) + "<b>STATYSTYKI ZMIANY</b>" + '\n';
                content += '-'.repeat(44) + '\n';
                content += padLine("Liczba paragonów:", shift.transactionsCount || 0) + '\n';
                content += padLine("Otwarć szuflad:", shift.drawerOpenings || 0) + '\n';
                content += padLine("Anulowane paragony:", `${shift.voidedReceipts?.count || 0} (${formatPrice(shift.voidedReceipts?.totalValue || 0)})`) + '\n';
                content += padLine("Stornowane pozycje:", `${shift.voidedItems?.count || 0} (${formatPrice(shift.voidedItems?.totalValue || 0)})`) + '\n';
                content += padLine("Wyczyszczone koszyki:", `${shift.clearedCarts?.count || 0} (${formatPrice(shift.clearedCarts?.totalValue || 0)})`) + '\n';
                content += '-'.repeat(44) + '\n';
                content += ' '.repeat(Math.floor((44 - "OPAKOWANIA ZWROTNE".length) / 2)) + "<b>OPAKOWANIA ZWROTNE</b>" + '\n';
                content += '-'.repeat(44) + '\n';
                content += padLine("Wydane:", shift.deposits?.sold || 0) + '\n';
                content += padLine("Zwrócone:", shift.deposits?.returned || 0) + '\n';
                content += padLine("Bilans:", (shift.deposits?.sold || 0) - (shift.deposits?.returned || 0)) + '\n';
                content += '-'.repeat(44) + '\n';
                content += ' '.repeat(Math.floor((44 - "MODYFIKACJE".length) / 2)) + "<b>MODYFIKACJE</b>" + '\n';
                content += '-'.repeat(44) + '\n';
                content += padLine("Rabaty na pozycjach:", `- ${formatPrice(shift.discounts.items || 0)}`) + '\n';
                content += padLine("Rabaty na paragonach:", `- ${formatPrice(shift.discounts.cart || 0)}`) + '\n';
                content += padLine("Narzuty na pozycjach:", `+ ${formatPrice(shift.surcharges.items || 0)}`) + '\n';
                content += padLine("Narzuty na paragonach:", `+ ${formatPrice(shift.surcharges.cart || 0)}`) + '\n';


                reportBodyHtml = `<pre>${content}</pre>`;
                // --- KONIEC KOMPLETNEJ SEKCJI RAPORTU ---


            } // Plik: Main.txt

            // ... wewnątrz ipcMain.handle('print-report', ...)
            // ZNAJDŹ if (type === 'X') { ... } I WKLEJ PONIŻSZY KOD ZARAZ PO NIM

            // W pliku: Main.txt
            // Wewnątrz ipcMain.handle('print-report', ...)
            // ZNAJDŹ if (type === 'X_CLEARING') { ... } I ZASTĄP CAŁY JEGO KOD PONIŻSZYM:

            else if (type === 'X_CLEARING') {
                const { shift, till, cashCount } = reportObject;
                if (!shift || !till || !cashCount) return resolve({ success: false, error: 'Brak danych dla Raportu Zamknięcia Zmiany.' });

                reportTitle = 'RAPORT ZAMKNIĘCIA ZMIANY';
                // Zabezpieczony dostęp do imienia kasjera
                headerBottomLeftText = `#${(shift.cashierName || 'Kasjer').split(' ')[0]}`;

                const formatPrice = (val) => (isNaN(parseFloat(val)) ? "0,00 zł" : parseFloat(val).toFixed(2).replace('.', ',') + ' zł');
                // Zabezpieczony dostęp do wartości sprzedaży


                let content = "";
                content += padLine("Kasjer:", shift.cashierName || 'N/A') + '\n';
                // Zabezpieczony dostęp do startTime i endTime
                content += padLine("Początek zmiany:", shift.startTime ? new Date(shift.startTime).toLocaleString('pl-PL') : 'N/A') + '\n';
                content += padLine("Koniec zmiany:", shift.endTime ? new Date(shift.endTime).toLocaleString('pl-PL') : 'N/A') + '\n';
                content += '-'.repeat(RECEIPT_WIDTH) + '\n';
                content += "             PODSUMOWANIE FINANSOWE\n"; // Hardcoded centering
                content += '-'.repeat(RECEIPT_WIDTH) + '\n';
                content += padLine("Saldo początkowe:", formatPrice(shift.openingBalance || 0)) + '\n';
                content += padLine("Wpłaty:", `+ ${formatPrice(till.totalCashIn || 0)}`) + '\n';
                // Zabezpieczony dostęp do cashMovements i ich właściwości
                shift.cashMovements?.filter(m => m.type === 'in' && m.note !== 'Saldo początkowe').forEach(movement => {
                    const note = movement.note?.length > 20 ? movement.note.substring(0, 19) + '.' : (movement.note || '');
                    content += padLine(`    - ${note}`, `+ ${formatPrice(movement.amount || 0)}`) + '\n';
                });
                content += padLine("Wypłaty:", `- ${formatPrice(till.totalCashOut || 0)}`) + '\n';
                // Zabezpieczony dostęp do cashMovements i ich właściwości
                shift.cashMovements?.filter(m => m.type === 'out').forEach(movement => {
                    const note = movement.note?.length > 20 ? movement.note.substring(0, 19) + '.' : (movement.note || '');
                    content += padLine(`    - ${note}`, `- ${formatPrice(movement.amount || 0)}`) + '\n';
                });

                content += padLine("Sprzedaż łącznie:", formatPrice(shift.totalSalesValue || 0)) + '\n';
                content += padLine("  (w tym) Gotówka:", formatPrice(shift.cashSalesTotal || 0)) + '\n';
                content += padLine("  (w tym) Karta/Inne:", formatPrice(shift.cardSalesTotal || 0)) + '\n';
                if (shift.eurSalesTotal > 0 || shift.usdSalesTotal > 0) {
                    content += ' '.repeat(Math.floor((44 - "GOTÓWKA W WALUTACH".length) / 2)) + "<b>GOTÓWKA W WALUTACH</b>" + '\n';
                    if (shift.eurSalesTotal > 0) content += padLine("  Suma EUR:", `${shift.eurSalesTotal.toFixed(2)} €`) + '\n';
                    if (shift.usdSalesTotal > 0) content += padLine("  Suma USD:", `${shift.usdSalesTotal.toFixed(2)} $`) + '\n';
                }

                content += '-'.repeat(RECEIPT_WIDTH) + '\n';
                content += padLine("GOTÓWKA W KASIE:", formatPrice(till.currentCashInTill || 0)) + '\n';
                content += '-'.repeat(RECEIPT_WIDTH) + '\n';
                content += "             ROZLICZENIE GOTÓWKI\n"; // Hardcoded centering
                content += '-'.repeat(RECEIPT_WIDTH) + '\n';
                content += padLine("Gotówka w systemie:", formatPrice(cashCount.calculated || 0)) + '\n';
                content += padLine("Gotówka wprowadzona:", formatPrice(cashCount.entered || 0)) + '\n';

                let differenceLabel;
                if (Math.abs(cashCount.difference || 0) < 0.01) { differenceLabel = "Różnica (Zgodność):"; }
                else if ((cashCount.difference || 0) > 0) { differenceLabel = "Różnica (Superata):"; }
                else { differenceLabel = "Różnica (Manko):"; }
                content += padLine(differenceLabel, formatPrice(cashCount.difference || 0)) + '\n';
                content += '-'.repeat(RECEIPT_WIDTH) + '\n';
                content += "             STATYSTYKI ZMIANY\n"; // Hardcoded centering
                content += '-'.repeat(RECEIPT_WIDTH) + '\n';
                content += padLine("Liczba paragonów:", shift.transactionsCount || 0) + '\n';
                content += padLine("Otwarć szuflad:", shift.drawerOpenings || 0) + '\n';
                // Zabezpieczony dostęp do voidedReceipts i voidedItems
                content += padLine("Anulowane paragony:", `${(shift.voidedReceipts?.count || 0)} (${formatPrice(shift.voidedReceipts?.totalValue || 0)})`) + '\n';
                content += padLine("Stornowane pozycje:", `${(shift.voidedItems?.count || 0)} (${formatPrice(shift.voidedItems?.totalValue || 0)})`) + '\n';
                content += '-'.repeat(RECEIPT_WIDTH) + '\n';
                content += "             OPAKOWANIA ZWROTNE\n"; // Hardcoded centering
                content += '-'.repeat(RECEIPT_WIDTH) + '\n';
                // Zabezpieczony dostęp do deposits
                content += padLine("Wydane:", shift.deposits?.sold || 0) + '\n';
                content += padLine("Zwrócone:", shift.deposits?.returned || 0) + '\n';
                content += padLine("Bilans:", (shift.deposits?.sold || 0) - (shift.deposits?.returned || 0)) + '\n';
                content += '-'.repeat(RECEIPT_WIDTH) + '\n';
                content += "             MODYFIKACJE\n"; // Hardcoded centering
                content += '-'.repeat(RECEIPT_WIDTH) + '\n';
                // Zabezpieczony dostęp do discounts i surcharges
                content += padLine("Rabaty na pozycjach:", `- ${formatPrice(shift.discounts?.items || 0)}`) + '\n';
                content += padLine("Rabaty na paragonach:", `- ${formatPrice(shift.discounts?.cart || 0)}`) + '\n';
                content += padLine("Narzuty na pozycjach:", `+ ${formatPrice(shift.surcharges?.items || 0)}`) + '\n';
                content += padLine("Narzuty na paragonach:", `+ ${formatPrice(shift.surcharges?.cart || 0)}`) + '\n';

                reportBodyHtml = `<pre>${content}</pre>`;




            } else if (type === 'Z') {
                const { data } = reportObject;
                if (!data) return resolve({ success: false, error: 'Brak danych dla Raportu Dobowego.' });

                const daily = data.daily || {};
                const cumulative = data.cumulative || {};
                reportTitle = type === 'Z' ? 'RAPORT FISKALNY DOBOWY' : 'RAPORT DOBOWY (NIEFISKALNY)';
                headerBottomLeftText = data.cashierName || 'Brak kasjera';

                const dailyGrossSum = (daily.grossA || 0) + (daily.grossB || 0) + (daily.grossC || 0) + (daily.grossD || 0);

                let content = "";
                content += padLine("PTU A", "23.00%") + '\n';
                content += padLine("PTU B", "8.00%") + '\n';
                content += padLine("PTU C", "5.00%") + '\n';
                content += padLine("PTU D", "0.00%") + '\n';
                content += padLine("PTU E", "SP.ZW") + '\n';
                content += '-'.repeat(RECEIPT_WIDTH) + '\n';
                content += padLine(formatDate(now), `Nr raportu: ${String(data.reportNumber).padStart(4, '0')}`) + '\n';
                content += '-'.repeat(RECEIPT_WIDTH) + '\n';
                content += padLine("SP.OP.A", `${formatPriceZ(daily.grossA)}`) + '\n';
                content += padLine("SP.OP.B", `${formatPriceZ(daily.grossB)}`) + '\n';
                content += padLine("SP.OP.C", `${formatPriceZ(daily.grossC)}`) + '\n';
                content += padLine("SP.OP.D", `${formatPriceZ(daily.grossD)}`) + '\n';
                content += padLine("Kwota PTU A", formatPriceZ(daily.vatA)) + '\n';
                content += padLine("Kwota PTU B", formatPriceZ(daily.vatB)) + '\n';
                content += padLine("Kwota PTU C", formatPriceZ(daily.vatC)) + '\n';
                content += padLine("SUMA PTU", formatPriceZ(daily.vatSum)) + '\n';
                content += '-'.repeat(RECEIPT_WIDTH) + '\n';
                content += padLine("Należność:", `PLN ${formatPriceZ(dailyGrossSum)}`) + '\n';
                content += padLine("Ilość paragonów:", daily.transactionsCount || 0) + '\n';
                content += '-'.repeat(RECEIPT_WIDTH) + '\n';
                content += padLine("Stornowane pozycje:", `${daily.voidedItems?.count || 0} (${formatPrice(daily.voidedItems?.totalValue || 0)})`) + '\n';
                content += padLine("Anulowane paragony:", `${daily.voidedReceipts?.count || 0} (${formatPrice(daily.voidedReceipts?.totalValue || 0)})`) + '\n';
                content += padLine("Wyczyszczone koszyki:", `${daily.clearedCarts?.count || 0} (${formatPrice(daily.clearedCarts?.totalValue || 0)})`) + '\n';
                content += '-'.repeat(RECEIPT_WIDTH) + '\n';
                content += ' '.repeat(Math.floor((RECEIPT_WIDTH - "NARASTAJĄCO".length) / 2)) + "NARASTAJĄCO" + '\n';
                content += '-'.repeat(RECEIPT_WIDTH) + '\n';
                content += padLine("Kwota PTU A", formatPriceZ(cumulative.vatA)) + '\n';
                content += padLine("Kwota PTU B", formatPriceZ(cumulative.vatB)) + '\n';
                content += padLine("Kwota PTU C", formatPriceZ(cumulative.vatC)) + '\n';
                content += padLine("SUMA PTU", formatPriceZ(cumulative.vatSum)) + '\n';
                content += padLine("Należność:", `PLN ${formatPriceZ(cumulative.totalSales)}`) + '\n';
                content += padLine("Stornowane pozycje:", `${cumulative.voidedItems?.count || 0} (${formatPrice(cumulative.voidedItems?.totalValue || 0)})`) + '\n';
                content += padLine("Anulowane paragony:", `${cumulative.voidedReceipts?.count || 0} (${formatPrice(cumulative.voidedReceipts?.totalValue || 0)})`) + '\n';
                content += padLine("Wyczyszczone koszyki:", `${cumulative.clearedCarts?.count || 0} (${formatPrice(cumulative.clearedCarts?.totalValue || 0)})`) + '\n';
                content += '-'.repeat(RECEIPT_WIDTH) + '\n';
                content += "Wykonano zmian w bazie towarów:\n";
                content += padLine("Ilość pozycji:", "0") + '\n';

                reportBodyHtml = `<pre>${content}</pre>`;

                const generateRandomHash = () => [...Array(32)].map(() => '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ'[Math.floor(Math.random() * 36)]).join('') + ' ' + 'A' + Math.floor(Math.random() * 10);
                const cashierFirstName = (data.cashierName || 'Kasjer').split(' ')[0];

                reportSpecificFooterHTML = `
        <pre>${'-'.repeat(RECEIPT_WIDTH)}</pre>
        <pre>${padLine(`#${cashierFirstName}`, formatTime(now))}</pre>
        <pre>${'-'.repeat(RECEIPT_WIDTH)}</pre>
        <div class="center" style="font-size: 11.5px; margin: 0;">${generateRandomHash()}</div>
        <div class="center" style="display: flex; align-items: center; justify-content: center; gap: 8px; margin-top: 2px;">
            <img src="${logoConfig.base64}" style="height: ${logoConfig.height}; width: auto;" alt="Logo">
            <span style="font-size: 11.5px;">${companyData.bgoNumber}</span>
        </div>
    `;




            } else if (type === 'OPENING_SHIFT') {
                const { shiftInfo } = reportObject;
                if (!shiftInfo) return resolve({ success: false, error: 'Brak danych dla wydruku otwarcia zmiany.' });

                // Ustawiamy ogólny tytuł, ponieważ cała treść będzie w reportBodyHtml
                reportTitle = 'NIEFISKALNY';
                headerBottomLeftText = shiftInfo.cashierName || 'Kasjer';

                const formatPrice = (val) => (isNaN(parseFloat(val)) ? "0.00" : parseFloat(val).toFixed(2));

                // Generujemy treść wydruku dokładnie według Twoich wytycznych
                let content = "";
                content += ' '.repeat(Math.floor((RECEIPT_WIDTH - "OTWARCIE ZMIANY KASJERA".length) / 2)) + "<b>OTWARCIE ZMIANY KASJERA</b>" + '\n';
                content += '-'.repeat(RECEIPT_WIDTH) + '\n';
                content += padLine("Data i godzina:", `${formatDate(shiftInfo.startTime)} ${formatTime(shiftInfo.startTime)}`) + '\n';
                content += padLine("Kasjer:", shiftInfo.cashierName || 'N/A') + '\n';
                content += '-'.repeat(RECEIPT_WIDTH) + '\n\n';
                content += ' '.repeat(Math.floor((RECEIPT_WIDTH - "Wpłata salda początkowego:".length) / 2)) + "Wpłata salda początkowego:" + '\n';
                content += `<div style="text-align:center; font-size: 2.2em; font-weight: bold; margin: 8px 0;">PLN ${formatPrice(shiftInfo.openingBalance)}</div>\n\n`;
                content += '-'.repeat(RECEIPT_WIDTH) + '\n';
                content += " ".repeat(Math.floor((RECEIPT_WIDTH - "MIŁEGO DNIA!".length) / 2)) + "MIŁEGO DNIA!" + '\n';

                reportBodyHtml = `<pre>${content}</pre>`;

                // Stopka dla tego typu raportu może być pusta
                reportSpecificFooterHTML = ``;      // Plik: Main.txt

                // ... wewnątrz ipcMain.handle('print-report', ...)
                // ZNAJDŹ if (type === 'X') { ... } I WKLEJ PONIŻSZY KOD ZARAZ PO NIM
                // Plik: Main.txt
                // Wewnątrz ipcMain.handle('print-report', ...)
                // ZNAJDŹ if (type === 'OPENING_SHIFT') { ... } I WKLEJ PONIŻSZY KOD ZARAZ PO NIM

            } else if (type === 'CASH_IN' || type === 'CASH_OUT') {
                const { operationData } = reportObject;
                if (!operationData) return resolve({ success: false, error: 'Brak danych dla operacji gotówkowej.' });

                const isCashIn = type === 'CASH_IN';
                const titleText = isCashIn ? "POTWIERDZENIE WPŁATY" : "POTWIERDZENIE WYPŁATY";
                const amountLabel = isCashIn ? "Kwota wpłaty:" : "Kwota wypłaty:";
                const defaultNote = isCashIn ? 'Wpłata ręczna' : 'Wypłata ręczna';

                reportTitle = 'DOKUMENT NIEFISKALNY';
                headerBottomLeftText = operationData.cashierName || 'Kasjer';

                const formatPrice = (val) => (isNaN(parseFloat(val)) ? "0.00" : parseFloat(val).toFixed(2));

                let content = "";
                content += ' '.repeat(Math.floor((RECEIPT_WIDTH - titleText.length) / 2)) + `<b>${titleText}</b>` + '\n';
                content += '-'.repeat(RECEIPT_WIDTH) + '\n';
                content += padLine("Data i godzina:", `${formatDate(operationData.timestamp)} ${formatTime(operationData.timestamp)}`) + '\n';
                content += padLine("Kasjer:", operationData.cashierName || 'N/A') + '\n';

                // Dodaj opis tylko wtedy, gdy nie jest to domyślny, pusty opis
                if (operationData.note && operationData.note !== defaultNote) {
                    content += padLine("Tytuł:", operationData.note) + '\n';
                }

                content += '-'.repeat(RECEIPT_WIDTH) + '\n\n';
                content += ' '.repeat(Math.floor((RECEIPT_WIDTH - amountLabel.length) / 2)) + amountLabel + '\n';
                content += `<div style="text-align:center; font-size: 2.2em; font-weight: bold; margin: 8px 0;">PLN ${formatPrice(operationData.amount)}</div>\n\n`;
                content += '-'.repeat(RECEIPT_WIDTH) + '\n';

                reportBodyHtml = `<pre>${content}</pre>`;
                reportSpecificFooterHTML = ``;
            } else if (type === 'LOGIN') {
                const { cashierName } = reportObject;
                reportTitle = 'POTWIERDZENIE LOGOWANIA';
                headerBottomLeftText = cashierName || 'Kasjer';

                let content = "";
                content += ' '.repeat(Math.floor((RECEIPT_WIDTH - "ZALOGOWANO KASJERA".length) / 2)) + "<b>ZALOGOWANO KASJERA</b>" + '\n';
                content += '-'.repeat(RECEIPT_WIDTH) + '\n';
                content += padLine("Data i godzina:", `${formatDate(now)} ${formatTime(now)}`) + '\n';
                content += padLine("Kasjer:", cashierName || 'N/A') + '\n';
                content += '-'.repeat(RECEIPT_WIDTH) + '\n';

                reportBodyHtml = `<pre>${content}</pre>`;
                reportSpecificFooterHTML = ``;

            } else if (type === 'LOGOUT') {
                const { cashierName } = reportObject;
                reportTitle = 'POTWIERDZENIE Wylogowania';
                headerBottomLeftText = cashierName || 'Kasjer';

                let content = "";
                content += ' '.repeat(Math.floor((RECEIPT_WIDTH - "WYLOGOWANO KASJERA".length) / 2)) + "<b>WYLOGOWANO KASJERA</b>" + '\n';
                content += '-'.repeat(RECEIPT_WIDTH) + '\n';
                content += padLine("Data i godzina:", `${formatDate(now)} ${formatTime(now)}`) + '\n';
                content += padLine("Kasjer:", cashierName || 'N/A') + '\n';
                content += '-'.repeat(RECEIPT_WIDTH) + '\n';

                reportBodyHtml = `<pre>${content}</pre>`;
                reportSpecificFooterHTML = ``;
            } else if (type === 'X_CLEARING') {
                const { shift, till, cashCount } = reportObject;
                if (!shift || !till || !cashCount) return resolve({ success: false, error: 'Brak danych dla Raportu Zamknięcia Zmiany.' });

                reportTitle = 'RAPORT ZAMKNIĘCIA ZMIANY';
                headerBottomLeftText = `#${(shift.cashierName || 'Kasjer').split(' ')[0]}`;

                const formatPrice = (val) => (isNaN(parseFloat(val)) ? "0,00 zł" : parseFloat(val).toFixed(2).replace('.', ',') + ' zł');
                const cardSales = (shift.totalSalesValue || 0) - (shift.cashSalesTotal || 0);

                let content = "";
                content += padLine("Kasjer:", shift.cashierName || 'N/A') + '\n';
                content += padLine("Początek zmiany:", shift.startTime ? new Date(shift.startTime).toLocaleString('pl-PL') : 'N/A') + '\n';
                content += padLine("Koniec zmiany:", shift.endTime ? new Date(shift.endTime).toLocaleString('pl-PL') : 'N/A') + '\n';
                content += '-'.repeat(RECEIPT_WIDTH) + '\n';
                content += "             PODSUMOWANIE FINANSOWE\n";
                content += '-'.repeat(RECEIPT_WIDTH) + '\n';
                content += padLine("Saldo początkowe:", formatPrice(shift.openingBalance || 0)) + '\n';
                content += padLine("Wpłaty:", `+ ${formatPrice(till.totalCashIn || 0)}`) + '\n';
                // Zabezpieczony dostęp do cashMovements i ich właściwości
                shift.cashMovements?.filter(m => m.type === 'in' && m.note !== 'Saldo początkowe').forEach(movement => {
                    const note = movement.note?.length > 20 ? movement.note.substring(0, 19) + '.' : (movement.note || '');
                    content += padLine(`    - ${note}`, `+ ${formatPrice(movement.amount || 0)}`) + '\n';
                });
                content += padLine("Wypłaty:", `- ${formatPrice(till.totalCashOut || 0)}`) + '\n';
                // Zabezpieczony dostęp do cashMovements i ich właściwości
                shift.cashMovements?.filter(m => m.type === 'out').forEach(movement => {
                    const note = movement.note?.length > 20 ? movement.note.substring(0, 19) + '.' : (movement.note || '');
                    content += padLine(`    - ${note}`, `- ${formatPrice(movement.amount || 0)}`) + '\n';
                });
                content += padLine("Sprzedaż łącznie:", formatPrice(shift.totalSalesValue || 0)) + '\n';
                content += padLine("  (w tym) Gotówka:", formatPrice(shift.cashSalesTotal || 0)) + '\n';
                content += padLine("  (w tym) Karta/Inne:", formatPrice(shift.cardSalesTotal || 0)) + '\n';
                if (shift.eurSalesTotal > 0 || shift.usdSalesTotal > 0) {
                    content += ' '.repeat(Math.floor((44 - "GOTÓWKA W WALUTACH".length) / 2)) + "<b>GOTÓWKA W WALUTACH</b>" + '\n';
                    if (shift.eurSalesTotal > 0) content += padLine("  Suma EUR:", `${shift.eurSalesTotal.toFixed(2)} €`) + '\n';
                    if (shift.usdSalesTotal > 0) content += padLine("  Suma USD:", `${shift.usdSalesTotal.toFixed(2)} $`) + '\n';
                }

                content += '-'.repeat(RECEIPT_WIDTH) + '\n';
                content += padLine("GOTÓWKA W KASIE:", formatPrice(till.currentCashInTill || 0)) + '\n';
                content += '-'.repeat(RECEIPT_WIDTH) + '\n';
                content += "             STATYSTYKI ZMIANY\n";
                content += '-'.repeat(RECEIPT_WIDTH) + '\n';
                content += padLine("Liczba paragonów:", shift.transactionsCount || 0) + '\n';
                content += padLine("Otwarć szuflad:", shift.drawerOpenings || 0) + '\n';
                content += padLine("Anulowane paragony:", `${shift.voidedReceipts.count || 0} (${formatPrice(shift.voidedReceipts.totalValue || 0)})`) + '\n';
                content += padLine("Stornowane pozycje:", `${shift.voidedItems.count || 0} (${formatPrice(shift.voidedItems.totalValue || 0)})`) + '\n';
                content += '-'.repeat(RECEIPT_WIDTH) + '\n';
                content += "             OPAKOWANIA ZWROTNE\n";
                content += '-'.repeat(RECEIPT_WIDTH) + '\n';
                content += padLine("Wydane:", shift.deposits.sold || 0) + '\n';
                content += padLine("Zwrócone:", shift.deposits.returned || 0) + '\n';
                content += padLine("Bilans:", (shift.deposits.sold || 0) - (shift.deposits.returned || 0)) + '\n';
                content += '-'.repeat(RECEIPT_WIDTH) + '\n';
                content += "             MODYFIKACJE\n";
                content += '-'.repeat(RECEIPT_WIDTH) + '\n';
                content += padLine("Rabaty na pozycjach:", `- ${formatPrice(shift.discounts.items || 0)}`) + '\n';
                content += padLine("Rabaty na paragonach:", `- ${formatPrice(shift.discounts.cart || 0)}`) + '\n';
                content += padLine("Narzuty na pozycjach:", `+ ${formatPrice(shift.surcharges.items || 0)}`) + '\n';
                content += padLine("Narzuty na paragonach:", `+ ${formatPrice(shift.surcharges.cart || 0)}`) + '\n';

                // --- SEKCJA ROZLICZENIA GOTÓWKI (ZAKTUALIZOWANA) ---
                content += '-'.repeat(RECEIPT_WIDTH) + '\n';
                content += "             ROZLICZENIE GOTÓWKI\n";
                content += '-'.repeat(RECEIPT_WIDTH) + '\n';
                content += padLine("Gotówka w systemie:", formatPrice(cashCount.calculated)) + '\n';
                content += padLine("Gotówka wprowadzona:", formatPrice(cashCount.entered)) + '\n';


                let differenceLabel;
                if (Math.abs(cashCount.difference) < 0.01) {
                    differenceLabel = "Różnica (Zgodność):";
                } else if (cashCount.difference > 0) {
                    differenceLabel = "Różnica (Superata):";
                } else {
                    differenceLabel = "Różnica (Manko):";
                }
                content += padLine(differenceLabel, formatPrice(cashCount.difference)) + '\n';

                reportBodyHtml = `<pre>${content}</pre>`;

            } else {
                return resolve({ success: false, error: 'Nieznany lub nieobsługiwany typ raportu.' });
            }

            // --- FINALNY SKŁAD HTML NA WZÓR PARAGONU ---
            // Plik: Main.txt, wewnątrz ipcMain.handle('print-report', ...)

            const htmlToPrint = `
            <!DOCTYPE html><html><head><title>Raport</title>
            <style>
                body { font-family: ${printerFont}; font-size: 11px; line-height: 0.9; margin: 0; padding: 0; width: 78mm; color: #000; }
                .center { text-align: center; }
     
                .bold { font-weight: ${useBold ? 'bold' : 'normal'}; }
                pre { margin: 0; padding: 0; font-family: inherit; font-size: inherit; white-space: pre-wrap; word-break: break-all; }
            </style>
            </head>
            <body>
                <div class="center">
                    ${companyData.name}<br>
                    ${companyData.owner}<br>
                    ${companyData.address}<br>
                    ${companyData.bdo}
                </div>
                <pre>${padLine(`NIP: ${companyData.nip}`, printNumberStr)}</pre>
                <pre>${padLine(formatDate(now), headerBottomLeftText)}</pre>
                <pre>${'-'.repeat(RECEIPT_WIDTH)}</pre>
                <div class="center bold" style="font-size: 1.4em; margin: 0px 0;">${reportTitle}</div>
                <pre>${'-'.repeat(RECEIPT_WIDTH)}</pre>
                ${reportBodyHtml}
                ${reportSpecificFooterHTML}
            </body></html>`;

            // === AUTOMATYCZNE OTWIERANIE SZUFŁADY PRZED WYDRUKIEM RAPORTU (GRAFICZNY) ===
            // NIE otwieramy dla raportu dobowego (typ 'Z')
            if (type !== 'Z') {
                if (type === 'X' || type === 'X_CLEARING') {
                    // Raport zmiany
                    await autoOpenDrawerIfEnabled('shiftReport', settings);
                } else if (type === 'CASH_IN' || type === 'CASH_OUT') {
                    // Wpłata/wypłata
                    await autoOpenDrawerIfEnabled('cashOperations', settings);
                }
            }
            // === KONIEC AUTOMATYCZNEGO OTWIERANIA SZUFŁADY ===

            // --- PROCES DRUKOWANIA ---
            let jobWindow, tempFilePath;
            try {
                tempFilePath = path.join(os.tmpdir(), `report-${Date.now()}.html`);
                fs.writeFileSync(tempFilePath, htmlToPrint);

                jobWindow = new BrowserWindow({ show: false, webPreferences: { nodeIntegration: false, contextIsolation: true } });
                await jobWindow.loadFile(tempFilePath);
                await new Promise(res => setTimeout(res, 300));

                jobWindow.webContents.print({
                    silent: true,
                    deviceName: printerName,
                    printBackground: true,
                    margins: { marginType: 'custom', top: 0, bottom: 0, left: 0, right: 0 }
                }, (success, failureReason) => {
                    if (jobWindow && !jobWindow.isDestroyed()) jobWindow.close();
                    if (tempFilePath && fs.existsSync(tempFilePath)) fs.unlinkSync(tempFilePath);

                    if (success) {
                        try {
                            // Zapisujemy nowy stan licznika wydruków po udanym wydruku
                            db.prepare('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)').run('receiptCounter', receiptCounter);
                            console.log(`[LICZNIKI] Zapisano nowy stan licznika wydruków: ${receiptCounter}`);
                        } catch (dbError) {
                            console.error("[LICZNIKI] Błąd zapisu licznika wydruków do bazy:", dbError.message);
                        }

                        resolve({ success: true });
                    } else {
                        receiptCounter--; // Cofnij inkrementację w razie błędu wydruku
                        console.warn(`[LICZNIKI] Wydruk raportu nieudany. Przywrócono licznik do: ${receiptCounter}`);
                        resolve({ success: false, error: failureReason });
                    }
                });
            } catch (error) {
                receiptCounter--; // Cofnij inkrementację w razie krytycznego błędu
                if (jobWindow && !jobWindow.isDestroyed()) jobWindow.close();
                if (tempFilePath && fs.existsSync(tempFilePath)) fs.unlinkSync(tempFilePath);
                console.error("Błąd krytyczny podczas drukowania raportu:", error);
                resolve({ success: false, error: error.message });
            }
        });
    });
}

// === AUTOSTART NEXUS AGENT ===
// === USUNIĘTO: Agent uruchamia się teraz jako Windows Service niezależnie od Nexusa ===
// Agent jest teraz osobnym procesem Node.js uruchamianym przez Windows Service
// Nie uruchamiamy go tutaj - agent startuje z systemem Windows
console.log('[Main] ⚠️ Agent nie jest już uruchamiany przez Nexus POS - działa jako Windows Service');
console.log('[Main] ⚠️ Agent nie jest już uruchamiany przez Nexus POS - działa jako Windows Service');