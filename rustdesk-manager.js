// rustdesk-manager.js - Moduł zarządzania zdalnym dostępem RustDesk
const { spawn, exec } = require('child_process');
const path = require('path');
const fs = require('fs');
const os = require('os');

class RustDeskManager {
    constructor() {
        this.rustdeskProcess = null;
        this.rustdeskPassword = null;
        this._rustdeskRunning = false;
        this.rustdeskServerPath = null;
        this.rustdeskId = null;
        this.findRustDesk();
    }

    /**
     * Znajduje plik rustdesk.exe w różnych lokalizacjach
     * UWAGA: Priorytet ma instalacja systemowa (Program Files) przed lokalnymi kopiami
     */
    findRustDesk() {
        const possiblePaths = [
            // PRIORYTET 1: Zainstalowane w systemie (preferowane - działa z usługą Windows)
            'C:\\Program Files\\RustDesk\\RustDesk.exe',
            'C:\\Program Files\\RustDesk\\rustdesk.exe',
            'C:\\Program Files (x86)\\RustDesk\\RustDesk.exe',
            'C:\\Program Files (x86)\\RustDesk\\rustdesk.exe',
            process.env.PROGRAMFILES ? path.join(process.env.PROGRAMFILES, 'RustDesk', 'RustDesk.exe') : null,
            process.env.PROGRAMFILES ? path.join(process.env.PROGRAMFILES, 'RustDesk', 'rustdesk.exe') : null,
            process.env['PROGRAMFILES(X86)'] ? path.join(process.env['PROGRAMFILES(X86)'], 'RustDesk', 'RustDesk.exe') : null,
            process.env['PROGRAMFILES(X86)'] ? path.join(process.env['PROGRAMFILES(X86)'], 'RustDesk', 'rustdesk.exe') : null,
            // PRIORYTET 2: W katalogu użytkownika
            path.join(os.homedir(), 'AppData', 'Local', 'RustDesk', 'rustdesk.exe'),
            path.join(os.homedir(), 'AppData', 'Roaming', 'RustDesk', 'rustdesk.exe'),
            // PRIORYTET 3: W trybie packaged - pliki rozpakowane z ASAR
            process.resourcesPath ? path.join(process.resourcesPath, 'rustdesk', 'rustdesk.exe') : null,
            // PRIORYTET 4: W trybie deweloperskim (ostatnia opcja - może być nieaktualna)
            path.join(__dirname, 'rustdesk', 'rustdesk.exe')
        ].filter(Boolean);

        console.log('[RustDesk] Sprawdzam dostępność RustDesk...');
        for (const rustdeskPath of possiblePaths) {
            if (fs.existsSync(rustdeskPath)) {
                this.rustdeskServerPath = rustdeskPath;
                console.log(`[RustDesk] ✅ Znaleziono RustDesk: ${rustdeskPath}`);
                return true;
            }
        }

        console.warn('[RustDesk] ⚠️ Nie znaleziono RustDesk');
        this.rustdeskServerPath = null;
        return false;
    }

    /**
     * Sprawdza czy usługa RustDesk jest zainstalowana
     */
    async isServiceInstalled() {
        const { exec } = require('child_process');
        const possibleServiceNames = ['RustDesk', 'RustDeskService', 'rustdesk'];
            
        for (const serviceName of possibleServiceNames) {
            try {
                const exists = await new Promise((resolve) => {
                    exec(`sc query "${serviceName}"`, { windowsHide: true, timeout: 5000 }, (error, stdout) => {
                        if (error) {
                            if (error.code === 1060 || error.message.includes('1060')) {
                                resolve(false);
                            } else {
                                console.warn(`[RustDesk] Ostrzeżenie podczas sprawdzania "${serviceName}":`, error.message);
                                resolve(false);
                            }
                        } else {
                            const output = stdout.toString();
                            const hasService = output.includes(`SERVICE_NAME: ${serviceName}`) || 
                                             (output.includes('STATE') && output.length > 50) ||
                                             output.toLowerCase().includes('running') ||
                                             output.toLowerCase().includes('stopped');
                            resolve(hasService);
                        }
                    });
                });
                
                if (exists) {
                    console.log(`[RustDesk] ✅ Usługa RustDesk jest zainstalowana: "${serviceName}"`);
                    return { installed: true, serviceName };
                }
            } catch (checkError) {
                console.warn(`[RustDesk] Błąd podczas sprawdzania "${serviceName}":`, checkError.message);
            }
        }
        
        console.log('[RustDesk] Usługa RustDesk nie jest zainstalowana');
        return { installed: false, serviceName: null };
    }

