const fs = require('fs');
const path = require('path');

function bumpVersion(filePath, newVersion) {
    if (!fs.existsSync(filePath)) {
        console.warn(`[VersionBump] Pomijam ${filePath} - plik nie istnieje.`);
        return;
    }

    const data = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    if (!data.version) {
        console.warn(`[VersionBump] Pomijam ${filePath} - brak pola version.`);
        return;
    }

    if (newVersion) {
        data.version = newVersion;
    } else {
        const parts = data.version.split('.').map(num => parseInt(num, 10) || 0);
        parts[2] = (parts[2] || 0) + 1;
        data.version = parts.join('.');
        newVersion = data.version;
    }

    // Dodaj datę buildu
    data.buildDate = new Date().toISOString();
    
    fs.writeFileSync(filePath, JSON.stringify(data, null, 2) + '\n');
    console.log(`[VersionBump] ${path.basename(filePath)} -> ${data.version} (${data.buildDate})`);
    return data.version;
}

const packagePath = path.join(process.cwd(), 'package.json');
const packageLockPath = path.join(process.cwd(), 'package-lock.json');

const newVersion = bumpVersion(packagePath);
if (newVersion) {
    bumpVersion(packageLockPath, newVersion);
    console.log(`[VersionBump] Nowa wersja projektu: ${newVersion}`);
} else {
    console.warn('[VersionBump] Nie udało się zaktualizować wersji.');
}

