const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');
const readline = require('readline');

// Ścieżki
const releasePath = path.join(__dirname, '..', 'release');
const updatesPublicPath = path.join('C:', 'Projekty', 'pobieranie', 'public', 'updates');
const updatesProjectPath = path.join('C:', 'Projekty', 'pobieranie');
const UPDATE_BASE_URL = 'https://pobieranie-88ff1.web.app/updates/';

// Funkcja do pytania użytkownika
function askQuestion(query) {
    const rl = readline.createInterface({
        input: process.stdin,
        output: process.stdout,
    });

    return new Promise(resolve => rl.question(query, ans => {
        rl.close();
        resolve(ans);
    }));
}

console.log('🚀 Automatyczne wdrażanie aktualizacji...\n');

// Sprawdź czy katalog release istnieje
if (!fs.existsSync(releasePath)) {
    console.error('❌ BŁĄD: Katalog release nie istnieje!');
    console.error('   Upewnij się, że build zakończył się sukcesem.');
    process.exit(1);
}

// Znajdź plik latest.yml
const latestYmlPath = path.join(releasePath, 'latest.yml');
if (!fs.existsSync(latestYmlPath)) {
    console.error('❌ BŁĄD: Plik latest.yml nie został znaleziony!');
    console.error(`   Szukano w: ${latestYmlPath}`);
    process.exit(1);
}

// Znajdź pliki .nupkg lub .exe (dla NSIS) - case-insensitive
let allSetupFiles = fs.readdirSync(releasePath).filter(file => {
    const lowerFile = file.toLowerCase();
    return file.endsWith('.nupkg') ||
        (file.endsWith('.exe') && lowerFile.includes('setup') && !file.includes('__uninstaller'));
});

// Jeśli nie ma żadnych plików - błąd
if (allSetupFiles.length === 0) {
    console.error('❌ BŁĄD: Nie znaleziono plików aktualizacji (.nupkg lub .exe)!');
    console.error(`   Sprawdzono katalog: ${releasePath}`);
    process.exit(1);
}

// ZAWSZE sortuj po dacie modyfikacji i weź NAJNOWSZY plik
const sortedByDate = allSetupFiles.map(f => ({
    name: f,
    path: path.join(releasePath, f),
    mtime: fs.statSync(path.join(releasePath, f)).mtime
})).sort((a, b) => b.mtime - a.mtime);

// Najnowszy plik (właśnie zbudowany)
const currentBuildFile = sortedByDate[0].name;
const currentBuildTime = sortedByDate[0].mtime;

// Sprawdź czy AKTUALNIE ZBUDOWANY plik (najnowszy po dacie) to demo
const isDemoBuild = currentBuildFile.toLowerCase().includes('demo');

console.log('📦 Pliki w katalogu release (posortowane po dacie):');
sortedByDate.slice(0, 5).forEach((file, idx) => {
    const marker = idx === 0 ? ' ⭐ NAJNOWSZY' : '';
    console.log(`   ${idx === 0 ? '→' : '✓'} ${file.name} (${file.mtime.toLocaleString()})${marker}`);
});
if (sortedByDate.length > 5) {
    console.log(`   ... i ${sortedByDate.length - 5} więcej plików`);
}
console.log('');
console.log(`   ℹ️  Aktualnie zbudowany plik: ${currentBuildFile}`);
console.log(`   ℹ️  Data modyfikacji: ${currentBuildTime.toLocaleString()}`);
console.log('');

// Ustaw updateFiles na tylko najnowszy plik (do kopiowania później)
let updateFiles = [currentBuildFile];

// Jeśli AKTUALNY build to demo, pomiń wdrażanie do chmury
if (isDemoBuild) {
    console.log('ℹ️  Wykryto build DEMO - pomijam wysyłanie do chmury.');
    console.log('   Wersje demo nie są wysyłane do chmury automatycznie.\n');
    process.exit(0);
}