    /**
     * Instalacja usługi RustDesk
     */
    async installService() {
        if (!this.rustdeskServerPath || !fs.existsSync(this.rustdeskServerPath)) {
            return { success: false, error: 'RustDesk nie został znaleziony' };
        }

        // Sprawdź czy usługa już istnieje
        const serviceCheck = await this.isServiceInstalled();
        if (serviceCheck.installed) {
            console.log(`[RustDesk] Usługa już jest zainstalowana: "${serviceCheck.serviceName}"`);
            return { success: true, serviceName: serviceCheck.serviceName };
        }

        console.log('[RustDesk] Instaluję usługę RustDesk...');
        
        try {
            // RustDesk instaluje się jako usługa przez --install-service
            const result = await this._executeCommand(['--install-service'], 'installService');
            
            // Loguj output dla diagnostyki
            if (result.stdout) {
                console.log(`[RustDesk] installService stdout: ${result.stdout}`);
            }
            if (result.stderr) {
                console.log(`[RustDesk] installService stderr: ${result.stderr}`);
            }
            
            if (result.code === 0) {
                // Czekaj 3 sekundy na rejestrację usługi
                await new Promise(resolve => setTimeout(resolve, 3000));
                
                // Weryfikuj instalację
                const verifyCheck = await this.isServiceInstalled();
                if (verifyCheck.installed) {
                    console.log(`[RustDesk] ✅ Usługa została zainstalowana: "${verifyCheck.serviceName}"`);
                    return { success: true, serviceName: verifyCheck.serviceName };
                } else {
                    return { success: false, error: 'Instalacja zakończona, ale usługa nie została znaleziona' };
                }
            } else if (result.code === 1) {
                // Kod błędu 1 może oznaczać że usługa już istnieje
                console.log('[RustDesk] ⚠️ Kod błędu 1 - sprawdzam czy usługa już istnieje...');
                const verifyCheck = await this.isServiceInstalled();
                if (verifyCheck.installed) {
                    console.log(`[RustDesk] ✅ Usługa już istnieje: "${verifyCheck.serviceName}"`);
                    return { success: true, serviceName: verifyCheck.serviceName };
                } else {
                    return { success: false, error: `Instalacja zakończona z kodem błędu: ${result.code}. Output: ${result.stderr || result.stdout || 'Brak outputu'}` };
                }
            } else {
                return { success: false, error: `Instalacja zakończona z kodem błędu: ${result.code}. Output: ${result.stderr || result.stdout || 'Brak outputu'}` };
            }
        } catch (error) {
            console.error('[RustDesk] Błąd podczas instalacji usługi:', error);
            return { success: false, error: error.message };
        }
    }

    /**
     * Sprawdza czy RustDesk działa
     */
    async checkRunningStatus() {
        if (!this.rustdeskServerPath || !fs.existsSync(this.rustdeskServerPath)) {
            console.log('[RustDesk] ⚠️ RustDesk nie został znaleziony w systemie');
            return false;
        }

        // METODA 1: Sprawdź przez sc query (najbardziej niezawodne)
        console.log('[RustDesk] Sprawdzam status przez sc query...');
        const serviceCheck = await this.isServiceInstalled();
        if (serviceCheck.installed) {
            try {
                const { exec } = require('child_process');
                const possibleServiceNames = ['RustDesk', 'RustDeskService', 'rustdesk'];
                
                for (const serviceName of possibleServiceNames) {
                    const status = await new Promise((resolve) => {
                        exec(`sc query "${serviceName}"`, { windowsHide: true, timeout: 5000 }, (error, stdout) => {
                            if (!error) {
                                const output = stdout.toString();
                                const outputLower = output.toLowerCase();
                                
                                if (output.includes(`SERVICE_NAME: ${serviceName}`) || output.includes('STATE')) {
                                    if (outputLower.includes('running') && outputLower.includes('state')) {
                                        console.log(`[RustDesk] ✅ Usługa "${serviceName}" działa (sprawdzone przez sc query)`);
                                        resolve(true);
                                    } else if (outputLower.includes('stopped') && outputLower.includes('state')) {
                                        console.log(`[RustDesk] Usługa "${serviceName}" jest zatrzymana (sprawdzone przez sc query)`);
                                        resolve(false);
                                    } else {
                                        resolve(null);
                                    }
                                } else {
                                    resolve(null);
                                }
                            } else {
                                if (error.code === 1060 || error.message.includes('1060')) {
                                    resolve(null);
                                } else {
                                    resolve(null);
                                }
                            }
                        });
                    });
                    
                    if (status === true) {
                        // Pobierz ID RustDesk
                        await this.getRustDeskId();
                        return true;
                    } else if (status === false) {
                        return false;
                    }
                }
            } catch (scError) {
                console.warn('[RustDesk] Błąd sprawdzania przez sc query:', scError.message);
            }
        } else {
            console.log('[RustDesk] Usługa RustDesk nie jest zainstalowana');
            return false;
        }

        // METODA 2: Sprawdź czy proces RustDesk działa
        try {
            const { exec } = require('child_process');
            const processCheck = await new Promise((resolve) => {
                exec('tasklist /FI "IMAGENAME eq rustdesk.exe"', { windowsHide: true }, (error, stdout) => {
                    if (!error && stdout) {
                        const output = stdout.toString().toLowerCase();
                        if (output.includes('rustdesk.exe')) {
                            console.log('[RustDesk] ✅ Proces RustDesk działa');
                            resolve(true);
                        } else {
                            resolve(false);
                        }
                    } else {
                        resolve(false);
                    }
                });
            });
            
            if (processCheck) {
                await this.getRustDeskId();
                return true;
            }
        } catch (processError) {
            console.warn('[RustDesk] Nie można sprawdzić procesu:', processError.message);
        }
        
        console.log('[RustDesk] ⚠️ Nie można jednoznacznie określić statusu RustDesk');
        return false;
    }

