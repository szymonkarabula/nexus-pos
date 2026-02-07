// vnc-manager.js - Moduł zarządzania zdalnym dostępem VNC
// Przepisany wersja - bezpieczna, bez wyświetlania okna pomocy TightVNC
const { spawn, exec } = require('child_process');
const path = require('path');
const fs = require('fs');
const os = require('os');

class VNCManager {
    constructor() {
        this.vncProcess = null;
        this.vncPort = 5900;
        this.vncPassword = null;
        this._vncRunning = false; // Właściwość do śledzenia statusu (nie mylić z metodą isRunning())
        this.vncServerPath = null;
        this.findVNCServer();
    }

    /**
     * Znajduje plik tvnserver.exe w różnych lokalizacjach
     */
    findVNCServer() {
        const possiblePaths = [
            // W trybie packaged - pliki rozpakowane z ASAR
            process.resourcesPath ? path.join(process.resourcesPath, 'vnc', 'tvnserver.exe') : null,
            // W trybie deweloperskim
            path.join(__dirname, 'vnc', 'tvnserver.exe'),
            // Zainstalowane w systemie
            'C:\\Program Files\\TightVNC\\tvnserver.exe',
            'C:\\Program Files (x86)\\TightVNC\\tvnserver.exe',
            process.env.PROGRAMFILES ? path.join(process.env.PROGRAMFILES, 'TightVNC', 'tvnserver.exe') : null,
            process.env['PROGRAMFILES(X86)'] ? path.join(process.env['PROGRAMFILES(X86)'], 'TightVNC', 'tvnserver.exe') : null
        ].filter(Boolean);

        console.log('[VNC] Sprawdzam dostępność TightVNC Server...');
        for (const vncPath of possiblePaths) {
            if (fs.existsSync(vncPath)) {
                this.vncServerPath = vncPath;
                console.log(`[VNC] ✅ Znaleziono TightVNC Server: ${vncPath}`);
                return true;
            }
        }

        console.warn('[VNC] ⚠️ Nie znaleziono TightVNC Server');
        this.vncServerPath = null;
        return false;
    }

