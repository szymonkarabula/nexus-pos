const https = require('https');

const LOCATION_ID = "36499";
const PIN = "399975";
const POS_NUM = "22";
const MPUID = `676773000000000${LOCATION_ID}00${POS_NUM}`;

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
    console.log(`Rejestracja POS ${POS_NUM} przez API RadServ...`);
    console.log(`MPUID: ${MPUID}\n`);

    const result = await request('/v2/auth/registration', 'POST', {
        mp_vendor_code: "CCI",
        mpuid: MPUID,
        location_id: LOCATION_ID,
        source: "rad3",
        pin: PIN
    });

    if (result.statusCode === 200 || result.statusCode === 201) {
        console.log("\n✅ SUKCES! Zapisuję token...");
        try {
            const data = JSON.parse(result.body);
            const fs = require('fs');
            fs.writeFileSync('pos21_token.json', JSON.stringify(data, null, 2));
            console.log("Token zapisany do pos21_token.json");
        } catch (e) {
            console.log("Błąd parsowania odpowiedzi");
        }
    }
}

main();
