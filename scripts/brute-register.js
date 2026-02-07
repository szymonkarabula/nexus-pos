const https = require('https');
const fs = require('fs');

// KONFIGURACJA
const LOCATION_ID = "36499";
const MPUID_PREFIX = "67677300000000"; // Prefix CCI

function request(path, method, body) {
    return new Promise((resolve, reject) => {
        const options = {
            hostname: '127.0.0.1',
            port: 10443,
            path: path,
            method: method,
            headers: { 
                'Content-Type': 'application/json'
            },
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
        req.write(JSON.stringify(body));
        req.end();
    });
}

async function tryRegister(posNum) {
    const posStr = posNum.toString().padStart(4, '0');
    const mpuid = `${MPUID_PREFIX}${LOCATION_ID}${posStr}`;
    
    console.log(`🔄 Próba rejestracji POS ${posStr} (MPUID: ${mpuid})...`);

    const regData = {
        "mp_vendor_code": "CCI",
        "mpuid": mpuid,
        "location_id": LOCATION_ID,
        "source": "rad3",
        "pin": null
    };

    const regRes = await request('/v2/auth/registration', 'POST', regData);
    
    if (regRes.statusCode === 201) {
        console.log(`✅ SUKCES! POS ${posStr} zarejestrowany.`);
        
        let token = "";
        let key = "";
        try {
            const bodyJson = JSON.parse(regRes.body);
            if (bodyJson.token) token = bodyJson.token;
            if (bodyJson.crypto_key) key = bodyJson.crypto_key;
        } catch (e) {}

        // Confirm
        await request('/v2/auth/confirm', 'PATCH', regData);
        
        // Zapisz
        if (token) {
            const data = { token, crypto_key: key, mpuid };
            fs.writeFileSync(`pos${posNum}_token.json`, JSON.stringify(data, null, 2));
            console.log(`💾 Zapisano pos${posNum}_token.json`);
            return true;
        }
    } else {
        console.log(`❌ Błąd: ${regRes.statusCode}`);
    }
    return false;
}

async function main() {
    // Próbujemy stanowiska od 23 do 30
    for (let i = 23; i <= 30; i++) {
        if (await tryRegister(i)) break;
        await new Promise(r => setTimeout(r, 1000)); // Czekaj 1s
    }
}

main().catch(console.error);
