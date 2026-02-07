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
    path: '/v2/auth/confirm',
    method: 'PATCH',
    headers: {
        'Content-Type': 'application/json',
        'User-Agent': 'PcmPlatform',
        'Authorization': 'Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJleHAiOjIwODQ2NDA3MzMsImlhdCI6MTc3MDAzOTk1MywiaXNzIjoiY29tcC1jaSIsIm1wdWlkIjoiNzM3ODgzNzk3MDg0MDAwMzY0OTkwMDk5In0.tOII9O0i_UL_FuJnhb9C0KDzNZ4ubHQexfl6KK-B0SU',
        'Content-Length': Buffer.byteLength(data)
    },
    rejectUnauthorized: false
};

const req = https.request(options, (res) => {
    let body = '';
    res.on('data', (d) => body += d);
    res.on('end', () => {
        console.log(`STATUS: ${res.statusCode}`);
        console.log(`BODY: ${body}`);
    });
});

req.on('error', (e) => console.error(e));
req.write(data);
req.end();
