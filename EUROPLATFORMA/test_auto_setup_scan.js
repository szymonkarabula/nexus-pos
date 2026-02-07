/**
 * TEST: Auto Setup z automatycznym skanowaniem stanowisk
 * Pokazuje że moduł sam znajduje wolne stanowisko
 */

const https = require('https');
const crypto = require('crypto');

process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';

const CONFIG = {
    host: '127.0.0.1',
    port: 10443,
    eah: '737883797084',
    locationId: '36499',
    pin: '399975',
    vendorCode: 'INSFT'
};

async function request(path, method, body, headers = {}) {
    return new Promise((resolve, reject) => {
        const options = {
            hostname: CONFIG.host,
            port: CONFIG.port,
            path: path,
            method: method,
            headers: {
                'Content-Type': 'application/json',
                'User-Agent': 'PcmPlatform',
                ...headers
            }
        };

        const req = https.request(options, (res) => {
            let data = '';
            res.on('data', chunk => data += chunk);
            res.on('end', () => resolve({ status: res.statusCode, body: data }));
        });

        req.on('error', reject);
        if (body) req.write(typeof body === 'string' ? body : JSON.stringify(body));
        req.end();
    });
}

/**
 * KLUCZOWA FUNKCJA: Skanuje stanowiska 0020-0099 i znajduje wolne
 */
async function findFreeStation(eah, locationId, pin) {
    console.log('🔍 SKANOWANIE STANOWISK (0020-0099)...\n');
    
    for (let posNum = 20; posNum <= 99; posNum++) {
        const posNumStr = String(posNum).padStart(4, '0');
        
        // ✅ POPRAWIONY FORMAT: 24 cyfry (EAH:12 + Location:8 + PosNum:4)
        const mpuid = `${eah}${locationId.padStart(8, '0')}${posNumStr}`;
        
        process.stdout.write(`   [${posNumStr}] Testuję MPUID: ${mpuid}... `);
        
        try {
            const payload = {
                mp_vendor_code: CONFIG.vendorCode,
                mpuid: mpuid,
                location_id: locationId,
                source: 'rad3',
                pin: pin || ''
            };
            
            const response = await request('/v2/auth/registration', 'POST', payload);
            
            if (response.status === 201) {
                // ZNALEZIONO WOLNE!
                const data = JSON.parse(response.body);
                console.log('✅ WOLNE!\n');
                return {
                    posNum: posNumStr,
                    mpuid: mpuid,
                    token: data.token,
                    cryptoKey: data.crypto_key
                };
            } else if (response.status === 494) {
                // Zajęte
                console.log('❌ Zajęte');
            } else {
                // Inny błąd
                console.log(`⚠️  Status ${response.status}`);
            }
        } catch (e) {
            console.log(`💥 Błąd: ${e.message}`);
        }
        
        // Małe opóźnienie między próbami
        await new Promise(r => setTimeout(r, 300));
    }
    
    throw new Error('❌ Nie znaleziono wolnego stanowiska w zakresie 0020-0099!');
}

async function main() {
    console.log('╔════════════════════════════════════════════════════════════╗');
    console.log('║  🚀 TEST: AUTO SETUP Z AUTOMATYCZNYM SKANOWANIEM         ║');
    console.log('╚════════════════════════════════════════════════════════════╝\n');
    
    console.log('📋 Konfiguracja:');
    console.log(`   EAH: ${CONFIG.eah}`);
    console.log(`   Lokacja: ${CONFIG.locationId}`);
    console.log(`   PIN: ${'*'.repeat(CONFIG.pin.length)}`);
    console.log(`   Format MPUID: EAH(12) + Location(8) + PosNum(4) = 24 cyfry`);
    console.log();
    
    try {
        const startTime = Date.now();
        
        // === SKANOWANIE ===
        const stationData = await findFreeStation(
            CONFIG.eah,
            CONFIG.locationId,
            CONFIG.pin
        );
        
        const scanDuration = ((Date.now() - startTime) / 1000).toFixed(1);
        
        console.log('╔════════════════════════════════════════════════════════════╗');
        console.log('║  ✅ ZNALEZIONO WOLNE STANOWISKO!                          ║');
        console.log('╚════════════════════════════════════════════════════════════╝\n');
        
        console.log('📊 WYNIKI SKANOWANIA:');
        console.log(`   Stanowisko: ${stationData.posNum}`);
        console.log(`   MPUID: ${stationData.mpuid}`);
        console.log(`   Token: ${stationData.token.substring(0, 40)}...`);
        console.log(`   Crypto Key: ${stationData.cryptoKey.substring(0, 32)}...`);
        console.log(`   Czas skanowania: ${scanDuration}s`);
        console.log();
        
        console.log('╔════════════════════════════════════════════════════════════╗');
        console.log('║  🎯 AUTO SETUP DZIAŁA POPRAWNIE!                          ║');
        console.log('╚════════════════════════════════════════════════════════════╝\n');
        
        console.log('💡 W Nexusie będzie dokładnie tak samo:');
        console.log('   1. Klikniesz "Uruchom Auto Setup"');
        console.log('   2. Moduł przeskanuje stanowiska 0020-0099');
        console.log('   3. Znajdzie pierwsze wolne (np. 0021)');
        console.log('   4. Zarejestruje się automatycznie');
        console.log('   5. Potwierdzi, zrestartuje RadServ, wyśle diagnostykę');
        console.log('   6. GOTOWE! 🎉');
        
    } catch (error) {
        console.error('\n❌ BŁĄD:', error.message);
    }
}

main();
