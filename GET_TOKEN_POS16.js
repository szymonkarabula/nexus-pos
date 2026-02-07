/**
 * Pobranie tokena dla stanowiska 16 CCI z chmury
 */
const https = require('https');
const crypto = require('crypto');
const fs = require('fs');

const LOCATION_ID = '36499';
const PIN = '399975';
const MPUID = '676773000000000364990016';  // CCI stanowisko 16

console.log('╔════════════════════════════════════════════════════════╗');
console.log('║  🔑 POBIERANIE TOKENA DLA STANOWISKA 16 CCI           ║');
console.log('╚════════════════════════════════════════════════════════╝\n');

console.log(`📍 MPUID: ${MPUID}`);

function requestCloud(path, method, body, token = null) {
    return new Promise((resolve, reject) => {
        const bodyStr = JSON.stringify(body);
        const headers = {
            'Content-Type': 'application/json',
            'Content-Length': Buffer.byteLength(bodyStr)
        };
        if (token) {
            headers['Authorization'] = `Bearer ${token}`;
        }
        const options = {
            hostname: 'edge-api.europlatform.pl',
            port: 443,
            path: path,
            method: method,
            headers: headers,
            rejectUnauthorized: false
        };
        const req = https.request(options, (res) => {
            let data = '';
            res.on('data', chunk => data += chunk);
            res.on('end', () => resolve({ status: res.statusCode, body: data }));
        });
        req.on('error', reject);
        req.write(bodyStr);
        req.end();
    });
}

async function main() {
    // Próba rejestracji w chmurze (może zwróci istniejący token)
    console.log('[1/1] Rejestracja w chmurze...');
    
    const regData = {
        "mp_vendor_code": "CCI",
        "mpuid": MPUID,
        "location_id": LOCATION_ID,
        "source": "rad3",
        "pin": PIN
    };
    
    const regRes = await requestCloud('/v2/auth/registration', 'POST', regData);
    console.log(`   Status: ${regRes.status}`);
    
    if (regRes.status === 201 || regRes.status === 200) {
        console.log('   ✅ Token otrzymany!');
        const bodyJson = JSON.parse(regRes.body);
        
        const creds = {
            mpuid: MPUID,
            token: bodyJson.token,
            crypto_key: bodyJson.crypto_key,
            vendor: "CCI",
            location_id: LOCATION_ID,
            pos_num: "16"
        };
        
        fs.writeFileSync('cci_pos16_token.json', JSON.stringify(creds, null, 2));
        console.log('   💾 Zapisano: cci_pos16_token.json');
        console.log(`   🔑 Token: ${creds.token.substring(0, 50)}...`);
        console.log(`   🔐 Key: ${creds.crypto_key.substring(0, 20)}...`);
        
        return creds;
    } else if (regRes.status === 494) {
        console.log('   ⚠️ Stanowisko 16 już zarejestrowane w chmurze');
        console.log(`   Body: ${regRes.body}`);
        
        // Jeśli RadServ je zarejestrował, token jest w RadServ
        console.log('\n💡 Token jest w RadServ - trzeba użyć RadServ API');
    } else {
        console.log(`   ❌ ${regRes.body}`);
    }
}

main().catch(e => console.error('❌ BŁĄD:', e.message));
