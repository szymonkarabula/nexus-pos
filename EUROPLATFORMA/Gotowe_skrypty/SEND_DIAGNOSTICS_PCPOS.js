const https = require('https');
const fs = require('fs');
const config = require('./config');
const encryption = require('./encryption');

/**
 * TEST: Wysłanie diagnostyki z nazwą "PC POS" zamiast NEXUS
 * 
 * WAŻNE: Dane muszą być zaszyfrowane i wysłane jako application/text!
 */

process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';

function loadToken() {
    return JSON.parse(fs.readFileSync(config.getTokenPath(), 'utf8'));
}

function requestEncrypted(path, encryptedBody, token) {
    const options = {
        hostname: config.host,
        port: config.port,
        path: path,
        method: 'POST',
        headers: {
            'Content-Type': 'application/text',  // WAŻNE: NIE application/json!
            'User-Agent': 'PcmPlatform',
            'Authorization': `Bearer ${token}`,
            'Cache-Control': 'no-cache',
            'Content-Length': Buffer.byteLength(encryptedBody)
        }
    };

    return new Promise((resolve, reject) => {
        const req = https.request(options, (res) => {
            let body = '';
            res.on('data', chunk => body += chunk);
            res.on('end', () => resolve({ status: res.statusCode, body }));
        });
        req.on('error', reject);
        req.write(encryptedBody);
        req.end();
    });
}

async function sendDiagnostics() {
    console.log(`\n📡 WYSYŁAM DIAGNOSTYKĘ POS: "PC-POS-2026"\n`);
    
    try {
        const tokenData = loadToken();
        const cryptoKey = tokenData.crypto_key || tokenData.key;
        const accessToken = tokenData.token || tokenData.access_token;
        
        if (!cryptoKey) {
            throw new Error('Brak klucza crypto_key w tokenie!');
        }
        
        // Dane diagnostyczne - "PC POS" zamiast NEXUS
        const diagnosticsData = {
            mp_ver: "7.9.66.158",
            companies: [
                {
                    nip: config.nip || "",
                    locations: [
                        {
                            devices: [
                                {
                                    mcuid: config.mpuid,
                                    pos_ver: "3.5.2",
                                    pos_sub_ver: "PC-POS-2026",  // <-- PC POS zamiast NEXUS!
                                    last_receipt_no: "999"
                                }
                            ],
                            id: String(config.locationId)
                        }
                    ]
                }
            ],
            mpuid: config.mpuid,
            mp_vendor_code: "INSFT"
        };
        
        console.log('📋 Dane do wysłania:');
        console.log(JSON.stringify(diagnosticsData, null, 2));
        
        // Szyfrowanie - wysyłamy CZYSTY zaszyfrowany tekst (nie JSON)
        const plaintext = JSON.stringify(diagnosticsData);
        const encrypted = encryption.encrypt(plaintext, cryptoKey);
        
        console.log('\n🔐 Zaszyfrowane dane:', encrypted.substring(0, 50) + '...');
        console.log('📤 Wysyłam (Content-Type: application/text)...');
        
        const result = await requestEncrypted('/v2/mp/diagnostics', encrypted, accessToken);
        
        console.log(`\n📊 Status: ${result.status}`);
        
        if (result.body) {
            console.log('📩 Raw odpowiedź:', result.body.substring(0, 100) + '...');
            try {
                // Odpowiedź też jest zaszyfrowana
                const decrypted = encryption.decrypt(result.body, cryptoKey);
                console.log('✅ Odpowiedź (odszyfrowana):');
                try {
                    console.log(JSON.stringify(JSON.parse(decrypted), null, 2));
                } catch (e) {
                    console.log(decrypted);
                }
            } catch (e) {
                // Może to plaintext?
                console.log('(odpowiedź jako text):', result.body);
            }
        }
        
        if (result.status === 200) {
            console.log('\n✅ Diagnostyka wysłana pomyślnie z nazwą "PC-POS-2026"!');
        } else {
            console.log('\n⚠️ Status:', result.status);
        }
        
    } catch (error) {
        console.error('❌ Błąd:', error.message);
    }
}

sendDiagnostics();
