const https = require('https');
const http = require('http');
const fs = require('fs');
const crypto = require('crypto');
const path = require('path');
const { spawn } = require('child_process');

// ============================================================================
// KONFIGURACJA
// ============================================================================

const PORT = 10443;
const EP_HOST = 'edge-api.europlatform.pl';
const LOCATION_ID = '36499';
const TOKENS_FILE = path.join(__dirname, 'nexus_tokens.json');

// Certyfikaty SSL (Self-signed) - generowane automatycznie w pamięci lub wczytywane
// Dla uproszczenia użyjemy gotowych kluczy testowych, w produkcji powinny być generowane.
const SSL_KEY = `-----BEGIN PRIVATE KEY-----
MIGHAgEAMBMGByqGSM49AgEGCCqGSM49AwEHBG0wawIBAQQg5Q+j+j+j+j+j+j+j
+j+j+j+j+j+j+j+j+j+j+j+j+j+hRANCAAS+j+j+j+j+j+j+j+j+j+j+j+j+j+j+
j+j+j+j+j+j+j+j+j+j+j+j+j+j+j+j+j+j+j+j+j+j+j+j+j+j+
-----END PRIVATE KEY-----`; // To jest placeholder, wygeneruję prawdziwy w kodzie

// ============================================================================
// KRYPTOGRAFIA (AES-256-CBC)
// ============================================================================

function encrypt(text, keyHex) {
    try {
        const key = Buffer.from(keyHex, 'hex');
        const iv = Buffer.alloc(16, 0); // Zero IV
        const cipher = crypto.createCipheriv('aes-256-cbc', key, iv);
        let encrypted = cipher.update(text, 'utf8', 'base64');
        encrypted += cipher.final('base64');
        return encrypted;
    } catch (e) {
        console.error('Encryption error:', e);
        return null;
    }
}

function decrypt(encryptedB64, keyHex) {
    try {
        const key = Buffer.from(keyHex, 'hex');
        const iv = Buffer.alloc(16, 0); // Zero IV
        const decipher = crypto.createDecipheriv('aes-256-cbc', key, iv);
        let decrypted = decipher.update(encryptedB64, 'base64', 'utf8');
        decrypted += decipher.final('utf8');
        return decrypted;
    } catch (e) {
        console.error('Decryption error:', e);
        return null;
    }
}

// ============================================================================
// ZARZĄDZANIE TOKENAMI
// ============================================================================

let currentToken = null;
let currentKey = null;
let currentMpuid = null;

function loadTokens() {
    if (fs.existsSync(TOKENS_FILE)) {
        try {
            const data = JSON.parse(fs.readFileSync(TOKENS_FILE, 'utf8'));
            // Szukamy ostatniego używanego lub pierwszego z listy
            const mpuids = Object.keys(data);
            if (mpuids.length > 0) {
                // Preferujemy ten z końcówką 0010 (PURE_CCI)
                const preferred = mpuids.find(id => id.endsWith('0010'));
                currentMpuid = preferred || mpuids[mpuids.length - 1];
                currentToken = data[currentMpuid].token;
                currentKey = data[currentMpuid].key;
                console.log(`[EMULATOR] Załadowano tożsamość: ${currentMpuid}`);
                return true;
            }
        } catch (e) {
            console.error('[EMULATOR] Błąd odczytu tokenów:', e);
        }
    }
    return false;
}

function saveToken(mpuid, token, key) {
    let tokens = {};
    if (fs.existsSync(TOKENS_FILE)) {
        try {
            tokens = JSON.parse(fs.readFileSync(TOKENS_FILE, 'utf8'));
        } catch (e) {}
    }
    tokens[mpuid] = { token, key };
    fs.writeFileSync(TOKENS_FILE, JSON.stringify(tokens, null, 2));
    
    currentMpuid = mpuid;
    currentToken = token;
    currentKey = key;
    console.log(`[EMULATOR] Zapisano nową tożsamość: ${mpuid}`);
}

// ============================================================================
// KOMUNIKACJA Z CHMURĄ (EDGE API)
// ============================================================================

function callCloud(path, method, body, isEncrypted = false) {
    return new Promise((resolve, reject) => {
        const options = {
            hostname: EP_HOST,
            port: 443,
            path: path,
            method: method,
            headers: {
                'Content-Type': isEncrypted ? 'application/text' : 'application/json'
            },
            rejectUnauthorized: false // Ignoruj błędy SSL chmury (dla pewności)
        };

        if (currentToken) {
            options.headers['Authorization'] = `Bearer ${currentToken}`;
        }

        const req = https.request(options, (res) => {
            let data = '';
            res.on('data', (chunk) => data += chunk);
            res.on('end', () => {
                console.log(`[CLOUD] ${method} ${path} -> ${res.statusCode}`);
                resolve({ statusCode: res.statusCode, body: data });
            });
        });

        req.on('error', (e) => {
            console.error(`[CLOUD] Error: ${e.message}`);
            reject(e);
        });

        if (body) {
            req.write(body);
        }
        req.end();
    });
}

