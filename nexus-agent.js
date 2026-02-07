/**
 * Nexus Agent - Node.js Agent (bez Electron)
 * Lekki agent do zarządzania Nexus POS i remote desktop
 * Uruchamia się jako Windows Service
 */

// Opcjonalne ładowanie firebase-admin (może nie być zainstalowany)
let admin = null;
let firebaseAdminError = null;

// W Electron z ELECTRON_RUN_AS_NODE=1, moduły w app.asar są dostępne przez standardowy require()
// Ale musimy upewnić się, że ścieżki modułów są poprawne
try {
    // W spakowanej aplikacji Electron, moduły są w app.asar/node_modules
    // require() powinien je automatycznie znaleźć dzięki wbudowanej obsłudze app.asar w Electron
    admin = require('firebase-admin');
} catch (error) {
    firebaseAdminError = error;
    
    // Fallback: Spróbuj załadować z różnych lokalizacji
    const possiblePaths = [
        // W dev environment
        path.join(__dirname, 'node_modules', 'firebase-admin'),
        // W spakowanej aplikacji - moduły są w app.asar/node_modules
        // Electron automatycznie rozpakowuje app.asar dla require()
        path.join(__dirname, '..', 'app.asar', 'node_modules', 'firebase-admin'),
        path.join(__dirname, '..', '..', 'app.asar', 'node_modules', 'firebase-admin'),
        // Alternatywne lokalizacje
        path.join(__dirname, '..', 'node_modules', 'firebase-admin'),
        path.join(__dirname, '..', '..', 'node_modules', 'firebase-admin'),
    ];
    
    let loaded = false;
    for (const modulePath of possiblePaths) {
        try {
            // W app.asar Electron automatycznie obsługuje require()
            // Więc możemy spróbować bezpośrednio require()
            if (modulePath.includes('app.asar')) {
                try {
                    admin = require(modulePath);
                    loaded = true;
                    console.log(`[Agent] ✅ Załadowano firebase-admin z: ${modulePath}`);
                    break;
                } catch (e) {
                    continue;
                }
            } else if (fs.existsSync(modulePath)) {
                admin = require(modulePath);
                loaded = true;
                console.log(`[Agent] ✅ Załadowano firebase-admin z: ${modulePath}`);
                break;
            }
        } catch (e) {
            // Kontynuuj próby
        }
    }
    
    if (!loaded) {
        // Nie loguj jeszcze - poczekaj na initFirebase()
    }
}

const { spawn, exec } = require('child_process');
const path = require('path');
const fs = require('fs');
const os = require('os');
const https = require('https');
const http = require('http');

// === KONFIGURACJA ===
const CONFIG_PATH = path.join(os.homedir(), 'AppData', 'Roaming', 'nexus-pos', 'pos-config.json');

// Ścieżka do klucza Firebase - może być w różnych lokalizacjach
// W wersji produkcyjnej: resources/agent/ -> resources/agent/firebase-admin-key.json (extraResources)
// W dev: nexus_pos/ -> nexus_pos/firebase-admin-key.json
const SERVICE_ACCOUNT_PATHS = [
    path.join(__dirname, 'firebase-admin-key.json'),                           // Ten sam katalog (resources/agent/)
    path.join(__dirname, '..', 'firebase-admin-key.json'),                     // Parent (resources/)
    path.join(__dirname, '..', 'app.asar.unpacked', 'firebase-admin-key.json'), // app.asar.unpacked/ (produkcja - asarUnpack)
    path.join(__dirname, '..', '..', 'firebase-admin-key.json'),               // Grandparent (app root)
    path.join(__dirname, '..', 'app.asar', 'firebase-admin-key.json'),         // Inside asar (jeśli jest)
    // Dodatkowe ścieżki dla wersji produkcyjnej
    path.join(process.resourcesPath || '', 'agent', 'firebase-admin-key.json'), // resources/agent/ (produkcja - extraResources)
    path.join(process.resourcesPath || '', 'firebase-admin-key.json'),          // resources/ (produkcja - extraResources)
    path.join(process.resourcesPath || '', 'app.asar.unpacked', 'firebase-admin-key.json'), // resources/app.asar.unpacked/ (produkcja)
];

function findFirebaseKeyPath() {
    for (const keyPath of SERVICE_ACCOUNT_PATHS) {
        try {
            if (fs.existsSync(keyPath)) {
                console.log(`[Agent] ✅ Znaleziono firebase-admin-key.json: ${keyPath}`);
                return keyPath;
            }
        } catch (e) {
            // Ignoruj błędy dostępu
        }
    }
    console.warn(`[Agent] ⚠️ Nie znaleziono firebase-admin-key.json w żadnej z lokalizacji`);
    console.warn(`[Agent] ⚠️ Sprawdzane ścieżki:`, SERVICE_ACCOUNT_PATHS);
    console.warn(`[Agent] ⚠️ __dirname: ${__dirname}`);
    console.warn(`[Agent] ⚠️ process.resourcesPath: ${process.resourcesPath || 'undefined'}`);
    return null;
}

const SERVICE_ACCOUNT_PATH = findFirebaseKeyPath() || path.join(__dirname, 'firebase-admin-key.json');

// === ŚCIEŻKI DO NEXUS POS.EXE (w kolejności priorytetów) ===
// W produkcji exe może być w różnych lokalizacjach - sprawdzamy wszystkie możliwe
const NEXUS_EXE_PATHS = [
    path.join(__dirname, 'NEXUS POS.exe'),                                    // Katalog agenta (dev)
    path.join(__dirname, '..', 'NEXUS POS.exe'),                               // Parent directory (prod: resources/../)
    path.join(__dirname, '..', '..', 'NEXUS POS.exe'),                         // Grandparent directory (prod: resources/agent/../../)
    path.join(process.env.ProgramFiles || 'C:\\Program Files', 'NEXUS POS', 'NEXUS POS.exe'),
    path.join(process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)', 'NEXUS POS', 'NEXUS POS.exe'),
    path.join(os.homedir(), 'AppData', 'Local', 'Programs', 'nexus-pos', 'NEXUS POS.exe'),
    path.join(os.homedir(), 'AppData', 'Local', 'Programs', 'NEXUS POS', 'NEXUS POS.exe'),
    path.join(os.homedir(), 'Desktop', 'nexus_pos', 'NEXUS POS.exe'),         // Typowa lokalizacja dev
    'C:\\NEXUS POS\\NEXUS POS.exe',                                           // Root drive
    // Dla instalacji przez NSIS (typowa ścieżka)
    path.join(process.env.LOCALAPPDATA || '', 'Programs', 'NEXUS POS', 'NEXUS POS.exe'),
];

// Funkcja pomocnicza do znalezienia istniejącego exe
function findNexusExePath() {
    for (const exePath of NEXUS_EXE_PATHS) {
        try {
            if (fs.existsSync(exePath)) {
                console.log(`[Agent] ✅ Znaleziono NEXUS POS.exe: ${exePath}`);
                return exePath;
            }
        } catch (e) {
            // Ignoruj błędy dostępu do ścieżki
        }
    }
    console.warn(`[Agent] ⚠️ Nie znaleziono NEXUS POS.exe w żadnej z lokalizacji:`, NEXUS_EXE_PATHS);
    return null;
}