    /**
     * Sprawdza czy usługa TightVNC jest zainstalowana
     * Używa tylko sc query - NIE wywołuje tvnserver.exe
     * Sprawdza również alternatywne nazwy usług
     */
    async isServiceInstalled() {
        const { exec } = require('child_process');
        // Rozszerzona lista możliwych nazw usług TightVNC
        const possibleServiceNames = [
            'TightVNC Server',
            'TightVNC',
            'tvnserver',
            'TightVNC Server (x64)',
            'TightVNC Server (x86)',
            'TightVNC Server Service'
        ];
            
        for (const serviceName of possibleServiceNames) {
            try {
                const exists = await new Promise((resolve) => {
                    exec(`sc query "${serviceName}"`, { windowsHide: true, timeout: 5000 }, (error, stdout, stderr) => {
                        if (error) {
                            // Kod 1060 = usługa nie istnieje
                            if (error.code === 1060 || error.message.includes('1060')) {
                                resolve(false);
                            } else {
                                // Inne błędy mogą oznaczać problemy z uprawnieniami, ale niekoniecznie że usługa nie istnieje
                                console.warn(`[VNC] Ostrzeżenie podczas sprawdzania "${serviceName}":`, error.message);
                                resolve(false);
                            }
                        } else {
                            const output = stdout.toString();
                            // Sprawdź czy output zawiera informacje o usłudze
                            // SERVICE_NAME jest najbardziej niezawodnym wskaźnikiem
                            const hasServiceName = output.includes(`SERVICE_NAME: ${serviceName}`) || 
                                                  output.includes(`SERVICE_NAME: ${serviceName.toUpperCase()}`);
                            
                            // Alternatywnie sprawdź czy output zawiera STATE (oznacza że usługa istnieje)
                            const hasState = output.includes('STATE') && output.length > 50;
                            
                            // Sprawdź czy output zawiera informacje o statusie (running/stopped)
                            const hasStatus = output.toLowerCase().includes('running') || 
                                            output.toLowerCase().includes('stopped');
                            
                            const hasService = hasServiceName || (hasState && hasStatus);
                            
                            if (hasService) {
                                console.log(`[VNC] ✅ Znaleziono usługę: "${serviceName}"`);
                            }
                            
                            resolve(hasService);
                        }
                    });
                });
                
                if (exists) {
                    console.log(`[VNC] ✅ Usługa VNC jest zainstalowana: "${serviceName}"`);
                    return { installed: true, serviceName };
                }
            } catch (checkError) {
                console.warn(`[VNC] Błąd podczas sprawdzania "${serviceName}":`, checkError.message);
                // Kontynuuj sprawdzanie innych nazw
            }
        }
        
        // Dodatkowe sprawdzenie: lista wszystkich usług zawierających "vnc" lub "tight"
        try {
            const allServices = await new Promise((resolve) => {
                exec('sc query type= service state= all', { windowsHide: true, timeout: 10000 }, (error, stdout) => {
                    if (!error && stdout) {
                        const output = stdout.toString().toLowerCase();
                        const vncServices = output.match(/service_name:\s*([^\r\n]+)/gi) || [];
                        const matchingServices = vncServices.filter(s => 
                            s.includes('vnc') || s.includes('tight')
                        );
                        resolve(matchingServices);
                    } else {
                        resolve([]);
                    }
                });
            });
            
            if (allServices.length > 0) {
                console.log(`[VNC] ⚠️ Znaleziono potencjalne usługi VNC: ${allServices.join(', ')}`);
                // Spróbuj użyć pierwszej znalezionej usługi
                const firstService = allServices[0].replace(/service_name:\s*/i, '').trim();
                if (firstService) {
                    console.log(`[VNC] ✅ Używam usługi: "${firstService}"`);
                    return { installed: true, serviceName: firstService };
                }
            }
        } catch (listError) {
            console.warn('[VNC] Nie można pobrać listy usług:', listError.message);
        }
        
        console.log('[VNC] Usługa VNC nie jest zainstalowana');
        return { installed: false, serviceName: null };
    }

    /**
     * Instalacja usługi TightVNC
     */
    async installService() {
        if (!this.vncServerPath || !fs.existsSync(this.vncServerPath)) {
            return { success: false, error: 'TightVNC Server nie został znaleziony' };
        }

        // Sprawdź czy usługa już istnieje
        const serviceCheck = await this.isServiceInstalled();
        if (serviceCheck.installed) {
            console.log(`[VNC] Usługa już jest zainstalowana: "${serviceCheck.serviceName}"`);
            return { success: true, serviceName: serviceCheck.serviceName };
        }

        console.log('[VNC] Instaluję usługę TightVNC...');
        const result = await this._executeCommand(['-install', '-silent'], 'installService');
        
        if (result.code === 0) {
            // Czekaj 5 sekund na rejestrację usługi
            await new Promise(resolve => setTimeout(resolve, 5000));
            
            // Weryfikuj instalację
            const verifyCheck = await this.isServiceInstalled();
            if (verifyCheck.installed) {
                console.log(`[VNC] ✅ Usługa została zainstalowana: "${verifyCheck.serviceName}"`);
                return { success: true, serviceName: verifyCheck.serviceName };
            } else {
                return { success: false, error: 'Instalacja zakończona, ale usługa nie została znaleziona' };
            }
        } else {
            return { success: false, error: `Instalacja zakończona z kodem błędu: ${result.code}` };
        }
    }

