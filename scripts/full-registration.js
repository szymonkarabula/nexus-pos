const https = require('https');
const fs = require('fs');
const agent = new https.Agent({ rejectUnauthorized: false });

const LOCATION_ID = '36499';
const POS_NUM = '11';
const MPUID = '676773000000000' + LOCATION_ID.padStart(5, '0') + POS_NUM.padStart(4, '0');

console.log('=== PEŁNA SEKWENCJA REJESTRACJI JAK PC POS ===');
console.log('MPUID:', MPUID);
console.log('');

// Krok 1: POST /v2/auth/registration
const regBody = JSON.stringify({
    mp_vendor_code: 'NEXUS',
    mpuid: MPUID,
    location_id: LOCATION_ID,
    source: 'rad3'
});

console.log('KROK 1: POST /v2/auth/registration');
console.log('Body:', regBody);
console.log('');

const req = https.request({
    hostname: 'rad.mparagon.pl',
    port: 10443,
    path: '/v2/auth/registration',
    method: 'POST',
    agent,
    headers: { 
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(regBody)
    }
}, res => {
    let data = '';
    res.on('data', c => data += c);
    res.on('end', () => {
        console.log('Response Status:', res.statusCode);
        console.log('Response Headers:', JSON.stringify(res.headers, null, 2));
        console.log('Response Body:', data || '(puste)');
        console.log('');
        
        if (res.statusCode === 201 || res.statusCode === 200) {
            console.log('=== REJESTRACJA UDANA! ===');
            
            // Sprawdź czy jest token w odpowiedzi
            try {
                const json = JSON.parse(data);
                console.log('Parsed JSON:', JSON.stringify(json, null, 2));
                
                if (json.token) {
                    console.log('\n*** TOKEN ZNALEZIONY! ***');
                    console.log('Token:', json.token);
                    
                    fs.writeFileSync('RADSRV_TOKEN.json', JSON.stringify({
                        token: json.token,
                        crypto_key: json.crypto_key,
                        mpuid: MPUID,
                        source: 'RadServ registration response'
                    }, null, 2));
                    console.log('Zapisano do RADSRV_TOKEN.json');
                }
            } catch(e) {
                console.log('Nie JSON lub brak tokena w odpowiedzi');
            }
            
            // Krok 2: PATCH /v2/auth/confirm
            setTimeout(() => {
                console.log('\nKROK 2: PATCH /v2/auth/confirm');
                
                const confirmReq = https.request({
                    hostname: 'rad.mparagon.pl',
                    port: 10443,
                    path: '/v2/auth/confirm',
                    method: 'PATCH',
                    agent,
                    headers: { 'Content-Type': 'application/json' }
                }, confirmRes => {
                    let confirmData = '';
                    confirmRes.on('data', c => confirmData += c);
                    confirmRes.on('end', () => {
                        console.log('Confirm Status:', confirmRes.statusCode);
                        console.log('Confirm Body:', confirmData || '(puste)');
                        
                        if (confirmData) {
                            try {
                                const confirmJson = JSON.parse(confirmData);
                                console.log('Confirm JSON:', JSON.stringify(confirmJson, null, 2));
                                
                                if (confirmJson.token) {
                                    console.log('\n*** TOKEN W CONFIRM! ***');
                                }
                            } catch(e) {}
                        }
                    });
                });
                
                confirmReq.on('error', e => console.error('Confirm error:', e.message));
                confirmReq.write('{}');
                confirmReq.end();
            }, 1000);
            
        } else if (res.statusCode === 493) {
            console.log('Błąd 493: Brak wolnych stanowisk');
        } else if (res.statusCode === 494) {
            console.log('Błąd 494: MPUID już zarejestrowane');
        } else if (res.statusCode === 500) {
            console.log('Błąd 500: Wewnętrzny błąd serwera');
        }
    });
});

req.on('error', e => console.error('Błąd:', e.message));
req.write(regBody);
req.end();