// Dla kompatybilności wstecznej - użyj pierwszej znalezionej ścieżki lub domyślnej
const NEXUS_EXE_PATH = findNexusExePath() || path.join(__dirname, 'NEXUS POS.exe');

const appDataDir = path.join(os.homedir(), 'AppData', 'Roaming', 'nexus-pos');
if (!fs.existsSync(appDataDir)) fs.mkdirSync(appDataDir, { recursive: true });

// === LOGOWANIE ===
let LOG_FILE;
// Zawsze używaj appDataDir dla logów, aby były dostępne niezależnie od trybu
LOG_FILE = path.join(appDataDir, 'agent.log');

// Upewnij się, że katalog istnieje
if (!fs.existsSync(appDataDir)) {
    try {
        fs.mkdirSync(appDataDir, { recursive: true });
    } catch (e) {
        console.error('[Agent] Błąd tworzenia katalogu logów:', e);
    }
}

// Funkcja logowania z lepszą obsługą błędów
function logToFile(msg) {
    try {
        const timestamp = new Date().toISOString();
        const logDir = path.dirname(LOG_FILE);
        
        // Upewnij się, że katalog istnieje
        if (!fs.existsSync(logDir)) {
            fs.mkdirSync(logDir, { recursive: true });
        }
        
        // Zapisz log
        fs.appendFileSync(LOG_FILE, `[${timestamp}] ${msg}\n`);
    } catch (e) {
        // Jeśli nie można zapisać do głównego pliku, spróbuj zapisać do alternatywnego
        try {
            const fallbackLog = path.join(os.tmpdir(), 'nexus-agent-fallback.log');
            fs.appendFileSync(fallbackLog, `[${new Date().toISOString()}] [LOG_ERROR] Nie można zapisać do ${LOG_FILE}: ${e.message}\n`);
            fs.appendFileSync(fallbackLog, `[${new Date().toISOString()}] ${msg}\n`);
        } catch (e2) {
            // Ostatnia deska ratunku - wyświetl w konsoli
            process.stderr.write(`[LOG_ERROR] ${e.message}\n`);
        }
    }
}

// Zapisz start do logu
try {
    logToFile(`🚀 START AGENTA NODE.JS (PID: ${process.pid}, Path: ${LOG_FILE}, __dirname: ${__dirname})`);
    logToFile(`Platform: ${process.platform} ${process.arch}`);
    logToFile(`Node version: ${process.version}`);
} catch (e) {
    console.error('[Agent] Błąd podczas inicjalizacji logowania:', e);
}

// Zawsze loguj do konsoli I do pliku
const originalLog = console.log;
const originalError = console.error;
const originalWarn = console.warn;

// Funkcja do formatowania wiadomości z prefiksem [Agent]
function formatAgentMessage(level, ...args) {
    const msg = args.map(a => typeof a === 'object' ? JSON.stringify(a, null, 2) : String(a)).join(' ');
    const timestamp = new Date().toLocaleTimeString('pl-PL');
    return `[${timestamp}] [Agent/${level}] ${msg}`;
}

console.log = function (...args) {
    const formatted = formatAgentMessage('INFO', ...args);
    logToFile('[INFO] ' + args.map(a => typeof a === 'object' ? JSON.stringify(a) : String(a)).join(' '));
    originalLog(formatted);
};

console.error = function (...args) {
    const formatted = formatAgentMessage('ERROR', ...args);
    logToFile('[ERROR] ' + args.map(a => typeof a === 'object' ? JSON.stringify(a) : String(a)).join(' '));
    originalError(formatted);
};

console.warn = function (...args) {
    const formatted = formatAgentMessage('WARN', ...args);
    logToFile('[WARN] ' + args.map(a => typeof a === 'object' ? JSON.stringify(a) : String(a)).join(' '));
    if (originalWarn) {
        originalWarn(formatted);
    } else {
        originalLog(formatted);
    }
};

// === GLOBALNE ZMIENNE ===
let firestoreDb = null;
let config = null;
let unsubscribe = null;
let rustDeskManager = null;
let remoteDesktopModule = null;

// === SINGLE INSTANCE LOCK (plik lock) ===
const LOCK_FILE = path.join(appDataDir, 'agent.lock');
let lockFileHandle = null;

function acquireLock() {
    try {
        if (fs.existsSync(LOCK_FILE)) {
            const lockPid = parseInt(fs.readFileSync(LOCK_FILE, 'utf8').trim());
            try {
                        process.kill(lockPid, 0); // Sprawdź czy proces istnieje
                        console.log(`[Agent] Inna instancja jest już uruchomiona (PID: ${lockPid}). Zamykanie...`);
                        process.exit(0);
                    } catch (e) {
                        // Proces nie istnieje, usuń stary lock
                        fs.unlinkSync(LOCK_FILE);
                    }
        }
        fs.writeFileSync(LOCK_FILE, process.pid.toString());
        lockFileHandle = fs.openSync(LOCK_FILE, 'r+');
        return true;
    } catch (e) {
        console.error('[Agent] Błąd lock:', e);
        return false;
    }
}

function releaseLock() {
    try {
        if (lockFileHandle) {
            fs.closeSync(lockFileHandle);
            lockFileHandle = null;
        }
        if (fs.existsSync(LOCK_FILE)) {
            fs.unlinkSync(LOCK_FILE);
        }
    } catch (e) {
        console.error('[Agent] Błąd release lock:', e);
    }
}

// Cleanup przy zamykaniu
process.on('exit', () => {
    releaseLock();
});

// Flaga kontrolująca czy agent powinien się zamknąć
// Ustawiana tylko przez jawne polecenie zatrzymania (np. stop-agent.bat)
let shouldShutdown = false;

// Plik kontrolny do jawnego zamykania agenta
const SHUTDOWN_FILE = path.join(appDataDir, 'agent.shutdown');

process.on('SIGINT', () => {
    // Na Windows SIGINT jest wysyłany gdy konsola jest zamykana
    // Ignorujemy go, chyba że jawnie zażądano zamknięcia
    if (shouldShutdown || fs.existsSync(SHUTDOWN_FILE)) {
        console.log('[Agent] Otrzymano SIGINT z żądaniem zamknięcia, zamykanie...');
        try { fs.unlinkSync(SHUTDOWN_FILE); } catch (e) {}
        releaseLock();
        process.exit(0);
    } else {
        console.log('[Agent] Otrzymano SIGINT, ale agent będzie kontynuował działanie (uruchomiony jako usługa w tle)');
        logToFile('[Agent] SIGINT zignorowany - agent działa jako usługa w tle');
    }
});

process.on('SIGTERM', () => {
    // SIGTERM jest wysyłany przy zamykaniu procesu rodzica
    // Ignorujemy go, chyba że jawnie zażądano zamknięcia
    if (shouldShutdown || fs.existsSync(SHUTDOWN_FILE)) {
        console.log('[Agent] Otrzymano SIGTERM z żądaniem zamknięcia, zamykanie...');
        try { fs.unlinkSync(SHUTDOWN_FILE); } catch (e) {}
        releaseLock();
        process.exit(0);
    } else {
        console.log('[Agent] Otrzymano SIGTERM, ale agent będzie kontynuował działanie (uruchomiony jako usługa w tle)');
        logToFile('[Agent] SIGTERM zignorowany - agent działa jako usługa w tle');
    }
});

