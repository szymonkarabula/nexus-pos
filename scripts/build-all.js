/**
 * ================================================
 * SKRYPT: Build All (x64 + x32)
 * ================================================
 * Buduje jednocześnie obie wersje instalatorów:
 * - NEXUS POS SETUP [wersja]-64bit.exe
 * - NEXUS POS SETUP [wersja]-32bit.exe
 */

const path = require('path');
const fs = require('fs');
const { execFileSync, spawn } = require('child_process');
const os = require('os');

const COLORS = {
    reset: '\x1b[0m',
    bright: '\x1b[1m',
    green: '\x1b[32m',
    yellow: '\x1b[33m',
    red: '\x1b[31m',
    cyan: '\x1b[36m',
    magenta: '\x1b[35m'
};

function log(message, type = 'info') {
    const prefix = '[BuildAll]';
    switch (type) {
        case 'success':
            console.log(`${COLORS.green}${prefix} ✅ ${message}${COLORS.reset}`);
            break;
        case 'error':
            console.log(`${COLORS.red}${prefix} ❌ ${message}${COLORS.reset}`);
            break;
        case 'warning':
            console.log(`${COLORS.yellow}${prefix} ⚠️ ${message}${COLORS.reset}`);
            break;
        case 'header':
            console.log(`\n${COLORS.cyan}${COLORS.bright}${'='.repeat(60)}${COLORS.reset}`);
            console.log(`${COLORS.cyan}${COLORS.bright}${prefix} ${message}${COLORS.reset}`);
            console.log(`${COLORS.cyan}${COLORS.bright}${'='.repeat(60)}${COLORS.reset}\n`);
            break;
        case 'step':
            console.log(`${COLORS.magenta}${prefix} 📦 ${message}${COLORS.reset}`);
            break;
        default:
            console.log(`${prefix} ${message}`);
    }
}

function runBin(binName, args = []) {
    const binPath = path.resolve(
        __dirname,
        '..',
        'node_modules',
        '.bin',
        process.platform === 'win32' ? `${binName}.cmd` : binName
    );

    log(`Uruchamiam: ${binPath} ${args.join(' ')}`);
    execFileSync(binPath, args, { stdio: 'inherit', shell: process.platform === 'win32' });
}

function ensureRustDeskFiles() {
    const rustdeskDir = path.join(__dirname, '..', 'rustdesk');
    const rustdeskExe = path.join(rustdeskDir, 'rustdesk.exe');

    if (fs.existsSync(rustdeskExe)) {
        log('Plik RustDesk już istnieje', 'success');
        return true;
    }

    log('Plik RustDesk nie znaleziony. Uruchom: npm run download-rustdesk', 'warning');
    return false;
}

function cleanCache() {
    log('Czyszczenie cache modułów natywnych...', 'step');
    const nodeGypCachePath = path.join(os.homedir(), '.electron-gyp');
    if (fs.existsSync(nodeGypCachePath)) {
        try {
            fs.rmSync(nodeGypCachePath, { recursive: true, force: true });
            log('Usunięto cache node-gyp', 'success');
        } catch (err) {
            log(`Nie można usunąć cache: ${err.message}`, 'warning');
        }
    }
}

function buildPostinstall() {
    const postinstallPath = path.join(__dirname, '..', 'build', 'postinstall.exe');
    if (!fs.existsSync(postinstallPath)) {
        log('Budowanie postinstall.exe...', 'step');
        try {
            runBin('pkg', ['postinstall.js', '--targets', 'node18-win-x64', '-o', 'build/postinstall.exe']);
            log('Zbudowano postinstall.exe', 'success');
        } catch (error) {
            log(`Nie udało się zbudować postinstall.exe: ${error.message}`, 'warning');
        }
    } else {
        log('Plik postinstall.exe już istnieje', 'success');
    }
}

