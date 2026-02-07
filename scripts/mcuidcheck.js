const https = require('https');

const MPUID = "676773000000000364990020";
const LOCATION_ID = "36499";
const PIN = "399975";

function request(path, method, body) {
    return new Promise((resolve, reject) => {
        const options = {
            hostname: '127.0.0.1',
            port: 10443,
            path: path,
            method: method,
            headers: { 'Content-Type': 'application/json' },
            rejectUnauthorized: false
        };

        const req = https.request(options, (res) => {
            let data = '';
            res.on('data', chunk => data += chunk);
            res.on('end', () => {
                console.log(`${method} ${path}`);
                console.log(`   Status: ${res.statusCode}`);
                console.log(`   Body: ${data}`);
                resolve({ statusCode: res.statusCode, body: data });
            });
        });

        req.on('error', (e) => reject(e));
        if (body) req.write(JSON.stringify(body));
        req.end();
    });
}

async function main() {
    console.log("Próba uzyskania tokena przez różne endpointy...\n");

    // 1. mcuidcheck (tylko mpuid)
    await request('/v2/auth/mcuidcheck', 'POST', {
        mpuid: MPUID
    });

    console.log("");

    // 2. mcuidcheck z radId
    await request('/v2/auth/mcuidcheck', 'POST', {
        radId: MPUID
    });

    console.log("");

    // 2. Może registration z już zarejestrowanym MPUID zwróci token?
    await request('/v2/auth/registration', 'POST', {
        mp_vendor_code: "CCI",
        mpuid: MPUID,
        location_id: LOCATION_ID,
        source: "rad3",
        pin: PIN
    });
}

main();