    /**
     * Sprawdza czy VNC Server działa
     * NIE próbuje instalować automatycznie
     * Używa wielu metod weryfikacji dla większej niezawodności
     */
    async checkRunningStatus() {
        if (!this.vncServerPath || !fs.existsSync(this.vncServerPath)) {
            console.log('[VNC] ⚠️ TightVNC Server nie został znaleziony w systemie');
            return false;
        }

        // METODA 1: Sprawdź przez sc query (najbardziej niezawodne)
        console.log('[VNC] Sprawdzam status przez sc query...');
        const serviceCheck = await this.isServiceInstalled();
        if (serviceCheck.installed) {
            // Sprawdź status usługi przez sc query
            try {
                const { exec } = require('child_process');
                const possibleServiceNames = ['TightVNC Server', 'TightVNC', 'tvnserver'];
                
                for (const serviceName of possibleServiceNames) {
                    const status = await new Promise((resolve) => {
                        exec(`sc query "${serviceName}"`, { windowsHide: true }, (error, stdout) => {
                            if (!error) {
                                const output = stdout.toString();
                                const outputLower = output.toLowerCase();
                                
                                // Sprawdź czy usługa istnieje i jaki ma status
                                if (output.includes(`SERVICE_NAME: ${serviceName}`) || output.includes('STATE')) {
                                    if (outputLower.includes('running') && outputLower.includes('state')) {
                                        console.log(`[VNC] ✅ Usługa "${serviceName}" działa (sprawdzone przez sc query)`);
                                        resolve(true);
                                    } else if (outputLower.includes('stopped') && outputLower.includes('state')) {
                                        console.log(`[VNC] Usługa "${serviceName}" jest zatrzymana (sprawdzone przez sc query)`);
                                        resolve(false);
                                    } else {
                                        resolve(null);
                                    }
                                } else {
                                    resolve(null);
                                }
                            } else {
                                // Kod 1060 = usługa nie istnieje
                                if (error.code === 1060 || error.message.includes('1060')) {
                                    resolve(null);
                                } else {
                                    console.warn(`[VNC] Błąd sprawdzania "${serviceName}":`, error.message);
                                    resolve(null);
                                }
                            }
                        });
                    });
                    
                    if (status === true) {
                        return true;
                    } else if (status === false) {
                        // Usługa istnieje ale jest zatrzymana - sprawdź czy można ją uruchomić
                        return false;
                    }
                }
            } catch (scError) {
                console.warn('[VNC] Błąd sprawdzania przez sc query:', scError.message);
            }
        } else {
            console.log('[VNC] Usługa TightVNC nie jest zainstalowana');
            return false;
        }

        // METODA 2: Sprawdź przez -controlservice -query (jeśli usługa jest zainstalowana)
        if (serviceCheck.installed) {
            try {
                console.log('[VNC] Sprawdzam status przez -controlservice -query...');
                const result = await this._executeCommand(['-controlservice', '-query'], 'checkRunningStatus');
                const output = (result.stdout + result.stderr);
                const outputLower = output.toLowerCase();
                
                console.log(`[VNC] checkRunningStatus: kod=${result.code}, output="${output.trim()}"`);
                
                const runningIndicators = ['running', 'service is running', 'started', 'active', 'listening', 'listening on'];
                const stoppedIndicators = ['stopped', 'not running', 'service is stopped'];
                
                const isRunning = runningIndicators.some(indicator => outputLower.includes(indicator));
                const isStopped = stoppedIndicators.some(indicator => outputLower.includes(indicator));
                
                if (isRunning) {
                    console.log('[VNC] ✅ VNC Server działa (znaleziono wskaźnik "running" w output)');
                    return true;
                }
                
                if (isStopped) {
                    console.log('[VNC] VNC Server jest zatrzymany (znaleziono wskaźnik "stopped" w output)');
                    return false;
                }
                
                // Jeśli kod wyjścia 0 i nie ma "stopped", sprawdź dokładniej
                if (result.code === 0) {
                    // Sprawdź czy output zawiera informacje o usłudze
                    if (output.length > 0 && !outputLower.includes('stopped') && !outputLower.includes('not running')) {
                        console.log('[VNC] ✅ VNC Server prawdopodobnie działa (kod 0, output bez "stopped")');
                        return true;
                    }
                }
                
                // Jeśli kod 1, może oznaczać że usługa nie działa lub jest problem
                if (result.code === 1) {
                    console.log('[VNC] ⚠️ Kod błędu 1 - sprawdzam dokładniej...');
                    // Sprawdź czy output zawiera informacje o zatrzymaniu
                    if (outputLower.includes('stopped') || outputLower.includes('not running')) {
                        return false;
                    }
                    // Jeśli kod 1 ale nie ma "stopped", może usługa działa ale jest problem z komunikacją
                    // W takim przypadku sprawdź przez sc query (już zrobione powyżej)
                }
            } catch (error) {
                console.error('[VNC] Błąd sprawdzania statusu przez -controlservice:', error.message);
                // Kontynuuj do następnej metody
            }
        }

        // METODA 3: Sprawdź czy port VNC nasłuchuje (opcjonalne, wymaga netstat)
        try {
            const { exec } = require('child_process');
            const portCheck = await new Promise((resolve) => {
                exec(`netstat -an | findstr ":${this.vncPort}"`, { windowsHide: true }, (error, stdout) => {
                    if (!error && stdout) {
                        const output = stdout.toString().toLowerCase();
                        if (output.includes('listening') || output.includes('established')) {
                            console.log(`[VNC] ✅ Port ${this.vncPort} jest otwarty i nasłuchuje`);
                            resolve(true);
                        } else {
                            resolve(false);
                        }
                    } else {
                        resolve(false);
                    }
                });
            });
            
            if (portCheck) {
                return true;
            }
        } catch (portError) {
            console.warn('[VNC] Nie można sprawdzić portu:', portError.message);
        }
        
        console.log('[VNC] ⚠️ Nie można jednoznacznie określić statusu VNC');
        return false;
    }

