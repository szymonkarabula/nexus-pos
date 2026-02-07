/**
 * Serwer odbiorczy - przyjmuje konfigurację z PC POS
 * Uruchom na Nexus, potem wyślij dane z PC POS
 */

const http = require('http');
const fs = require('fs');

const PORT = 9999;

const server = http.createServer((req, res) => {
    // CORS
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    
    if (req.method === 'OPTIONS') {
        res.writeHead(200);
        res.end();
        return;
    }
    
    if (req.method === 'POST' && req.url === '/config') {
        let body = '';
        req.on('data', chunk => body += chunk);
        req.on('end', () => {
            try {
                const data = JSON.parse(body);
                console.log('\n' + '='.repeat(60));
                console.log('🎉 OTRZYMANO KONFIGURACJĘ Z PC POS!');
                console.log('='.repeat(60));
                
                // Zapisz dane
                if (data.token) {
                    fs.writeFileSync('pcpos_token.dat', data.token);
                    console.log('✓ Token zapisany: pcpos_token.dat');
                    console.log('  ' + data.token.substring(0, 50) + '...');
                }
                
                if (data.cryptoKey) {
                    fs.writeFileSync('pcpos_cryptokey.dat', data.cryptoKey);
                    console.log('✓ Crypto Key zapisany: pcpos_cryptokey.dat');
                    console.log('  ' + data.cryptoKey.substring(0, 50) + '...');
                }
                
                if (data.remoteConfig) {
                    const configBytes = Buffer.from(data.remoteConfig, 'base64');
                    fs.writeFileSync('pcpos_remote_config.json', configBytes);
                    console.log('✓ Remote Config zapisany: pcpos_remote_config.json');
                    console.log('  (' + configBytes.length + ' bajtów)');
                }
                
                if (data.registrationData) {
                    const regBytes = Buffer.from(data.registrationData, 'base64');
                    fs.writeFileSync('pcpos_registration_data.json', regBytes);
                    console.log('✓ Registration Data zapisany: pcpos_registration_data.json');
                    console.log('  (' + regBytes.length + ' bajtów)');
                }
                
                if (data.dates) {
                    console.log('\n📅 Daty plików:');
                    console.log(data.dates);
                }
                
                console.log('\n' + '='.repeat(60));
                console.log('GOTOWE! Możesz teraz przetestować konfigurację.');
                console.log('='.repeat(60) + '\n');
                
                res.writeHead(200, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({ success: true, message: 'Konfiguracja otrzymana!' }));
                
            } catch (e) {
                console.error('Błąd:', e.message);
                res.writeHead(400);
                res.end(JSON.stringify({ error: e.message }));
            }
        });
    } else {
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end(`
            <h1>Serwer odbiorczy Nexus POS</h1>
            <p>Czekam na konfigurację z PC POS...</p>
            <p>Endpoint: POST /config</p>
        `);
    }
});

server.listen(PORT, '0.0.0.0', () => {
    console.log('='.repeat(60));
    console.log('SERWER ODBIORCZY URUCHOMIONY');
    console.log('='.repeat(60));
    console.log('');
    console.log('Czekam na dane z PC POS...');
    console.log('');
    console.log('Adres: http://<IP_NEXUS>:' + PORT + '/config');
    console.log('');
    console.log('Wpisz w CMD: ipconfig | findstr IPv4');
    console.log('aby sprawdzić IP tego komputera.');
    console.log('='.repeat(60));
});
