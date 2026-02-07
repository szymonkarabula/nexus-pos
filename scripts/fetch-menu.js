const https = require('https');

const options = {
    hostname: '127.0.0.1',
    port: 10443,
    path: '/menu/service',
    method: 'GET',
    rejectUnauthorized: false
};

const req = https.request(options, (res) => {
    let data = '';
    res.on('data', chunk => data += chunk);
    res.on('end', () => {
        console.log(`Status: ${res.statusCode}`);
        console.log(`Location: ${res.headers.location}`);
        console.log(data);
    });
});

req.on('error', (e) => {
    console.error(e);
});

req.end();