    /**
     * Uruchamia VNC Server
     */
    async start(password, port = 5900) {
        if (!this.vncServerPath || !fs.existsSync(this.vncServerPath)) {
            return { success: false, error: 'TightVNC Server nie został znaleziony' };
        }

        if (!password || password.length < 6) {
            return { success: false, error: 'Hasło VNC musi mieć co najmniej 6 znaków' };
        }

        // Sprawdź czy usługa jest zainstalowana
        const serviceCheck = await this.isServiceInstalled();
        if (!serviceCheck.installed) {
            return { 
                success: false, 
                error: 'Usługa TightVNC nie jest zainstalowana. Zainstaluj usługę przed uruchomieniem.' 
            };
        }

        this.vncPort = port;
        this.vncPassword = password;

        try {
            // Ustaw hasło
            console.log('[VNC] Ustawiam hasło VNC...');
            const passwordResult = await this._executeCommand(['-controlservice', '-password', password], 'setPassword');
            
            if (passwordResult.code !== 0) {
                console.warn('[VNC] ⚠️ Nie udało się ustawić hasła (kod:', passwordResult.code + ')');
                // Kontynuuj mimo to - może hasło już było ustawione
            }

            // Sprawdź najpierw czy usługa już działa
            const alreadyRunning = await this.checkRunningStatus();
            if (alreadyRunning) {
                console.log('[VNC] ✅ VNC Server już działa, nie trzeba uruchamiać');
                this._vncRunning = true;
                return { success: true };
            }

            // Uruchom usługę
            console.log('[VNC] Uruchamiam VNC Server...');
            const startResult = await this._executeCommand(['-controlservice', '-start'], 'start');
            
            // Loguj szczegóły odpowiedzi
            if (startResult.stdout) {
                console.log('[VNC] start stdout:', startResult.stdout);
            }
            if (startResult.stderr) {
                console.log('[VNC] start stderr:', startResult.stderr);
            }
            
            // Kod 0 = sukces, kod 1 może oznaczać że usługa już działa
            if (startResult.code === 0) {
                // Czekaj 3 sekundy (więcej czasu dla usługi)
                await new Promise(resolve => setTimeout(resolve, 3000));
                const running = await this.checkRunningStatus();
                
                if (running) {
                    this._vncRunning = true;
                    console.log('[VNC] ✅ VNC Server uruchomiony');
                    return { success: true };
                } else {
                    return { success: false, error: 'VNC Server został uruchomiony, ale nie działa' };
                }
            } else if (startResult.code === 1) {
                // Kod 1 może oznaczać że usługa już działa - sprawdź ponownie
                console.log('[VNC] ⚠️ Kod błędu 1 - sprawdzam czy usługa już działa...');
                await new Promise(resolve => setTimeout(resolve, 2000));
                const running = await this.checkRunningStatus();
                
                if (running) {
                    console.log('[VNC] ✅ Usługa już działała, wszystko OK');
                    this._vncRunning = true;
                    return { success: true };
                } else {
                    // Sprawdź output - może zawierać informacje o błędzie
                    const errorMsg = startResult.stderr || startResult.stdout || 'Nieznany błąd';
                    return { 
                        success: false, 
                        error: `Nie udało się uruchomić VNC Server (kod: 1). Output: ${errorMsg}` 
                    };
                }
                        } else {
                const errorMsg = startResult.stderr || startResult.stdout || 'Nieznany błąd';
                return { 
                                success: false, 
                    error: `Nie udało się uruchomić VNC Server (kod: ${startResult.code}). Output: ${errorMsg}` 
                };
            }
        } catch (error) {
            return { success: false, error: error.message };
        }
    }

