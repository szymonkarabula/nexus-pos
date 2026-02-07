const https = require('https');
const fs = require('fs');

// KONFIGURACJA
const LOCATION_ID = "36499";
const PIN = "399975";

function requestCloud(path, method, body) {
    return new Promise((resolve, reject) => {
        const bodyStr = JSON.stringify(body);
        
        const options = {
            hostname: 'edge-api.europlatform.pl',
            port: 443,
            path: path,
            method: method,
            headers: { 
                'Content-Type': 'application/json',
                'Content-Length': Buffer.byteLength(bodyStr)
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
        req.write(bodyStr);
        req.end();
    });
}

async function tryRegister(posNum, vendorCode, mpuidPrefix) {
    const posStr = posNum.toString().padStart(4, '0');
    const mpuid = `${mpuidPrefix}${LOCATION_ID}${posStr}`;
    
    console.log(`\n🔄 Próba rejestracji jako ${vendorCode} POS ${posStr}`);
    console.log(`   MPUID: ${mpuid}`);

    const regData = {
        "mp_vendor_code": vendorCode,
        "mpuid": mpuid,
        "location_id": LOCATION_ID,
        "source": "rad3",
        "pin": PIN
    };

    const regRes = await requestCloud('/v2/auth/registration', 'POST', regData);
    
    console.log(`   Status: ${regRes.statusCode}`);
    
    if (regRes.statusCode === 201 || regRes.statusCode === 200) {
        console.log(`✅ SUKCES!`);
        console.log(`   Body: ${regRes.body.substring(0, 200)}...`);
        
        try {
            const bodyJson = JSON.parse(regRes.body);
            const data = { 
                token: bodyJson.token, 
                crypto_key: bodyJson.crypto_key, 
                mpuid, 
                vendor: vendorCode 
            };
            const filename = `direct_${vendorCode.toLowerCase()}_pos${posNum}_token.json`;
            fs.writeFileSync(filename, JSON.stringify(data, null, 2));
            console.log(`💾 Zapisano ${filename}`);
            return { success: true, data };
        } catch (e) {
            console.log(`⚠️ Błąd parsowania: ${e.message}`);
        }
    } else if (regRes.statusCode === 494) {
        console.log(`   ⚠️ Już zarejestrowane`);
    } else if (regRes.statusCode === 493) {
        console.log(`   ⚠️ Brak wolnych slotów`);
    } else {
        console.log(`   Body: ${regRes.body}`);
    }
    return { success: false };
}

async function main() {
    console.log("🚀 REJESTRACJA BEZPOŚREDNIO W CHMURZE (Edge API)\n");

    // Próba jako INSFT (prefix Insoft: 7378837970840003)
    for (let i = 2; i <= 10; i++) {
        const result = await tryRegister(i, "INSFT", "7378837970840003");
        if (result.success) {
            return result.data;
        }
        await new Promise(r => setTimeout(r, 500));
    }

    // Próba jako CCI (prefix CCI: 67677300000000)
    console.log("\n--- Próbuję jako CCI ---");
    for (let i = 30; i <= 40; i++) {
        const result = await tryRegister(i, "CCI", "67677300000000");
        if (result.success) {
            return result.data;
        }
        await new Promise(r => setTimeout(r, 500));
    }

    console.log("\n❌ Nie udało się zarejestrować żadnego stanowiska.");
}

main().catch(console.error);
