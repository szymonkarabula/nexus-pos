const https = require('https');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

/**
 * SKRYPT 102: Replikacja transakcji z logów (MPUID końcówka 0001)
 * Cel: Wysłanie identycznego JSONa jaki widnieje w logach PELNA_KOMUNIKACJA_LOGI.txt
 * dla stanowiska, które działało (737883797084000364990001).
 */

const CONFIG = {
    host: '127.0.0.1',
    port: 10443,
    userAgent: 'PcmPlatform'
};

// Dane z logów (linia 47157)
const DATA = {
    mpuid: '737883797084000364990001',
    // Używamy tokenu i klucza, które były w plikach rad3_token.dat / rad3_cryptokey.dat
    // bo to one odpowiadają temu MPUID w logach.
    token: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiI3Mzc4ODM3OTcwODQwMDAzNjQ5OTAwMDEiLCJpYXQiOjE3Mzc0NDY1NDIsImV4cCI6MTczNzUzMjk0Mn0.S-Z_X_X_X_X_X_X_X_X_X_X_X_X_X_X_X_X_X_X_X_X', // To jest placeholder, wczytamy z pliku
    cryptoKey: '3335333333333333333333333333333333333333333333333333333333333333' // To jest placeholder (HEX)
};

// Próba wczytania realnych danych z plików projektu jeśli istnieją
try {
    if (fs.existsSync('../../nexus_rad3_token.dat')) {
        DATA.token = fs.readFileSync('../../nexus_rad3_token.dat', 'utf8').trim();
        DATA.cryptoKey = fs.readFileSync('../../nexus_rad3_cryptokey.dat', 'utf8').trim();
        console.log('✅ Wczytano token i klucz z plików nexus_rad3_*.dat');
    }
} catch (e) {
    console.log('⚠️ Nie udało się wczytać plików nexus_rad3_*.dat, używam placeholderów.');
}

function encryptData(plaintext, keyHex) {
    const key = Buffer.from(keyHex, 'hex').slice(0, 32);
    const iv = Buffer.alloc(16, 0);
    const cipher = crypto.createCipheriv('aes-256-cbc', key, iv);
    cipher.setAutoPadding(true);
    let encrypted = cipher.update(plaintext, 'utf8', 'base64');
    encrypted += cipher.final('base64');
    return encrypted;
}

async function request(path, encryptedBody, token) {
    const options = {
        hostname: CONFIG.host,
        port: CONFIG.port,
        path: path,
        method: 'POST',
        headers: {
            'Content-Type': 'application/json', // Zgodnie z odkryciami dla RadServ
            'User-Agent': CONFIG.userAgent,
            'Authorization': `Bearer ${token}`,
            'Accept': '*/*'
        },
        rejectUnauthorized: false
    };

    return new Promise((resolve, reject) => {
        const req = https.request(options, (res) => {
            let responseData = '';
            res.on('data', (chunk) => responseData += chunk);
            res.on('end', () => {
                console.log(`[POST ${path}] Status: ${res.statusCode}`);
                resolve({ status: res.statusCode, body: responseData });
            });
        });
        req.on('error', reject);
        req.write(encryptedBody);
        req.end();
    });
}