    /**
     * Zatrzymuje VNC Server
     */
    async stop() {
        if (!this.vncServerPath || !fs.existsSync(this.vncServerPath)) {
            return { success: false, error: 'TightVNC Server nie został znaleziony' };
        }

        // Sprawdź czy usługa jest zainstalowana
        const serviceCheck = await this.isServiceInstalled();
        if (!serviceCheck.installed) {
            return { success: false, error: 'Usługa TightVNC nie jest zainstalowana' };
        }

        try {
            console.log('[VNC] Zatrzymuję VNC Server...');
            const result = await this._executeCommand(['-controlservice', '-stop'], 'stop');
            
            if (result.code === 0) {
                this._vncRunning = false;
                console.log('[VNC] ✅ VNC Server zatrzymany');
                return { success: true };
                        } else {
                return { success: false, error: `Nie udało się zatrzymać VNC Server (kod: ${result.code})` };
            }
        } catch (error) {
            return { success: false, error: error.message };
        }
    }

    /**
     * Bezpieczna funkcja do wywoływania tvnserver.exe
     * ZAWSZE sprawdza warunki przed wywołaniem
     */
    async _executeCommand(args, operationName) {
        // Walidacja: sprawdź czy vncServerPath istnieje
        if (!this.vncServerPath || !fs.existsSync(this.vncServerPath)) {
            throw new Error(`[VNC] ${operationName}: TightVNC Server nie został znaleziony`);
        }

        // Walidacja: sprawdź czy args nie jest puste
        if (!args || !Array.isArray(args) || args.length === 0) {
            throw new Error(`[VNC] ${operationName}: Nie można wywołać tvnserver.exe bez argumentów (to wyświetla okno pomocy)`);
        }

        // Walidacja: sprawdź czy wszystkie argumenty są stringami
        for (let i = 0; i < args.length; i++) {
            if (typeof args[i] !== 'string' || args[i].trim().length === 0) {
                throw new Error(`[VNC] ${operationName}: Nieprawidłowy argument na pozycji ${i}: ${args[i]}`);
            }
        }

        // Dla poleceń wymagających usługi: sprawdź czy usługa istnieje
        const requiresService = args.includes('-controlservice') || 
                               args.includes('-start') || 
                               args.includes('-stop') ||
                               args.includes('-query') ||
                               args.includes('-password') ||
                               args.includes('-configservice');

        if (requiresService) {
            const serviceCheck = await this.isServiceInstalled();
            if (!serviceCheck.installed) {
                throw new Error(`[VNC] ${operationName}: Polecenie wymaga usługi TightVNC, ale usługa nie jest zainstalowana`);
            }
        }

        console.log(`[VNC] ${operationName}: Wywołuję tvnserver.exe z argumentami: ${args.join(' ')}`);

        // Ostatnia walidacja - upewnij się, że args nie jest puste po wszystkich sprawdzeniach
        if (!args || args.length === 0) {
            throw new Error(`[VNC] ${operationName}: KRYTYCZNY BŁĄD - args jest puste po walidacji!`);
        }

        // Dodatkowa walidacja - sprawdź czy wszystkie argumenty są niepuste
        const validArgs = args.filter(arg => arg && typeof arg === 'string' && arg.trim().length > 0);
        if (validArgs.length === 0) {
            throw new Error(`[VNC] ${operationName}: KRYTYCZNY BŁĄD - wszystkie argumenty są puste!`);
        }

        console.log(`[VNC] ${operationName}: Walidacja OK, argumenty: [${validArgs.join(', ')}]`);

        // Użyj exec zamiast spawn dla lepszej kontroli w Windows
        // Escapuj ścieżkę i argumenty dla bezpieczeństwa
        const escapedPath = `"${this.vncServerPath}"`;
        const escapedArgs = validArgs.map(arg => {
            // Jeśli argument zawiera spacje, dodaj cudzysłowy
            if (arg.includes(' ') || arg.includes('"')) {
                return `"${arg.replace(/"/g, '\\"')}"`;
            }
            return arg;
        }).join(' ');
        
        const command = `${escapedPath} ${escapedArgs}`;
        console.log(`[VNC] ${operationName}: Pełne polecenie: ${command}`);

        return new Promise((resolve, reject) => {
            exec(command, {
                windowsHide: true,
                maxBuffer: 1024 * 1024, // 1MB buffer
                encoding: 'utf8'
            }, (error, stdout, stderr) => {
                // exec callback - wywoływane po zakończeniu procesu
                const code = error ? (error.code || -1) : 0;
                resolve({ code, stdout: stdout || '', stderr: stderr || '' });
            });
        });
    }

