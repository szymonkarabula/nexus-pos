const { exec } = require('child_process');

const PortEnable = (() => {
    /**
     * Włącza urządzenie PnP w systemie Windows za pomocą PowerShell.
     * Wymaga uprawnień administratora.
     * @param {string} instanceId - Identyfikator instancji urządzenia (PnP ID).
     * @returns {Promise<{success: boolean, message: string}>}
     */
    const enable = (instanceId) => new Promise((resolve, reject) => {
        if (!instanceId) {
            return reject(new Error("Nie podano identyfikatora instancji urządzenia (PnP ID)."));
        }

        console.log(`[PortEnable] Próba włączenia urządzenia o PnP ID: ${instanceId}`);

        // Polecenie PowerShell, które pobiera urządzenie po jego InstanceId, a następnie je włącza.
        // -Confirm:$false zapobiega wyświetlaniu monitu o potwierdzenie.
        const command = `powershell.exe -ExecutionPolicy Bypass -Command "Get-PnpDevice -InstanceId '${instanceId}' | Enable-PnpDevice -Confirm:$false"`;

        exec(command, (error, stdout, stderr) => {
            if (error) {
                console.error(`[PortEnable] Błąd wykonania polecenia PowerShell: ${error.message}`);
                return reject(new Error(`Błąd PowerShell: ${error.message}`));
            }
            if (stderr) {
                // Stderr może zawierać ostrzeżenia, które nie są krytycznymi błędami, np. jeśli urządzenie było już włączone.
                console.warn(`[PortEnable] Ostrzeżenie PowerShell: ${stderr}`);
            }

            console.log(`[PortEnable] Polecenie włączenia dla ${instanceId} wykonane. Odpowiedź: ${stdout.trim()}`);
            resolve({ success: true, message: `Urządzenie ${instanceId} zostało włączone.` });
        });
    });

    return {
        enable
    };
})();

module.exports = PortEnable;