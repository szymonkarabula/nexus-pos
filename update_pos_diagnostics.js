const https = require('https');
const crypto = require('crypto');

/**
 * SKRYPT: Aktualizacja Diagnostyki POS w RadServ
 * Cel: Wypełnienie sekcji "Diagnostyka POS" danymi Nexusa (impersonacja Insoft 3.5.2)
 */

const CONFIG = {
    host: '127.0.0.1',
    port: 10443,
    mpuid: '737883797084000364990099',
    token: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJleHAiOjIwODQ2NDA3MzMsImlhdCI6MTc3MDAzOTk1MywiaXNzIjoiY29tcC1jaSIsIm1wdWlkIjoiNzM3ODgzNzk3MDg0MDAwMzY0OTkwMDk5In0.tOII9O0i_UL_FuJnhb9C0KDzNZ4ubHQexfl6KK-B0SU',
    crypto_key: '2A547DD516CA6A12328C6F47209C3340EEA6CD50BABB08C39BD2BDEBBA0D96D1'
};

process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';

function encryptData(plaintext, keyHex) {
    const key = Buffer.from(keyHex, 'hex').slice(0, 32);
    const iv = Buffer.alloc(16, 0);
    const cipher = crypto.createCipheriv('aes-256-cbc', key, iv);
    cipher.setAutoPadding(true);
    let encrypted = cipher.update(plaintext, 'utf8', 'base64');
    encrypted += cipher.final('base64');
    return encrypted;
}

async function sendDiagnostics() {
    console.log(`🚀 START: Wysyłanie diagnostyki POS dla ${CONFIG.mpuid}`);

    const diagData = {
        "radId": CONFIG.mpuid,
        "pos": {
            "vendor": "INSFT",
            "version": "3.5.2",
            "name": "PC POS",
            "last_update": new Date().toISOString()
        },
        "system": {
            "os": "Windows 10",
            "hostname": "NEXUS-POS-SERVER"
        }
    };

    const plaintext = JSON.stringify(diagData);
    const encryptedBody = encryptData(plaintext, CONFIG.crypto_key);

    const options = {
        hostname: CONFIG.host,
        port: CONFIG.port,
        path: '/v2/pos/online/diagnostics',
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'User-Agent': 'PcmPlatform',
            'Authorization': `Bearer ${CONFIG.token}`,
            'Content-Length': Buffer.byteLength(encryptedBody)
        }
    };

    const req = https.request(options, (res) => {
        let body = '';
        res.on('data', chunk => body += chunk);
        res.on('end', () => {
            console.log(`Status: ${res.statusCode}`);
            console.log(`Response: ${body}`);
            if (res.statusCode === 200) {
                console.log('✅ SUKCES! Diagnostyka POS wysłana.');
            } else {
                console.log('❌ Błąd wysyłania diagnostyki.');
            }
        });
    });

    req.on('error', e => console.error('Błąd:', e.message));
    req.write(encryptedBody);
    req.end();
}

sendDiagnostics();