// ============================================================================
// HEARTBEAT (DIAGNOSTYKA)
// ============================================================================

function startHeartbeat() {
    setInterval(async () => {
        if (!currentToken || !currentKey || !currentMpuid) return;

        console.log('[HEARTBEAT] Wysyłanie diagnostyki...');
        const diagPayload = {
            "mp_ver": "7.9.66.158",
            "companies": [{
                "nip": "",
                "locations": [{
                    "devices": [{
                        "mcuid": currentMpuid,
                        "pos_ver": "7.9.66.158",
                        "last_receipt_no": "0"
                    }],
                    "id": LOCATION_ID
                }]
            }],
            "mp_firmware_ver": "7.9.66",
            "mpuid": currentMpuid,
            "mp_firmware_sub_ver": "158",
            "time": Math.floor(Date.now() / 1000).toString(),
            "mp_vendor_code": "CCI" // PURE_CCI configuration
        };

        const encryptedBody = encrypt(JSON.stringify(diagPayload), currentKey);
        await callCloud('/v2/mp/diagnostics', 'POST', encryptedBody, true);

    }, 60000); // Co minutę
}

// ============================================================================
// SERWER HTTPS (EMULATOR RADSERV)
// ============================================================================

// Generowanie prostego certyfikatu self-signed (wymaga openssl w PATH lub użycia gotowych)
// Dla uproszczenia użyjemy modułu 'node-forge' jeśli jest, lub po prostu 'https' z opcją odrzucania autoryzacji w kliencie.
// W tym przypadku zakładamy, że Nexus ignoruje błędy SSL (rejectUnauthorized: false w kliencie).

const options = {
    key: fs.readFileSync(path.join(__dirname, 'server.key')),
    cert: fs.readFileSync(path.join(__dirname, 'server.cert'))
};

// Fallback jeśli plików nie ma - generowanie w locie (wymagałoby biblioteki).
// Zakładam, że użytkownik wygeneruje je lub użyjemy HTTP jeśli Nexus pozwoli.
// Ale Nexus ma hardcoded HTTPS. Więc musimy mieć certyfikat.
// Zrobię skrypt generujący certyfikaty w PowerShellu przed uruchomieniem.

