/**
 * Skrypt do rejestracji NOWEGO stanowiska i zapisu tokenów
 * PIN: 399975
 * ID lokaliacji: 36499
 */

const https = require('https');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const CONFIG = {
    host: 'edge-api.europlatform.pl',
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

async function request(path, data, token = null, key = null, method = 'POST', forceContentType = null) {
    let body = data ? JSON.stringify(data) : '';
    let contentType = 'application/json';

    if (key && body) {
        body = encryptData(body, key);
        contentType = forceContentType || 'application/text';
    }

    const options = {
        hostname: CONFIG.host,
        port: 443,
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
                console.log(`[${method} ${path}] Status: ${res.statusCode}`);
                if (res.statusCode >= 200 && res.statusCode < 300) {
                    try {
                        resolve(JSON.parse(responseData));
                    } catch (e) {
                        resolve(responseData);
                    }
                } else {
                    reject(new Error(`API error: ${res.statusCode} - ${responseData}`));
                }
            });
        });
        req.on('error', reject);
        if (body) req.write(body);
        req.end();
    });
}

async function registerNewStation() {
    console.log('🚀 ROZPOCZYNAM REJESTRACJĘ NOWEGO STANOWISKA...');
    
    try {
        // Generujemy unikalny MPUID (np. końcówka 0005, 0006 itd.)
        // Sprawdzimy kilka kombinacji, jeśli sloty są zajęte
        const locationId = '36499';
        const pin = '399975';
        const printerPart = '737883797084000';
        
        // Próbujemy znaleźć wolny slot (np. stanowiska 10-20)
        let success = false;
        let regData = null;
        let finalMpuid = '';

        for (let i = 10; i <= 20; i++) {
            const stationNum = i.toString().padStart(4, '0');
            const mpuid = `${printerPart}${locationId}${stationNum}`;
            console.log(`\nPróba rejestracji MPUID: ${mpuid}...`);
            
            try {
                regData = await request('/v2/auth/registration', {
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
                if (e.message.includes('493') || e.message.includes('494')) {
                    console.log(`⚠️ Slot ${stationNum} zajęty lub brak miejsc. Próbuję dalej...`);
                    continue;
                }
                throw e;
            }
        }

        if (!success) {
            throw new Error('Nie udało się zarejestrować żadnego stanowiska (brak wolnych slotów lub inne błędy).');
        }

        const token = regData.token;
        const cryptoKeyHex = regData.crypto_key;
        const cryptoKey = Buffer.from(cryptoKeyHex, 'hex');

        console.log('\n✅ REJESTRACJA POWIODŁA SIĘ!');
        console.log('--------------------------------------------------');
        console.log('MPUID:', finalMpuid);
        console.log('TOKEN:', token);
        console.log('CRYPTO_KEY:', cryptoKeyHex);
        console.log('--------------------------------------------------');

        // Zapisujemy do plików
        const outputDir = path.join(__dirname, 'registered_tokens');
        if (!fs.existsSync(outputDir)) fs.mkdirSync(outputDir);

        const filename = `station_${finalMpuid}.json`;
        fs.writeFileSync(path.join(outputDir, filename), JSON.stringify({
            mpuid: finalMpuid,
            token: token,
            crypto_key: cryptoKeyHex,
            registration_date: new Date().toISOString()
        }, null, 2));

        console.log(`\n💾 Dane zapisano do: ${path.join(outputDir, filename)}`);

        // Potwierdzenie (Confirm)
        console.log('\n2️⃣ Potwierdzanie rejestracji (Confirm)...');
        await request('/v2/auth/confirm', { mpuid: finalMpuid }, token, cryptoKey, 'PATCH', 'application/text');
        console.log('✅ Potwierdzenie OK');

        // MCUID Check
        console.log('\n3️⃣ MCUID Check...');
        await request('/v2/auth/mcuidcheck', { radId: finalMpuid }, token, cryptoKey, 'POST', 'application/json');
        console.log('✅ MCUID Check OK');

        console.log('\n🎉 PROCES ZAKOŃCZONY SUKCESEM. Stanowisko jest gotowe.');

    } catch (error) {
        console.error('\n❌ BŁĄD KRYTYCZNY:', error.message);
    }
}

registerNewStation();
