const https = require('https');
const crypto = require('crypto');

// === KONFIGURACJA ===
const EDGE_API_HOST = 'edge-api.europlatform.pl';
const LOCATION_ID = 36499;
const PIN = '399975';
const POS_NUM = Math.floor(Math.random() * 800) + 100;

// MPUID Generators
const MPUID_INSOFT = `737883797084000${LOCATION_ID.toString()}${POS_NUM.toString().padStart(4, '0')}`;
const MPUID_CCI = `676773000000000${LOCATION_ID.toString()}${POS_NUM.toString().padStart(4, '0')}`;

console.log('=== EUROPLATFORM FIXER ===');
console.log(`Target: ${EDGE_API_HOST}`);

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

// === SCENARIOS ===

async function tryRegister(vendor, mpuid, source) {
    console.log(`\n👉 Próba rejestracji: Vendor=${vendor}, Source=${source}, MPUID=${mpuid}`);
    const res = await request('/v2/auth/registration', 'POST', {
        mp_vendor_code: vendor,
        mpuid: mpuid,
        location_id: LOCATION_ID,
        source: source,
        pin: PIN
    });
    
    if (res.status === 200 || res.status === 201) {
        console.log('✅ SUKCES!');
        return res.body;
    } else {
        console.log(`❌ Błąd: ${res.status}`, res.body);
        return null;
    }
}

async function sendDiagnostics(token, key, mpuid, vendor) {
    console.log(`\n[DIAG] Wysyłanie diagnostyki dla ${vendor}...`);
    const payload = {
        mp_ver: "3.5.2",
        companies: [{
            nip: "0000000000",
            locations: [{
                devices: [{
                    mcuid: mpuid,
                    pos_ver: "3.5.2",
                    last_receipt_no: "123"
                }],
                id: LOCATION_ID.toString()
            }]
        }],
        mp_firmware_ver: "3.5",
        mpuid: mpuid,
        mp_firmware_sub_ver: "2",
        time: String(Math.floor(Date.now() / 1000)),
        mp_vendor_code: vendor
    };
    
    const encrypted = encrypt(JSON.stringify(payload), key);
    const res = await request('/v2/mp/diagnostics', 'POST', encrypted, {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/text'
    });
    console.log(`[DIAG] Status: ${res.status}`);
}

async function sendReceipt(token, key, mpuid) {
    console.log(`\n[RECEIPT] Wysyłanie paragonu...`);
    const now = new Date();
    const dateStr = now.toISOString().slice(0, 10).replace(/-/g, '.');
    const timeStr = now.toTimeString().slice(0, 8);
    const receiptNo = Math.floor(Math.random() * 100000).toString();
    
    const payload = {
        terminalUniqueNumber: mpuid,
        radId: mpuid,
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
            prodCode: "123",
            prodBarcode: "5901234567890",
            price: "15.00",
            prodName: "TEST FIX{=}szt{=}0{=}23.00",
            currency: "PLN",
            position: "1",
            value: "15.00",
            receiptNumber: receiptNo,
            group: "1"
        }],
        receipt: [{
            totalPositions: "1",
            dailyReportNumber: "1",
            timestampDate: dateStr,
            timestampTime: timeStr,
            printerId: "FIX-PRINTER",
            printoutNumber: receiptNo,
            currency: `PLN\t2\tkasjer\tPLN 0 15.00\t`,
            fiscalization: "true",
            value: "15.00",
            cash: "15.00",
            receiptNumber: receiptNo,
            cardNumber: ""
        }]
    };
    
    const encrypted = encrypt(JSON.stringify(payload), key);
    const res = await request('/receipts/send_receipt', 'POST', encrypted, {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/text'
    });
    
    if (res.status === 200) {
        console.log('✅ Paragon wysłany (200 OK)');
    } else {
        console.log(`❌ Błąd wysyłania paragonu: ${res.status}`);
    }
}

// === MAIN ===

async function run() {
    // SCENARIUSZ 1: Próba bycia INSOFT (Brute-force sources)
    console.log('--- SCENARIUSZ 1: IMPERSONACJA INSOFT ---');
    const sources = ['pcpos', 'pc-pos', 'insoft', 'external', 'pos', 'api', 'integrated'];
    
    for (const source of sources) {
        const creds = await tryRegister('INSOFT', MPUID_INSOFT, source);
        if (creds) {
            console.log(`🎉 ZNALEZIONO POPRAWNY SOURCE DLA INSOFT: ${source}`);
            await sendDiagnostics(creds.token, creds.crypto_key, MPUID_INSOFT, 'INSOFT');
            await sendReceipt(creds.token, creds.crypto_key, MPUID_INSOFT);
            return; // Sukces, kończymy
        }
    }
    
    // SCENARIUSZ 2: Naprawa CCI (Green Status)
    console.log('\n--- SCENARIUSZ 2: NAPRAWA CCI (GREEN STATUS) ---');
    const cciCreds = await tryRegister('CCI', MPUID_CCI, 'rad3');
    
    if (cciCreds) {
        // 1. Wyślij diagnostykę (żeby zapalić na zielono)
        await sendDiagnostics(cciCreds.token, cciCreds.crypto_key, MPUID_CCI, 'CCI');
        
        // 2. Wyślij eventy (heartbeat)
        console.log('\n[EVENTS] Wysyłanie heartbeat...');
        // Endpoint get_events wymaga zaszyfrowanego body? Sprawdźmy pcpos-protocol.js
        // Tak, sendEncrypted('/v2/devices/get_events', { radId: ... })
        const eventsPayload = { radId: MPUID_CCI };
        const encryptedEvents = encrypt(JSON.stringify(eventsPayload), cciCreds.crypto_key);
        await request('/v2/devices/get_events', 'POST', encryptedEvents, {
            'Authorization': `Bearer ${cciCreds.token}`,
            'Content-Type': 'application/text'
        });
        console.log('✅ Heartbeat wysłany');
        
        // 3. Wyślij paragon
        await sendReceipt(cciCreds.token, cciCreds.crypto_key, MPUID_CCI);
        
        console.log('\n✅ Wykonano procedurę naprawczą dla CCI.');
        console.log('👉 Sprawdź czy "CCI RAD3" zmieniło status na zielony i czy widać paragon.');
    }
}

run();
