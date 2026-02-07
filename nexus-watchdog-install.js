/**
 * Nexus POS Watchdog - Windows Service Installer
 * 
 * Instaluje watchdog jako usługę Windows, która uruchamia się automatycznie
 * po starcie systemu i działa w tle.
 * 
 * Użycie:
 * - Instalacja:   node nexus-watchdog-install.js install
 * - Deinstalacja: node nexus-watchdog-install.js uninstall
 * - Status:       node nexus-watchdog-install.js status
 */

const Service = require('node-windows').Service;
const path = require('path');

const svc = new Service({
    name: 'Nexus POS Watchdog',
    description: 'Serwis monitorujący i uruchamiający Nexus POS na żądanie z chmury',
    script: path.join(__dirname, 'nexus-watchdog.js'),
    nodeOptions: [],
    workingDirectory: __dirname,
    allowServiceLogon: true
});

const action = process.argv[2] || 'status';

svc.on('install', () => {
    console.log('✅ Usługa zainstalowana pomyślnie!');
    console.log('   Uruchamianie usługi...');
    svc.start();
});

svc.on('alreadyinstalled', () => {
    console.log('ℹ️  Usługa jest już zainstalowana.');
});

svc.on('start', () => {
    console.log('✅ Usługa uruchomiona!');
});

svc.on('stop', () => {
    console.log('⏹️  Usługa zatrzymana.');
});

svc.on('uninstall', () => {
    console.log('✅ Usługa odinstalowana.');
});

svc.on('alreadyuninstalled', () => {
    console.log('ℹ️  Usługa nie jest zainstalowana.');
});

svc.on('error', (err) => {
    console.error('❌ Błąd:', err);
});

switch (action) {
    case 'install':
        console.log('📦 Instalowanie usługi Nexus POS Watchdog...');
        console.log('   (Może wymagać uprawnień administratora)');
        svc.install();
        break;
        
    case 'uninstall':
        console.log('🗑️  Odinstalowywanie usługi...');
        svc.uninstall();
        break;
        
    case 'start':
        console.log('▶️  Uruchamianie usługi...');
        svc.start();
        break;
        
    case 'stop':
        console.log('⏹️  Zatrzymywanie usługi...');
        svc.stop();
        break;
        
    case 'restart':
        console.log('🔄 Restartowanie usługi...');
        svc.stop();
        setTimeout(() => svc.start(), 2000);
        break;
        
    case 'status':
    default:
        console.log('='.repeat(50));
        console.log('  Nexus POS Watchdog - Windows Service Manager');
        console.log('='.repeat(50));
        console.log('');
        console.log('Użycie:');
        console.log('  node nexus-watchdog-install.js [akcja]');
        console.log('');
        console.log('Dostępne akcje:');
        console.log('  install   - Zainstaluj jako usługę Windows');
        console.log('  uninstall - Odinstaluj usługę');
        console.log('  start     - Uruchom usługę');
        console.log('  stop      - Zatrzymaj usługę');
        console.log('  restart   - Zrestartuj usługę');
        console.log('  status    - Pokaż tę pomoc');
        console.log('');
        console.log('Wymagania:');
        console.log('  - npm install node-windows (globalnie lub lokalnie)');
        console.log('  - Uprawnienia administratora');
        console.log('');
        break;
}

