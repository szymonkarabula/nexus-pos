/**
 * Skrypt do uruchamiania agenta w trybie deweloperskim
 * Uruchamia nexus-agent.js bezpośrednio (bez Electron)
 */

const { spawn } = require('child_process');
const path = require('path');

console.log('[StartAgent] 🚀 Uruchamianie Nexus Agent w trybie DEV...');

const nodePath = process.execPath; // node.exe
const agentPath = path.join(__dirname, '..', 'nexus-agent.js');

console.log(`[StartAgent] Node: ${nodePath}`);
console.log(`[StartAgent] Agent: ${agentPath}`);

const agentProcess = spawn(nodePath, [agentPath], {
    stdio: 'inherit',
    shell: true,
    cwd: path.join(__dirname, '..')
});

agentProcess.on('close', (code) => {
    console.log(`[StartAgent] Agent zakończony z kodem: ${code}`);
    process.exit(code);
});

agentProcess.on('error', (error) => {
    console.error('[StartAgent] ❌ Błąd uruchamiania agenta:', error);
    process.exit(1);
});
