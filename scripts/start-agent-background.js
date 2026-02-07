/**
 * Skrypt do uruchamiania agenta w tle (niezależnie od Nexusa)
 * Uruchamia się jako osobny proces Node.js, który działa nawet gdy Nexus jest wyłączony
 */

const { spawn, exec } = require('child_process');
const path = require('path');
const fs = require('fs');

console.log('[StartAgentBackground] 🚀 Uruchamianie Nexus Agent w tle (niezależnie od Nexusa)...');

const nodePath = process.execPath; // node.exe
const agentPath = path.join(__dirname, '..', 'nexus-agent.js');

console.log(`[StartAgentBackground] Node: ${nodePath}`);
console.log(`[StartAgentBackground] Agent: ${agentPath}`);

// Sprawdź czy agent już działa
const lockFile = path.join(require('os').homedir(), 'AppData', 'Roaming', 'nexus-pos', 'agent.lock');
if (fs.existsSync(lockFile)) {
    try {
        const lockPid = parseInt(fs.readFileSync(lockFile, 'utf8').trim());
        // Sprawdź czy proces istnieje
        try {
            process.kill(lockPid, 0); // Sprawdź czy proces istnieje (nie zabija)
            console.log(`[StartAgentBackground] ⚠️ Agent już działa (PID: ${lockPid}). Pomijam uruchomienie.`);
            process.exit(0);
        } catch (e) {
            // Proces nie istnieje, usuń stary lock
            fs.unlinkSync(lockFile);
            console.log(`[StartAgentBackground] Usunięto stary lock file.`);
        }
    } catch (e) {
        console.warn(`[StartAgentBackground] Błąd sprawdzania lock: ${e.message}`);
    }
}

// Uruchom agenta jako całkowicie niezależny proces
// W Windows: użyj `start /MIN` aby proces był niezależny ale z możliwością logów
if (process.platform === 'win32') {
    // Użyj `start /MIN` - uruchomi w zminimalizowanym oknie (można zobaczyć logi)
    // Lub użyj VBScript do uruchomienia w tle z logami do pliku
    const vbsScript = `
Set WshShell = CreateObject("WScript.Shell")
WshShell.Run "cmd /c ""${nodePath}"" ""${agentPath}"" > ""${path.join(__dirname, '..', 'agent_console.log')}"" 2>&1", 0, False
Set WshShell = Nothing
    `.trim();
    
    const vbsPath = path.join(__dirname, '..', 'start-agent-temp.vbs');
    fs.writeFileSync(vbsPath, vbsScript);
    
    // Uruchom przez VBScript - proces będzie niezależny
    exec(`cscript //nologo "${vbsPath}"`, {
        cwd: path.join(__dirname, '..'),
        windowsHide: true
    }, (error) => {
        // Usuń tymczasowy VBS
        setTimeout(() => {
            try {
                fs.unlinkSync(vbsPath);
            } catch (e) {}
        }, 2000);
        
        if (error) {
            console.error(`[StartAgentBackground] ❌ Błąd uruchamiania: ${error.message}`);
            // Fallback: użyj start /MIN
            const cmd = `start /MIN "" "${nodePath}" "${agentPath}"`;
            exec(cmd, { cwd: path.join(__dirname, '..'), windowsHide: true });
        }
        console.log(`[StartAgentBackground] ✅ Agent uruchomiony jako niezależny proces`);
        console.log(`[StartAgentBackground] Agent będzie działał nawet gdy Nexus POS zostanie zamknięty.`);
        console.log(`[StartAgentBackground] Logi: agent_console.log`);
    });
    
    // Uruchom też tray icon helper (Electron)
    try {
        const electronPath = require('electron');
        const trayScriptPath = path.join(__dirname, '..', 'agent-tray.js');
        if (fs.existsSync(trayScriptPath)) {
            setTimeout(() => {
                const trayProcess = spawn(electronPath, [trayScriptPath], {
                    detached: true,
                    stdio: 'ignore',
                    windowsHide: true,
                    cwd: path.join(__dirname, '..')
                });
                trayProcess.unref();
                console.log(`[StartAgentBackground] ✅ Tray icon helper uruchomiony (PID: ${trayProcess.pid})`);
            }, 1000);
        }
    } catch (e) {
        console.warn(`[StartAgentBackground] ⚠️ Nie można uruchomić tray icon: ${e.message}`);
    }
    
    // Poczekaj chwilę, aby proces się uruchomił
    setTimeout(() => {
        process.exit(0);
    }, 2000);
} else {
    // W Linux/Mac użyj standardowego spawn z detached
    const agentProcess = spawn(nodePath, [agentPath], {
        detached: true,
        stdio: ['ignore', 'ignore', 'ignore'],
        shell: false,
        cwd: path.join(__dirname, '..')
    });
    agentProcess.unref();
    console.log(`[StartAgentBackground] ✅ Agent uruchomiony jako niezależny proces (PID: ${agentProcess.pid})`);
    console.log(`[StartAgentBackground] Agent będzie działał nawet gdy Nexus POS zostanie zamknięty.`);
    process.exit(0);
}
