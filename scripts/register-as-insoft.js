const https = require('https');
const fs = require('fs');

// KONFIGURACJA - UDAJEMY INSOFT!
const LOCATION_ID = "36499";
const PIN = "399975";
const MPUID_PREFIX = "73788379708400"; // Prefix INSOFT (jak PC POS)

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
    // Format INSOFT: 73788379708400 + 03 + LOCATION_ID + POS_NUM
    // Z logów PC POS: 737883797084000364990001
    // Czyli: 7378837970840003 + 6499 + 0001
    const mpuid = `7378837970840003${LOCATION_ID}${posStr}`;
    
    console.log(`🔄 Próba rejestracji jako INSOFT POS ${posStr} (MPUID: ${mpuid})...`);

    const regData = {
        "mp_vendor_code": "INSFT", // <--- INSOFT!
        "mpuid": mpuid,
        "location_id": LOCATION_ID,
        "source": "rad3",
        "pin": PIN
    };

    const regRes = await request('/v2/auth/registration', 'POST', regData);
    
    console.log(`   Status: ${regRes.statusCode}`);
    
    if (regRes.statusCode === 201 || regRes.statusCode === 200) {
        console.log(`✅ SUKCES! POS ${posStr} zarejestrowany jako INSOFT!`);
        console.log(`   Body: ${regRes.body}`);
        
        let token = "";
        let key = "";
        try {
            const bodyJson = JSON.parse(regRes.body);
            if (bodyJson.token) token = bodyJson.token;
            if (bodyJson.crypto_key) key = bodyJson.crypto_key;
        } catch (e) {}

        // Confirm
        console.log("   Potwierdzanie...");
        const confirmRes = await request('/v2/auth/confirm', 'PATCH', regData);
        console.log(`   Confirm status: ${confirmRes.statusCode}`);
        
        // Zapisz
        if (token) {
            const data = { token, crypto_key: key, mpuid, vendor: "INSFT" };
            fs.writeFileSync(`insoft_pos${posNum}_token.json`, JSON.stringify(data, null, 2));
            console.log(`💾 Zapisano insoft_pos${posNum}_token.json`);
            return true;
        }
    } else if (regRes.statusCode === 494) {
        console.log(`   ⚠️ Już zarejestrowane`);
    } else if (regRes.statusCode === 493) {
        console.log(`   ⚠️ Brak wolnych slotów`);
    } else {
        console.log(`   Body: ${regRes.body}`);
    }
    return false;
}

async function main() {
    console.log("🎭 REJESTRACJA JAKO INSOFT PC POS\n");
    
    // Próbujemy stanowiska od 2 do 10 (1 jest zajęte przez prawdziwy PC POS)
    for (let i = 2; i <= 10; i++) {
        if (await tryRegister(i)) break;
        await new Promise(r => setTimeout(r, 1000)); // Czekaj 1s
    }
}

main().catch(console.error);
