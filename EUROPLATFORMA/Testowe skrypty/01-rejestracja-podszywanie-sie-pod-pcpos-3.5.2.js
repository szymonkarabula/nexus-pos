const https = require('https');
const crypto = require('crypto');

// === KONFIGURACJA Z PC POS ===
const EDGE_API_HOST = 'edge-api.europlatform.pl';
const LOCATION_ID = 36499;
const PIN = '399975';

// Generujemy MPUID podobne do PC POS (Vendor INSOFT)
// PC POS MPUID: 737883797084000364990001
// My użyjemy:   737883797084000364990999 (żeby nie nadpisać oryginału)
const VENDOR_INSOFT = '737883797084';
const MPUID = `${VENDOR_INSOFT}000${LOCATION_ID}0999`;

console.log('=== PC POS IMPERSONATOR ===');
console.log(`Target: ${EDGE_API_HOST}`);
console.log(`Impersonating MPUID: ${MPUID}`);

// === HELPERS ===

function request(path, method, body, headers = {}) {
    return new Promise((resolve, reject) => {
        const options = {
            hostname: EDGE_API_HOST,
            port: 443,
            path: path,
            method: method,
            headers: {
                'Content-Type': 'application/json',
                ...headers
            },
            rejectUnauthorized: false
        };

        const req = https.request(options, (res) => {
            let data = '';
            res.on('data', chunk => data += chunk);
            res.on('end', () => {
                try {
                    if (data.trim().startsWith('{') || data.trim().startsWith('[')) {
                        resolve({ status: res.statusCode, body: JSON.parse(data), raw: data });
                    } else {
                        resolve({ status: res.statusCode, body: data, raw: data });
                    }
                } catch (e) {
                    resolve({ status: res.statusCode, body: data, raw: data });
                }
            });
        });

        req.on('error', reject);
        if (body) req.write(typeof body === 'string' ? body : JSON.stringify(body));
        req.end();
    });
}

function hexToBytes(hex) {
    const bytes = [];
    for (let c = 0; c < hex.length; c += 2)
        bytes.push(parseInt(hex.substr(c, 2), 16));
    return Buffer.from(bytes);
}

function encrypt(text, keyHex) {
    const key = hexToBytes(keyHex);
    const iv = Buffer.alloc(16, 0);
    const cipher = crypto.createCipheriv('aes-256-cbc', key, iv);
    let encrypted = cipher.update(text, 'utf8', 'base64');
    encrypted += cipher.final('base64');
    return encrypted;
}

// === LOGIKA ===

async function run() {
    // Lista potencjalnych źródeł dla Insoftu
    const potentialSources = [
        'pcpos', 'PCPOS', 'pc-pos', 'PC-POS', 
        'insoft', 'INSOFT', 'Insoft',
        'pcmarket', 'PC-Market', 'pcm',
        'integrated', 'api', 'pos', 'external',
        '737883797084', // Vendor ID jako source
        '' // Pusty source
    ];

    console.log('\n[1] Szukanie poprawnego SOURCE dla INSOFT...');
    
    let validToken = null;
    let validKey = null;

    for (const source of potentialSources) {
        process.stdout.write(`    Próba source="${source}"... `);
        
        const regRes = await request('/v2/auth/registration', 'POST', {
            mp_vendor_code: "INSOFT",
            mpuid: MPUID,
            location_id: LOCATION_ID,
            source: source,
            pin: PIN
        });

        if (regRes.status === 200 || regRes.status === 201) {
            console.log('✅ SUKCES!');
            validToken = regRes.body.token;
            validKey = regRes.body.crypto_key;
            break;
        } else {
            console.log(`❌ (${regRes.status})`);
        }
    }

    if (!validToken) {
        console.error('\n❌ Nie udało się zarejestrować jako INSOFT z żadnym znanym źródłem.');
        return;
    }

    // 2. WYSYŁANIE DIAGNOSTYKI (Kluczowe dla zielonego statusu)
    console.log('\n[2] Wysyłanie diagnostyki PC POS...');
    
    // Payload wzorowany na PC POS 3.5.2
    const diagPayload = {
        mp_ver: "3.5.2",
        companies: [{
            nip: "1111111111", // Przykładowy NIP
            locations: [{
                devices: [{
                    mcuid: MPUID,
                    pos_ver: "3.5.2",
                    last_receipt_no: "100"
                }],
                id: LOCATION_ID.toString()
            }]
        }],
        mp_firmware_ver: "3.5",
        mpuid: MPUID,
        mp_firmware_sub_ver: "2",
        time: String(Math.floor(Date.now() / 1000)),
        mp_vendor_code: "INSOFT"
    };

    const encryptedDiag = encrypt(JSON.stringify(diagPayload), validKey);
    
    const diagRes = await request('/v2/mp/diagnostics', 'POST', encryptedDiag, {
        'Authorization': `Bearer ${validToken}`,
        'Content-Type': 'application/text'
    });

    console.log(`    Status diagnostyki: ${diagRes.status}`);
    if (diagRes.status === 200) {
        console.log('✅ Diagnostyka przyjęta! Status powinien być ZIELONY.');
    } else {
        console.log('⚠️ Diagnostyka odrzucona. Sprawdź payload.');
    }

    // 3. WYSYŁANIE PARAGONU
    console.log('\n[3] Wysyłanie paragonu testowego...');
    const now = new Date();
    const dateStr = now.toISOString().slice(0, 10).replace(/-/g, '.');
    const timeStr = now.toTimeString().slice(0, 8);
    const receiptNo = Math.floor(Math.random() * 100000).toString();
    
    const receiptPayload = {
        terminalUniqueNumber: MPUID,
        radId: MPUID,
        receiptDetails: [{
            isReturn: false,
            totalPositions: "1",
            isCancelled: false,
            quantity: "1.0000",
            timestampDate: dateStr,
            vat: "A",
            timestampTime: timeStr,
            discount: "0.00",
            isPackage: false,
            prodCode: "999",
            prodBarcode: "5909999999999",
            price: "123.45",
            prodName: "TEST INSOFT{=}szt{=}0{=}23.00",
            currency: "PLN",
            position: "1",
            value: "123.45",
            receiptNumber: receiptNo,
            group: "1"
        }],
        receipt: [{
            totalPositions: "1",
            dailyReportNumber: "1",
            timestampDate: dateStr,
            timestampTime: timeStr,
            printerId: "INSOFT-EMU",
            printoutNumber: receiptNo,
            currency: `PLN\t2\tkasjer\tPLN 0 123.45\t`,
            fiscalization: "true",
            value: "123.45",
            cash: "123.45",
            receiptNumber: receiptNo,
            cardNumber: ""
        }]
    };

    const encryptedReceipt = encrypt(JSON.stringify(receiptPayload), validKey);
    
    const receiptRes = await request('/receipts/send_receipt', 'POST', encryptedReceipt, {
        'Authorization': `Bearer ${validToken}`,
        'Content-Type': 'application/text'
    });

    console.log(`    Status paragonu: ${receiptRes.status}`);
    if (receiptRes.status === 200) {
        console.log('✅ Paragon wysłany jako INSOFT!');
    }
}

run();
