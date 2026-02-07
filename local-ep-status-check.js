const fs = require('fs');
const path = require('path');
const axios = require('axios');
const https = require('https');

async function showLocalEPStatus() {
    console.log('🔍 [LOKALNY STATUS EUROPLATFORM] Sprawdzam dane...');

    // 1. Dane z pos-config.json
    const userDataPath = path.join(process.env.USERPROFILE, 'AppData', 'Roaming', 'nexus-pos');
    const configPath = path.join(userDataPath, 'pos-config.json');
    
    console.log('\n--- 📁 NEXUS POS CONFIG ---');
    if (fs.existsSync(configPath)) {
        try {
            const config = JSON.parse(fs.readFileSync(configPath, 'utf8'));
            console.log('ID Klienta:', config.clientId);
            console.log('Sklep:', config.storeId);
            console.log('Terminal:', config.terminalId);
        } catch (e) {
            console.log('❌ Błąd parsowania pos-config.json');
        }
    } else {
        console.log('❌ Nie znaleziono pos-config.json');
    }

    // 2. Dane z folderu RAD3 (Tokeny i Klucze)
    console.log('\n--- 🔐 PLIKI CREDENTIALS (RAD3) ---');
    const rad3Path = path.join(userDataPath, 'RAD3');
    if (fs.existsSync(rad3Path)) {
        const folders = fs.readdirSync(rad3Path);
        if (folders.length === 0) console.log('ℹ️ Folder RAD3 jest pusty');
        for (const f of folders) {
            const folderPath = path.join(rad3Path, f);
            if (fs.lstatSync(folderPath).isDirectory()) {
                console.log(`\n📂 Folder: ${f}`);
                const tokenPath = path.join(folderPath, 'rad3_token.dat');
                const keyPath = path.join(folderPath, 'rad3_cryptokey.dat');
                
                if (fs.existsSync(tokenPath)) {
                    const token = fs.readFileSync(tokenPath, 'utf8').trim();
                    console.log(`⮕ Token JWT: ${token.substring(0, 30)}... (długość: ${token.length})`);
                } else console.log('⮕ Token: BRAK');

                if (fs.existsSync(keyPath)) {
                    const key = fs.readFileSync(keyPath, 'utf8').trim();
                    console.log(`⮕ CryptoKey: ${key.substring(0, 30)}... (długość: ${key.length})`);
                } else console.log('⮕ CryptoKey: BRAK');
            }
        }
    } else {
        console.log('❌ Folder RAD3 nie istnieje w %APPDATA%');
    }

    // 3. Dane z lokalnego RadServ (MPUID / MCUID)
    console.log('\n--- ⚙️ LOKALNY RADSERV (DIAGNOSTYKA) ---');
    try {
        const agent = new https.Agent({ rejectUnauthorized: false });
        const resp = await axios.get('https://rad.mparagon.pl:10443/menu/diagnostics', { 
            httpsAgent: agent, 
            timeout: 5000,
            headers: { 'User-Agent': 'PcmPlatform' }
        });
        const html = resp.data;

        const mcuidMatch = html.match(/<h2>MCUID<\/h2>\s*<p>([^<]+)/);
        const mpuidMatch = html.match(/<h2>MPUID<\/h2>\s*<p>([^<]+)/);
        const versionMatch = html.match(/Wersja RAD:\s*([\d\.]+)/);
        const envMatch = html.match(/Środowisko:\s*([^<\n]+)/);

        const mcuid = mcuidMatch ? mcuidMatch[1].trim() : 'NIEZNANY';
        const mpuid = mpuidMatch ? mpuidMatch[1].trim() : mcuid; // MPUID=MCUID if missing

        console.log('⮕ MCUID:', mcuid);
        console.log('⮕ MPUID (używany):', mpuid);
        console.log('⮕ Wersja RadServ:', versionMatch ? versionMatch[1] : 'NIEZNANA');
        console.log('⮕ Środowisko:', envMatch ? envMatch[1].trim() : 'NIEZNANE');
        
        if (mcuid === '000000000000000000000000') {
            console.log('⚠️ OSTRZEŻENIE: Stanowisko wymaga rejestracji!');
        }
    } catch (e) {
        console.log('❌ RadServ nie odpowiada: ' + e.message);
        console.log('💡 Upewnij się że RadServ działa i plik hosts ma wpis: 127.0.0.1 rad.mparagon.pl');
    }

    console.log('\n✅ Koniec raportu lokalnego.');
}

showLocalEPStatus();