// === INICJALIZACJA FIREBASE ===
function initFirebase() {
    try {
        // Sprawdź, czy moduł firebase-admin jest dostępny
        if (!admin) {
            console.error('[Agent] ❌ Moduł firebase-admin nie jest zainstalowany');
            if (firebaseAdminError) {
                console.error('[Agent] ❌ Błąd:', firebaseAdminError.message);
            }
            console.error('[Agent] ❌ Aby zainstalować moduł, uruchom w folderze głównym projektu:');
            console.error('[Agent] ❌   cd "' + path.join(__dirname, '..', '..') + '"');
            console.error('[Agent] ❌   npm install firebase-admin');
            console.error('[Agent] ❌ Lub w folderze agenta (jeśli masz tam package.json):');
            console.error('[Agent] ❌   cd "' + __dirname + '"');
            console.error('[Agent] ❌   npm install firebase-admin');
            return false;
        }

        // Wyszukaj plik klucza dynamicznie (może być w różnych lokalizacjach)
        const keyPath = findFirebaseKeyPath();
        if (!keyPath) {
            console.error('[Agent] ❌ Nie znaleziono pliku firebase-admin-key.json w żadnej z lokalizacji');
            console.error('[Agent] ❌ Sprawdź, czy plik istnieje w jednej z następujących lokalizacji:');
            SERVICE_ACCOUNT_PATHS.forEach(p => console.error(`[Agent] ❌   - ${p}`));
            return false;
        }

        let serviceAccount;
        try {
            serviceAccount = require(keyPath);
        } catch (requireError) {
            console.error('[Agent] ❌ Błąd wczytywania pliku klucza z', keyPath, ':', requireError.message);
            return false;
        }

        if (admin.apps.length === 0) {
            admin.initializeApp({
                credential: admin.credential.cert(serviceAccount)
            });
        }

        firestoreDb = admin.firestore();
        firestoreDb.settings({ ignoreUndefinedProperties: true });
        console.log('[Agent] ✅ Firebase połączony');
        return true;
    } catch (error) {
        console.error('[Agent] ❌ Błąd Firebase:', error.message);
        if (error.code === 'MODULE_NOT_FOUND') {
            console.error('[Agent] ❌ Moduł firebase-admin nie jest zainstalowany');
            console.error('[Agent] ❌ Zainstaluj: cd "' + __dirname + '" && npm install firebase-admin');
        }
        return false;
    }
}

// === ŁADOWANIE KONFIGURACJI ===
let configWatcher = null;
let lastConfigHash = null;

function getConfigHash() {
    try {
        if (fs.existsSync(CONFIG_PATH)) {
            const content = fs.readFileSync(CONFIG_PATH, 'utf8');
            // Prosty hash - suma znaków
            return content.split('').reduce((a, b) => a + b.charCodeAt(0), 0).toString();
        }
    } catch (e) {}
    return null;
}

function loadConfig() {
    try {
        if (!fs.existsSync(CONFIG_PATH)) {
            console.error('[Agent] Brak pliku konfiguracji:', CONFIG_PATH);
            return false;
        }
        config = JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf8'));
        if (!config.clientId || !config.storeId || !config.terminalId) {
            console.error('[Agent] Brak pełnej konfiguracji (clientId/storeId/terminalId)');
            return false;
        }
        lastConfigHash = getConfigHash();
        console.log('[Agent] ✅ Konfiguracja załadowana');
        return true;
    } catch (error) {
        console.error('[Agent] ❌ Błąd konfiguracji:', error);
        return false;
    }
}

// === AUTOMATYCZNE WYKRYWANIE ZMIAN KONFIGURACJI ===
function startConfigWatcher() {
    if (configWatcher) {
        configWatcher.close();
    }

    console.log('[Agent] 👁️ Uruchamiam nasłuchiwanie zmian konfiguracji:', CONFIG_PATH);

    // Sprawdzaj plik co 5 sekund (bardziej niezawodne niż fs.watch na Windows)
    configWatcher = setInterval(() => {
        try {
            const newHash = getConfigHash();
            if (newHash && lastConfigHash && newHash !== lastConfigHash) {
                console.log('[Agent] 🔄 Wykryto zmianę konfiguracji! Przeładowuję...');
                logToFile('[ConfigWatcher] Wykryto zmianę konfiguracji, przeładowuję listenery...');
                
                const oldConfig = { ...config };
                
                if (loadConfig()) {
                    // Sprawdź czy zmieniły się kluczowe dane
                    if (oldConfig.clientId !== config.clientId || 
                        oldConfig.storeId !== config.storeId || 
                        oldConfig.terminalId !== config.terminalId) {
                        
                        console.log('[Agent] 📝 Zmieniono dane terminala:');
                        console.log(`   clientId: ${oldConfig.clientId} → ${config.clientId}`);
                        console.log(`   storeId: ${oldConfig.storeId} → ${config.storeId}`);
                        console.log(`   terminalId: ${oldConfig.terminalId} → ${config.terminalId}`);
                        
                        // Zatrzymaj stare nasłuchiwanie
                        if (unsubscribe) {
                            console.log('[Agent] ⏹️ Zatrzymuję stare nasłuchiwanie...');
                            unsubscribe();
                            unsubscribe = null;
                        }
                        
                        // Uruchom nowe nasłuchiwanie
                        console.log('[Agent] ▶️ Uruchamiam nowe nasłuchiwanie na nowych danych...');
                        startCommandListener();
                        
                        logToFile(`[ConfigWatcher] Przeładowano listenery dla: ${config.clientId}/${config.storeId}/${config.terminalId}`);
                    }
                }
            }
        } catch (e) {
            // Ignoruj błędy sprawdzania
        }
    }, 5000);

    console.log('[Agent] ✅ Nasłuchiwanie zmian konfiguracji aktywne');
}

// === SPRAWDZANIE CZY NEXUS DZIAŁA ===
function checkNexusRunning() {
    return new Promise((resolve) => {
        const cmd = process.platform === 'win32'
            ? 'tasklist /FI "IMAGENAME eq NEXUS POS.exe" /NH'
            : 'pgrep -f "Nexus POS"';

        exec(cmd, (error, stdout) => {
            if (error && process.platform !== 'win32') {
                logToFile(`[checkNexusRunning] Błąd sprawdzania (non-Windows): ${error.message}`);
                resolve(false);
                return;
            }
            const output = stdout.toLowerCase();
            let isRunning = false;
            if (process.platform === 'win32') {
                isRunning = output.includes('nexus pos.exe') || output.includes('electron.exe');
                // Sprawdź też czy electron.exe działa (dla trybu DEV)
                if (!isRunning) {
                    // Sprawdź electron.exe osobno
                    exec('tasklist /FI "IMAGENAME eq electron.exe" /NH', (e2, stdout2) => {
                        if (!e2 && stdout2.toLowerCase().includes('electron.exe')) {
                            isRunning = true;
                        }
                        logToFile(`[checkNexusRunning] Nexus działa: ${isRunning}`);
                        resolve(isRunning);
                    });
                    return;
                }
            } else {
                isRunning = output.trim().length > 0;
            }
            logToFile(`[checkNexusRunning] Nexus działa: ${isRunning}`);
            resolve(isRunning);
        });
    });
}

