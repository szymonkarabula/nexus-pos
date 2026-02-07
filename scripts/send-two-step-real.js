const https = require('https');
const crypto = require('crypto');
const fs = require('fs');

// Wczytaj dane POS 0006 (lub 0002 jeśli 0006 nie ma pliku - założę że 0006 ma te same co 0002 bo to ta sama metoda)
// Ale chwila, dla 0006 nie zapisałem pliku w poprzednim kroku (tylko w pamięci). 
// Użyjmy 0002, bo mamy plik.
const creds = JSON.parse(fs.readFileSync('direct_insft_pos2_token.json', 'utf8'));
const TOKEN = creds.token;
const KEY = creds.crypto_key;
const MPUID = creds.mpuid; // To jest 0002
const LOCATION_ID = "36499";

// Nadpiszmy MPUID na 0006 jeśli chcemy kontynuować tamten wątek, 
// ale musielibyśmy mieć token. Skoro go nie mamy zapisanego, wróćmy do 0002.
// Albo lepiej: zarejestrujmy na szybko 0006 jeszcze raz i zapiszmy.
// Nie, użyjmy 0002, to pewniejsze.

console.log("🚀 DWUETAPOWE WYSYŁANIE (CALCULATE -> CONFIRM)");
console.log(`MPUID: ${MPUID}`);

function encrypt(text, keyHex) {
    const key = Buffer.from(keyHex, 'hex');
    const iv = Buffer.alloc(16, 0);
    const cipher = crypto.createCipheriv('aes-256-cbc', key, iv);
    let encrypted = cipher.update(text, 'utf8', 'base64');
    encrypted += cipher.final('base64');
    return encrypted;
}

function request(hostname, path, method, body) {
    return new Promise((resolve, reject) => {
        const options = {
            hostname: hostname,
            port: 443,
            path: path,
            method: method,
            headers: { 
                'Content-Type': 'application/text',
                'Authorization': `Bearer ${TOKEN}`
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
        req.write(body);
        req.end();
    });
}

async function main() {
    const now = new Date();
    const receiptNo = "901";
    const price = "15.50";

    // DANE WSPÓLNE
    const receiptDetails = [{
        "isReturn": false,
        "totalPositions": "1",
        "isCancelled": false,
        "quantity": "1.000",
        "timestampDate": now.toISOString().slice(0, 10).replace(/-/g, '.'),
        "vat": "C",
        "timestampTime": now.toTimeString().slice(0, 8),
        "discount": "0.00",
        "isPackage": false,
        "prodCode": "1",
        "prodBarcode": "1",
        "price": price,
        "prodName": "CHLEB DWUETAPOWY",
        "currency": "PLN",
        "position": "1",
        "value": price,
        "receiptNumber": receiptNo,
        "group": "16"
    }];

    const receiptHeader = [{
        "totalPositions": "1",
        "dailyReportNumber": "900",
        "timestampDate": now.toISOString().slice(0, 10).replace(/-/g, '.'),
        "timestampTime": now.toTimeString().slice(0, 8),
        "printerId": "EBT2101695543",
        "printoutNumber": receiptNo,
        "currency": `PLN\t\t2\tkasjer\tPLN 0 ${price}\t`,
        "fiscalization": "true",
        "value": price,
        "cash": price,
        "receiptNumber": receiptNo,
        "cardNumber": ""
    }];

    // KROK 1: CALCULATE
    // Próbujemy wysłać do online.europlatform.pl ORAZ edge-api.europlatform.pl
    console.log(`\n1️⃣ KROK 1: CALCULATE (Symulacja koszyka)`);
    
    const calcData = {
        terminalUniqueNumber: MPUID,
        radId: MPUID,
        receiptDetails: receiptDetails,
        receipt: receiptHeader // W calculate czasem wysyła się uproszczony nagłówek, ale pełny nie zaszkodzi
    };
    
    const encCalc = encrypt(JSON.stringify(calcData), KEY);
    
    // Próba 1: Edge API
    console.log("   Próba Edge API (/v2/pos/online/promo/calculate2)...");
    const res1 = await request('edge-api.europlatform.pl', '/v2/pos/online/promo/calculate2', 'POST', encCalc);
    console.log(`   Status: ${res1.statusCode}`);

    // Próba 2: Online API (jeśli istnieje)
    console.log("   Próba Online API (online.europlatform.pl)...");
    try {
        const res2 = await request('online.europlatform.pl', '/v2/pos/online/promo/calculate2', 'POST', encCalc);
        console.log(`   Status: ${res2.statusCode}`);
    } catch (e) {
        console.log(`   Błąd połączenia z online.europlatform.pl: ${e.message}`);
    }

    console.log("   (Ignorujemy błędy calculate, bo to krok symulowany/lokalny w RadServ)");

    // KROK 2: CONFIRM
    console.log(`\n2️⃣ KROK 2: CONFIRM (Wysłanie paragonu)`);
    
    const confirmData = {
        terminalUniqueNumber: MPUID,
        radId: MPUID,
        onlineRequestId: 2001, // Symulowane ID
        receiptDetails: receiptDetails,
        receipt: receiptHeader
    };

    const encConfirm = encrypt(JSON.stringify(confirmData), KEY);
    
    // W RadServ confirm idzie na /v2/receipts/send_receipt w chmurze
    const resConfirm = await request('edge-api.europlatform.pl', '/receipts/send_receipt', 'POST', encConfirm);
    
    console.log(`   Status: ${resConfirm.statusCode}`);
    if (resConfirm.statusCode === 200) {
        console.log("   ✅ PARAGON PRZYJĘTY PRZEZ CHMURĘ!");
    } else {
        console.log(`   ❌ Błąd: ${resConfirm.body}`);
    }
}

main().catch(console.error);
