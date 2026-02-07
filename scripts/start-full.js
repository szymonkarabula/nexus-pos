// Skrypt do uruchamiania aplikacji w trybie pełnym (nie demo)
const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');
const os = require('os');

// Usuń zmienną środowiskową dla trybu demo (jeśli była ustawiona)
delete process.env.DEMO_BUILD_FLAG;

// Usuń plik demo-mode.json jeśli istnieje (dla trybu dev)
const demoModePath = path.join(__dirname, '..', 'demo-mode.json');
if (fs.existsSync(demoModePath)) {
    console.log('[StartFull] Usuwanie pliku demo-mode.json...');
    try {
        fs.unlinkSync(demoModePath);
        console.log('[StartFull] ✓ Usunięto demo-mode.json');
    } catch (error) {
        console.error('[StartFull] Błąd usuwania demo-mode.json:', error.message);
    }
}

// Uruchom electron bez trybu demo
console.log('[StartFull] Uruchamianie aplikacji w trybie PEŁNYM...');

// Uruchom agenta w tle jako niezależny proces (tylko w trybie DEV)
// Agent musi działać niezależnie od Nexusa - uruchomimy go przez .bat w osobnym oknie CMD
console.log('[StartFull] Sprawdzanie i uruchamianie Nexus Agent (niezależnie od Nexusa)...');

const agentBatPath = path.join(__dirname, '..', 'start-agent-standalone.bat');

// Sprawdź czy plik .bat istnieje
if (!fs.existsSync(agentBatPath)) {
    console.error(`[StartFull] ❌ Plik start-agent-standalone.bat nie istnieje: ${agentBatPath}`);
    console.error('[StartFull] ⚠️ Agent nie zostanie uruchomiony automatycznie');
} else {
    // Sprawdź czy agent już działa (używając lock file)
    const lockFile = path.join(os.homedir(), 'AppData', 'Roaming', 'nexus-pos', 'agent.lock');
    let agentAlreadyRunning = false;
    
    if (fs.existsSync(lockFile)) {
        try {
            const lockContent = fs.readFileSync(lockFile, 'utf8').trim();
            const lockPid = parseInt(lockContent);
            if (!isNaN(lockPid)) {
                // Sprawdź czy proces o tym PID istnieje
                try {
                    process.kill(lockPid, 0); // Signal 0 sprawdza czy proces istnieje
                    agentAlreadyRunning = true;
                    console.log(`[StartFull] ✅ Agent już działa (PID: ${lockPid}) - pomijam uruchomienie`);
                } catch (e) {
                    // Proces nie istnieje - stary lock file, usuniemy go
                    console.log('[StartFull] ⚠️ Stary lock file znaleziony - usuwam...');
                    try {
                        fs.unlinkSync(lockFile);
                    } catch (e) {}
                }
            }
        } catch (e) {
            // Błąd odczytu lock file - ignoruj
        }
    }
    
    if (!agentAlreadyRunning) {
        console.log('[StartFull] Uruchamianie agenta w osobnym oknie CMD (niezależnie od Nexusa)...');
        console.log('[StartFull] 💡 Agent uruchomi się w osobnym oknie CMD - będzie widoczny!');
        console.log('[StartFull] 💡 Agent będzie działał nawet gdy Nexus się zamknie');
        
        // Uruchom agenta BEZPOŚREDNIO przez node.exe - nie przez bat
        // To zapewnia że agent jest całkowicie niezależny od procesu Nexusa
        const normalizedBatPath = agentBatPath.replace(/\//g, '\\');
        const agentJsPath = path.join(__dirname, '..', 'nexus-agent.js').replace(/\//g, '\\');
        const agentDir = path.dirname(agentJsPath);
        
        // Utwórz VBScript który uruchamia node.exe BEZPOŚREDNIO (nie przez cmd /c)
        // Dzięki temu agent nie jest związany z konsolą Nexusa
        const vbsContent = `Set WshShell = CreateObject("WScript.Shell")
WshShell.CurrentDirectory = "${agentDir.replace(/\\/g, '\\\\')}"
WshShell.Run "node.exe ""${agentJsPath.replace(/\\/g, '\\\\')}""", 0, False
Set WshShell = Nothing`;
        const vbsPath = path.join(os.tmpdir(), 'start_agent_bat_hidden.vbs');
        
        try {
            fs.writeFileSync(vbsPath, vbsContent);
            // Użyj wscript.exe (nie cscript) - całkowicie bezgłośne uruchomienie
            const vbsProcess = spawn('wscript.exe', ['//nologo', vbsPath], {
                detached: true,
                stdio: 'ignore',
                shell: false,
                windowsHide: true
            });
            vbsProcess.unref();
            
            // Usuń VBScript po chwili
            setTimeout(() => {
                try {
                    fs.unlinkSync(vbsPath);
                } catch (e) {}
            }, 2000);
        } catch (e) {
            console.error('[StartFull] Błąd uruchamiania agenta przez VBScript:', e.message);
            // Fallback: użyj zwykłego start /MIN
            const batProcess = spawn('cmd.exe', ['/c', 'start', '/MIN', 'Nexus Agent', normalizedBatPath], {
                detached: true,
                stdio: 'ignore',
                shell: false,
                windowsHide: true,
                cwd: path.dirname(agentBatPath)
            });
            batProcess.unref();
        }
        
        console.log('[StartFull] ✅ Komenda uruchomienia agenta wysłana');
        console.log('[StartFull] 💡 Sprawdź osobne okno CMD z logami agenta');
    }
}


// Agent już uruchomiony - logi będą widoczne w konsoli poniżej

const electronPath = require('electron');
const appPath = path.join(__dirname, '..');

const electronProcess = spawn(electronPath, [appPath], {
    env: process.env,
    stdio: 'inherit',
    shell: true
});

electronProcess.on('close', (code) => {
    console.log(`[StartFull] Aplikacja zakończona z kodem: ${code}`);
    process.exit(code);
});

electronProcess.on('error', (error) => {
    console.error('[StartFull] Błąd uruchamiania:', error);
    process.exit(1);
});