    /**
     * Pobiera ID RustDesk (potrzebne do połączenia)
     */
    async getRustDeskId() {
        if (!this.rustdeskServerPath || !fs.existsSync(this.rustdeskServerPath)) {
            return null;
        }

        try {
            // METODA 1: Użyj --get-id (wymaga uruchomionej usługi lub uprawnień admina)
            try {
                const result = await this._executeCommand(['--get-id'], 'getRustDeskId');
                if (result.code === 0 && result.stdout) {
                    const output = result.stdout.trim();
                    // Sprawdź czy output to prawidłowe ID (9 cyfr)
                    const idMatch = output.match(/^(\d{9,})$/);
                    if (idMatch && idMatch[1]) {
                        this.rustdeskId = idMatch[1];
                        console.log(`[RustDesk] ✅ Pobrano ID przez --get-id: ${this.rustdeskId}`);
                        return this.rustdeskId;
                    } else {
                        console.warn(`[RustDesk] --get-id zwrócił nieprawidłową wartość: ${output.substring(0, 50)}`);
                    }
                }
            } catch (idError) {
                console.warn('[RustDesk] Nie można pobrać ID przez --get-id:', idError.message);
            }

            // METODA 1B: Użyj PowerShell z podniesieniem uprawnień
            try {
                console.log('[RustDesk] Próbuję pobrać ID z podniesieniem uprawnień...');
                const tempFile = path.join(os.tmpdir(), 'rustdesk_id.txt');
                const psCommand = `& '${this.rustdeskServerPath}' --get-id | Out-File '${tempFile}' -Encoding UTF8`;
                
                const elevatedResult = await new Promise((resolve) => {
                    exec(`powershell -Command "Start-Process powershell -ArgumentList '-Command', \\"${psCommand.replace(/"/g, '\\"')}\\" -Verb RunAs -Wait -WindowStyle Hidden"`, 
                        { windowsHide: true, timeout: 30000 }, 
                        (error) => {
                            if (error) {
                                resolve({ success: false, error: error.message });
                            } else {
                                // Poczekaj chwilę i odczytaj plik
                                setTimeout(() => {
                                    try {
                                        if (fs.existsSync(tempFile)) {
                                            const id = fs.readFileSync(tempFile, 'utf-8').trim();
                                            fs.unlinkSync(tempFile); // Usuń plik tymczasowy
                                            resolve({ success: true, id: id });
                                        } else {
                                            resolve({ success: false, error: 'Plik tymczasowy nie został utworzony' });
                                        }
                                    } catch (e) {
                                        resolve({ success: false, error: e.message });
                                    }
                                }, 1000);
                            }
                        });
                });

                if (elevatedResult.success && elevatedResult.id) {
                    const idMatch = elevatedResult.id.match(/(\d{9,})/);
                    if (idMatch && idMatch[1]) {
                        this.rustdeskId = idMatch[1];
                        console.log(`[RustDesk] ✅ Pobrano ID przez PowerShell elevation: ${this.rustdeskId}`);
                        // Zapisz do cache
                        this._saveIdToCache(this.rustdeskId);
                        return this.rustdeskId;
                    }
                }
            } catch (elevatedError) {
                console.warn('[RustDesk] Nie można pobrać ID przez PowerShell elevation:', elevatedError.message);
            }

            // METODA 2: Sprawdź cache ID (zapisane z poprzedniego uruchomienia)
            const cacheFile = path.join(os.homedir(), 'AppData', 'Roaming', 'nexus-pos', 'rustdesk_id_cache.txt');
            try {
                if (fs.existsSync(cacheFile)) {
                    const cacheData = fs.readFileSync(cacheFile, 'utf-8').trim();
                    const idMatch = cacheData.match(/^(\d{9,})$/);
                    if (idMatch && idMatch[1]) {
                        this.rustdeskId = idMatch[1];
                        console.log(`[RustDesk] ✅ Pobrano ID z cache: ${this.rustdeskId}`);
                        return this.rustdeskId;
                    }
                }
            } catch (cacheError) {
                // Ignoruj błędy cache
            }

            // METODA 3: Szukaj ID w pliku konfiguracyjnym (plain id lub enc_id)
            const configPaths = [
                path.join(os.homedir(), 'AppData', 'Roaming', 'RustDesk', 'config', 'RustDesk.toml'),
                path.join(os.homedir(), 'AppData', 'Roaming', 'RustDesk', 'config', 'RustDesk2.toml'),
                path.join(os.homedir(), 'AppData', 'Local', 'RustDesk', 'config', 'RustDesk.toml'),
                path.join(os.homedir(), 'AppData', 'Local', 'RustDesk', 'config', 'RustDesk2.toml'),
                path.join(os.homedir(), '.rustdesk', 'RustDesk.toml'),
                path.join(os.homedir(), '.rustdesk', 'RustDesk2.toml')
            ];

            for (const configPath of configPaths) {
                if (fs.existsSync(configPath)) {
                    const configContent = fs.readFileSync(configPath, 'utf-8');
                    
                    // Szukaj plain ID w formacie: id = "xxxxxxxxxxxx" lub id = 'xxxxxxxxxxxx'
                    const plainIdMatch = configContent.match(/^id\s*=\s*["']?(\d{9,})["']?\s*$/m);
                    if (plainIdMatch && plainIdMatch[1]) {
                        this.rustdeskId = plainIdMatch[1];
                        console.log(`[RustDesk] ✅ Znaleziono plain ID w ${configPath}: ${this.rustdeskId}`);
                        return this.rustdeskId;
                    }
                    
                    // Jeśli jest enc_id, to ID jest zaszyfrowane - nie możemy go łatwo odczytać
                    const encIdMatch = configContent.match(/enc_id\s*=\s*["']([^"']+)["']/);
                    if (encIdMatch) {
                        console.log(`[RustDesk] ℹ️ Znaleziono zaszyfrowane enc_id w ${configPath} - wymagana usługa RustDesk do pobrania ID`);
                    }
                }
            }

            console.warn('[RustDesk] ⚠️ Nie udało się pobrać ID. Upewnij się że usługa RustDesk jest uruchomiona.');
            return null;
        } catch (error) {
            console.error('[RustDesk] Błąd pobierania ID:', error.message);
            return null;
        }
    }

    /**
     * Ustawia hasło RustDesk
     */
    async setPassword(password) {
        if (!this.rustdeskServerPath || !fs.existsSync(this.rustdeskServerPath)) {
            return { success: false, error: 'RustDesk nie został znaleziony' };
        }

        if (!password || password.length < 6) {
            return { success: false, error: 'Hasło musi mieć co najmniej 6 znaków' };
        }

        try {
            console.log('[RustDesk] Ustawiam hasło...');
            const result = await this._executeCommand(['--password', password], 'setPassword');
            
            if (result.code === 0) {
                this.rustdeskPassword = password;
                console.log('[RustDesk] ✅ Hasło zostało ustawione');
                return { success: true };
            } else {
                return { success: false, error: `Nie udało się ustawić hasła (kod: ${result.code})` };
            }
        } catch (error) {
            return { success: false, error: error.message };
        }
    }

    /**
     * Uruchamia RustDesk Server
     */
    async start(password) {
        if (!this.rustdeskServerPath || !fs.existsSync(this.rustdeskServerPath)) {
            return { success: false, error: 'RustDesk nie został znaleziony' };
        }

        if (!password || password.length < 6) {
            return { success: false, error: 'Hasło musi mieć co najmniej 6 znaków' };
        }

        // Sprawdź czy usługa jest zainstalowana
        const serviceCheck = await this.isServiceInstalled();
        if (!serviceCheck.installed) {
            // Spróbuj zainstalować usługę
            const installResult = await this.installService();
            if (!installResult.success) {
                return { 
                    success: false, 
                    error: 'Usługa RustDesk nie jest zainstalowana i nie udało się jej zainstalować. ' + installResult.error
                };
            }
        }

        this.rustdeskPassword = password;

        try {
            // Ustaw hasło
            const passwordResult = await this.setPassword(password);
            if (!passwordResult.success) {
                console.warn('[RustDesk] ⚠️ Nie udało się ustawić hasła, kontynuuję...');
            }

            // Sprawdź najpierw czy już działa
            const alreadyRunning = await this.checkRunningStatus();
            if (alreadyRunning) {
                console.log('[RustDesk] ✅ RustDesk już działa');
                this._rustdeskRunning = true;
                await this.getRustDeskId();
                return { success: true };
            }

            // Sprawdź i zaktualizuj ścieżkę usługi jeśli jest nieprawidłowa
            console.log('[RustDesk] Sprawdzam konfigurację usługi...');
            const { exec } = require('child_process');
            const serviceName = serviceCheck.serviceName || 'RustDesk';
            const rustdeskPath = this.rustdeskServerPath;
            const self = this; // Referencja do instancji klasy dla callbacków
            
            // Sprawdź aktualną ścieżkę usługi
            let needsReinstall = false;
            await new Promise((resolve) => {
                exec(`sc qc "${serviceName}"`, { windowsHide: true }, (error, stdout, stderr) => {
                    if (!error && stdout) {
                        const output = stdout.toString();
                        // Sprawdź czy ścieżka w usłudze jest taka sama jak aktualna ścieżka
                        const pathInService = output.match(/BINARY_PATH_NAME\s*:\s*(.+)/i);
                        if (pathInService && pathInService[1]) {
                            const servicePath = pathInService[1].trim();
                            if (servicePath !== rustdeskPath && !servicePath.includes(rustdeskPath)) {
                                console.log(`[RustDesk] ⚠️ Ścieżka usługi jest nieprawidłowa:`);
                                console.log(`[RustDesk]   Usługa ma: ${servicePath}`);
                                console.log(`[RustDesk]   Aktualna: ${rustdeskPath}`);
                                console.log('[RustDesk] Próbuję zaktualizować ścieżkę usługi...');
                                
                                // Zaktualizuj ścieżkę usługi
                                exec(`sc config "${serviceName}" binPath= "${rustdeskPath}"`, { windowsHide: true }, (configError) => {
                                    if (configError) {
                                        console.warn('[RustDesk] ⚠️ Nie udało się zaktualizować ścieżki usługi:', configError.message);
                                        console.log('[RustDesk] Próbuję odinstalować i zainstalować usługę ponownie...');
                                        // Odinstaluj usługę
                                        exec(`sc stop "${serviceName}"`, { windowsHide: true }, () => {
                                            exec(`sc delete "${serviceName}"`, { windowsHide: true }, (deleteError) => {
                                                if (!deleteError) {
                                                    console.log('[RustDesk] ✅ Usługa została odinstalowana, zainstaluję ponownie...');
                                                    needsReinstall = true;
                                                }
                                                resolve();
                                            });
                                        });
                                    } else {
                                        console.log('[RustDesk] ✅ Ścieżka usługi została zaktualizowana');
                                        resolve();
                                    }
                                });
                            } else {
                                resolve();
                            }
                        } else {
                            resolve();
                        }
                    } else {
                        resolve();
                    }
                });
            });

            // Jeśli usługa została odinstalowana, zainstaluj ją ponownie
            if (needsReinstall) {
                console.log('[RustDesk] Instaluję usługę ponownie z poprawną ścieżką...');
                const reinstallResult = await self.installService();
                if (!reinstallResult.success) {
                    return { 
                        success: false, 
                        error: `Nie udało się przeinstalować usługi: ${reinstallResult.error}` 
                    };
                }
                // Sprawdź ponownie po reinstalacji
                const finalServiceCheck = await self.isServiceInstalled();
                if (!finalServiceCheck.installed) {
                    return { 
                        success: false, 
                        error: 'Usługa nie została poprawnie przeinstalowana' 
                    };
                }
            }

            // Uruchom usługę
            console.log('[RustDesk] Uruchamiam usługę RustDesk...');
            
            // Najpierw spróbuj bez podniesienia uprawnień
            let startResult = await new Promise((resolve) => {
                exec(`sc start "${serviceName}"`, { windowsHide: true }, (error, stdout, stderr) => {
                    if (error) {
                        resolve({ code: error.code || -1, output: stderr || stdout || error.message });
                    } else {
                        resolve({ code: 0, output: stdout });
                    }
                });
            });

            // Jeśli brak uprawnień (kod 5), spróbuj z podniesieniem przez PowerShell
            if (startResult.code === 5) {
                console.log('[RustDesk] Brak uprawnień, próbuję uruchomić z podniesieniem...');
                startResult = await new Promise((resolve) => {
                    // Użyj PowerShell do uruchomienia z podniesieniem uprawnień
                    const psCommand = `Start-Process -FilePath 'sc.exe' -ArgumentList 'start ${serviceName}' -Verb RunAs -WindowStyle Hidden -Wait -PassThru | Select-Object -ExpandProperty ExitCode`;
                    exec(`powershell -Command "${psCommand}"`, { windowsHide: true, timeout: 30000 }, (error, stdout, stderr) => {
                        if (error) {
                            // Jeśli PowerShell nie zadziała, spróbuj bezpośrednio przez cmd z runas
                            console.log('[RustDesk] PowerShell elevation nie powiodło się, próbuję alternatywnej metody...');
                            exec(`powershell -Command "Start-Process cmd -ArgumentList '/c sc start ${serviceName}' -Verb RunAs -WindowStyle Hidden"`, { windowsHide: true }, (err2) => {
                                if (err2) {
                                    resolve({ code: 5, output: 'Nie udało się uruchomić z podwyższonymi uprawnieniami. Uruchom agenta jako Administrator.' });
                                } else {
                                    // Poczekaj chwilę i sprawdź status
                                    setTimeout(() => resolve({ code: 0, output: 'Uruchomiono przez UAC' }), 3000);
                                }
                            });
                        } else {
                            const exitCode = parseInt(stdout.trim()) || 0;
                            resolve({ code: exitCode, output: stdout });
                        }
                    });
                });
            }

            if (startResult.code === 0 || startResult.code === 1056) { // 1056 = usługa już działa
                // Czekaj 3 sekundy
                await new Promise(resolve => setTimeout(resolve, 3000));
                const running = await this.checkRunningStatus();
                
                if (running) {
                    this._rustdeskRunning = true;
                    await this.getRustDeskId();
                    console.log('[RustDesk] ✅ RustDesk został uruchomiony');
                    return { success: true };
                } else {
                    return { success: false, error: 'RustDesk został uruchomiony, ale nie działa' };
                }
            } else {
                return { 
                    success: false, 
                    error: `Nie udało się uruchomić RustDesk (kod: ${startResult.code}). Output: ${startResult.output}` 
                };
            }
        } catch (error) {
            return { success: false, error: error.message };
        }
    }

    /**
     * Zatrzymuje RustDesk Server
     */
    async stop() {
        if (!this.rustdeskServerPath || !fs.existsSync(this.rustdeskServerPath)) {
            return { success: false, error: 'RustDesk nie został znaleziony' };
        }

        // Sprawdź czy usługa jest zainstalowana
        const serviceCheck = await this.isServiceInstalled();
        if (!serviceCheck.installed) {
            return { success: false, error: 'Usługa RustDesk nie jest zainstalowana' };
        }

        try {
            console.log('[RustDesk] Zatrzymuję RustDesk...');
            const { exec } = require('child_process');
            const serviceName = serviceCheck.serviceName || 'RustDesk';
            
            const stopResult = await new Promise((resolve) => {
                exec(`sc stop "${serviceName}"`, { windowsHide: true }, (error, stdout, stderr) => {
                    if (error) {
                        resolve({ code: error.code || -1, output: stderr || stdout || error.message });
                    } else {
                        resolve({ code: 0, output: stdout });
                    }
                });
            });
            
            if (stopResult.code === 0 || stopResult.code === 1062) { // 1062 = usługa już zatrzymana
                this._rustdeskRunning = false;
                console.log('[RustDesk] ✅ RustDesk został zatrzymany');
                return { success: true };
            } else {
                return { success: false, error: `Nie udało się zatrzymać RustDesk (kod: ${stopResult.code})` };
            }
        } catch (error) {
            return { success: false, error: error.message };
        }
    }

    /**
     * Bezpieczna funkcja do wywoływania rustdesk.exe
     */
    async _executeCommand(args, operationName) {
        if (!this.rustdeskServerPath || !fs.existsSync(this.rustdeskServerPath)) {
            throw new Error(`[RustDesk] ${operationName}: RustDesk nie został znaleziony`);
        }

        if (!args || !Array.isArray(args) || args.length === 0) {
            throw new Error(`[RustDesk] ${operationName}: Nie można wywołać rustdesk.exe bez argumentów`);
        }

        console.log(`[RustDesk] ${operationName}: Wywołuję rustdesk.exe z argumentami: ${args.join(' ')}`);

        const escapedPath = `"${this.rustdeskServerPath}"`;
        const escapedArgs = args.map(arg => {
            if (arg.includes(' ') || arg.includes('"')) {
                return `"${arg.replace(/"/g, '\\"')}"`;
            }
            return arg;
        }).join(' ');
        
        const command = `${escapedPath} ${escapedArgs}`;
        console.log(`[RustDesk] ${operationName}: Pełne polecenie: ${command}`);

        return new Promise((resolve, reject) => {
            exec(command, {
                windowsHide: true,
                maxBuffer: 1024 * 1024,
                encoding: 'utf8',
                timeout: 30000
            }, (error, stdout, stderr) => {
                const code = error ? (error.code || -1) : 0;
                resolve({ code, stdout: stdout || '', stderr: stderr || '' });
            });
        });
    }

    /**
     * Kompatybilność: ensureServiceInstalled()
     */
    async ensureServiceInstalled() {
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
            error: 'Usługa RustDesk nie jest zainstalowana. Zainstaluj RustDesk jako usługę systemową.' 
        };
    }

    /**
     * Kompatybilność: checkRunning()
     */
    async checkRunning() {
        return await this.checkRunningStatus();
    }

    /**
     * Zapisuje ID do pliku cache
     */
    _saveIdToCache(id) {
        try {
            const cacheDir = path.join(os.homedir(), 'AppData', 'Roaming', 'nexus-pos');
            if (!fs.existsSync(cacheDir)) {
                fs.mkdirSync(cacheDir, { recursive: true });
            }
            const cacheFile = path.join(cacheDir, 'rustdesk_id_cache.txt');
            fs.writeFileSync(cacheFile, id, 'utf-8');
            console.log(`[RustDesk] ✅ ID zapisane do cache: ${cacheFile}`);
        } catch (error) {
            console.warn('[RustDesk] Nie można zapisać ID do cache:', error.message);
        }
    }

    /**
     * Generuje losowe hasło o długości 8-12 znaków
     */
    _generatePassword() {
        const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
        const length = 10; // Długość hasła
        let password = '';
        for (let i = 0; i < length; i++) {
            password += chars.charAt(Math.floor(Math.random() * chars.length));
        }
        return password;
    }

    /**
     * Kompatybilność: startServer(password, syncToCloud)
     */
    async startServer(password, syncToCloud = true) {
        // Jeśli hasło nie jest podane, wygeneruj losowe hasło
        if (!password || password.length < 6) {
            console.log('[RustDesk] Hasło nie zostało podane, generuję losowe hasło...');
            password = this._generatePassword();
            console.log('[RustDesk] Wygenerowano hasło (zostanie użyte do połączenia)');
        }
        
        const result = await this.start(password);
        
        if (result.success && syncToCloud) {
            try {
                const connectionInfo = this.getConnectionInfo();
                if (connectionInfo) {
                    const cloudSync = require('./cloudSync.js');
                    const { app } = require('electron');
                    const configPath = path.join(app.getPath('userData'), 'pos-config.json');
                    if (fs.existsSync(configPath)) {
                        const config = JSON.parse(fs.readFileSync(configPath, 'utf-8'));
                        const rustdeskInfoPath = `clients/${config.clientId}/stores/${config.storeId}/terminals/${config.terminalId}`;
                        await cloudSync.syncData(rustdeskInfoPath, {
                            rustdeskInfo: {
                                enabled: true,
                                id: connectionInfo.id,
                                password: connectionInfo.password,
                                lastUpdated: new Date().toISOString()
                            }
                        });
                        console.log('[RustDesk] ✅ Zsynchronizowano informacje RustDesk z chmurą');
                    }
                }
            } catch (cloudError) {
                console.warn('[RustDesk] ⚠️ Nie udało się zsynchronizować RustDesk z chmurą:', cloudError.message);
            }
        }
        
        return result;
    }

    /**
     * Kompatybilność: stopServer()
     */
    async stopServer() {
        return await this.stop();
    }

    /**
     * Kompatybilność: installServer()
     */
    async installServer() {
        return await this.installService();
    }

    /**
     * Kompatybilność: getStatus()
     */
    async getStatus() {
        try {
            const actualRunning = await this.checkRunningStatus();
            if (actualRunning && !this._rustdeskRunning) {
                this._rustdeskRunning = true;
            }
            
            const serviceCheck = await this.isServiceInstalled();
            const serverExists = this.rustdeskServerPath && fs.existsSync(this.rustdeskServerPath);
            
            if (!serverExists) {
                console.warn('[RustDesk] ⚠️ RustDesk nie został znaleziony w systemie');
            }
            
            if (!serviceCheck.installed) {
                console.warn('[RustDesk] ⚠️ Usługa RustDesk nie jest zainstalowana');
            }

            const connectionInfo = this.getConnectionInfo();
            
            return {
                isRunning: actualRunning || this._rustdeskRunning,
                serverPath: this.rustdeskServerPath,
                serverInstalled: serverExists,
                serviceInstalled: serviceCheck.installed,
                serviceName: serviceCheck.serviceName || null,
                connectionInfo: connectionInfo,
                diagnostics: {
                    serverFound: serverExists,
                    serviceFound: serviceCheck.installed,
                    serviceName: serviceCheck.serviceName || null,
                    actualRunningStatus: actualRunning,
                    cachedRunningStatus: this._rustdeskRunning,
                    rustdeskId: this.rustdeskId
                }
            };
        } catch (error) {
            console.error('[RustDesk] Błąd podczas pobierania statusu:', error);
            return {
                isRunning: false,
                serverPath: this.rustdeskServerPath,
                serverInstalled: this.rustdeskServerPath && fs.existsSync(this.rustdeskServerPath),
                error: error.message
            };
        }
    }

    /**
     * Getter dla kompatybilności: isRunning
     */
    get isRunning() {
        return this._rustdeskRunning;
    }

    /**
     * Setter dla kompatybilności: isRunning
     */
    set isRunning(value) {
        this._rustdeskRunning = value;
    }

    /**
     * Pobiera hasło z pliku cache lub konfiguracyjnego RustDesk
     */
    getPasswordFromConfig() {
        try {
            // PRIORYTET 1: Sprawdź cache hasła (plain password)
            const passwordCacheFile = path.join(os.homedir(), 'AppData', 'Roaming', 'nexus-pos', 'rustdesk_password_cache.txt');
            if (fs.existsSync(passwordCacheFile)) {
                const cachedPassword = fs.readFileSync(passwordCacheFile, 'utf-8').trim();
                if (cachedPassword && cachedPassword.length >= 6) {
                    console.log(`[RustDesk] ✅ Pobrano hasło z cache`);
                    return cachedPassword;
                }
            }

            // PRIORYTET 2: Szukaj w plikach konfiguracyjnych (może być zaszyfrowane)
            const configPaths = [
                path.join(os.homedir(), 'AppData', 'Roaming', 'RustDesk', 'config', 'RustDesk.toml'),
                path.join(os.homedir(), 'AppData', 'Local', 'RustDesk', 'config', 'RustDesk.toml'),
                path.join(os.homedir(), '.rustdesk', 'RustDesk.toml')
            ];

            for (const configPath of configPaths) {
                if (fs.existsSync(configPath)) {
                    const configContent = fs.readFileSync(configPath, 'utf-8');
                    // Szukaj hasła w formacie: password = 'xxx' lub password = "xxx"
                    // UWAGA: RustDesk szyfruje hasła, więc to może nie zwrócić czytelnego hasła
                    const passMatch = configContent.match(/^password\s*=\s*["']([^"']+)["']\s*$/m);
                    if (passMatch && passMatch[1] && passMatch[1].length > 0 && passMatch[1].length < 30) {
                        // Tylko jeśli wygląda jak plain password (nie zaszyfrowane)
                        console.log(`[RustDesk] ✅ Znaleziono hasło w ${configPath}`);
                        return passMatch[1];
                    }
                }
            }
            return null;
        } catch (error) {
            console.warn('[RustDesk] Błąd odczytu hasła z pliku:', error.message);
            return null;
        }
    }

    /**
     * Kompatybilność: getConnectionInfo()
     */
    getConnectionInfo() {
        if (!this._rustdeskRunning && !this.rustdeskServerPath) {
            return null;
        }
        
        // Pobierz ID jeśli nie jest ustawione - wywołaj async funkcję
        // UWAGA: To jest synchroniczne, więc używamy cache'owanej wartości
        // ID powinno być już pobrane przez checkRunningStatus() lub start()
        
        // Jeśli brak hasła w pamięci, spróbuj odczytać z pliku
        if (!this.rustdeskPassword) {
            const savedPassword = this.getPasswordFromConfig();
            if (savedPassword) {
                this.rustdeskPassword = savedPassword;
            }
        }
        
        const id = this.rustdeskId || 'Brak ID';
        const password = this.rustdeskPassword || 'Nie ustawione';
        
        // Ostrzeżenie jeśli dane są niekompletne
        if (id === 'Brak ID') {
            console.warn('[RustDesk] ⚠️ getConnectionInfo: Brak ID - upewnij się że usługa RustDesk jest uruchomiona');
        }
        
        return {
            id: id,
            password: password,
            connectionString: id
        };
    }

    /**
     * Konfiguruje RustDesk dla dostępu bez nadzoru (auto-akceptacja z hasłem)
     * @param {boolean} enable - Czy włączyć auto-akceptację
     * @returns {Promise<{success: boolean, error?: string}>}
     */
    async configureUnattendedAccess(enable = true) {
        console.log(`[RustDesk] Konfigurowanie dostępu bez nadzoru: ${enable ? 'WŁĄCZONY' : 'WYŁĄCZONY'}`);
        
        try {
            // Szukamy pliku konfiguracyjnego RustDesk
            const possibleConfigPaths = [
                path.join(process.env.APPDATA || '', 'RustDesk', 'config', 'RustDesk2.toml'),
                path.join(process.env.ProgramData || 'C:\\ProgramData', 'RustDesk', 'config', 'RustDesk2.toml'),
                'C:\\Program Files\\RustDesk\\RustDesk2.toml',
            ];
            
            let configPath = null;
            for (const p of possibleConfigPaths) {
                if (fs.existsSync(p)) {
                    configPath = p;
                    console.log(`[RustDesk] Znaleziono plik konfiguracyjny: ${configPath}`);
                    break;
                }
            }
            
            if (!configPath) {
                // Utwórz folder konfiguracyjny jeśli nie istnieje
                const configDir = path.join(process.env.APPDATA || '', 'RustDesk', 'config');
                if (!fs.existsSync(configDir)) {
                    fs.mkdirSync(configDir, { recursive: true });
                }
                configPath = path.join(configDir, 'RustDesk2.toml');
                console.log(`[RustDesk] Tworzę nowy plik konfiguracyjny: ${configPath}`);
            }
            
            // Odczytaj istniejącą konfigurację lub utwórz nową
            let configContent = '';
            if (fs.existsSync(configPath)) {
                configContent = fs.readFileSync(configPath, 'utf-8');
            }
            
            // Ustawienia dla auto-akceptacji:
            // verification-method = "use-permanent-password" -> akceptuj z hasłem permanentnym
            // approve-mode = "password" -> wymagaj tylko hasła (bez klikania)
            
            const settingsToApply = enable ? {
                'verification-method': 'use-permanent-password',
                'approve-mode': 'password',
                'allow-auto-disconnect': 'Y',
                'enable-audio': 'N',  // Wyłącz audio dla lepszej wydajności
            } : {
                'verification-method': '',
                'approve-mode': 'click',
            };
            
            for (const [key, value] of Object.entries(settingsToApply)) {
                const regex = new RegExp(`^${key}\\s*=.*$`, 'm');
                const newLine = `${key} = '${value}'`;
                
                if (regex.test(configContent)) {
                    configContent = configContent.replace(regex, newLine);
                } else {
                    configContent += `\n${newLine}`;
                }
            }
            
            // Zapisz konfigurację
            fs.writeFileSync(configPath, configContent.trim() + '\n', 'utf-8');
            console.log(`[RustDesk] ✅ Konfiguracja zapisana do ${configPath}`);
            
            // Restart RustDesk aby zastosować zmiany
            console.log('[RustDesk] Restartuję usługę aby zastosować zmiany...');
            await this.stop();
            await new Promise(resolve => setTimeout(resolve, 1000));
            await this.start();
            
            this._unattendedEnabled = enable;
            return { success: true, unattendedEnabled: enable };
            
        } catch (error) {
            console.error('[RustDesk] Błąd konfiguracji dostępu bez nadzoru:', error);
            return { success: false, error: error.message };
        }
    }
    
    /**
     * Sprawdza czy dostęp bez nadzoru jest włączony
     */
    isUnattendedEnabled() {
        return this._unattendedEnabled || false;
    }
}

module.exports = RustDeskManager;