// === URUCHAMIANIE NEXUS POS ===
async function startNexusPOS() {
    console.log('[Agent] 🔵 Próba uruchomienia Nexus POS...');
    logToFile('[startNexusPOS] Rozpoczynam uruchamianie Nexus POS');

    // Sprawdź czy Nexus już działa
    const isRunning = await checkNexusRunning();
    logToFile(`[startNexusPOS] Sprawdzanie czy Nexus działa: ${isRunning}`);
    
    if (isRunning) {
        console.log('[Agent] ℹ️ Nexus POS jest już uruchomiony.');
        logToFile('[startNexusPOS] Nexus POS już działa, pomijam uruchomienie');
        return { success: true, message: 'Already running' };
    }

    try {
        let exePath, args, cwd;

        // Sprawdź czy jesteśmy w trybie DEV (package.json istnieje)
        const packageJsonPath = path.join(__dirname, 'package.json');
        const isDev = fs.existsSync(packageJsonPath);
        logToFile(`[startNexusPOS] Tryb DEV: ${isDev}, package.json: ${packageJsonPath}, exists: ${fs.existsSync(packageJsonPath)}`);

        if (isDev) {
            // Tryb DEV: Użyj electron.exe bezpośrednio (NIE start-full.js, bo to uruchamia agenta!)
            logToFile('[startNexusPOS] Tryb DEV - uruchamianie electron.exe bezpośrednio');
            
            try {
                // Użyj electron.exe bezpośrednio - nie start-full.js, bo to uruchamia agenta
                const electronPath = require('electron');
                exePath = electronPath;
                args = ['.']; // Uruchom główną aplikację
                cwd = __dirname;
                logToFile(`[startNexusPOS] Uruchamianie electron.exe: ${exePath}, args: ${args.join(' ')}, cwd: ${cwd}`);
                
                if (!fs.existsSync(exePath)) {
                    const errorMsg = `Electron.exe nie istnieje: ${exePath}`;
                    console.error(`[Agent] ❌ ${errorMsg}`);
                    logToFile(`[startNexusPOS] BŁĄD: ${errorMsg}`);
                    return { success: false, error: errorMsg };
                }
            } catch (e) {
                const errorMsg = `Błąd znajdowania electron: ${e.message}`;
                console.error('[Agent] ❌ ' + errorMsg);
                console.error('[Agent] Stack:', e.stack);
                logToFile(`[startNexusPOS] BŁĄD: ${errorMsg}, Stack: ${e.stack}`);
                return { success: false, error: 'Nie znaleziono electron.exe: ' + e.message };
            }
        } else {
            // Tryb PROD: Użyj NEXUS POS.exe - szukaj w wielu lokalizacjach
            logToFile(`[startNexusPOS] Tryb PROD - szukanie NEXUS POS.exe...`);
            
            // Dynamicznie szukaj exe (może się zmienić między restartami agenta)
            const foundExePath = findNexusExePath();
            
            if (!foundExePath) {
                const errorMsg = `Nie znaleziono NEXUS POS.exe w żadnej z lokalizacji! Sprawdzone: ${NEXUS_EXE_PATHS.join(', ')}`;
                console.error(`[Agent] ❌ ${errorMsg}`);
                logToFile(`[startNexusPOS] BŁĄD: ${errorMsg}`);
                return { success: false, error: errorMsg };
            }
            
            exePath = foundExePath;
            args = [];
            cwd = path.dirname(exePath);
            
            logToFile(`[startNexusPOS] Znaleziono exe: ${exePath}, cwd: ${cwd}`);
            console.log(`[Agent] Uruchamianie Nexus POS (PROD): ${exePath}, cwd: ${cwd}`);
        }

        logToFile(`[startNexusPOS] Uruchamianie procesu: ${exePath} ${args.join(' ')}, cwd: ${cwd}`);
        
        const child = spawn(exePath, args, {
            cwd: cwd,
            detached: true,
            stdio: ['ignore', 'ignore', 'ignore'],
            windowsHide: true,
            shell: false, // Nie używaj shell - bezpośrednie uruchomienie
            windowsVerbatimArguments: false
        });

        if (!child.pid) {
            const errorMsg = 'Nie udało się uruchomić procesu (brak PID)';
            console.error('[Agent] ❌ ' + errorMsg);
            logToFile(`[startNexusPOS] BŁĄD: ${errorMsg}`);
            return { success: false, error: 'Failed to spawn process - no PID' };
        }

        logToFile(`[startNexusPOS] Proces uruchomiony z PID: ${child.pid}`);
        child.unref();
        console.log(`[Agent] ✅ Nexus POS uruchomiony (PID: ${child.pid})`);
        
        // W trybie DEV poczekaj dłużej (start-full.js uruchamia electron, co może zająć więcej czasu)
        const waitTime = isDev ? 5000 : 3000;
        logToFile(`[startNexusPOS] Oczekiwanie ${waitTime/1000} sekund przed sprawdzeniem statusu (tryb DEV: ${isDev})...`);
        await new Promise(resolve => setTimeout(resolve, waitTime));
        
        const isRunningAfter = await checkNexusRunning();
        logToFile(`[startNexusPOS] Status po ${waitTime/1000} sekundach: ${isRunningAfter}`);
        
        if (isRunningAfter) {
            console.log('[Agent] ✅ Nexus POS został pomyślnie uruchomiony');
            logToFile(`[startNexusPOS] SUKCES: Nexus POS uruchomiony (PID: ${child.pid})`);
            return { success: true, message: 'Started', pid: child.pid };
        } else {
            // Sprawdź czy proces child nadal istnieje
            try {
                process.kill(child.pid, 0); // Sprawdź czy proces istnieje (nie zabija)
                logToFile(`[startNexusPOS] Proces child istnieje (PID: ${child.pid}), ale Nexus nie został wykryty`);
                return { success: true, message: 'Process started but not detected yet', pid: child.pid };
            } catch (e) {
                const errorMsg = 'Process started but exited immediately';
                logToFile(`[startNexusPOS] BŁĄD: ${errorMsg}, PID: ${child.pid}`);
                return { success: false, error: errorMsg };
            }
        }
    } catch (error) {
        const errorMsg = `Błąd uruchamiania Nexus POS: ${error.message}`;
        console.error('[Agent] ❌ ' + errorMsg);
        logToFile(`[startNexusPOS] BŁĄD: ${errorMsg}, Stack: ${error.stack}`);
        return { success: false, error: error.message };
    }
}

