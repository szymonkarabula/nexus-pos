/**
 * SKRYPT REJESTRACJI ZEWNĘTRZNEJ (URUCHAMIANY JAKO OSOBNY PROCES)
 * 
 * Cel: Wykonanie rejestracji w EuroPlatform w izolowanym środowisku Node.js,
 * identycznym jak działające skrypty testowe.
 * 
 * Argumenty: ścieżka do pliku JSON z danymi wejściowymi (mpuid, locationId, pin, posNum)
 */

const https = require('https');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

// Wyłącz weryfikację certyfikatów (dla localhost)
process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';

// Konfiguracja logowania
function log(msg) {
    const timestamp = new Date().toISOString();
    const logMsg = `[EXT-REG] ${msg}`;
    console.log(logMsg);
    // Można też dopisać do pliku logów jeśli potrzeba
}

// Funkcja requestu HTTP (czysty Node.js, bez zbędnych bibliotek)
function request(options, data = null) {
    return new Promise((resolve, reject) => {
        const req = https.request(options, (res) => {
            let body = '';
            res.on('data', chunk => body += chunk);
            res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body }));
        });

        req.on('error', (err) => reject(err));
        req.setTimeout(15000, () => {
            req.destroy();
            reject(new Error('Timeout'));
        });

        if (data) {
            req.write(data);
        }
        req.end();
    });
}

// Szyfrowanie AES-256-CBC (do potwierdzenia rejestracji)
function encrypt(text, keyString) {
    // Konwersja klucza (ciąg cyfr) na bajty
    const keyBytes = [];
    for (let i = 0; i < keyString.length && keyBytes.length < 32; i += 3) {
        const byte = parseInt(keyString.substr(i, 3));
        keyBytes.push(byte % 256);
    }
    const key = Buffer.from(keyBytes);
    const iv = Buffer.alloc(16, 0); // IV = zera

    const cipher = crypto.createCipheriv('aes-256-cbc', key, iv);
    let encrypted = cipher.update(text, 'utf8', 'base64');
    encrypted += cipher.final('base64');
    return encrypted;
}

async function run() {
    try {
        // 1. Odczyt argumentów
        const inputFile = process.argv[2];
        if (!inputFile) {
            throw new Error('Brak ścieżki do pliku wejściowego');
        }

        log(`Wczytuję dane z: ${inputFile}`);
        const inputData = JSON.parse(fs.readFileSync(inputFile, 'utf8'));
        
        // Dane wejściowe
        const { mpuid, locationId, pin, posNum, userDataPath } = inputData;
        const outputFile = path.join(userDataPath, 'registration-result.json');

        log(`Dane: MPUID=${mpuid}, Location=${locationId}, PIN=${pin}, POS=${posNum}`);

        // 2. Definicja wariantów payloadu (FALLBACKI)
        const variants = [
            {
                name: "WARIANT 1 (Czysty - jak 1_register.js)",
                payload: {
                    mp_vendor_code: "INSFT",
                    mpuid: mpuid,
                    location_id: locationId,
                    source: "rad3",
                    pin: pin
                }
            },
            {
                name: "WARIANT 2 (Z pos_num - jak skrypt Python)",
                payload: {
                    mp_vendor_code: "INSFT",
                    mpuid: mpuid,
                    location_id: locationId,
                    source: "rad3",
                    pos_num: posNum.toString(),
                    pin: pin
                }
            },
            {
                name: "WARIANT 3 (Typy numeryczne)",
                payload: {
                    mp_vendor_code: "INSFT",
                    mpuid: mpuid,
                    location_id: parseInt(locationId),
                    source: "rad3",
                    pin: pin
                }
            }
        ];

        let success = false;
        let token = null;
        let cryptoKey = null;
        let finalPayload = null;

        // 3. Pętla prób rejestracji
        for (const variant of variants) {
            log(`>>> Próba: ${variant.name}`);
            
            const payloadStr = JSON.stringify(variant.payload);
            const options = {
                hostname: '127.0.0.1',
                port: 10443,
                path: '/v2/auth/registration',
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'User-Agent': 'NexusPOS-External',
                    'Content-Length': Buffer.byteLength(payloadStr)
                }
            };

            try {
                const res = await request(options, payloadStr);
                log(`Status: ${res.status}`);
                log(`Body: ${res.body}`);

                if (res.status === 201) {
                    const responseData = JSON.parse(res.body);
                    token = responseData.token;
                    cryptoKey = responseData.crypto_key;
                    
                    if (token && cryptoKey) {
                        log('✅ SUKCES! Otrzymano token i klucz.');
                        success = true;
                        finalPayload = variant.payload;
                        break; // Wyjdź z pętli
                    } else {
                        log('⚠️ Status 201, ale brak tokena/klucza w odpowiedzi.');
                    }
                } else {
                    log(`❌ Błąd: ${res.body}`);
                }
            } catch (err) {
                log(`❌ Błąd połączenia: ${err.message}`);
            }
            
            // Krótka pauza przed kolejną próbą
            await new Promise(r => setTimeout(r, 1000));
        }

        if (!success) {
            throw new Error('Wszystkie warianty rejestracji zawiodły.');
        }

        // 4. Potwierdzenie rejestracji (Confirm)
        log('>>> Potwierdzanie rejestracji...');
        
        // Payload do potwierdzenia musi być taki sam jak do rejestracji (zazwyczaj)
        // Ale bez PINu w niektórych wersjach? Sprawdźmy 2_confirm.js: ma PIN.
        const confirmPayloadStr = JSON.stringify(finalPayload);
        const encryptedBody = encrypt(confirmPayloadStr, cryptoKey);

        const confirmOptions = {
            hostname: '127.0.0.1',
            port: 10443,
            path: '/v2/auth/confirm',
            method: 'PATCH',
            headers: {
                'Content-Type': 'application/text', // Ważne: text dla zaszyfrowanego
                'Authorization': `Bearer ${token}`,
                'User-Agent': 'NexusPOS-External',
                'Content-Length': Buffer.byteLength(encryptedBody)
            }
        };

        const confirmRes = await request(confirmOptions, encryptedBody);
        log(`Status Confirm: ${confirmRes.status}`);
        
        if (confirmRes.status === 200) {
            log('✅ Potwierdzenie udane!');
        } else {
            log(`⚠️ Ostrzeżenie: Potwierdzenie zwróciło status ${confirmRes.status}. Body: ${confirmRes.body}`);
            // Często po 201 mamy token działający, nawet jak confirm zwróci błąd, więc uznajemy to za sukces częściowy
        }

        // 5. Zapis wyników
        const resultData = {
            success: true,
            mpuid: mpuid,
            token: token,
            cryptoKey: cryptoKey,
            locationId: locationId,
            posNum: posNum
        };

        fs.writeFileSync(outputFile, JSON.stringify(resultData, null, 2));
        log(`Zapisano wynik do: ${outputFile}`);

    } catch (error) {
        log(`❌ BŁĄD KRYTYCZNY: ${error.message}`);
        // Spróbuj zapisać informację o błędzie
        try {
            const inputFile = process.argv[2];
            if (inputFile) {
                const inputData = JSON.parse(fs.readFileSync(inputFile, 'utf8'));
                const outputFile = path.join(inputData.userDataPath, 'registration-result.json');
                fs.writeFileSync(outputFile, JSON.stringify({ success: false, error: error.message }));
            }
        } catch (e) { console.error('Nie udało się zapisać pliku błędu'); }
        process.exit(1);
    }
}

run();