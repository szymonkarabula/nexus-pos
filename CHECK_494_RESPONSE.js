const https = require('https');

process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';

const mpuid = '737883797084000364990001';

const data = JSON.stringify({
    mp_vendor_code: "INSFT",
    mpuid: mpuid,
    location_id: "36499",
    source: "rad3"
});

const options = {
    hostname: '127.0.0.1',
    port: 10443,
    path: '/v2/auth/registration',
    method: 'POST',
    headers: {
        'Content-Type': 'application/json',
        'User-Agent': 'PcmPlatform',
        'Content-Length': Buffer.byteLength(data)
    }
};

const req = https.request(options, (res) => {
    let body = '';
    res.on('data', chunk => body += chunk);
    res.on('end', () => {
        console.log(`Status: ${res.statusCode}`);
        console.log(`Body: ${body}`);
        
        if (body && body.trim().length > 0) {
            try {
                const json = JSON.parse(body);
                if (json.token && json.crypto_key) {
                    console.log('\n✅ ZNALEZIONO TOKEN W ODPOWIEDZI 494!');
                    console.log(`Token: ${json.token.substring(0, 40)}...`);
                    console.log(`Crypto: ${json.crypto_key}`);
                }
            } catch (e) {
                console.log('Body nie jest JSON');
            }
        }
    });
});

req.write(data);
req.end();