async function runTest() {
    console.log(`🚀 START: Replikacja transakcji dla MPUID: ${DATA.mpuid}`);

    // Dokładny JSON z logów (linia 47157)
    const receiptData = {
        "radId": "737883797084000364990001",
        "receipt": [{
            "cardNumber": "",
            "cash": "30.20",
            "currency": "PLN\t2\tkasjer\tPLN 0 30.20\t",
            "dailyReportNumber": "552",
            "fiscalization": "true",
            "printerId": "EBT2101695501",
            "printoutNumber": "29979",
            "receiptNumber": "15",
            "timestampDate": "2026.01.22",
            "timestampTime": "14:09:58",
            "totalPositions": "6",
            "value": "30.20"
        }],
        "receiptDetails": [
            {
                "currency": "PLN",
                "discount": "0.00",
                "group": "16",
                "isCancelled": false,
                "isPackage": false,
                "isReturn": false,
                "position": "1",
                "price": "6.30",
                "prodBarcode": "1",
                "prodCode": "1",
                "prodName": "CHLEB OKRÄ„GĹY KROJONY 1KG{=}szt{=}0{=}5.00",
                "quantity": "1.0000",
                "receiptNumber": "15",
                "timestampDate": "2026.01.22",
                "timestampTime": "14:09:58",
                "totalPositions": "6",
                "value": "6.30",
                "vat": "C"
            },
            {
                "currency": "PLN",
                "discount": "0.00",
                "group": "16",
                "isCancelled": false,
                "isPackage": false,
                "isReturn": false,
                "position": "2",
                "price": "3.10",
                "prodBarcode": "2",
                "prodCode": "2",
                "prodName": "CHLEB MIESZANY KROJONY 500G{=}szt{=}0{=}5.00",
                "quantity": "1.0000",
                "receiptNumber": "15",
                "timestampDate": "2026.01.22",
                "timestampTime": "14:09:58",
                "totalPositions": "6",
                "value": "3.10",
                "vat": "C"
            },
            {
                "currency": "PLN",
                "discount": "0.00",
                "group": "16",
                "isCancelled": false,
                "isPackage": false,
                "isReturn": false,
                "position": "3",
                "price": "5.80",
                "prodBarcode": "3",
                "prodCode": "3",
                "prodName": "CHLEB GRAHAM 500G{=}szt{=}0{=}5.00",
                "quantity": "1.0000",
                "receiptNumber": "15",
                "timestampDate": "2026.01.22",
                "timestampTime": "14:09:58",
                "totalPositions": "6",
                "value": "5.80",
                "vat": "C"
            },
            {
                "currency": "PLN",
                "discount": "0.00",
                "group": "16",
                "isCancelled": false,
                "isPackage": false,
                "isReturn": false,
                "position": "4",
                "price": "4.80",
                "prodBarcode": "4",
                "prodCode": "4",
                "prodName": "CHLEB Ĺ»YTNI 0,5KG{=}szt{=}0{=}5.00",
                "quantity": "1.0000",
                "receiptNumber": "15",
                "timestampDate": "2026.01.22",
                "timestampTime": "14:09:58",
                "totalPositions": "6",
                "value": "4.80",
                "vat": "C"
            },
            {
                "currency": "PLN",
                "discount": "0.00",
                "group": "16",
                "isCancelled": false,
                "isPackage": false,
                "isReturn": false,
                "position": "5",
                "price": "2.00",
                "prodBarcode": "5",
                "prodCode": "5",
                "prodName": "BULKA WIELOZIARNISTA{=}szt{=}0{=}5.00",
                "quantity": "1.0000",
                "receiptNumber": "15",
                "timestampDate": "2026.01.22",
                "timestampTime": "14:09:58",
                "totalPositions": "6",
                "value": "2.00",
                "vat": "C"
            },
            {
                "currency": "PLN",
                "discount": "0.00",
                "group": "16",
                "isCancelled": false,
                "isPackage": false,
                "isReturn": false,
                "position": "6",
                "price": "8.20",
                "prodBarcode": "6",
                "prodCode": "6",
                "prodName": "CHAĹKA 500G{=}szt{=}0{=}5.00",
                "quantity": "1.0000",
                "receiptNumber": "15",
                "timestampDate": "2026.01.22",
                "timestampTime": "14:09:58",
                "totalPositions": "6",
                "value": "8.20",
                "vat": "C"
            }
        ],
        "terminalUniqueNumber": "737883797084000364990001"
    };

    const plaintext = JSON.stringify(receiptData);
    console.log('\nJSON do zaszyfrowania:', plaintext);

    const encryptedBody = encryptData(plaintext, DATA.cryptoKey);
    console.log('\nZaszyfrowany body (Base64):', encryptedBody);

    console.log('\n1️⃣ Wysyłanie do RadServ...');
    try {
        const res = await request('/v2/pos/online/receipts/send_receipt', encryptedBody, DATA.token);
        console.log('Odpowiedź:', res.body);
        
        if (res.status === 200) {
            console.log('✅ SUKCES! Paragon wysłany.');
        } else {
            console.log('❌ BŁĄD. Status:', res.status);
        }
    } catch (e) {
        console.error('❌ Błąd połączenia:', e.message);
    }
}

runTest();
