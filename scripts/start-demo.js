// Skrypt do uruchamiania aplikacji w trybie demo
const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');

// Ustaw zmienną środowiskową dla trybu demo
process.env.DEMO_BUILD_FLAG = 'DEMO_BUILD_2025_SECURE';

// Upewnij się, że plik demo-mode.json istnieje (dla trybu dev)
const demoModePath = path.join(__dirname, '..', 'demo-mode.json');
if (!fs.existsSync(demoModePath)) {
    console.log('[StartDemo] Tworzenie pliku demo-mode.json...');
    const demoModeJson = { isDemo: true };
    fs.writeFileSync(demoModePath, JSON.stringify(demoModeJson, null, 2), 'utf8');
    console.log('[StartDemo] ✓ Utworzono demo-mode.json');
}

// Uruchom electron z ustawioną zmienną środowiskową
console.log('[StartDemo] Uruchamianie aplikacji w trybie DEMO...');
console.log('[StartDemo] DEMO_BUILD_FLAG =', process.env.DEMO_BUILD_FLAG);

const electronPath = require('electron');
const appPath = path.join(__dirname, '..');

const electronProcess = spawn(electronPath, [appPath], {
    env: process.env,
    stdio: 'inherit',
    shell: true
});

electronProcess.on('close', (code) => {
    console.log(`[StartDemo] Aplikacja zakończona z kodem: ${code}`);
    process.exit(code);
});

electronProcess.on('error', (error) => {
    console.error('[StartDemo] Błąd uruchamiania:', error);
    process.exit(1);
});