async function rebuildModules(arch) {
    log(`Przebudowa modułów natywnych dla ${arch}...`, 'step');
    try {
        const archFlag = arch === 'x64' ? 'x64' : 'ia32';
        runBin('electron-rebuild', ['-f', '-w', '@serialport/bindings-cpp,better-sqlite3,robotjs,usb', `--arch=${archFlag}`]);
        log(`Moduły natywne przebudowane dla ${arch}`, 'success');
    } catch (err) {
        log(`Błąd przebudowy modułów dla ${arch}: ${err.message}`, 'warning');
        log(`Próbuję kontynuować bez przebudowy (moduły mogą już istnieć)...`, 'warning');
        // Nie rzucaj błędu - electron-builder sam przebuduje moduły jeśli potrzeba
    }
}

function modifyPackageJson(arch, isDemoBuild) {
    const packageJsonPath = path.join(__dirname, '..', 'package.json');
    const packageJson = JSON.parse(fs.readFileSync(packageJsonPath, 'utf8'));
    const backup = JSON.stringify(packageJson, null, 2);

    // Ustaw nazwę produktu
    packageJson.build.productName = isDemoBuild ? 'NEXUS POS DEMO' : 'NEXUS POS';
    
    // Włącz npmRebuild
    packageJson.build.npmRebuild = true;

    // Ustaw architekturę
    const archValue = arch === 'x64' ? 'x64' : 'ia32';
    packageJson.build.win = {
        icon: 'nexus.ico',
        target: [
            {
                target: 'nsis',
                arch: [archValue]
            }
        ],
        requestedExecutionLevel: 'requireAdministrator'
    };

    // Ustaw nazwę instalatora z oznaczeniem architektury
    if (!packageJson.build.nsis) {
        packageJson.build.nsis = {};
    }

    const archSuffix = arch === 'x64' ? '64bit' : '32bit';
    if (isDemoBuild) {
        packageJson.build.nsis.artifactName = `NEXUS POS DEMO SETUP \${version}-${archSuffix}.\${ext}`;
    } else {
        packageJson.build.nsis.artifactName = `NEXUS POS SETUP \${version}-${archSuffix}.\${ext}`;
    }

    // Zachowaj pozostałe ustawienia NSIS
    packageJson.build.nsis.oneClick = false;
    packageJson.build.nsis.allowToChangeInstallationDirectory = true;
    packageJson.build.nsis.createDesktopShortcut = true;
    packageJson.build.nsis.installerIcon = 'nexus.ico';
    packageJson.build.nsis.uninstallerIcon = 'nexus.ico';
    packageJson.build.nsis.runAfterFinish = true;
    packageJson.build.nsis.menuCategory = 'false';
    packageJson.build.nsis.allowElevation = true;
    packageJson.build.nsis.createStartMenuShortcut = true;
    packageJson.build.nsis.installerHeaderIcon = 'nexus.ico';
    packageJson.build.nsis.installerLanguages = ['Polish'];
    packageJson.build.nsis.multiLanguageInstaller = false;
    packageJson.build.nsis.displayLanguageSelector = false;

    // Wyklucz pliki demo w normalnym buildzie
    if (!isDemoBuild) {
        if (!packageJson.build.files) {
            packageJson.build.files = [];
        }
        packageJson.build.files = packageJson.build.files.filter(
            file => file !== '!demo-mode.json' && file !== '!app/config/app_config_v2.dat'
        );
        if (!packageJson.build.files.includes('!demo-mode.json')) {
            packageJson.build.files.push('!demo-mode.json');
        }
        if (!packageJson.build.files.includes('!app/config/app_config_v2.dat')) {
            packageJson.build.files.push('!app/config/app_config_v2.dat');
        }

        // Usuń app_config_v2.dat z extraResources
        if (packageJson.build.extraResources && Array.isArray(packageJson.build.extraResources)) {
            packageJson.build.extraResources = packageJson.build.extraResources.filter(
                resource => {
                    if (typeof resource === 'string') {
                        return resource !== 'app/config/app_config_v2.dat';
                    } else if (resource && typeof resource === 'object') {
                        return resource.from !== 'app/config/app_config_v2.dat';
                    }
                    return true;
                }
            );
        }
    }

    fs.writeFileSync(packageJsonPath, JSON.stringify(packageJson, null, 2), 'utf8');
    log(`Skonfigurowano package.json dla wersji ${arch}`, 'success');
    log(`Nazwa instalatora: ${packageJson.build.nsis.artifactName.replace('${version}', packageJson.version).replace('${ext}', 'exe')}`);

    return backup;
}

