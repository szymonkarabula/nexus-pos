// Plik: NOVITUS_FISCALCOMMANDS/port_reset.js
// ---> OSTATECZNA, AGRESYWNA WERSJA RESETOWANIA <---

const { exec } = require('child_process');

const PortReset = (() => {

    const executePowerShell = (command) => {
        return new Promise((resolve, reject) => {
            // Używamy opcji -NoProfile, aby przyspieszyć uruchomienie i uniknąć konfliktów
            const fullCommand = `powershell.exe -NoProfile -ExecutionPolicy Bypass -Command "${command}"`;
            
            exec(fullCommand, (error, stdout, stderr) => {
                if (error) {
                    console.error(`[PowerShell Error] Błąd wykonania polecenia: ${command}`, error);
                    return reject(new Error(`Błąd PowerShell: ${stderr || error.message}`));
                }
                if (stderr) {
                    console.warn(`[PowerShell Warning] Ostrzeżenie dla polecenia: ${command}`, stderr);
                }
                resolve(stdout.trim());
            });
        });
    };

    const reset = async (deviceInstanceId) => {
        console.log(`[PortReset] Rozpoczynam AGRESYWNĄ sekwencję resetu dla urządzenia: ${deviceInstanceId}`);

        try {
            // Krok 1: Wyłącz urządzenie
            console.log(`[PortReset] Krok 1/4: Wyłączanie urządzenia...`);
            await executePowerShell(`Disable-PnpDevice -InstanceId '${deviceInstanceId}' -Confirm:$false`);
            console.log(`[PortReset] Urządzenie wyłączone.`);

            // Krok 2: Dłuższa pauza na przetworzenie
            console.log(`[PortReset] Krok 2/4: Oczekiwanie 3 sekundy...`);
            await new Promise(resolve => setTimeout(resolve, 1000));

            // Krok 3: Włącz urządzenie z powrotem
            console.log(`[PortReset] Krok 3/4: Włączanie urządzenia...`);
            await executePowerShell(`Enable-PnpDevice -InstanceId '${deviceInstanceId}' -Confirm:$false`);
            console.log(`[PortReset] Urządzenie włączone.`);

            // Krok 4: Krótka pauza na inicjalizację sterownika
            console.log(`[PortReset] Krok 4/4: Oczekiwanie 1 sekundy na stabilizację sterownika...`);
            await new Promise(resolve => setTimeout(resolve, 1000));
            
            console.log(`[PortReset] Sekwencja resetu zakończona pomyślnie dla ${deviceInstanceId}.`);
            return { success: true };

        } catch (error) {
            console.error(`[PortReset] KRYTYCZNY BŁĄD podczas resetu urządzenia ${deviceInstanceId}:`, error);
            throw new Error(`Nie udało się zresetować sterownika urządzenia. Błąd: ${error.message}. Spróbuj ponownie uruchomić aplikację z uprawnieniami administratora.`);
        }
    };

    return { reset };
})();

module.exports = PortReset;