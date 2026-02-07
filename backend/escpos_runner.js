const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');
const { app } = require('electron');

async function print(printData, db, counters) {
    console.log('--- [CMD -> ESC/POS RUNNER] START ---');

    return new Promise((resolve) => {
        // Szukaj pliku .exe w różnych lokalizacjach
        // W spakowanej aplikacji (asar) pliki binarne są w extraResources
        let cppExecutable = null;
        
        // 1. Najpierw sprawdź extraResources (dla spakowanej aplikacji)
        if (process.resourcesPath) {
            const extraResourcesPath = path.join(process.resourcesPath, 'backend', 'paragon_niefiskalny_cpp.exe');
            console.log(`[CMD RUNNER] Sprawdzam extraResources: ${extraResourcesPath}`);
            if (fs.existsSync(extraResourcesPath)) {
                cppExecutable = extraResourcesPath;
                console.log(`[CMD RUNNER] Znaleziono C++ exe w extraResources`);
            }
        }
        
        // 2. Jeśli nie znaleziono, sprawdź lokalnie (tryb dev npm start)
        if (!cppExecutable) {
            const localPath = path.join(__dirname, 'paragon_niefiskalny_cpp.exe');
            console.log(`[CMD RUNNER] Sprawdzam lokalnie: ${localPath}`);
            if (fs.existsSync(localPath)) {
                cppExecutable = localPath;
                console.log(`[CMD RUNNER] Znaleziono C++ exe lokalnie`);
            }
        }
        
        const pythonScript = path.join(__dirname, 'paragon_niefiskalny.py');

        // === DODANIE DANYCH DEMO DO SETTINGS (dla trybu demo i paragonów niefiskalnych) ===
        // Funkcja pomocnicza do wykrywania trybu demo
        function isDemoModeEscposRunner() {
            try {
                let demoModePath;
                if (process.resourcesPath) {
                    // Sprawdź w ukrytej lokalizacji
                    demoModePath = path.join(process.resourcesPath, 'app', 'config', 'app_config_v2.dat');
                    // Dla kompatybilności sprawdź też starą lokalizację
                    if (!fs.existsSync(demoModePath)) {
                        demoModePath = path.join(process.resourcesPath, 'demo-mode.json');
                    }
                } else {
                    demoModePath = path.join(__dirname, '..', 'demo-mode.json');
                }
                if (fs.existsSync(demoModePath)) {
                    const demoModeContent = fs.readFileSync(demoModePath, 'utf8');
                    const demoModeJson = JSON.parse(demoModeContent);
                    return demoModeJson.isDemo === true;
                }
                return false;
            } catch (error) {
                return false;
            }
        }
        
        // Jeśli jest tryb demo i paragon niefiskalny, zmień tylko BGO na "XYZ 123456"
        // Logo pozostaje takie samo jak w pełnej wersji (używamy rzeczywistych danych firmy)
        if (isDemoModeEscposRunner() && printData.transaction && !printData.transaction.isFiscal) {
            // Upewnij się, że struktura settings istnieje
            if (!printData.settings.fiscal) {
                printData.settings.fiscal = {};
            }
            if (!printData.settings.fiscal.companyData) {
                printData.settings.fiscal.companyData = {};
            }
            // Zmień tylko BGO na "XYZ 123456", reszta danych (w tym logo) pozostaje bez zmian
            printData.settings.fiscal.companyData.bgoNumber = "XYZ 123456";
        }
        // === KONIEC DODAWANIA DANYCH DEMO ===
        
        // Dla pliku tymczasowego użyj folderu userData (zawsze zapisywalny)
        const tempDir = app.getPath('userData');
        const tempInputPath = path.join(tempDir, 'temp_print_data.json');
        const payload = JSON.stringify({
            printData,
            counters
        });

        try {
            fs.writeFileSync(tempInputPath, payload, 'utf8');
            console.log(`[CMD RUNNER] Dane zapisane do: ${tempInputPath}`);
        } catch (e) {
            return resolve({ success: false, error: `Błąd zapisu pliku danych: ${e.message}` });
        }

        const useCpp = cppExecutable && fs.existsSync(cppExecutable);
        let child;
        let descriptor = '';

        if (useCpp) {
            descriptor = 'C++';
            console.log(`[CMD RUNNER] Uruchamiam: ${cppExecutable} ${tempInputPath}`);
            child = spawn(cppExecutable, [tempInputPath], {
                windowsHide: true
            });
        } else if (fs.existsSync(pythonScript)) {
            descriptor = 'Python';
            console.log(`[CMD RUNNER] Uruchamiam: python "${pythonScript}" "${tempInputPath}"`);
            child = spawn('python', [pythonScript, tempInputPath], {
                windowsHide: true
            });
        } else {
            try { if (fs.existsSync(tempInputPath)) fs.unlinkSync(tempInputPath); } catch (_) {}
            return resolve({ success: false, error: 'Brak narzędzia do wydruku (C++ oraz Python).' });
        }

        let outputData = '';
        let errorData = '';

        child.stdout.on('data', (data) => { outputData += data.toString(); });
        child.stderr.on('data', (data) => {
            const str = data.toString();
            console.error(`[${descriptor} LOG]: ${str}`);
            errorData += str;
        });

        child.on('close', (code) => {
            console.log(`[CMD RUNNER] Proces ${descriptor} zakończony kodem: ${code}`);
            try { if (fs.existsSync(tempInputPath)) fs.unlinkSync(tempInputPath); } catch (_) {}

            if (code !== 0) {
                return resolve({ success: false, error: `Błąd procesu ${descriptor} (kod ${code}).` });
            }

            try {
                const start = outputData.indexOf('{');
                const end = outputData.lastIndexOf('}');
                if (start !== -1 && end !== -1) {
                    const result = JSON.parse(outputData.substring(start, end + 1));
                    return resolve(result);
                }
                console.error('[CMD RUNNER] RAW OUTPUT:', outputData);
                resolve({ success: false, error: `Błąd parsowania odpowiedzi (${descriptor}).` });
            } catch (e) {
                resolve({ success: false, error: `Wyjątek podczas parsowania (${descriptor}): ${e.message}` });
            }
        });
    });
}

module.exports = { print };