    // ============================================
    // Metody kompatybilności z main.js
    // ============================================

    /**
     * Kompatybilność: ensureVNCServiceInstalled()
     */
    async ensureVNCServiceInstalled() {
        const serviceCheck = await this.isServiceInstalled();
        if (serviceCheck.installed) {
            return { 
                success: true, 
                installed: true, 
                serviceName: serviceCheck.serviceName 
            };
        }
        
        return { 
            success: false, 
            installed: false, 
            error: 'Usługa TightVNC nie jest zainstalowana. Zainstaluj TightVNC Server jako usługę systemową.' 
        };
    }

    /**
     * Kompatybilność: checkVNCRunning()
     */
    async checkVNCRunning() {
        return await this.checkRunningStatus();
    }

    /**
     * Kompatybilność: startVNCServer(password, port, syncToCloud)
     */
    async startVNCServer(password, port = 5900, syncToCloud = true) {
        const result = await this.start(password, port);
        
        if (result.success && syncToCloud) {
            // Zsynchronizuj z chmurą jeśli potrzeba
                    try {
                        const connectionInfo = this.getConnectionInfo();
                        if (connectionInfo) {
                            const cloudSync = require('./cloudSync.js');
                            const { app } = require('electron');
                    const configPath = path.join(app.getPath('userData'), 'pos-config.json');
                            if (fs.existsSync(configPath)) {
                        const config = JSON.parse(fs.readFileSync(configPath, 'utf-8'));
                                const vncInfoPath = `clients/${config.clientId}/stores/${config.storeId}/terminals/${config.terminalId}`;
                                await cloudSync.syncData(vncInfoPath, {
                                    vncInfo: {
                                        enabled: true,
                                        ip: connectionInfo.ip,
                                        port: connectionInfo.port,
                                        connectionString: connectionInfo.connectionString,
                                        lastUpdated: new Date().toISOString()
                                    }
                                });
                                console.log('[VNC] ✅ Zsynchronizowano informacje VNC z chmurą');
                            }
                        }
                    } catch (cloudError) {
                        console.warn('[VNC] ⚠️ Nie udało się zsynchronizować VNC z chmurą:', cloudError.message);
                    }
                }
                
        return result;
    }

