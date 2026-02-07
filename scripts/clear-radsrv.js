const https = require('https');

function request(path, method) {
    return new Promise((resolve, reject) => {
        const options = {
            hostname: '127.0.0.1',
            port: 10443,
            path: path,
            method: method,
            rejectUnauthorized: false
        };

        const req = https.request(options, (res) => {
            let data = '';
            res.on('data', chunk => data += chunk);
            res.on('end', () => {
                resolve({ statusCode: res.statusCode, body: data });
            });
        });

        req.on('error', (e) => reject(e));
        req.end();
    });
}

async function main() {
    console.log("🧹 Próba czyszczenia RadServ...");
    
    // Próba 1: API endpoint
    try {
        console.log("   POST /v2/auth/mcuidclear");
        const res1 = await request('/v2/auth/mcuidclear', 'POST');
        console.log(`   Status: ${res1.statusCode} ${res1.body}`);
    } catch (e) { console.log("   Błąd:", e.message); }

    // Próba 2: Menu endpoint (może wymagać GET)
    try {
        console.log("   GET /menu/service/clear_rad");
        const res2 = await request('/menu/service/clear_rad', 'GET');
        console.log(`   Status: ${res2.statusCode}`); // Może zwrócić HTML
    } catch (e) { console.log("   Błąd:", e.message); }
}

main();