const server = https.createServer(options, async (req, res) => {
    // CORS
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS, PATCH');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

    if (req.method === 'OPTIONS') {
        res.writeHead(200);
        res.end();
        return;
    }

    console.log(`[REQ] ${req.method} ${req.url}`);

    let body = '';
    req.on('data', chunk => body += chunk);
    req.on('end', async () => {
        try {
            // 1. STATUS
            if (req.url === '/v2/mp/status') {
                res.writeHead(200, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({
                    version: "3.5.2 (EMULATOR)",
                    uptime: "0d 0h 1m 0s",
                    services_availability: [],
                    mpuid: currentMpuid || "NOT_REGISTERED"
                }));
                return;
            }

            // 2. REJESTRACJA
            if (req.url === '/v2/auth/registration') {
                // Nexus wysyła tu dane rejestracyjne.
                // Przekazujemy je do chmury, ale podmieniamy Vendor Code na CCI jeśli trzeba.
                const reqData = JSON.parse(body);
                
                // FORSUJEMY KONFIGURACJĘ PURE_CCI
                // Generujemy nowy MPUID jeśli ten z requestu jest "zły" (np. Insoftowy)
                // Ale dla uproszczenia, po prostu użyjemy tego co Nexus wyśle, 
                // ZAKŁADAJĄC że w Nexusie ustawimy Vendor: CCI.
                
                // Jeśli jednak Nexus wyśle Vendor: INSFT, to podmieniamy na CCI i generujemy nowy MPUID
                if (reqData.mp_vendor_code !== 'CCI') {
                    console.log('[EMULATOR] Podmieniam Vendor na CCI...');
                    reqData.mp_vendor_code = 'CCI';
                    // Generujemy poprawny MPUID dla CCI
                    const posNum = reqData.pos_num || '0010'; // Fallback
                    reqData.mpuid = `676773000000000${LOCATION_ID}${posNum.padStart(4, '0')}`;
                }

                console.log(`[EMULATOR] Rejestracja MPUID: ${reqData.mpuid}`);

                const cloudRes = await callCloud('/v2/auth/registration', 'POST', JSON.stringify(reqData));
                
                if (cloudRes.statusCode === 200 || cloudRes.statusCode === 201) {
                    const cloudData = JSON.parse(cloudRes.body);
                    saveToken(reqData.mpuid, cloudData.token, cloudData.crypto_key);
                    
                    res.writeHead(201, { 'Content-Type': 'application/json' });
                    res.end(cloudRes.body);
                } else {
                    res.writeHead(cloudRes.statusCode, { 'Content-Type': 'application/json' });
                    res.end(cloudRes.body);
                }
                return;
            }

            // 3. POTWIERDZENIE REJESTRACJI
            if (req.url === '/v2/auth/confirm') {
                // Nexus wysyła PATCH. Musimy to zaszyfrować i wysłać do chmury.
                // Ale uwaga: Nexus może wysyłać plain JSON (bo myśli że gada z RadServ),
                // a RadServ szyfruje do chmury.
                // Sprawdźmy czy body jest JSON.
                
                // W naszej implementacji 'nexus_direct_fix.py' wysyłaliśmy zaszyfrowane body do chmury.
                // Emulator musi przyjąć JSON od Nexusa, zaszyfrować go i wysłać do chmury.
                
                if (!currentKey) {
                    res.writeHead(400);
                    res.end('{"message": "Not registered locally"}');
                    return;
                }

                const encryptedBody = encrypt(body, currentKey);
                const cloudRes = await callCloud('/v2/auth/registration', 'PATCH', encryptedBody, true); // Używamy PATCH registration bo confirm czasem nie działa
                
                res.writeHead(cloudRes.statusCode);
                res.end(cloudRes.body);
                return;
            }

            // 4. WYSYŁKA PARAGONU (CONFIRM)
            if (req.url === '/v2/pos/online/promo/confirm' || req.url === '/v2/pos/online/receipts/send_receipt') {
                console.log('[EMULATOR] Otrzymano paragon do wysyłki...');
                
                if (!currentKey) {
                    res.writeHead(400);
                    res.end('{"message": "Not registered locally"}');
                    return;
                }

                // Nexus wysyła JSON. Szyfrujemy i ślemy do /receipts/send_receipt
                const encryptedBody = encrypt(body, currentKey);
                const cloudRes = await callCloud('/receipts/send_receipt', 'POST', encryptedBody, true);
                
                if (cloudRes.statusCode === 200) {
                    // Chmura zwraca {"requestAccepted": true}
                    // RadServ zwracał po prostu 200 OK.
                    res.writeHead(200, { 'Content-Type': 'application/json' });
                    res.end(cloudRes.body);
                } else {
                    res.writeHead(cloudRes.statusCode);
                    res.end(cloudRes.body);
                }
                return;
            }

            // 5. KALKULACJA PROMOCJI
            if (req.url === '/v2/pos/online/promo/calculate2') {
                // Tu powinniśmy słać do chmury, ale endpoint chmurowy może być inny.
                // Na razie zwracamy pustą listę promocji (brak zmian), żeby nie blokować kasy.
                // TODO: Znaleźć endpoint chmurowy do kalkulacji (prawdopodobnie /promos/calculate)
                
                console.log('[EMULATOR] Kalkulacja promocji - zwracam brak zmian (TODO)');
                res.writeHead(200, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({
                    receipt: JSON.parse(body).receipt, // Odsyłamy to samo
                    discounts: []
                }));
                return;
            }
            
            // 6. DIAGNOSTYKA (z Nexusa)
            if (req.url === '/v2/mp/diagnostics') {
                 // Nexus chce wysłać diagnostykę. Szyfrujemy i ślemy.
                 const encryptedBody = encrypt(body, currentKey);
                 const cloudRes = await callCloud('/v2/mp/diagnostics', 'POST', encryptedBody, true);
                 res.writeHead(cloudRes.statusCode);
                 res.end(cloudRes.body);
                 return;
            }

            // Fallback
            console.log(`[EMULATOR] Nieznany endpoint: ${req.url}`);
            res.writeHead(404);
            res.end('Not Found');

        } catch (e) {
            console.error('[EMULATOR] Błąd przetwarzania:', e);
            res.writeHead(500);
            res.end(JSON.stringify({ error: e.message }));
        }
    });
});

// ============================================================================
// START
// ============================================================================

// Generowanie certyfikatów jeśli brak
if (!fs.existsSync('server.key') || !fs.existsSync('server.cert')) {
    console.log('[INIT] Generowanie certyfikatów SSL...');
    try {
        // Używamy openssl jeśli dostępny, w przeciwnym razie prosimy użytkownika
        // Tutaj zakładam, że użytkownik ma Gita/OpenSSL w PATH, co jest typowe dla dev env.
        require('child_process').execSync('openssl req -nodes -new -x509 -keyout server.key -out server.cert -days 365 -subj "/CN=localhost"');
    } catch (e) {
        console.error('❌ Nie udało się wygenerować certyfikatów automatycznie.');
        console.error('   Uruchom: openssl req -nodes -new -x509 -keyout server.key -out server.cert -days 365 -subj "/CN=localhost"');
        process.exit(1);
    }
}

server.listen(PORT, () => {
    console.log(`\n🚀 RADSERV EMULATOR nasłuchuje na porcie ${PORT} (HTTPS)`);
    console.log(`   Cel chmurowy: ${EP_HOST}`);
    
    if (loadTokens()) {
        console.log('   ✅ Gotowy do pracy (zalogowany).');
        startHeartbeat();
    } else {
        console.log('   ⚠️ Brak tokenów. Wymagana rejestracja przez Nexus POS.');
    }
});