    /**
     * Kompatybilność: stopVNCServer()
     */
    async stopVNCServer() {
        return await this.stop();
    }

    /**
     * Kompatybilność: installVNCServer()
     */
    async installVNCServer() {
        return await this.installService();
    }

    /**
     * Kompatybilność: getStatus()
     * Zwraca szczegółowy status VNC z diagnostyką
     */
    async getStatus() {
        try {
            const actualRunning = await this.checkRunningStatus();
            if (actualRunning && !this._vncRunning) {
                this._vncRunning = true;
            }
            
            // Sprawdź szczegóły usługi
            const serviceCheck = await this.isServiceInstalled();
            
            // Sprawdź czy plik serwera istnieje
            const serverExists = this.vncServerPath && fs.existsSync(this.vncServerPath);
            
            if (!serverExists) {
                console.warn('[VNC] ⚠️ TightVNC Server nie został znaleziony w systemie');
            }
            
            if (!serviceCheck.installed) {
                console.warn('[VNC] ⚠️ Usługa TightVNC nie jest zainstalowana');
            }
            
            return {
                isRunning: actualRunning || this._vncRunning,
                port: this.vncPort,
                serverPath: this.vncServerPath,
                serverInstalled: serverExists,
                serviceInstalled: serviceCheck.installed,
                serviceName: serviceCheck.serviceName || null,
                // Dodatkowe informacje diagnostyczne
                diagnostics: {
                    serverFound: serverExists,
                    serviceFound: serviceCheck.installed,
                    serviceName: serviceCheck.serviceName || null,
                    actualRunningStatus: actualRunning,
                    cachedRunningStatus: this._vncRunning
                }
            };
        } catch (error) {
            console.error('[VNC] Błąd podczas pobierania statusu:', error);
            return {
                isRunning: false,
                port: this.vncPort,
                serverPath: this.vncServerPath,
                serverInstalled: this.vncServerPath && fs.existsSync(this.vncServerPath),
                error: error.message
            };
        }
    }

    /**
     * Getter dla kompatybilności: isRunning (property)
     */
    get isRunning() {
        return this._vncRunning;
    }

    /**
     * Setter dla kompatybilności: isRunning (property)
     */
    set isRunning(value) {
        this._vncRunning = value;
    }

    /**
     * Kompatybilność: getConnectionInfo()
     */
    getConnectionInfo() {
        if (!this._vncRunning && !this.vncServerPath) {
            return null;
        }
        
        // Pobierz IP komputera
        const networkInterfaces = os.networkInterfaces();
        let localIP = null;
        let fallbackIP = null;
        
        for (const interfaceName in networkInterfaces) {
            const addresses = networkInterfaces[interfaceName];
            for (const addr of addresses) {
                const isIPv4 = addr.family === 'IPv4' || addr.family === 4;
                if (isIPv4) {
                    if (!addr.internal && !addr.address.startsWith('169.254.')) {
                        localIP = addr.address;
                        break;
                    } else if (!fallbackIP && !addr.address.startsWith('169.254.')) {
                        fallbackIP = addr.address;
                    }
                }
            }
            if (localIP) break;
        }
        
        if (!localIP) {
            localIP = fallbackIP || 'localhost';
        }

        return {
            ip: localIP,
            port: this.vncPort,
            connectionString: `${localIP}:${this.vncPort}`
        };
    }
}

module.exports = VNCManager;
