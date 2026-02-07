/**
 * Rejestracja stanowiska 5 dla Nexus POS
 */
const https = require('https');
const fs = require('fs');
const agent = new https.Agent({ rejectUnauthorized: false });

const LOCATION_ID = '36499';
const POS_NUM = '5';
const PIN = '399975';
const MPUID = '676773000000000' + LOCATION_ID.padStart(5, '0') + POS_NUM.padStart(4, '0');

console.log('=== REJESTRACJA STANOWISKA 5 DLA NEXUS ===\n');
console.log('Location ID:', LOCATION_ID);
console.log('POS Number:', POS_NUM);
console.log('MPUID:', MPUID);

// Krok 1: Rejestracja przez API (żeby dostać crypto_key)
const regBody = JSON.stringify({
    mp_vendor_code: 'NEXUS',
    mpuid: MPUID,
    location_id: LOCATION_ID,
    source: 'rad3',
    pin: PIN
});

console.log('\n[1] POST /v2/auth/registration...');

const req = https.request({
    hostname: 'rad.mparagon.pl',
    port: 10443,
    path: '/v2/auth/registration',
    method: 'POST',
    agent,
    headers: { 'Content-Type': 'application/json' }
}, res => {
    let data = '';
    res.on('data', c => data += c);
    res.on('end', () => {
        console.log('Status:', res.statusCode);
        
        if (res.statusCode === 201 || res.statusCode === 200) {
            console.log('\n*** REJESTRACJA UDANA! ***\n');
            
            try {
                const json = JSON.parse(data);
                console.log('Token:', json.token ? json.token.substring(0, 60) + '...' : 'BRAK');
                console.log('Crypto Key:', json.crypto_key || 'BRAK');
                console.log('Location:', json.location_data?.fullName || 'BRAK');
                
                // Zapisz dane do plików
                if (json.token && json.crypto_key) {
                    fs.writeFileSync('nexus_pos5_token.dat', json.token);
                    fs.writeFileSync('nexus_pos5_cryptokey.dat', json.crypto_key);
                    fs.writeFileSync('nexus_pos5_registration.json', JSON.stringify({
                        token: json.token,
                        crypto_key: json.crypto_key,
                        mpuid: MPUID,
                        location_id: LOCATION_ID,
                        pos_num: POS_NUM,
                        location_data: json.location_data,
                        registered_at: new Date().toISOString()
                    }, null, 2));
                    
                    console.log('\nZapisano:');
                    console.log('  - nexus_pos5_token.dat');
                    console.log('  - nexus_pos5_cryptokey.dat');
                    console.log('  - nexus_pos5_registration.json');
                }
                
                // Krok 2: Rejestracja przez menu (żeby RadServ zapisał dane)
                console.log('\n[2] Rejestracja przez menu...');
                
                https.get({
                    hostname: 'rad.mparagon.pl',
                    port: 10443,
                    path: `/menu/register?location_id=${LOCATION_ID}&pos_num=${POS_NUM}`,
                    agent
                }, menuRes => {
                    let menuData = '';
                    menuRes.on('data', c => menuData += c);
                    menuRes.on('end', () => {
                        if (menuData.includes('prawidłowo')) {
                            console.log('Menu: SUKCES!');
                            console.log('\n🎉 STANOWISKO 5 ZAREJESTROWANE! 🎉');
                            console.log('\nTeraz możesz używać crypto_key do szyfrowania.');
                        } else if (menuData.includes('494')) {
                            console.log('Menu: MPUID już zarejestrowane (ale mamy crypto_key!)');
                        } else {
                            console.log('Menu status:', menuRes.statusCode);
                        }
                    });
                });
                
            } catch (e) {
                console.log('Błąd parsowania:', e.message);
                console.log('Raw response:', data);
            }
        } else if (res.statusCode === 493) {
            console.log('Błąd 493: Brak wolnych stanowisk');
        } else if (res.statusCode === 494) {
            console.log('Błąd 494: MPUID już zarejestrowane');
            console.log('Spróbuj stanowisko 6');
        } else {
            console.log('Błąd:', data || '(puste)');
        }
    });
});

req.on('error', e => console.error('Error:', e.message));
req.write(regBody);
req.end();
