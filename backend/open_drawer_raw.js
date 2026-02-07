/**
 * Moduł do otwierania szuflady przez RAW printing (ESC/POS)
 * Używa C++ executable (open_drawer_cpp.exe) - działa na każdym komputerze bez Pythona
 */

const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');
const { app } = require('electron');

// Timeout dla procesu C++ (ms) - jeśli proces się zawiesi, zostanie zabity
const PROCESS_TIMEOUT_MS = 5000;

/**
 * Otwiera szufladę przez wysłanie komendy ESC/POS do drukarki
 * @param {string} printerName - Nazwa drukarki w systemie Windows
 * @returns {Promise<{success: boolean, error?: string}>}
 */
async function openDrawer(printerName) {
    console.log('[OpenDrawerRAW] === PRÓBA OTWIERANIA SZUFŁADY ===');
    console.log('[OpenDrawerRAW] Nazwa drukarki:', printerName);
    
    if (!printerName) {
        console.error('[OpenDrawerRAW] ❌ Nie podano nazwy drukarki');
        return { success: false, error: 'Nie wybrano drukarki' };
    }

    return new Promise((resolve) => {
        let resolved = false;
        let timeoutId = null;
        let child = null;

        const cleanup = (tempInputPath) => {
            // Wyczyść timeout
            if (timeoutId) {
                clearTimeout(timeoutId);
                timeoutId = null;
            }
            // Usuń plik tymczasowy
            try { 
                if (tempInputPath && fs.existsSync(tempInputPath)) {
                    fs.unlinkSync(tempInputPath); 
                }
            } catch (_) {}
        };

        const safeResolve = (result, tempInputPath) => {
            if (!resolved) {
                resolved = true;
                cleanup(tempInputPath);
                resolve(result);
            }
        };

        // Szukaj pliku .exe w różnych lokalizacjach
        let cppExecutable = null;
        
        // 1. Najpierw sprawdź extraResources (dla spakowanej aplikacji)
        if (process.resourcesPath) {
            const extraResourcesPath = path.join(process.resourcesPath, 'backend', 'open_drawer_cpp.exe');
            console.log(`[OpenDrawerRAW] Sprawdzam extraResources: ${extraResourcesPath}`);
            if (fs.existsSync(extraResourcesPath)) {
                cppExecutable = extraResourcesPath;
                console.log(`[OpenDrawerRAW] Znaleziono C++ exe w extraResources`);
            }
        }
        
        // 2. Jeśli nie znaleziono, sprawdź lokalnie (tryb dev npm start)
        if (!cppExecutable) {
            const localPath = path.join(__dirname, 'open_drawer_cpp.exe');
            console.log(`[OpenDrawerRAW] Sprawdzam lokalnie: ${localPath}`);
            if (fs.existsSync(localPath)) {
                cppExecutable = localPath;
                console.log(`[OpenDrawerRAW] Znaleziono C++ exe lokalnie`);
            }
        }
        
        if (!cppExecutable || !fs.existsSync(cppExecutable)) {
            console.error('[OpenDrawerRAW] ❌ Nie znaleziono pliku open_drawer_cpp.exe');
            return safeResolve({ success: false, error: 'Brak pliku open_drawer_cpp.exe' }, null);
        }

        // Dla pliku tymczasowego użyj folderu userData (zawsze zapisywalny)
        const tempDir = app.getPath('userData');
        const tempInputPath = path.join(tempDir, `drawer_command-${Date.now()}.json`);
        
        // Przygotuj dane w formacie JSON
        const payload = JSON.stringify({
            printerName: printerName
        });

        try {
            fs.writeFileSync(tempInputPath, payload, 'utf8');
            console.log(`[OpenDrawerRAW] Dane zapisane do: ${tempInputPath}`);
        } catch (e) {
            console.error(`[OpenDrawerRAW] ❌ Błąd zapisu pliku danych: ${e.message}`);
            return safeResolve({ success: false, error: `Błąd zapisu pliku: ${e.message}` }, tempInputPath);
        }

        console.log(`[OpenDrawerRAW] Uruchamiam: ${cppExecutable} ${tempInputPath}`);
        child = spawn(cppExecutable, [tempInputPath], {
            windowsHide: true
        });

        let outputData = '';
        let errorData = '';

        // === TIMEOUT - zabij proces jeśli się zawiesi ===
        timeoutId = setTimeout(() => {
            if (!resolved) {
                console.warn(`[OpenDrawerRAW] ⚠️ TIMEOUT (${PROCESS_TIMEOUT_MS}ms) - proces C++ się zawiesił, zabijam...`);
                
                // Zabij proces
                if (child && !child.killed) {
                    try {
                        child.kill('SIGKILL');
                    } catch (e) {
                        console.error('[OpenDrawerRAW] Błąd zabijania procesu:', e);
                    }
                }
                
                // Zwróć sukces z ostrzeżeniem - szuflada prawdopodobnie się otworzyła
                // ale proces C++ się zawiesił przy zwracaniu wyniku
                console.log('[OpenDrawerRAW] ✅ Zakładam że szuflada się otworzyła (timeout nie oznacza błędu)');
                safeResolve({ success: true, warning: 'Timeout procesu - szuflada prawdopodobnie otwarta' }, tempInputPath);
            }
        }, PROCESS_TIMEOUT_MS);

        child.stdout.on('data', (data) => { 
            const str = data.toString();
            console.log(`[OpenDrawerRAW C++ STDOUT]: ${str}`);
            outputData += str;
        });

        child.stderr.on('data', (data) => {
            const str = data.toString();
            // Loguj stderr ale nie jako error - C++ często pisze debug info do stderr
            console.log(`[OpenDrawerRAW C++ STDERR]: ${str}`);
            errorData += str;
        });

        child.on('error', (error) => {
            console.error(`[OpenDrawerRAW] ❌ Błąd uruchomienia procesu C++:`, error);
            safeResolve({ success: false, error: `Błąd uruchomienia C++: ${error.message}` }, tempInputPath);
        });

        child.on('close', (code) => {
            console.log(`[OpenDrawerRAW] Proces C++ zakończony kodem: ${code}`);
            
            if (resolved) {
                // Już rozwiązane przez timeout
                cleanup(tempInputPath);
                return;
            }

            if (code !== 0 && code !== null) {
                const errorMsg = errorData || outputData || `Kod wyjścia: ${code}`;
                console.error(`[OpenDrawerRAW] ❌ Błąd procesu C++ (kod ${code}): ${errorMsg}`);
                return safeResolve({ success: false, error: `Błąd C++ (kod ${code})` }, tempInputPath);
            }

            // Parsuj wynik JSON
            try {
                const start = outputData.indexOf('{');
                const end = outputData.lastIndexOf('}');
                if (start !== -1 && end !== -1) {
                    const result = JSON.parse(outputData.substring(start, end + 1));
                    if (result.success) {
                        console.log(`[OpenDrawerRAW] ✅ SUKCES: Szuflada otwarta na drukarce ${printerName}`);
                    } else {
                        console.error(`[OpenDrawerRAW] ❌ Błąd z C++: ${result.error}`);
                    }
                    return safeResolve(result, tempInputPath);
                }
                
                // Brak JSON w odpowiedzi - ale proces się zakończył, więc pewnie sukces
                console.log('[OpenDrawerRAW] ✅ Proces zakończony bez JSON - zakładam sukces');
                safeResolve({ success: true }, tempInputPath);
            } catch (e) {
                console.error(`[OpenDrawerRAW] ❌ Wyjątek podczas parsowania:`, e);
                // Parsowanie się nie udało ale proces się zakończył - prawdopodobnie sukces
                safeResolve({ success: true, warning: 'Nie udało się sparsować odpowiedzi' }, tempInputPath);
            }
        });
    });
}

module.exports = { openDrawer };
