const https = require('https');

const data = JSON.stringify({
    mp_vendor_code: "INSFT",
    mpuid: "737883797084000364990099",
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
    },
    rejectUnauthorized: false
};

const req = https.request(options, (res) => {
    let body = '';
    res.on('data', (d) => body += d);
    res.on('end', () => {
        console.log(body);
    });
});

req.on('error', (e) => console.error(e));
req.write(data);
req.end();
