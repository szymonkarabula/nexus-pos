const crypto = require('crypto');
const https = require('https');
const fs = require('fs');
const agent = new https.Agent({ rejectUnauthorized: false });

// Dane z rejestracji
const cryptoKeyHex = '4D7D58391609B44617C4FB072DEA07282B2A5585322E6C3166E2BC5CA254FBEB';
const key = Buffer.from(cryptoKeyHex, 'hex');
const mpuid = '676773000000000364990010';

// Oryginalny token z odpowiedzi (do porównania)
const originalToken = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJleHAiOjIwODQ1NTUyNDEsImlhdCI6MTc2OTAyMjQ0MiwiaXNzIjoiY29tcC1jaSIsIm1wdWlkIjoiNjc2NzczMDAwMDAwMDAwMzY0OTkwMDEwIn0.FJCMAVDSQAreKML_OiiLhPGazy5vU_qrcU4f40WoB-E';

// Zapisz dane
fs.writeFileSync('WORKING_TOKEN.json', JSON.stringify({
    token: originalToken,
    mpuid: mpuid,
    crypto_key: cryptoKeyHex,
    location_id: '36499',
    pos_num: '10',
    created: new Date().toISOString()
}, null, 2));
console.log('Zapisano WORKING_TOKEN.json');

// Test oryginalnego tokena
console.log('\n=== TEST ORYGINALNEGO TOKENA ===');
console.log('Token:', originalToken.substring(0, 60) + '...');
console.log('MPUID:', mpuid);

const body = JSON.stringify({
    radId: mpuid,
    receipt: [{
        cardNumber: '',
        cash: '0.00',
        currency: 'PLN',
        dailyReportNumber: '0',
        printerId: '',
        printoutNumber: '0',
        receiptNumber: '2222',
        timestampDate: '2026.01.21',
        timestampTime: '21:20:00',
        totalPositions: '1',
        value: '9.99'
    }],
    receiptDetails: [{
        currency: 'PLN',
        discount: '0.00',
        group: '21',
        isCancelled: false,
        isPackage: false,
        isReturn: false,
        position: '1',
        price: '9.99',
        prodBarcode: '5901234123457',
        prodCode: '5901234123457',
        prodName: 'TEST FINAL',
        quantity: '1.000',
        receiptNumber: '2222',
        value: '9.99',
        vat: 'A'
    }],
    terminalUniqueNumber: mpuid
});

const req = https.request({
    hostname: 'rad.mparagon.pl',
    port: 10443,
    path: '/v2/pos/online/promo/calculate2',
    method: 'POST',
    agent,
    headers: {
        'Content-Type': 'application/json',
        'Authorization': 'Bearer ' + originalToken
    }
}, res => {
    let data = '';
    res.on('data', c => data += c);
    res.on('end', () => {
        console.log('\nStatus:', res.statusCode);
        if (res.statusCode === 200) {
            console.log('\n***** SUKCES!!! TOKEN DZIALA!!! *****');
            console.log('Response:', data.substring(0, 400));
        } else {
            console.log('Nie działa:', data || '(puste)');
            
            // Sprawdź diagnostykę
            console.log('\nSprawdzam diagnostykę RadServ...');
            checkDiagnostics();
        }
    });
});

req.on('error', e => console.error('Błąd:', e.message));
req.write(body);
req.end();

function checkDiagnostics() {
    https.get({
        hostname: 'rad.mparagon.pl',
        port: 10443,
        path: '/menu/diagnostics',
        agent
    }, res => {
        let data = '';
        res.on('data', c => data += c);
        res.on('end', () => {
            const mcuidMatch = data.match(/676773\d{18}/);
            console.log('Aktualny MCUID w RadServ:', mcuidMatch ? mcuidMatch[0] : 'nie znaleziono');
        });
    });
}
