/**
 * Skrypt do rejestracji NOWEGO stanowiska BEZPOŚREDNIO PRZEZ RADSERV
 * PIN: 399975
 * ID lokaliacji: 36499
 */

const https = require('https');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const CONFIG = {
    radServHost: '127.0.0.1',
    radServPort: 10443,
    userAgent: 'PcmPlatform'
};

function encryptData(plaintext, key) {
    const iv = Buffer.alloc(16, 0);
    const cipher = crypto.createCipheriv('aes-256-cbc', key, iv);
    cipher.setAutoPadding(true);
    let encrypted = cipher.update(plaintext, 'utf8', 'base64');
    encrypted += cipher.final('base64');
    return encrypted;
}

async function requestRadServ(path, data, token = null, key = null, method = 'POST', forceContentType = null) {
    let body = data ? JSON.stringify(data) : '';
    let contentType = 'application/json';

    if (key && body) {
        body = encryptData(body, key);
        contentType = forceContentType || 'application/text';
    }

    const options = {
        hostname: CONFIG.radServHost,
        port: CONFIG.radServPort,
        path: path,
        method: method,
        headers: {
            'Content-Type': contentType,
            'User-Agent': CONFIG.userAgent,
            'Accept': '*/*'
        },
        rejectUnauthorized: false
    };

    if (token) {
        options.headers['Authorization'] = `Bearer ${token}`;
    }

    return new Promise((resolve, reject) => {
        const req = https.request(options, (res) => {
            let responseData = '';
            res.on('data', (chunk) => responseData += chunk);
            res.on('end', () => {
                console.log(`[RadServ ${method} ${path}] Status: ${res.statusCode}`);
                if (res.statusCode >= 200 && res.statusCode < 300) {
                    try {
                        resolve(JSON.parse(responseData));
                    } catch (e) {
                        resolve(responseData);
                    }
                } else {
                    reject(new Error(`RadServ error: ${res.statusCode} - ${responseData}`));
                }
            });
        });
        req.on('error', reject);
        if (body) req.write(body);
        req.end();
    });
}

async function registerViaRadServ() {
    console.log('🚀 ROZPOCZYNAM REJESTRACJĘ PRZEZ RADSERV...');
    
    try {
        const locationId = '36499';
        const pin = '399975';
        const printerPart = '737883797084000';
        
        let success = false;
        let regData = null;
        let finalMpuid = '';

        // Próbujemy zarejestrować nowe stanowisko przez RadServ
        for (let i = 21; i <= 30; i++) {
            const stationNum = i.toString().padStart(4, '0');
            const mpuid = `${printerPart}${locationId}${stationNum}`;
            console.log(`\nPróba rejestracji MPUID: ${mpuid} przez RadServ...`);
            
            try {
                regData = await requestRadServ('/v2/auth/registration', {
                    mp_vendor_code: 'INSFT',
                    mpuid: mpuid,
                    location_id: locationId,
                    source: 'rad3',
                    pin: pin
                });
                finalMpuid = mpuid;
                success = true;
                break;
            } catch (e) {
                console.log(`⚠️ Slot ${stationNum} błąd: ${e.message}`);
                continue;
            }
        }

        if (!success) {
            throw new Error('Nie udało się zarejestrować przez RadServ.');
        }

        const token = regData.token;
        const cryptoKeyHex = regData.crypto_key;
        const cryptoKey = Buffer.from(cryptoKeyHex, 'hex');

        console.log('\n✅ REJESTRACJA PRZEZ RADSERV OK!');
        console.log('MPUID:', finalMpuid);
        
        // 2. Potwierdzenie (Confirm) w RadServ
        console.log('\n2️⃣ Potwierdzanie w RadServ (Confirm)...');
        // Według logów z raportu, Confirm do RadServ może być POST lub PATCH
        await requestRadServ('/v2/auth/confirm', { mpuid: finalMpuid }, token, cryptoKey, 'PATCH', 'application/text');
        console.log('✅ RadServ Confirm OK');

        // 3. Sprawdzenie statusu
        console.log('\n3️⃣ Sprawdzanie statusu RadServ...');
        const status = await requestRadServ('/v2/mp/status', {}, token, cryptoKey);
        console.log('✅ Status:', JSON.stringify(status, null, 2));

        // 4. Wysyłka paragonu
        console.log('\n4️⃣ Wysyłanie paragonu przez RadServ...');
        const receiptData = {
            terminalUniqueNumber: finalMpuid,
            radId: finalMpuid,
            receiptDetails: [{
                isReturn: false,
                totalPositions: "1",
                isCancelled: false,
                quantity: "1.0000",
                timestampDate: "2026.01.25",
                vat: "A",
                timestampTime: "14:30:00",
                discount: "0.00",
                isPackage: false,
                prodCode: "TEST",
                prodBarcode: "TEST",
                price: "1.00",
                prodName: "TEST PRODUKT",
                currency: "PLN",
                position: "1",
                value: "1.00",
                receiptNumber: "1",
                group: "1"
            }],
            receipt: [{
                totalPositions: "1",
                dailyReportNumber: "1",
                timestampDate: "2026.01.25",
                timestampTime: "14:30:00",
                printerId: "TEST_PRINTER",
                printoutNumber: "1",
                currency: "PLN",
                fiscalization: "true",
                value: "1.00",
                cash: "1.00",
                receiptNumber: "1",
                cardNumber: ""
            }]
        };
        
        const receiptResult = await requestRadServ('/v2/pos/online/receipts/send_receipt', receiptData, token, cryptoKey);
        console.log('✅ Paragon wysłany OK:', receiptResult);

    } catch (error) {
        console.error('\n❌ BŁĄD:', error.message);
    }
}

registerViaRadServ();