function restorePackageJson(backup) {
    const packageJsonPath = path.join(__dirname, '..', 'package.json');
    fs.writeFileSync(packageJsonPath, backup, 'utf8');
    log('Przywrócono oryginalny package.json', 'success');
}

async function buildArch(arch, isDemoBuild) {
    log(`BUDOWANIE WERSJI ${arch.toUpperCase()}`, 'header');
    
    let packageJsonBackup = null;
    
    try {
        // Wyczyść cache przed każdą architekturą
        cleanCache();
        
        // Przebuduj moduły natywne
        await rebuildModules(arch);
        
        // Zmodyfikuj package.json
        packageJsonBackup = modifyPackageJson(arch, isDemoBuild);
        
        // Buduj aplikację
        log(`Budowanie aplikacji Electron dla ${arch}...`, 'step');
        const archFlag = arch === 'x64' ? '--x64' : '--ia32';
        runBin('electron-builder', [archFlag]);
        
        log(`BUDOWANIE ${arch.toUpperCase()} ZAKOŃCZONE SUKCESEM`, 'success');
        
    } catch (error) {
        log(`BŁĄD PODCZAS BUDOWANIA ${arch.toUpperCase()}: ${error.message}`, 'error');
        throw error;
    } finally {
        // Zawsze przywróć package.json
        if (packageJsonBackup) {
            restorePackageJson(packageJsonBackup);
        }
    }
}

async function main() {
    const startTime = Date.now();
    
    log('NEXUS POS - BUILD ALL (x64 + x32)', 'header');
    
    // Sprawdź czy to build demo
    const isDemoBuild = process.env.DEMO_BUILD_FLAG === 'DEMO_BUILD_2025_SECURE';
    if (isDemoBuild) {
        log('Wykryto tryb DEMO', 'warning');
    }

    // Usuń pliki demo w normalnym buildzie
    const demoModePath = path.join(__dirname, '..', 'app', 'config', 'app_config_v2.dat');
    if (!isDemoBuild && fs.existsSync(demoModePath)) {
        try {
            fs.unlinkSync(demoModePath);
            log('Usunięto plik konfiguracyjny demo', 'success');
        } catch (error) {
            log(`Nie udało się usunąć pliku konfiguracyjnego: ${error.message}`, 'warning');
        }
    }

    // Sprawdź pliki RustDesk
    if (process.platform === 'win32') {
        ensureRustDeskFiles();
    }

    // Zbuduj postinstall.exe
    buildPostinstall();

    try {
        // Buduj wersję 32-bit NAJPIERW (żeby npm start działał na x32)
        await buildArch('x32', isDemoBuild);
        
        // Buduj wersję 64-bit NA KOŃCU (żeby npm start działał na x64)
        await buildArch('x64', isDemoBuild);
        
        const duration = Math.round((Date.now() - startTime) / 1000);
        const minutes = Math.floor(duration / 60);
        const seconds = duration % 60;
        
        log('WSZYSTKIE BUILDY ZAKOŃCZONE POMYŚLNIE', 'header');
        log(`Całkowity czas budowania: ${minutes}m ${seconds}s`, 'success');
        log('Instalatory znajdują się w folderze: release/', 'success');
        
        // Lista plików w folderze release
        const releasePath = path.join(__dirname, '..', 'release');
        if (fs.existsSync(releasePath)) {
            const files = fs.readdirSync(releasePath).filter(f => f.endsWith('.exe'));
            if (files.length > 0) {
                log('Utworzone instalatory:', 'success');
                files.forEach(f => {
                    const filePath = path.join(releasePath, f);
                    const stats = fs.statSync(filePath);
                    const sizeMB = (stats.size / (1024 * 1024)).toFixed(2);
                    console.log(`   📦 ${f} (${sizeMB} MB)`);
                });
            }
        }
        
    } catch (error) {
        log(`BUDOWANIE PRZERWANE: ${error.message}`, 'error');
        process.exit(1);
    }
}

// Uruchom główną funkcję
main().catch(error => {
    log(`Nieoczekiwany błąd: ${error.message}`, 'error');
    process.exit(1);
});
