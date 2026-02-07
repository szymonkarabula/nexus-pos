const https = require('https');
const fs = require('fs');

// KONFIGURACJA
const POS_NUMBER = "0023"; // NOWE STANOWISKO
const LOCATION_ID = "36499";
const MPUID_PREFIX = "67677300000000"; // Prefix CCI
const MPUID = `${MPUID_PREFIX}${LOCATION_ID}${POS_NUMBER}`;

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

async function main() {
    console.log(`🚀 REJESTRACJA POS ${POS_NUMBER} (MPUID: ${MPUID})...`);

    // 1. REJESTRACJA
    const regData = {
        "mp_vendor_code": "CCI", // Rejestrujemy jako CCI (bo to nasz prefix)
        "mpuid": MPUID,
        "location_id": LOCATION_ID,
        "source": "rad3",
        "pin": null
    };

    console.log("   Wysyłanie żądania rejestracji...");
    const regRes = await request('/v2/auth/registration', 'POST', regData);
    
    if (regRes.statusCode !== 201) {
        console.log(`❌ Błąd rejestracji: ${regRes.statusCode}`);
        console.log(regRes.body);
        return;
    }

    console.log("✅ Rejestracja wstępna OK!");
    
    // Parsowanie tokena z nagłówków (w RadServ token jest w body lub nagłówku, tutaj zakładam że RadServ zwróci go w body jak proxy)
    // Ale czekaj, RadServ zwraca 201 i token w body? Sprawdźmy logi.
    // W poprzednim sukcesie (pos21) token był w response body.
    
    let token = "";
    let key = "";
    
    try {
        const bodyJson = JSON.parse(regRes.body);
        if (bodyJson.token) token = bodyJson.token;
        if (bodyJson.crypto_key) key = bodyJson.crypto_key;
    } catch (e) {}

    if (!token) {
        console.log("⚠️ Nie znaleziono tokena w odpowiedzi 201. Próbuję confirm...");
    } else {
        console.log("🔑 Otrzymano TOKEN!");
    }

    // 2. CONFIRM
    console.log("   Potwierdzanie rejestracji...");
    const confirmRes = await request('/v2/auth/confirm', 'PATCH', regData);
    
    if (confirmRes.statusCode === 200) {
        console.log("✅ Rejestracja potwierdzona!");
        
        // Zapisz dane
        if (token) {
            const data = {
                token: token,
                crypto_key: key || "BRAK_KLUCZA_W_ODPOWIEDZI", // Klucz może być stały lub w innym miejscu
                mpuid: MPUID
            };
            fs.writeFileSync('pos23_token.json', JSON.stringify(data, null, 2));
            console.log("💾 Zapisano pos23_token.json");
        }
    } else {
        console.log(`❌ Błąd confirm: ${confirmRes.statusCode}`);
        console.log(confirmRes.body);
    }
}

main().catch(console.error);
