const https = require('https');
const fs = require('fs');

// Wczytaj token
const creds = JSON.parse(fs.readFileSync('direct_insft_pos2_token.json', 'utf8'));
const TOKEN = creds.token;

function requestCloud(path, method) {
    return new Promise((resolve, reject) => {
        const options = {
            hostname: 'edge-api.europlatform.pl',
            port: 443,
            path: path,
            method: method,
            headers: { 
                'Authorization': `Bearer ${TOKEN}`,
                'Content-Type': 'application/json'
            },
            rejectUnauthorized: false
        };

        const req = https.request(options, (res) => {
            resolve(res.statusCode);
        });

        req.on('error', (e) => resolve(null));
        req.end();
    });
}

async function main() {
    const endpoints = [
        '/v2/pos/online/promo/calculate2',
        '/v2/pos/online/promo/calculate',
        '/v2/promotions/calculate',
        '/promotions/calculate',
        '/calculate',
        '/v2/calculate',
        '/v2/basket/calculate',
        '/v2/receipts/calculate'
    ];

    console.log("🔍 Szukanie endpointu calculate w chmurze...");

    for (const ep of endpoints) {
        const status = await requestCloud(ep, 'POST');
        console.log(`${ep} -> ${status}`);
    }
}

main();
