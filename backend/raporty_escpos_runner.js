/**
 * Moduł do obsługi wydruku raportów wysokiej jakości przez ESC/POS (C++)
 * Uruchamia raporty_cpp.exe z danymi raportu i zwraca wynik
 */

const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');
const { app } = require('electron');

/**
 * Drukuje raport za pomocą C++ ESC/POS
 * @param {Object} reportObject - Obiekt z danymi raportu (type, settings, oraz dane specyficzne dla typu)
 * @param {Object} db - Instancja bazy danych do pobierania liczników
 * @param {Object} counters - Obiekt z aktualnymi licznikami (receiptCounter)
 * @returns {Promise<Object>} - Wynik drukowania { success: boolean, error?: string, newReceiptCounter?: number }
 */
async function print(reportObject, db, counters = {}) {
    console.log('[raporty_escpos_runner] Rozpoczynam drukowanie raportu ESC/POS (C++)...');
    console.log('[raporty_escpos_runner] Typ raportu:', reportObject.type);

    return new Promise((resolve) => {
        try {
            // Szukamy pliku wykonywalnego C++
            let cppExecutable = null;

            // Najpierw sprawdź w extraResources (dla spakowanej aplikacji)
            if (process.resourcesPath) {
                const extraResourcesPath = path.join(process.resourcesPath, 'backend', 'raporty_cpp.exe');
                console.log('[raporty_escpos_runner] Sprawdzam extraResources:', extraResourcesPath);
                if (fs.existsSync(extraResourcesPath)) {
                    cppExecutable = extraResourcesPath;
                    console.log('[raporty_escpos_runner] Znaleziono exe w extraResources');
                }
            }

            // Jeśli nie znaleziono, sprawdź lokalnie (dla trybu deweloperskiego)
            if (!cppExecutable) {
                const localPath = path.join(__dirname, 'raporty_cpp.exe');
                console.log('[raporty_escpos_runner] Sprawdzam lokalnie:', localPath);
                if (fs.existsSync(localPath)) {
                    cppExecutable = localPath;
                    console.log('[raporty_escpos_runner] Znaleziono exe lokalnie');
                }
            }

            // Jeśli nie znaleziono pliku exe, zwróć błąd
            if (!cppExecutable || !fs.existsSync(cppExecutable)) {
                console.error('[raporty_escpos_runner] Nie znaleziono pliku raporty_cpp.exe!');
                return resolve({ 
                    success: false, 
                    error: 'Nie znaleziono pliku raporty_cpp.exe. Upewnij się, że plik został skompilowany.' 
                });
            }

            console.log('[raporty_escpos_runner] Używam exe:', cppExecutable);

            // === DODANIE DANYCH DEMO DO SETTINGS (dla trybu demo) ===
            // Funkcja pomocnicza do wykrywania trybu demo
            function isDemoModeRaporty() {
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
            
            // Jeśli jest tryb demo, zastąp dane firmy danymi demo (dla raportów też)
            const settingsCopy = JSON.parse(JSON.stringify(reportObject.settings || {}));
            if (isDemoModeRaporty()) {
                const demoCompanyData = {
                    name: "wersja demonstracyjna",
                    address: "ul demonstracyjna",
                    nip: "000 000 000",
                    owner: "",
                    bdo: "",
                    bgoNumber: ""
                };
                
                // Zastąp dane firmy w settings
                if (!settingsCopy.fiscal) {
                    settingsCopy.fiscal = {};
                }
                if (!settingsCopy.fiscal.companyData) {
                    settingsCopy.fiscal.companyData = {};
                }
                // Nadpisz danymi demo
                Object.assign(settingsCopy.fiscal.companyData, demoCompanyData);
            }
            // === KONIEC DODAWANIA DANYCH DEMO ===

            // Przygotowujemy dane wejściowe dla C++
            const inputData = {
                type: reportObject.type,
                reportData: {},
                settings: settingsCopy,
                receiptCounter: counters.receiptCounter || 0
            };

            // Mapowanie danych w zależności od typu raportu
            switch (reportObject.type) {
                case 'X':
                    inputData.reportData = {
                        shift: reportObject.shift,
                        till: reportObject.till
                    };
                    break;
                case 'X_CLEARING':
                    inputData.reportData = {
                        shift: reportObject.shift,
                        till: reportObject.till,
                        cashCount: reportObject.cashCount
                    };
                    break;
                case 'Z':
                    inputData.reportData = {
                        data: reportObject.data
                    };
                    break;
                case 'OPENING_SHIFT':
                    inputData.reportData = {
                        shiftInfo: reportObject.shiftInfo
                    };
                    break;
                case 'CASH_IN':
                case 'CASH_OUT':
                    inputData.reportData = {
                        operationData: reportObject.operationData
                    };
                    break;
                case 'CASHIER_LOGIN':
                    inputData.reportData = {
                        cashierInfo: reportObject.cashierInfo
                    };
                    break;
                case 'LOGIN':
                    // Mapowanie typu 'LOGIN' na 'CASHIER_LOGIN' dla kompatybilności
                    inputData.type = 'CASHIER_LOGIN';
                    inputData.reportData = {
                        cashierInfo: {
                            name: reportObject.cashierName || 'Kasjer',
                            loginTime: new Date().toISOString(),
                            role: 'kasjer'
                        }
                    };
                    break;
                default:
                    console.error('[raporty_escpos_runner] Nieznany typ raportu:', reportObject.type);
                    return resolve({ success: false, error: `Nieznany typ raportu: ${reportObject.type}` });
            }

            const inputJson = JSON.stringify(inputData);
            console.log('[raporty_escpos_runner] Dane wejściowe przygotowane, rozmiar:', inputJson.length);

            // Zapisujemy dane do pliku tymczasowego (jak w escpos_runner.js)
            const tempDir = app.getPath('userData');
            const tempInputPath = path.join(tempDir, 'temp_report_data.json');
            fs.writeFileSync(tempInputPath, inputJson, 'utf-8');
            console.log('[raporty_escpos_runner] Zapisano dane do:', tempInputPath);

            // Uruchamiamy C++ exe z ścieżką do pliku jako argument
            const child = spawn(cppExecutable, [tempInputPath], {
                windowsHide: true
            });

            let stdout = '';
            let stderr = '';

            child.stdout.on('data', (data) => {
                stdout += data.toString();
            });

            child.stderr.on('data', (data) => {
                stderr += data.toString();
                console.log('[raporty_escpos_runner C++ stderr]', data.toString());
            });

            child.on('error', (error) => {
                console.error('[raporty_escpos_runner] Błąd spawnu:', error.message);
                // Czyścimy plik tymczasowy
                try { fs.unlinkSync(tempInputPath); } catch (e) {}
                resolve({ success: false, error: `Błąd uruchamiania C++: ${error.message}` });
            });

            child.on('close', (code) => {
                console.log('[raporty_escpos_runner] C++ zakończył się z kodem:', code);
                console.log('[raporty_escpos_runner] stdout:', stdout);

                // Czyścimy plik tymczasowy
                try { fs.unlinkSync(tempInputPath); } catch (e) {}

                try {
                    const result = JSON.parse(stdout);

                    if (result.success) {
                        // Aktualizujemy licznik wydruków w bazie danych
                        if (result.newReceiptCounter && db) {
                            try {
                                db.prepare('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)').run('receiptCounter', result.newReceiptCounter);
                                console.log('[raporty_escpos_runner] Zaktualizowano licznik wydruków:', result.newReceiptCounter);
                            } catch (dbError) {
                                console.error('[raporty_escpos_runner] Błąd aktualizacji licznika:', dbError.message);
                            }
                        }
                        resolve({ success: true, newReceiptCounter: result.newReceiptCounter });
                    } else {
                        resolve({ success: false, error: result.error || 'Nieznany błąd C++' });
                    }
                } catch (parseError) {
                    console.error('[raporty_escpos_runner] Błąd parsowania odpowiedzi C++:', parseError.message);
                    console.error('[raporty_escpos_runner] Surowa odpowiedź:', stdout);
                    resolve({ success: false, error: `Błąd parsowania odpowiedzi C++: ${stdout || 'Brak odpowiedzi'}` });
                }
            });

        } catch (error) {
            console.error('[raporty_escpos_runner] Krytyczny błąd:', error.message);
            resolve({ success: false, error: error.message });
        }
    });
}

module.exports = {
    print
};

