const https = require('https');
const agent = new https.Agent({ rejectUnauthorized: false });

// Sprawdź czy RadServ wymaga tokena do send_receipt
console.log('=== TEST: Czy RadServ sam dodaje token? ===\n');

// 1. Najpierw sprawdź status - czy jest endpoint bez tokena
const statusReq = https.request({
    hostname: 'rad.mparagon.pl',
    port: 10443,
    path: '/v2/mp/status',
    method: 'POST',
    agent,
    headers: { 'Content-Type': 'application/json' }
}, res => {
    let data = '';
    res.on('data', c => data += c);
    res.on('end', () => {
        console.log('1. /v2/mp/status - Status:', res.statusCode);
        try {
            const json = JSON.parse(data);
            console.log('   Wersja:', json.version);
            console.log('   Promocje:', json.number_of_promotions);
            
            // Sprawdź extended
            if (json.extended) {
                const ext = JSON.parse(json.extended);
                console.log('   Environment:', ext.environment);
                console.log('   MCUID:', ext.mcuid);
            }
        } catch (e) {
            console.log('   Odpowiedź:', data.substring(0, 200));
        }
        
        // 2. Teraz sprawdź send_receipt
        testSendReceipt();
    });
});
statusReq.on('error', e => console.error('Błąd status:', e.message));
statusReq.write('{}');
statusReq.end();

function testSendReceipt() {
    console.log('\n2. /v2/pos/online/receipts/send_receipt - TEST');
    
    const receiptData = {
        transaction_id: 'NEXUS-TEST-' + Date.now(),
        timestamp: new Date().toISOString(),
        total: 5.99,
        positions: [
            { 
                ean: '5901234123457', 
                name: 'Test Nexus', 
                quantity: 1, 
                price: 5.99, 
                vat_rate: 'A' 
            }
        ],
        loyalty_card: null,
        payment_method: 'cash',
        cashier_id: 'NEXUS',
        cashier_name: 'Test Kasjer'
    };
    
    const req = https.request({
        hostname: 'rad.mparagon.pl',
        port: 10443,
        path: '/v2/pos/online/receipts/send_receipt',
        method: 'POST',
        agent,
        headers: { 'Content-Type': 'application/json' }
    }, res => {
        let data = '';
        res.on('data', c => data += c);
        res.on('end', () => {
            console.log('   Status:', res.statusCode);
            console.log('   Odpowiedź:', data || '(pusta)');
            
            if (res.statusCode === 499) {
                console.log('\n   ❌ Błąd 499: Token nie znaleziony');
                console.log('   RadServ wymaga tokena w nagłówku Authorization.');
                console.log('   Sprawdź dokumentację PC POS jak wysyłają paragony.');
                
                // Spróbuj przez inny endpoint
                testAlternativeEndpoint();
            } else if (res.statusCode === 200) {
                console.log('\n   ✅ Paragon wysłany pomyślnie!');
            }
        });
    });
    
    req.on('error', e => console.error('Błąd:', e.message));
    req.write(JSON.stringify(receiptData));
    req.end();
}

function testAlternativeEndpoint() {
    console.log('\n3. Sprawdzam /v2/pos/receipts/send - alternatywny endpoint');
    
    const req = https.request({
        hostname: 'rad.mparagon.pl',
        port: 10443,
        path: '/v2/pos/receipts/send',
        method: 'POST',
        agent,
        headers: { 'Content-Type': 'application/json' }
    }, res => {
        let data = '';
        res.on('data', c => data += c);
        res.on('end', () => {
            console.log('   Status:', res.statusCode);
            if (res.statusCode !== 404) {
                console.log('   Odpowiedź:', data.substring(0, 200));
            } else {
                console.log('   Endpoint nie istnieje');
            }
            
            // Spróbuj przez menu
            testMenuEndpoint();
        });
    });
    req.on('error', e => console.error('Błąd:', e.message));
    req.write('{}');
    req.end();
}

function testMenuEndpoint() {
    console.log('\n4. Sprawdzam /menu/send_receipt');
    
    https.get({
        hostname: 'rad.mparagon.pl',
        port: 10443,
        path: '/menu/send_receipt',
        agent
    }, res => {
        let data = '';
        res.on('data', c => data += c);
        res.on('end', () => {
            console.log('   Status:', res.statusCode);
            if (res.statusCode !== 404) {
                console.log('   Odpowiedź:', data.substring(0, 300));
            } else {
                console.log('   Endpoint nie istnieje');
            }
            
            console.log('\n=== KONIEC TESTÓW ===');
            console.log('\nWNIOSEK: RadServ wymaga tokena JWT w nagłówku Authorization.');
            console.log('Token jest generowany podczas rejestracji i przechowywany lokalnie.');
            console.log('Musimy sprawdzić jak PC POS pobiera/używa token.');
        });
    }).on('error', e => console.error('Błąd:', e.message));
}
