const https = require('https');

process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';

const CONFIG = {
    host: '127.0.0.1',
    port: 10443,
    mpuid: '676773000000000364990011',  // Aktualne MCUID z diagnostyki
    locationId: '36499',
    pin: '399975'
};

async function request(endpoint, method, data, headers = {}) {
    return new Promise((resolve, reject) => {
        const isJson = typeof data === 'object' && data !== null;
        const body = isJson ? JSON.stringify(data) : data;
        
        const options = {
            hostname: CONFIG.host,
            port: CONFIG.port,
            path: endpoint,
            method: method,
            headers: {
                'Content-Type': 'application/json',
                'User-Agent': 'PcmPlatform',
                ...headers,
                ...(body ? { 'Content-Length': Buffer.byteLength(body) } : {})
            },
            rejectUnauthorized: false
        };

        const req = https.request(options, (res) => {
            let responseBody = '';
            res.on('data', chunk => responseBody += chunk);
            res.on('end', () => {
                resolve({ status: res.statusCode, body: responseBody, headers: res.headers });
            });
        });
        req.on('error', reject);
        if (body) req.write(body);
        req.end();
    });
}

async function main() {
    console.log('🎯 WYSYŁANIE DIAGNOSTYKI POS - Stanowisko 11');
    console.log(`📍 MCUID: ${CONFIG.mpuid}`);
    console.log('='.repeat(70));
    
    try {
        console.log('\n[1/2] Pobieranie tokenu dla aktualnego MCUID...');
        const regData = {
            mp_vendor_code: "INSFT",
            mpuid: CONFIG.mpuid,
            location_id: CONFIG.locationId,
            source: "rad3",
            pin: CONFIG.pin
        };
        
        const tokenRes = await request('/v2/auth/registration', 'POST', regData);
        console.log(`Status: ${tokenRes.status}`);
        
        if (tokenRes.status !== 200 && tokenRes.status !== 201) {
            console.log(`Body: ${tokenRes.body}`);
            throw new Error(`Nie można pobrać tokenu: ${tokenRes.status}`);
        }
        
        const tokenData = JSON.parse(tokenRes.body);
        console.log(`✅ Token: ${tokenData.token.substring(0, 35)}...`);
        console.log(`✅ Crypto: ${tokenData.crypto_key}`);
        
        console.log('\n[2/2] Wysyłanie diagnostyki POS (INSFT 3.5.2)...');
        
        // Próba 1: /v2/mp/diagnostics
        console.log('\n   Próba 1: /v2/mp/diagnostics');
        const diagData1 = {
            "mp_vendor_code": "INSFT",
            "mp_version": "3.5.2",
            "mpuid": CONFIG.mpuid,
            "location_id": CONFIG.locationId,
            "source": "rad3",
            "timestamp": new Date().toISOString(),
            "companies": [{
                "locations": [{
                    "devices": [{
                        "last_receipt_no": "0",
                        "mcuid": CONFIG.mpuid,
                        "pos_ver": "3.5.2"
                    }],
                    "id": CONFIG.locationId
                }],
                "nip": ""
            }],
            "current_scripts_version": "3.0.1",
            "embedded_scripts_version": "3.0.1",
            "mp_firmware_ver": "R3",
            "mp_firmware_sub_ver": "5.2",
            "version": "3.5.2"
        };
        
        const diagRes1 = await request('/v2/mp/diagnostics', 'POST', diagData1, {
            'Authorization': `Bearer ${tokenData.token}`
        });
        console.log(`   Status: ${diagRes1.status}`);
        console.log(`   Body: ${diagRes1.body.substring(0, 200)}`);
        
        if (diagRes1.status === 200) {
            console.log('\n✅✅✅ SUKCES! DIAGNOSTYKA POS WYSŁANA! ✅✅✅');
            console.log('\n🎯 SPRAWDŹ TERAZ https://127.0.0.1:10443/menu/diagnostics');
            console.log('   Diagnostyka POS powinna być widoczna!');
            return;
        }
        
        // Próba 2: /v2/mp/status
        console.log('\n   Próba 2: /v2/mp/status');
        const diagData2 = {
            "mp_vendor_code": "INSFT",
            "mp_version": "3.5.2",
            "mpuid": CONFIG.mpuid,
            "location_id": CONFIG.locationId,
            "source": "rad3"
        };
        
        const diagRes2 = await request('/v2/mp/status', 'POST', diagData2, {
            'Authorization': `Bearer ${tokenData.token}`
        });
        console.log(`   Status: ${diagRes2.status}`);
        console.log(`   Body: ${diagRes2.body.substring(0, 200)}`);
        
        if (diagRes2.status === 200) {
            console.log('\n✅ DIAGNOSTYKA WYSŁANA przez /v2/mp/status');
        }
        
        // Próba 3: /v2/pos/online/diagnostics
        console.log('\n   Próba 3: /v2/pos/online/diagnostics');
        const diagData3 = {
            "vendor": "INSFT",
            "version": "3.5.2",
            "mpuid": CONFIG.mpuid,
            "location_id": CONFIG.locationId
        };
        
        const diagRes3 = await request('/v2/pos/online/diagnostics', 'POST', diagData3, {
            'Authorization': `Bearer ${tokenData.token}`
        });
        console.log(`   Status: ${diagRes3.status}`);
        console.log(`   Body: ${diagRes3.body.substring(0, 200)}`);
        
        console.log('\n🔍 SPRAWDŹ DIAGNOSTYKĘ: https://127.0.0.1:10443/menu/diagnostics');
        
    } catch (error) {
        console.error('\n❌ BŁĄD:', error.message);
        process.exit(1);
    }
}

main();
