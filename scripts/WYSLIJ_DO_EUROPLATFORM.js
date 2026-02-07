/**
 * WYSYŁANIE BEZPOŚREDNIO DO EUROPLATFORM EDGE API
 * OMIJA RADSRV CAŁKOWICIE!
 */

const https = require('https');

// ========== DANE Z PC POS ==========
const TOKEN = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJleHAiOjIwODQ1MzA2OTYsImlhdCI6MTc2ODk5Nzg5NywiaXNzIjoiY29tcC1jaSIsIm1wdWlkIjoiNzM3ODgzNzk3MDg0MDAwMzY0OTkwMDAxIn0.wMGfpPcRmTTCiZTK0AXm_Ii57VzDtcq2yRJPwpaW-Lc';
const MPUID = '737883797084000364990001';

// EUROPLATFORM EDGE API - BEZPOŚREDNIO!
const EDGE_API = 'edge-api.europlatform.pl';

function sendDirect(endpoint, data) {
    return new Promise((resolve, reject) => {
        const body = JSON.stringify(data);
        
        console.log(`\n📤 POST https://${EDGE_API}${endpoint}`);
        console.log(`   Body: ${body.substring(0, 150)}...`);
        
        const options = {
            hostname: EDGE_API,
            port: 443,
            path: endpoint,
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${TOKEN}`,
                'User-Agent': 'NexusPOS/1.0'
            },
            rejectUnauthorized: false
        };
        
        const req = https.request(options, (res) => {
            let responseBody = '';
            res.on('data', chunk => responseBody += chunk);
            res.on('end', () => {
                console.log(`📥 Response: ${res.statusCode}`);
                console.log(`   Body: ${responseBody.substring(0, 300)}`);
                resolve({ status: res.statusCode, body: responseBody });
            });
        });
        
        req.on('error', (e) => {
            console.error(`❌ Error: ${e.message}`);
            reject(e);
        });
        
        req.write(body);
        req.end();
    });
}

async function main() {
    console.log('╔═══════════════════════════════════════════════════════════╗');
    console.log('║  🚀 WYSYŁAM BEZPOŚREDNIO DO EUROPLATFORM!                 ║');
    console.log('║  (Omijam RadServ)                                         ║');
    console.log('╚═══════════════════════════════════════════════════════════╝');
    
    const now = new Date();
    const date = `${now.getFullYear()}.${String(now.getMonth()+1).padStart(2,'0')}.${String(now.getDate()).padStart(2,'0')}`;
    const time = `${String(now.getHours()).padStart(2,'0')}:${String(now.getMinutes()).padStart(2,'0')}:${String(now.getSeconds()).padStart(2,'0')}`;
    const receiptNum = String(Math.floor(Math.random() * 9000) + 1000);
    
    console.log(`\n📋 Token: ${TOKEN.substring(0, 50)}...`);
    console.log(`📋 MPUID: ${MPUID}`);
    console.log(`📋 Data: ${date}, Czas: ${time}`);
    console.log(`📋 Paragon #${receiptNum}`);
    
    const paragon = {
        terminalUniqueNumber: MPUID,
        radId: MPUID,
        receiptDetails: [{
            isReturn: false,
            totalPositions: "1",
            isCancelled: false,
            quantity: "1.0000",
            timestampDate: date,
            vat: "A",
            timestampTime: time,
            discount: "0.00",
            isPackage: false,
            prodCode: "NEXUS001",
            prodBarcode: "5901234567890",
            price: "12.99",
            prodName: "PRODUKT TESTOWY NEXUS{=}szt{=}0{=}23.00",
            currency: "PLN",
            position: "1",
            value: "12.99",
            receiptNumber: receiptNum,
            group: "1"
        }],
        receipt: [{
            totalPositions: "1",
            dailyReportNumber: "999",
            timestampDate: date,
            timestampTime: time,
            printerId: "NEXUS_TEST",
            printoutNumber: receiptNum,
            currency: "PLN\\t2\\tnexus\\tPLN 0 12.99\\t",
            fiscalization: "true",
            value: "12.99",
            cash: "12.99",
            receiptNumber: receiptNum,
            cardNumber: ""
        }]
    };
    
    // Próba 1: send_receipt
    console.log('\n\n=== PRÓBA 1: /v2/receipts/send_receipt ===');
    await sendDirect('/v2/receipts/send_receipt', paragon);
    
    // Próba 2: pos/online/receipts
    console.log('\n\n=== PRÓBA 2: /v2/pos/online/receipts/send_receipt ===');
    await sendDirect('/v2/pos/online/receipts/send_receipt', paragon);
    
    // Próba 3: mp/status (sprawdź czy token działa)
    console.log('\n\n=== PRÓBA 3: /v2/mp/status (test tokena) ===');
    await sendDirect('/v2/mp/status', { mpuid: MPUID });
    
    console.log('\n\n=== KONIEC ===');
}

main().catch(console.error);