// === ZATRZYMYWANIE NEXUS POS ===
async function stopNexusPOS() {
    console.log('[Agent] 🔴 Zatrzymywanie Nexus POS...');
    logToFile('[stopNexusPOS] Rozpoczynam zatrzymywanie Nexus POS');

    const targetImages = ['Nexus POS.exe', 'NEXUS POS.exe', 'electron.exe'];
    const myPid = process.pid;
    let killedCount = 0;

    logToFile(`[stopNexusPOS] Szukam procesów: ${targetImages.join(', ')}, mój PID: ${myPid}`);

    for (const imageName of targetImages) {
        try {
            logToFile(`[stopNexusPOS] Sprawdzam procesy: ${imageName}`);
            await new Promise(resolve => {
                exec(`tasklist /FI "IMAGENAME eq ${imageName}" /FO CSV /NH`, (err, stdout) => {
                    if (err || !stdout) { 
                        logToFile(`[stopNexusPOS] Brak procesów ${imageName} lub błąd: ${err ? err.message : 'brak stdout'}`);
                        resolve(); 
                        return; 
                    }

                    const lines = stdout.trim().split('\r\n');
                    logToFile(`[stopNexusPOS] Znaleziono ${lines.length} linii dla ${imageName}`);
                    lines.forEach(line => {
                        const parts = line.split(',');
                        if (parts.length >= 2) {
                            const pidStr = parts[1].replace(/"/g, '');
                            const pid = parseInt(pidStr, 10);

                            if (!isNaN(pid) && pid !== myPid) {
                                console.log(`[Agent] Zabijanie procesu ${imageName} (PID: ${pid})...`);
                                logToFile(`[stopNexusPOS] Zabijanie procesu ${imageName} (PID: ${pid})`);
                                try {
                                    process.kill(pid, 'SIGKILL');
                                    killedCount++;
                                    logToFile(`[stopNexusPOS] ✅ Proces ${pid} zabity przez SIGKILL`);
                                } catch (e) {
                                    logToFile(`[stopNexusPOS] Próba zabicia przez taskkill: ${pid}`);
                                    exec(`taskkill /PID ${pid} /F`, (err2) => {
                                        if (!err2) {
                                            killedCount++;
                                            logToFile(`[stopNexusPOS] ✅ Proces ${pid} zabity przez taskkill`);
                                        } else {
                                            logToFile(`[stopNexusPOS] ❌ Błąd taskkill dla ${pid}: ${err2.message}`);
                                        }
                                    });
                                }
                            } else {
                                logToFile(`[stopNexusPOS] Pomijam proces ${pid} (to mój PID lub nieprawidłowy)`);
                            }
                        }
                    });
                    resolve();
                });
            });
        } catch (e) {
            const errorMsg = `Błąd podczas skanowania procesów ${imageName}: ${e.message}`;
            console.warn('[Agent] ' + errorMsg);
            logToFile(`[stopNexusPOS] ⚠️ ${errorMsg}`);
        }
    }

    logToFile(`[stopNexusPOS] Oczekiwanie 1 sekundy po zabiciu procesów...`);
    await new Promise(r => setTimeout(r, 1000));

    if (killedCount > 0) {
        console.log(`[Agent] Zatrzymano ${killedCount} procesów.`);
        logToFile(`[stopNexusPOS] ✅ Zatrzymano ${killedCount} procesów`);
        return { success: true, message: `Stopped ${killedCount}` };
    } else {
        console.log('[Agent] Nie znaleziono innych procesów do zatrzymania.');
        logToFile(`[stopNexusPOS] ℹ️ Nie znaleziono procesów do zatrzymania`);
        return { success: true, message: 'No processes found' };
    }
}

// === RESTART NEXUS POS ===
async function restartNexusPOS() {
    console.log('[Agent] 🔄 Restartowanie Nexus POS...');
    logToFile('[restartNexusPOS] Rozpoczynam restart Nexus POS');
    await stopNexusPOS();
    logToFile('[restartNexusPOS] Nexus zatrzymany, oczekiwanie 2 sekundy...');
    await new Promise(resolve => setTimeout(resolve, 2000));
    logToFile('[restartNexusPOS] Uruchamianie Nexus POS...');
    return await startNexusPOS();
}

// === RESTART SYSTEMU ===
function restartComputer() {
    console.log('[Agent] Restartowanie komputera...');
    exec('shutdown /r /t 10 /c "Nexus Agent: Zdalny restart systemu za 10 sekund"');
}

// === RUSTDESK FALLBACK ===
async function startRustDesk(enableUnattended = true) {
    console.log('[Agent] Startowanie RustDesk (awaryjny dostęp)...');
    try {
        if (!rustDeskManager) {
            const RustDeskManager = require('./rustdesk-manager.js');
            rustDeskManager = new RustDeskManager();
        }
        
        // Konfiguruj auto-akceptację połączeń (tylko z hasłem, bez klikania)
        if (enableUnattended && rustDeskManager.configureUnattendedAccess) {
            console.log('[Agent] Konfiguruję dostęp bez nadzoru (auto-akceptacja z hasłem)...');
            await rustDeskManager.configureUnattendedAccess(true);
        }
        
        const result = await rustDeskManager.startServer(null, false);
        
        // Wyświetl okno z ID i hasłem (jak obecnie)
        if (result.success && rustDeskManager.getConnectionInfo) {
            const connInfo = rustDeskManager.getConnectionInfo();
            const unattendedEnabled = rustDeskManager.isUnattendedEnabled ? rustDeskManager.isUnattendedEnabled() : enableUnattended;
            
            // NATYCHMIAST wyślij dane RustDesk do Firestore
            if (firestoreDb && config) {
                try {
                    const infoPath = `clients/${config.clientId}/stores/${config.storeId}/terminals/${config.terminalId}/info/data`;
                    const status = await rustDeskManager.getStatus();
                    
                    const rustDeskInfo = {
                        installed: status.serviceInstalled || status.serverInstalled,
                        running: status.isRunning,
                        id: connInfo ? connInfo.id : null,
                        password: connInfo ? connInfo.password : null,
                        unattendedEnabled: unattendedEnabled,
                        autoAccept: unattendedEnabled,
                        lastCheck: new Date().toISOString()
                    };
                    
                    await firestoreDb.doc(infoPath).set({ rustdesk: rustDeskInfo }, { merge: true });
                    console.log('[Agent] ✅ Dane RustDesk zsynchronizowane z portalem:', rustDeskInfo.id, unattendedEnabled ? '(auto-akceptacja)' : '');
                } catch (syncError) {
                    console.warn('[Agent] ⚠️ Błąd synchronizacji RustDesk z portalem:', syncError.message);
                }
            }
            
            if (connInfo && connInfo.id && connInfo.password) {
                // Użyj PowerShell do wyświetlenia okna
                const psScript = `
                    Add-Type -AssemblyName System.Windows.Forms
                    $form = New-Object System.Windows.Forms.Form
                    $form.Text = "RustDesk - Zdalny dostęp"
                    $form.Size = New-Object System.Drawing.Size(400, 200)
                    $form.StartPosition = "CenterScreen"
                    $form.TopMost = $true
                    
                    $label1 = New-Object System.Windows.Forms.Label
                    $label1.Text = "ID: ${connInfo.id}"
                    $label1.Location = New-Object System.Drawing.Point(20, 30)
                    $label1.Size = New-Object System.Drawing.Size(360, 30)
                    $form.Controls.Add($label1)
                    
                    $label2 = New-Object System.Windows.Forms.Label
                    $label2.Text = "Hasło: ${connInfo.password}"
                    $label2.Location = New-Object System.Drawing.Point(20, 70)
                    $label2.Size = New-Object System.Drawing.Size(360, 30)
                    $form.Controls.Add($label2)
                    
                    $button = New-Object System.Windows.Forms.Button
                    $button.Text = "Zamknij"
                    $button.Location = New-Object System.Drawing.Point(150, 120)
                    $button.Size = New-Object System.Drawing.Size(100, 30)
                    $button.Add_Click({$form.Close()})
                    $form.Controls.Add($button)
                    
                    $form.ShowDialog() | Out-Null
                `;
                exec(`powershell -WindowStyle Hidden -Command "${psScript.replace(/"/g, '\\"')}"`, () => {});
            }
        }
        
        return result;
    } catch (error) {
        console.error('[Agent] ❌ Błąd uruchamiania RustDesk:', error);
        return { success: false, error: error.message };
    }
}

// === NASŁUCHIWANIE KOMEND ===
function startCommandListener() {
    if (!firestoreDb || !config) {
        console.warn('[Agent] ⚠️ Nie można uruchomić nasłuchiwania komend - brak Firestore lub konfiguracji');
        return;
    }

    const commandsPath = `clients/${config.clientId}/stores/${config.storeId}/terminals/${config.terminalId}/remote_commands`;
    console.log(`[Agent] ✅ Uruchamiam nasłuchiwanie na komendy: ${commandsPath}`);

    // Set do śledzenia przetworzonych komend (aby uniknąć duplikatów)
    const processedCommands = new Set();

    // Dodatkowe logowanie - sprawdź wszystkie komendy (nie tylko pending) dla debugowania
    console.log(`[CommandListener] 🔍 Sprawdzam wszystkie komendy w kolekcji dla debugowania...`);
    firestoreDb.collection(commandsPath).orderBy('timestamp', 'desc').limit(10).get().then((allDocs) => {
        console.log(`[CommandListener] 📋 Znaleziono ${allDocs.size} dokumentów w kolekcji (wszystkie statusy, ostatnie 10)`);
        allDocs.forEach(doc => {
            const data = doc.data();
            const timestamp = data.timestamp || data.createdAt || data.issuedAt || 'brak';
            const age = timestamp !== 'brak' ? Math.round((Date.now() - new Date(timestamp).getTime()) / 1000) : '?';
            console.log(`[CommandListener]   - ${doc.id}: status=${data.status}, type=${data.type}, timestamp=${timestamp}, wiek=${age}s`);
        });
    }).catch(err => {
        console.error(`[CommandListener] Błąd sprawdzania komend: ${err.message}`);
    });
    
    unsubscribe = firestoreDb.collection(commandsPath)
        .where('status', '==', 'pending')
        .onSnapshot(async (snapshot) => {
            console.log(`📡 Otrzymano snapshot z ${snapshot.size} dokumentami (pending)`);
            logToFile(`[CommandListener] Otrzymano snapshot z ${snapshot.size} dokumentami (pending)`);
            
            // Loguj wszystkie zmiany dla debugowania
            if (snapshot.docChanges().length > 0) {
                console.log(`[CommandListener] 🔄 Zmiany w snapshot: ${snapshot.docChanges().map(c => `${c.type}:${c.doc.id}`).join(', ')}`);
                snapshot.docChanges().forEach(change => {
                    const data = change.doc.data();
                    console.log(`[CommandListener]   Zmiana: ${change.type}, ID: ${change.doc.id}, Type: ${data.type}, Status: ${data.status}`);
                    logToFile(`[CommandListener] Zmiana: ${change.type}, ID: ${change.doc.id}, Data: ${JSON.stringify(data)}`);
                });
            }
            
            if (snapshot.size === 0) {
                console.log(`[Agent] ℹ️ Brak komend do przetworzenia`);
                logToFile(`[CommandListener] Brak komend do przetworzenia`);
                return;
            }
            
            // Przetwarzaj komendy sekwencyjnie, aby uniknąć race conditions
            for (const change of snapshot.docChanges()) {
                if (change.type !== 'added') {
                    console.log(`[Agent] ⏭️ Pomijam zmianę typu: ${change.type}`);
                    logToFile(`[CommandListener] Pomijam zmianę typu: ${change.type}`);
                    continue;
                }

                const cmdId = change.doc.id;
                
                // Sprawdź czy komenda nie została już przetworzona
                if (processedCommands.has(cmdId)) {
                    console.log(`[Agent] ⏭️ Komenda ${cmdId} już przetworzona, pomijam.`);
                    logToFile(`[CommandListener] Komenda ${cmdId} już przetworzona, pomijam`);
                    continue;
                }

                const cmd = change.doc.data();
                const ref = change.doc.ref;
                const now = Date.now();
                
                console.log(`\n📨 NOWA KOMENDA Z PORTALU: ${cmd.type.toUpperCase()} (ID: ${cmdId})`);
                console.log(`   Dane: ${JSON.stringify(cmd, null, 2)}`);
                
                // SYGNAŁ DŹWIĘKOWY dla nowej komendy - WYŁĄCZONY
                // if (process.platform === 'win32') {
                //     try {
                //         exec('powershell -Command "[console]::beep(600,200)"', () => {});
                //     } catch (e) {}
                // }
                
                logToFile(`[CommandListener] 📨 Nowa komenda otrzymana: ${cmd.type} (ID: ${cmdId}), dane: ${JSON.stringify(cmd)}`);

                // TTL check - 5 sekund - tylko bardzo świeże komendy będą przetwarzane
                // Zapobiega wielokrotnemu uruchamianiu Nexusa przez stare komendy które "siedziały" w Firestore
                let cmdTime = 0;
                if (cmd.timestamp) cmdTime = new Date(cmd.timestamp).getTime();
                else if (cmd.createdAt) cmdTime = new Date(cmd.createdAt).getTime();
                else if (cmd.issuedAt) cmdTime = new Date(cmd.issuedAt).getTime();
                else if (change.doc.createTime) cmdTime = change.doc.createTime.toDate().getTime();

                // TTL: 5 sekund (5000ms) - tylko bardzo świeże komendy będą przetwarzane
                // Zapobiega wielokrotnemu uruchamianiu Nexusa przez stare komendy które "siedziały" w Firestore
                const TTL_MS = 5000; // 5 sekund
                if (cmdTime > 0) {
                    const age = Math.round((now - cmdTime) / 1000);
                    if (age > TTL_MS / 1000) {
                        console.log(`[Agent] ⚠️ Komenda przeterminowana (${cmd.type}, wiek: ${age}s, TTL: ${TTL_MS/1000}s). Odrzucam.`);
                        logToFile(`[CommandListener] ⚠️ Komenda ${cmdId} przeterminowana (${cmd.type}, wiek: ${age}s, TTL: ${TTL_MS/1000}s)`);
                        processedCommands.add(cmdId); // Oznacz jako przetworzoną, aby nie próbować ponownie
                        await ref.update({ status: 'expired', error: 'TTL expired', processedAt: new Date().toISOString() });
                        continue;
                    } else {
                        console.log(`[Agent] ✅ Komenda ${cmd.type} jest aktualna (wiek: ${age}s, TTL: ${TTL_MS/1000}s)`);
                        logToFile(`[CommandListener] ✅ Komenda ${cmdId} jest aktualna (wiek: ${age}s, TTL: ${TTL_MS/1000}s)`);
                    }
                } else {
                    // Brak timestampu - przyjmij że komenda jest aktualna (może być stara, ale spróbuj wykonać)
                    console.log(`[Agent] ⚠️ Komenda ${cmd.type} nie ma timestampu - przyjmuję jako aktualną`);
                    logToFile(`[CommandListener] ⚠️ Komenda ${cmdId} nie ma timestampu - przyjmuję jako aktualną`);
                }

                // Oznacz jako przetwarzaną PRZED rozpoczęciem przetwarzania
                processedCommands.add(cmdId);
                logToFile(`[CommandListener] Oznaczam komendę ${cmdId} jako processing`);
                
                await ref.update({ status: 'processing', processedAt: new Date().toISOString() });

                try {
                    let result = { success: true };
                    let handled = true;

                    switch (cmd.type) {
                        case 'start_nexus': 
                            console.log('🔵 WYKONYWANIE KOMENDY: start_nexus');
                            logToFile(`[CommandListener] 🔵 Wykonywanie komendy: start_nexus (ID: ${cmdId})`);
                            result = await startNexusPOS();
                            console.log(`   Wynik: ${JSON.stringify(result, null, 2)}`);
                            logToFile(`[CommandListener] Wynik start_nexus: ${JSON.stringify(result)}`);
                            break;
                        case 'stop_nexus': 
                            console.log('🔴 WYKONYWANIE KOMENDY: stop_nexus');
                            logToFile(`[CommandListener] 🔴 Wykonywanie komendy: stop_nexus (ID: ${cmdId})`);
                            result = await stopNexusPOS();
                            console.log(`   Wynik: ${JSON.stringify(result, null, 2)}`);
                            logToFile(`[CommandListener] Wynik stop_nexus: ${JSON.stringify(result)}`);
                            break;
                        case 'restart_nexus': 
                            console.log('🔄 WYKONYWANIE KOMENDY: restart_nexus');
                            logToFile(`[CommandListener] 🔄 Wykonywanie komendy: restart_nexus (ID: ${cmdId})`);
                            result = await restartNexusPOS();
                            console.log(`   Wynik: ${JSON.stringify(result, null, 2)}`);
                            logToFile(`[CommandListener] Wynik restart_nexus: ${JSON.stringify(result)}`);
                            break;
                        case 'restart_agent':
                            console.log('[Agent] 🔄 Restartowanie agenta...');
                            result = { success: true, message: 'Agent zostanie zrestartowany' };
                            // Restart przez ponowne uruchomienie skryptu
                            const nodePath = process.execPath;
                            const scriptPath = __filename;
                            console.log(`[Agent] Uruchamianie nowej instancji: ${nodePath} ${scriptPath}`);
                            spawn(nodePath, [scriptPath], {
                                detached: true,
                                stdio: 'ignore',
                                windowsHide: true,
                                cwd: __dirname
                            }).unref();
                            // Poczekaj chwilę i zakończ obecną instancję
                            setTimeout(() => {
                                console.log('[Agent] Zamykanie obecnej instancji...');
                                releaseLock();
                                process.exit(0);
                            }, 2000);
                            break;
                        case 'restart_pc':
                        case 'restart_system': 
                            restartComputer(); 
                            break;
                        case 'start_rustdesk':
                            result = await startRustDesk();
                            break;
                        case 'remote_access':
                            result = await startRustDesk();
                            break;
                        case 'ping': 
                            result = { message: 'Pong' }; 
                            break;
                        default:
                            handled = false;
                            console.log(`[Agent] Komenda nieobsługiwana: ${cmd.type}`);
                    }

                    if (handled) {
                        console.log(`✅ KOMENDA ${cmd.type.toUpperCase()} ZAKOŃCZONA POMYŚLNIE`);
                        console.log(`   Wynik: ${JSON.stringify(result, null, 2)}\n`);
                        logToFile(`[CommandListener] ✅ Komenda ${cmdId} (${cmd.type}) zakończona: ${JSON.stringify(result)}`);
                        await ref.update({
                            status: 'completed',
                            completedAt: new Date().toISOString(),
                            result: result
                        });
                        logToFile(`[CommandListener] Zaktualizowano status komendy ${cmdId} na 'completed'`);
                    }
                } catch (err) {
                    const errorMsg = `Błąd podczas przetwarzania komendy ${cmd.type}: ${err.message}`;
                    console.error(`[Agent] ❌ ${errorMsg}`);
                    logToFile(`[CommandListener] ❌ ${errorMsg}, Stack: ${err.stack}`);
                    await ref.update({ 
                        status: 'error', 
                        error: err.message, 
                        completedAt: new Date().toISOString() 
                    });
                    logToFile(`[CommandListener] Zaktualizowano status komendy ${cmdId} na 'error'`);
                }
            }
        }, (error) => {
            const errorMsg = `Błąd nasłuchiwania na komendy: ${error.message}`;
            console.error('❌ ' + errorMsg);
            console.error('Stack:', error.stack);
            logToFile(`[CommandListener] ❌ ${errorMsg}, Stack: ${error.stack}`);
        });
    
    console.log(`✅ Nasłuchiwanie na komendy jest AKTYWNE`);
    console.log(`📡 Ścieżka Firestore: ${commandsPath}\n`);
    logToFile(`[CommandListener] ✅ Nasłuchiwanie na komendy jest aktywne (ścieżka: ${commandsPath})`);
}

// === MONITOROWANIE STATUSU ===
async function monitorNexusStatus() {
    let lastStatus = null;
    let lastHeartbeat = 0;
    let lastRustDeskCheck = 0;

    console.log('[Watchdog] Uruchamianie pętli monitorującej...');

    while (true) {
        try {
            if (!firestoreDb || !config) {
                await new Promise(r => setTimeout(r, 5000));
                continue;
            }

            const now = Date.now();
            const isRun = await checkNexusRunning();
            const timeSinceLastHeartbeat = now - lastHeartbeat;

            // Sprawdź RustDesk (co 30 sekund)
            let rustDeskInfo = null;
            if (now - lastRustDeskCheck > 30000 && rustDeskManager) {
                try {
                    const status = await rustDeskManager.getStatus();
                    const connInfo = rustDeskManager.getConnectionInfo();
                    rustDeskInfo = {
                        installed: status.serviceInstalled || status.serverInstalled,
                        running: status.isRunning,
                        id: connInfo ? connInfo.id : null,
                        password: connInfo ? connInfo.password : null,
                        lastCheck: new Date().toISOString()
                    };
                    lastRustDeskCheck = now;
                } catch (e) { 
                    console.warn('[Watchdog] Błąd sprawdzania RustDesk:', e); 
                }
            }

            if (lastStatus !== isRun || timeSinceLastHeartbeat > 60000 || lastStatus === null || rustDeskInfo) {
                console.log(`[Watchdog] Update: Nexus=${isRun}, LastState=${lastStatus}`);

                const infoPath = `clients/${config.clientId}/stores/${config.storeId}/terminals/${config.terminalId}/info/data`;

                const updateData = {
                    agent: {
                        active: true,
                        lastHeartbeat: new Date().toISOString(),
                        version: '2.0.0',
                        nexusRunning: isRun
                    }
                };

                if (rustDeskInfo) {
                    updateData.rustdesk = rustDeskInfo;
                }

                await firestoreDb.doc(infoPath).set(updateData, { merge: true });
                lastStatus = isRun;
                lastHeartbeat = now;
            }
        } catch (e) {
            console.error('[Watchdog] Błąd pętli:', e);
        }
        await new Promise(r => setTimeout(r, 3000));
    }
}

// === GŁÓWNA FUNKCJA ===
async function main() {
    // WYRAŹNY SYGNAŁ STARTU AGENTA
    console.log('\n');
    console.log('═══════════════════════════════════════════════════════════════');
    console.log('🚀 NEXUS AGENT - URUCHOMIONY I GOTOWY');
    console.log('═══════════════════════════════════════════════════════════════');
    console.log(`📋 PID: ${process.pid}`);
    console.log(`💻 Platform: ${process.platform} ${process.arch}`);
    console.log(`📁 Katalog: ${__dirname}`);
    console.log(`📝 Logi: ${LOG_FILE}`);
    console.log('═══════════════════════════════════════════════════════════════');
    console.log('✅ Agent działa niezależnie od Nexusa');
    console.log('👂 Nasłuchuje komend z portalu...');
    console.log('═══════════════════════════════════════════════════════════════\n');
    
    logToFile(`[main] 🚀 Inicjalizacja Nexus Agent (Node.js), PID: ${process.pid}, Platform: ${process.platform} ${process.arch}`);

    // Acquire lock
    logToFile('[main] Próba uzyskania lock...');
    if (!acquireLock()) {
        const errorMsg = 'Nie udało się uzyskać lock - inna instancja działa?';
        console.error('[Agent] ❌ ' + errorMsg);
        logToFile(`[main] ❌ ${errorMsg}`);
        process.exit(1);
    }
    logToFile('[main] ✅ Lock uzyskany');

    // Inicjalizuj RustDesk Manager
    try {
        const RustDeskManager = require('./rustdesk-manager.js');
        rustDeskManager = new RustDeskManager();
        console.log('[Agent] ✅ RustDesk Manager zainicjalizowany');
    } catch (e) { 
        console.warn('[Agent] ⚠️ Failed to init RustDeskManager:', e.message); 
    }

    // Inicjalizuj Firebase
    logToFile('[main] Inicjalizacja Firebase...');
    if (!initFirebase()) {
        const errorMsg = 'Nie udało się połączyć z Firebase - Agent nie będzie działać';
        console.error('[Agent] ❌ ' + errorMsg);
        logToFile(`[main] ❌ ${errorMsg}`);
        process.exit(1);
    }
    logToFile('[main] ✅ Firebase zainicjalizowany');

    // Załaduj konfigurację
    logToFile(`[main] Ładowanie konfiguracji z: ${CONFIG_PATH}`);
    if (!loadConfig()) {
        const errorMsg = `Brak konfiguracji - Agent nie będzie nasłuchiwać komend. Sprawdź plik: ${CONFIG_PATH}`;
        console.error('[Agent] ❌ ' + errorMsg);
        logToFile(`[main] ❌ ${errorMsg}`);
        process.exit(1);
    }

    console.log('[Agent] Konfiguracja załadowana:');
    console.log('[Agent]   clientId:', config.clientId);
    console.log('[Agent]   storeId:', config.storeId);
    console.log('[Agent]   terminalId:', config.terminalId);
    logToFile(`[main] ✅ Konfiguracja załadowana: clientId=${config.clientId}, storeId=${config.storeId}, terminalId=${config.terminalId}`);

    // Uruchom nasłuchiwanie komend
    logToFile('[main] Uruchamianie nasłuchiwania komend...');
    startCommandListener();
    
    // Uruchom nasłuchiwanie zmian konfiguracji
    startConfigWatcher();
    
    // WYRAŹNY SYGNAŁ ŻE NASŁUCHUJE
    console.log('👂 NASŁUCHIWANIE KOMEND Z PORTALU - AKTYWNE');
    console.log(`📡 Ścieżka: clients/${config.clientId}/stores/${config.storeId}/terminals/${config.terminalId}/remote_commands`);

    // Uruchom remote desktop (WebRTC) - WŁĄCZONY Z SZCZEGÓŁOWYM LOGOWANIEM
    logToFile('[main] Uruchamianie Remote Desktop (WebRTC) z szczegółowym logowaniem...');
    console.log('🚀 Uruchamianie Remote Desktop (WebRTC) z szczegółowym logowaniem...');
    try {
        const RemoteDesktopModule = require('./agent-remote-desktop-webrtc.js');
        console.log('[main] ✅ Moduł RemoteDesktop załadowany');
        logToFile('[main] ✅ Moduł RemoteDesktop załadowany');
        
        remoteDesktopModule = new RemoteDesktopModule(firestoreDb, config);
        console.log('[main] ✅ Instancja RemoteDesktop utworzona');
        logToFile('[main] ✅ Instancja RemoteDesktop utworzona');
        
        await remoteDesktopModule.start();
        console.log('✅ Remote Desktop (WebRTC) uruchomiony');
        logToFile('[main] ✅ Remote Desktop (WebRTC) uruchomiony');
    } catch (e) {
        const errorMsg = `Błąd uruchamiania Remote Desktop: ${e.message}`;
        console.error('❌ ' + errorMsg);
        console.error('Stack:', e.stack);
        logToFile(`[main] ❌ ${errorMsg}, Stack: ${e.stack}`);
    }

    // Uruchom monitoring statusu
    logToFile('[main] Uruchamianie monitorowania statusu...');
    monitorNexusStatus();

    // FINALNY SYGNAŁ
    console.log('\n═══════════════════════════════════════════════════════════════');
    console.log('✅ AGENT GOTOWY - WSZYSTKIE MODUŁY ZAINICJALIZOWANE');
    console.log('═══════════════════════════════════════════════════════════════');
    console.log('💡 Agent będzie działał nawet gdy Nexus POS zostanie zamknięty');
    console.log('💡 Aby zatrzymać agenta, użyj: stop-agent.bat');
    console.log('═══════════════════════════════════════════════════════════════\n');
    
    // SYGNAŁ DŹWIĘKOWY (tylko Windows) - WYŁĄCZONY
    // if (process.platform === 'win32') {
    //     try {
    //         // Odtwórz dźwięk systemowy (beep)
    //         exec('powershell -Command "[console]::beep(800,300)"', () => {});
    //         // Poczekaj chwilę i jeszcze raz
    //         setTimeout(() => {
    //             exec('powershell -Command "[console]::beep(1000,300)"', () => {});
    //         }, 400);
    //     } catch (e) {
    //         // Ignoruj błędy dźwięku
    //     }
    // }
    
    logToFile('[main] ✅ Agent uruchomiony i gotowy do pracy');
}

// === START ===
if (require.main === module) {
    main().catch(error => {
        console.error('[Agent] ❌ KRYTYCZNY BŁĄD:', error);
        console.error('[Agent] Stack:', error.stack);
        process.exit(1);
    });
}

module.exports = { main };
