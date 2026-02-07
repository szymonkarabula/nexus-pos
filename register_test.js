const https = require('https');

async function run() {
    const locationId = '36499';
    const pin = '399975';
    const printerPart = '737883797084000';
    
    // Celujemy w stanowiska 7 i 10
    const targetStations = [7, 10];
    
    for (let i of targetStations) {
        const stationNum = i.toString().padStart(4, '0');
        const mpuid = `${printerPart}${locationId}${stationNum}`;
        console.log(`\n[${i}] PRÓBA REJESTRACJI NA STANOWISKO: ${mpuid}...`);
        
        const data = JSON.stringify({
            mp_vendor_code: "INSFT",
            mpuid: mpuid,
            location_id: locationId,
            source: "rad3",
            pin: pin
        });

        const options = {
            hostname: '127.0.0.1',
            port: 10443,
            path: '/v2/auth/registration',
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'User-Agent': 'PcmPlatform',
                'Content-Length': Buffer.byteLength(data)
            },
            rejectUnauthorized: false
        };

        try {
            console.log(`📡 Wysyłam żądanie rejestracji dla slotu ${i}...`);
            const res = await new Promise((resolve, reject) => {
                const req = https.request(options, (res) => {
                    let d = '';
                    res.on('data', chunk => d += chunk);
                    res.on('end', () => resolve({ status: res.statusCode, body: d }));
                });
                req.on('error', reject);
                req.write(data);
                req.end();
            });

            console.log(`📥 Status odpowiedzi: ${res.status}`);
            
            if (res.status === 201 || res.status === 200) {
                console.log('✅ SUKCES! Slot jest dostępny.');
                const responseData = JSON.parse(res.body);
                console.log('🔑 Token:', responseData.token);
                console.log('🔐 Crypto Key:', responseData.crypto_key);
                
                // KROK 2: POTWIERDZENIE (CONFIRM)
                console.log('2️⃣ Potwierdzanie rejestracji (Confirm)...');
                const confirmData = JSON.stringify({
                    mp_vendor_code: "INSFT",
                    mpuid: mpuid,
                    location_id: locationId,
                    source: "rad3"
                });
                
                const confirmOptions = {
                    hostname: '127.0.0.1', port: 10443, path: '/v2/auth/confirm', method: 'PATCH',
                    headers: {
                        'Content-Type': 'application/json',
                        'User-Agent': 'PcmPlatform',
                        'Authorization': `Bearer ${responseData.token}`,
                        'Content-Length': Buffer.byteLength(confirmData)
                    },
                    rejectUnauthorized: false
                };
                
                const confRes = await new Promise((resolve) => {
                    const req = https.request(confirmOptions, (res) => {
                        let d = '';
                        res.on('data', chunk => d += chunk);
                        res.on('end', () => resolve({ status: res.statusCode, body: d }));
                    });
                    req.write(confirmData);
                    req.end();
                });
                
                console.log(`📥 Status potwierdzenia: ${confRes.status}`);
                if (confRes.status === 200) {
                    console.log('🎉 REJESTRACJA KOMPLETNA W RADSERV!');
                    console.log('🚀 Teraz usługa musi zostać zrestartowana, aby załadować nową tożsamość.');
                    break;
                } else {
                    console.log('⚠️ Potwierdzenie nie powiodło się, ale mamy token. Spróbujemy go zapisać ręcznie.');
                }
            } else if (res.status === 494) {
                console.log('⚠️ Stanowisko jest już zajęte w chmurze EuroPlatform.');
            } else if (res.status === 493) {
                console.log('❌ Stanowisko niedostępne (Błąd 493 - Prawdopodobnie brak uprawnień w lokacji).');
            } else {
                console.log(`❌ Nieoczekiwany błąd: ${res.body}`);
            }
        } catch (e) {
            console.error('❌ Błąd krytyczny:', e.message);
        }
        
        await new Promise(r => setTimeout(r, 1000));
    }
}

run();
