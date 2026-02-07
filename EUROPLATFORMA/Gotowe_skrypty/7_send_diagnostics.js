const https = require('https');
const fs = require('fs');
const path = require('path');

// Pobieramy konfigurację, aby użyć poprawnego MPUID (0011)
const config = require('./config');

async function sendDiagnostics() {
    console.log(`📡 Wysyłanie diagnostyki POS dla: ${config.mpuid}...`);

    const tokenData = JSON.parse(fs.readFileSync(config.getTokenPath(), 'utf8'));
    const encryption = require('./encryption');

    const diagData = JSON.stringify({
        "mp_ver": "7.9.66.158",
        "companies": [{
            "nip": "9451570046",
            "locations": [{
                "devices": [{
                    "mcuid": config.mpuid,
                    "pos_ver": "1.0.0",
                    "pos_sub_ver": "NEXUS-PRO-2026",
                    "last_receipt_no": "102"
                }],
                "id": config.locationId
            }]
        }],
        "mpuid": config.mpuid,
        "mp_vendor_code": config.vendor
    });

    const encryptedBody = encryption.encrypt(diagData, tokenData.crypto_key);

    const options = {
        hostname: config.host,
        port: config.port,
        path: '/v2/mp/diagnostics',
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'User-Agent': 'PcmPlatform',
            'Authorization': `Bearer ${tokenData.token}`,
            'Content-Length': Buffer.byteLength(encryptedBody)
        },
        rejectUnauthorized: false
    };

    return new Promise((resolve, reject) => {
        const req = https.request(options, (res) => {
            let body = '';
            res.on('data', chunk => body += chunk);
            res.on('end', () => {
                console.log(`   Status: ${res.statusCode}`);
                if (res.statusCode === 200) {
                    console.log('✅ Diagnostyka wysłana pomyślnie!');
                    resolve(true);
                } else {
                    console.error('❌ Błąd diagnostyki:', body);
                    resolve(false);
                }
            });
        });

        req.on('error', (e) => {
            console.error('❌ Błąd połączenia:', e.message);
            reject(e);
        });

        req.write(encryptedBody);
        req.end();
    });
}

if (require.main === module) {
    sendDiagnostics();
}

module.exports = sendDiagnostics;
