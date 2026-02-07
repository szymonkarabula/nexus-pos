// download-rustdesk.js - Skrypt do pobierania RustDesk Server
const https = require('https');
const fs = require('fs');
const path = require('path');
const { exec } = require('child_process');

const RUSTDESK_VERSION = '1.2.3'; // Najnowsza stabilna wersja
const RUSTDESK_URL = `https://github.com/rustdesk/rustdesk/releases/download/${RUSTDESK_VERSION}/rustdesk-${RUSTDESK_VERSION}-x86_64.exe`;
const RUSTDESK_DIR = path.join(__dirname, '..', 'rustdesk');
const RUSTDESK_EXE = path.join(RUSTDESK_DIR, 'rustdesk.exe');

async function downloadFile(url, dest) {
    return new Promise((resolve, reject) => {
        console.log(`[RustDesk] Pobieranie z ${url}...`);
        
        const file = fs.createWriteStream(dest);
        https.get(url, (response) => {
            if (response.statusCode === 302 || response.statusCode === 301) {
                // Przekierowanie - pobierz z nowego URL
                return downloadFile(response.headers.location, dest).then(resolve).catch(reject);
            }
            
            if (response.statusCode !== 200) {
                reject(new Error(`Błąd pobierania: ${response.statusCode}`));
                return;
            }
            
            const totalSize = parseInt(response.headers['content-length'], 10);
            let downloadedSize = 0;
            
            response.on('data', (chunk) => {
                downloadedSize += chunk.length;
                const percent = totalSize ? ((downloadedSize / totalSize) * 100).toFixed(1) : '?';
                process.stdout.write(`\r[RustDesk] Pobieranie: ${percent}%`);
            });
            
            response.pipe(file);
            
            file.on('finish', () => {
                file.close();
                console.log('\n[RustDesk] ✅ Pobieranie zakończone');
                resolve();
            });
        }).on('error', (err) => {
            fs.unlinkSync(dest);
            reject(err);
        });
    });
}

async function main() {
    try {
        // Utwórz katalog jeśli nie istnieje
        if (!fs.existsSync(RUSTDESK_DIR)) {
            fs.mkdirSync(RUSTDESK_DIR, { recursive: true });
            console.log(`[RustDesk] Utworzono katalog: ${RUSTDESK_DIR}`);
        }
        
        // Sprawdź czy plik już istnieje
        if (fs.existsSync(RUSTDESK_EXE)) {
            console.log('[RustDesk] ✅ RustDesk już jest pobrany');
            return;
        }
        
        // Pobierz RustDesk
        await downloadFile(RUSTDESK_URL, RUSTDESK_EXE);
        
        console.log('[RustDesk] ✅ RustDesk został pomyślnie pobrany');
        console.log(`[RustDesk] Lokalizacja: ${RUSTDESK_EXE}`);
        
    } catch (error) {
        console.error('[RustDesk] ❌ Błąd podczas pobierania:', error.message);
        
        // Alternatywnie - spróbuj pobrać z mirror lub użyj lokalnej kopii
        console.log('[RustDesk] 💡 Możesz pobrać RustDesk ręcznie:');
        console.log(`[RustDesk] 1. Odwiedź: https://github.com/rustdesk/rustdesk/releases`);
        console.log(`[RustDesk] 2. Pobierz rustdesk-${RUSTDESK_VERSION}-x86_64.exe`);
        console.log(`[RustDesk] 3. Umieść w: ${RUSTDESK_DIR}`);
        console.log(`[RustDesk] 4. Zmień nazwę na: rustdesk.exe`);
        
        process.exit(1);
    }
}

if (require.main === module) {
    main();
}

module.exports = { downloadRustDesk: main };

