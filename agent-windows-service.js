/**
 * Windows Service Installer dla Nexus Agent
 * Instaluje agenta jako Windows Service dla autostartu z systemem
 */

const Service = require('node-windows').Service;
const path = require('path');
const fs = require('fs');

// Ścieżka do skryptu agenta
const scriptPath = path.join(__dirname, 'nexus-agent.js');
const nodePath = process.execPath;

// Sprawdź czy skrypt istnieje
if (!fs.existsSync(scriptPath)) {
    console.error(`❌ Plik ${scriptPath} nie istnieje!`);
    process.exit(1);
}

// Utwórz service
const svc = new Service({
    name: 'Nexus Agent',
    description: 'Nexus POS Agent - System zarządzania i zdalnego dostępu',
    script: scriptPath,
    nodeOptions: [
        '--max_old_space_size=4096'
    ],
    env: [
        {
            name: 'NODE_ENV',
            value: 'production'
        }
    ]
});

// Eventy
svc.on('install', () => {
    console.log('✅ Nexus Agent zainstalowany jako Windows Service');
    console.log('🚀 Uruchamianie serwisu...');
    svc.start();
});

svc.on('start', () => {
    console.log('✅ Nexus Agent uruchomiony');
});

svc.on('stop', () => {
    console.log('⏹️ Nexus Agent zatrzymany');
});

svc.on('uninstall', () => {
    console.log('✅ Nexus Agent odinstalowany');
});

svc.on('error', (err) => {
    console.error('❌ Błąd serwisu:', err);
});

// Sprawdź argumenty
const args = process.argv.slice(2);
const command = args[0];

if (command === 'install') {
    console.log('📦 Instalowanie Nexus Agent jako Windows Service...');
    console.log(`   Skrypt: ${scriptPath}`);
    console.log(`   Node: ${nodePath}`);
    svc.install();
} else if (command === 'uninstall') {
    console.log('🗑️ Odinstalowywanie Nexus Agent...');
    svc.uninstall();
} else if (command === 'start') {
    console.log('🚀 Uruchamianie Nexus Agent...');
    svc.start();
} else if (command === 'stop') {
    console.log('⏹️ Zatrzymywanie Nexus Agent...');
    svc.stop();
} else {
    console.log('Użycie:');
    console.log('  node agent-windows-service.js install   - Zainstaluj jako Windows Service');
    console.log('  node agent-windows-service.js uninstall - Odinstaluj Windows Service');
    console.log('  node agent-windows-service.js start     - Uruchom serwis');
    console.log('  node agent-windows-service.js stop      - Zatrzymaj serwis');
}