// Zapytaj użytkownika czy chce wysłać do chmury
(async () => {
    const answer = await askQuestion('❓ Czy chcesz wysłać tę wersję do chmury? (t/n): ');
    const shouldDeploy = answer.toLowerCase().trim() === 't' || answer.toLowerCase().trim() === 'tak';

    if (!shouldDeploy) {
        console.log('\n⏭️  Pomijam wysyłanie do chmury.');
        console.log('   Możesz później użyć: npm run update aby wysłać najnowszą wersję.\n');
        process.exit(0);
    }

    console.log('\n📤 Wysyłanie do chmury...\n');

    // Sprawdź czy katalog public istnieje
    if (!fs.existsSync(updatesPublicPath)) {
        console.error('❌ BŁĄD: Katalog public serwera aktualizacji nie istnieje!');
        console.error(`   Szukano w: ${updatesPublicPath}`);
        process.exit(1);
    }

    // Kopiuj pliki
    console.log('📋 Kopiowanie plików do serwera aktualizacji...');
    try {
        // Upewnij się, że folder updates istnieje
        if (!fs.existsSync(updatesPublicPath)) {
            fs.mkdirSync(updatesPublicPath, { recursive: true });
            console.log('   ✓ Utworzono folder updates/');
        }

        // === CZYSZCZENIE STARYCH PLIKÓW (zostaw tylko 2 najnowsze wersje) ===
        console.log('   🗑️  Czyszczenie starych plików aktualizacji...');
        try {
            const existingFiles = fs.readdirSync(updatesPublicPath)
                .filter(f => (f.endsWith('.exe') && f.includes('Setup')) || f.endsWith('.blockmap'))
                .map(f => ({
                    name: f,
                    path: path.join(updatesPublicPath, f),
                    mtime: fs.statSync(path.join(updatesPublicPath, f)).mtime
                }))
                .sort((a, b) => b.mtime - a.mtime); // Sortuj od najnowszych

            // Filtruj tylko pliki .exe (bez .blockmap)
            const exeFiles = existingFiles.filter(f => f.name.endsWith('.exe'));

            if (exeFiles.length > 2) {
                // Zostaw tylko 2 najnowsze wersje
                const filesToKeep = exeFiles.slice(0, 2);
                const filesToDelete = exeFiles.slice(2); // Wszystkie starsze niż 2 najnowsze

                // Usuń pliki, które nie są w top 2
                for (const file of filesToDelete) {
                    fs.unlinkSync(file.path);
                    console.log(`   ✓ Usunięto stary plik: ${file.name}`);

                    // Usuń też odpowiadający plik .blockmap jeśli istnieje
                    const blockmapFile = path.join(updatesPublicPath, file.name + '.blockmap');
                    if (fs.existsSync(blockmapFile)) {
                        fs.unlinkSync(blockmapFile);
                        console.log(`   ✓ Usunięto: ${file.name}.blockmap`);
                    }
                }

                console.log(`   ℹ️  Zachowano 2 najnowsze wersje (usunięto ${filesToDelete.length} starych)`);
            } else {
                console.log(`   ℹ️  Zachowano ${exeFiles.length} wersji (mniej niż 2, nie ma co usuwać)`);
            }

            // Usuń stare pliki latest.yml (zostaw tylko najnowszy)
            const ymlFiles = fs.readdirSync(updatesPublicPath)
                .filter(f => f.startsWith('latest') && f.endsWith('.yml'))
                .map(f => ({
                    name: f,
                    path: path.join(updatesPublicPath, f),
                    mtime: fs.statSync(path.join(updatesPublicPath, f)).mtime
                }))
                .sort((a, b) => b.mtime - a.mtime);

            if (ymlFiles.length > 1) {
                const toDelete = ymlFiles.slice(1);
                for (const file of toDelete) {
                    fs.unlinkSync(file.path);
                    console.log(`   ✓ Usunięto stary: ${file.name}`);
                }
            }
        } catch (cleanupError) {
            console.log('   ⚠️  Błąd podczas czyszczenia (kontynuuję):', cleanupError.message);
        }

        // Kopiuj latest.yml
        const destLatestYml = path.join(updatesPublicPath, 'latest.yml');
        fs.copyFileSync(latestYmlPath, destLatestYml);
        console.log('   ✓ latest.yml skopiowany');

        // Kopiuj pliki aktualizacji (.nupkg lub .exe)
        updateFiles.forEach(file => {
            const srcFile = path.join(releasePath, file);
            const destFile = path.join(updatesPublicPath, file);
            fs.copyFileSync(srcFile, destFile);
            const fileSize = (fs.statSync(destFile).size / 1024 / 1024).toFixed(2);
            console.log(`   ✓ ${file} skopiowany (${fileSize} MB)`);

            // Skopiuj też .blockmap jeśli istnieje
            const blockmapSrc = path.join(releasePath, file + '.blockmap');
            if (fs.existsSync(blockmapSrc)) {
                const blockmapDest = path.join(updatesPublicPath, file + '.blockmap');
                fs.copyFileSync(blockmapSrc, blockmapDest);
                console.log(`   ✓ ${file}.blockmap skopiowany`);
            }
        });

        // Aktualizuj manifest wersji
        try {
            const entries = fs.readdirSync(updatesPublicPath)
                .filter(f => f.endsWith('.exe') && f.includes('Setup'))
                .map(file => {
                    const stats = fs.statSync(path.join(updatesPublicPath, file));
                    const versionMatch = file.match(/Setup\s+(\d+\.\d+\.\d+)/);
                    return {
                        version: versionMatch ? versionMatch[1] : 'unknown',
                        filename: file,
                        url: `${UPDATE_BASE_URL}${encodeURIComponent(file)}`,
                        releaseDate: stats.mtime.toISOString(),
                        sizeBytes: stats.size,
                        mtime: stats.mtime
                    };
                })
                .sort((a, b) => b.mtime - a.mtime)
                .slice(0, 10)
                .map(entry => {
                    const { mtime, ...rest } = entry;
                    return rest;
                });

            const manifest = {
                generatedAt: new Date().toISOString(),
                versions: entries
            };

            const latestYmlPathInPublic = path.join(updatesPublicPath, 'latest.yml');
            if (fs.existsSync(latestYmlPathInPublic)) {
                const ymlContent = fs.readFileSync(latestYmlPathInPublic, 'utf8');
                const versionMatch = ymlContent.match(/^version:\s*(.+)$/m);
                const releaseMatch = ymlContent.match(/^releaseDate:\s*(.+)$/m);
                if (versionMatch) {
                    const latestVersion = versionMatch[1].trim();
                    const releaseDate = releaseMatch ? releaseMatch[1].trim() : new Date().toISOString();
                    const existing = manifest.versions.find(v => v.version === latestVersion);
                    if (existing) {
                        existing.isLatest = true;
                        existing.releaseDate = releaseDate;
                    } else {
                        manifest.versions.unshift({
                            version: latestVersion,
                            filename: 'latest.yml',
                            url: `${UPDATE_BASE_URL}latest.yml`,
                            releaseDate,
                            isLatest: true
                        });
                    }
                }
            }

            const manifestPath = path.join(updatesPublicPath, 'versions.json');
            fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2), 'utf8');
            console.log('   ✓ Zaktualizowano manifest versions.json');
        } catch (manifestError) {
            console.warn('   ⚠️  Nie udało się zaktualizować versions.json:', manifestError.message);
        }
    } catch (error) {
        console.error('❌ BŁĄD podczas kopiowania plików:', error.message);
        process.exit(1);
    }

    console.log('');

    // Wdróż na Firebase
    console.log('☁️  Wdrażanie na Firebase...');
    try {
        // Przejdź do katalogu projektu aktualizacji
        const originalCwd = process.cwd();
        process.chdir(updatesProjectPath);

        // Wdróż na Firebase Hosting
        console.log('   Wdrażanie plików na Firebase Hosting...');

        // Sprawdź aktywny projekt Firebase
        let deployCommand = 'firebase deploy --only hosting';

        // Spróbuj znaleźć projekt pobieranie
        try {
            const firebasercPath = path.join(updatesProjectPath, '.firebaserc');
            if (fs.existsSync(firebasercPath)) {
                const firebaserc = JSON.parse(fs.readFileSync(firebasercPath, 'utf8'));
                const projectId = firebaserc.projects?.default || firebaserc.projects?.production;
                if (projectId) {
                    deployCommand = `firebase deploy --only hosting --project ${projectId}`;
                    console.log(`   ✓ Używam projektu: ${projectId}`);
                }
            }
        } catch (e) {
            // Użyj domyślnej komendy (wymaga aktywnego projektu)
        }

        console.log(`   Uruchamianie: ${deployCommand}`);
        console.log(`   Katalog: ${updatesProjectPath}`);

        execSync(deployCommand, {
            stdio: 'inherit',
            cwd: updatesProjectPath,
            shell: true
        });

        // Przywróć oryginalny katalog
        process.chdir(originalCwd);

        console.log('');
        console.log('✅ SUKCES! Aktualizacja została wdrożona!');
        console.log('   Klienci automatycznie otrzymają powiadomienie o aktualizacji.');
        console.log('');
        console.log('🌐 URL: https://pobieranie-88ff1.web.app/updates/');
        console.log('   • latest.yml: https://pobieranie-88ff1.web.app/updates/latest.yml');

    } catch (error) {
        console.error('');
        console.error('❌ BŁĄD podczas wdrażania na Firebase!');
        console.error('');
        console.error('📋 Rozwiązanie:');
        console.error('   1. Przejdź do: cd C:\\Projekty\\pobieranie');
        console.error('   2. Uruchom: firebase login');
        console.error('   3. Uruchom: firebase use --add');
        console.error('   4. Wybierz projekt "pobieranie-88ff1"');
        console.error('   5. Spróbuj ponownie: npm run build');
        console.error('');
        process.exit(1);
    }
})();

