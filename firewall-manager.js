// Plik: firewall-manager.js (NOWA WERSJA)

const { exec } = require('child_process');

const RULE_NAME = "NEXUS POS Serwer Wydruku";

function checkFirewallRuleExists(port) {
    return new Promise((resolve) => {
        const command = `netsh advfirewall firewall show rule name="${RULE_NAME}" verbose | find "LocalPort:    ${port}"`;
        exec(command, (error) => {
            resolve(!error);
        });
    });
}

function addFirewallRule(port) {
    return new Promise((resolve, reject) => {
        console.log(`[Firewall] Próba dodania reguły zapory "${RULE_NAME}" dla portu ${port}...`);
        const command = `netsh advfirewall firewall add rule name="${RULE_NAME}" dir=in action=allow protocol=TCP localport=${port}`;
        
        exec(command, (error, stdout, stderr) => {
            if (error) {
                const errorMessage = `Nie udało się dodać reguły zapory: ${stderr || error.message}`;
                console.error(`[Firewall] Błąd: ${errorMessage}`);
                return reject(new Error(errorMessage));
            }
            console.log(`[Firewall] Reguła zapory "${RULE_NAME}" została pomyślnie dodana.`);
            resolve();
        });
    });
}

async function ensureFirewallRule(port) {
    try {
        const ruleExists = await checkFirewallRuleExists(port);
        if (ruleExists) {
            console.log(`[Firewall] Reguła dla portu ${port} już istnieje. Pomijanie.`);
        } else {
            console.log(`[Firewall] Reguła dla portu ${port} nie znaleziona. Próba utworzenia...`);
            await addFirewallRule(port);
        }
    } catch (error) {
        console.error('[Firewall] Błąd konfiguracji reguły zapory:', error);
    }
}

module.exports = {
    ensureFirewallRule
};