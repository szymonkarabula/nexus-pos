/**
 * EuroPlatform Proxy Server
 * Proxy między Nexus POS a RadServ
 * 
 * Sklep: Marta Karabuła DELIKATESY
 * Adres: ul. Trojanowska 1, 96-500 Sochaczew
 * ID Lokalizacji: 36499
 * Stanowisko: 2
 */

const https = require('https');
const http = require('http');
const fs = require('fs');
const path = require('path');

// === KONFIGURACJA ===
const PROXY_PORT = 10444;
const RADSRV_HOST = 'rad.mparagon.pl';
const RADSRV_PORT = 10443;

// === DANE PRODUKCYJNE ===
const PRODUCTION_LOCATION_ID = 36499;
const PRODUCTION_POS_NUM = 2;
let IS_PRODUCTION = true; // Domyślnie tryb produkcyjny

// Token - w produkcji zarządzany przez RadServ, tutaj tylko dla testów
let CURRENT_TOKEN = null; // W produkcji token jest w RadServ
let CURRENT_MCUID = null;
let CRYPTO_KEY = null;

// Plik z tokenem
const TOKEN_FILE = path.join(__dirname, 'europlatform-token.json');

// === ZARZĄDZANIE TOKENEM ===
function loadToken() {
    try {
        if (fs.existsSync(TOKEN_FILE)) {
            const data = JSON.parse(fs.readFileSync(TOKEN_FILE, 'utf8'));
            if (data.token) CURRENT_TOKEN = data.token;
            if (data.mcuid) CURRENT_MCUID = data.mcuid;
            if (data.crypto_key) CRYPTO_KEY = data.crypto_key;
            console.log('[Proxy] Token załadowany z pliku');
            console.log('[Proxy] MCUID:', CURRENT_MCUID);
        }
    } catch (err) {
        console.log('[Proxy] Błąd ładowania tokena:', err.message);
    }
}

function saveToken(token, mcuid, cryptoKey) {
    try {
        const data = { token, mcuid, crypto_key: cryptoKey, updated: new Date().toISOString() };
        fs.writeFileSync(TOKEN_FILE, JSON.stringify(data, null, 2));
        CURRENT_TOKEN = token;
        CURRENT_MCUID = mcuid;
        if (cryptoKey) CRYPTO_KEY = cryptoKey;
        console.log('[Proxy] Token zapisany');
    } catch (err) {
        console.log('[Proxy] Błąd zapisu tokena:', err.message);
    }
}

// === REJESTRACJA W EUROPLATFORM ===
// W trybie PRODUKCJI: rejestracja musi przejść przez RadServ (z PIN)
// W trybie TEST: można rejestrować bezpośrednio przez Edge API

async function registerInEuroPlatform(locationId, posNum, pin = null) {
    return new Promise((resolve, reject) => {
        if (IS_PRODUCTION && !pin) {
            // W produkcji musi być PIN - użyj RadServ
            console.log('[Proxy] PRODUKCJA: Rejestracja musi przejść przez RadServ');
            console.log('[Proxy] Użyj skryptu: scripts/register_europlatform_prod.ps1');
            resolve({ 
                success: false, 
                error: 'W trybie produkcyjnym użyj skryptu register_europlatform_prod.ps1',
                hint: 'Rejestracja produkcyjna wymaga PIN i musi przejść przez RadServ'
            });
            return;
        }

        const mpuid = `676773000000000${locationId.toString().padStart(5, '0')}${posNum.toString().padStart(4, '0')}`;
        const edgeHost = IS_PRODUCTION ? 'edge-api.europlatform.pl' : 'edge-api-test.europlatform.pl';
        
        const body = JSON.stringify({
            mp_vendor_code: 'CCI',
            mpuid: mpuid,
            location_id: parseInt(locationId),
            source: 'rad3',
            pin: pin || undefined
        });

        const options = {
            hostname: edgeHost,
            port: 443,
            path: '/v2/auth/registration',
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Content-Length': Buffer.byteLength(body)
            },
            rejectUnauthorized: false
        };

        console.log(`[Proxy] Rejestracja na ${edgeHost}, MPUID:`, mpuid);

        const req = https.request(options, (res) => {
            let data = '';
            res.on('data', chunk => data += chunk);
            res.on('end', () => {
                try {
                    const result = JSON.parse(data);
                    if (result.token) {
                        saveToken(result.token, mpuid, result.crypto_key);
                        resolve({ success: true, token: result.token, mcuid: mpuid, environment: IS_PRODUCTION ? 'EP/PROD' : 'EP/TEST' });
                    } else if (result.message && result.message.includes('already register')) {
                        resolve({ success: false, error: 'MPUID już zarejestrowany', mcuid: mpuid });
                    } else if (result.message && result.message.includes('invalid')) {
                        resolve({ success: false, error: 'Nieprawidłowy PIN (485)', code: 485 });
                    } else {
                        resolve({ success: false, error: result.message || 'Nieznany błąd' });
                    }
                } catch (e) {
                    resolve({ success: false, error: data });
                }
            });
        });

        req.on('error', (e) => reject(e));
        req.write(body);
        req.end();
    });
}

// === PROXY SERVER ===
function createProxy() {
    const server = http.createServer((clientReq, clientRes) => {
        const startTime = Date.now();
        
        // Zbierz body requestu
        let body = '';
        clientReq.on('data', chunk => body += chunk);
        
        clientReq.on('end', () => {
            const url = clientReq.url;
            const method = clientReq.method;
            
            console.log(`[Proxy] ${method} ${url}`);

            // === SPECJALNE ENDPOINTY PROXY ===
            
            // Status proxy
            if (url === '/proxy/status') {
                clientRes.writeHead(200, { 'Content-Type': 'application/json' });
                clientRes.end(JSON.stringify({
                    status: 'running',
                    mode: IS_PRODUCTION ? 'PRODUCTION' : 'TEST',
                    environment: IS_PRODUCTION ? 'EP/PROD' : 'EP/TEST',
                    location_id: IS_PRODUCTION ? PRODUCTION_LOCATION_ID : (CURRENT_MCUID ? 'from_token' : null),
                    pos_num: IS_PRODUCTION ? PRODUCTION_POS_NUM : null,
                    shop_name: IS_PRODUCTION ? 'Marta Karabuła DELIKATESY' : 'Test',
                    token: CURRENT_TOKEN ? 'loaded' : (IS_PRODUCTION ? 'managed_by_radsrv' : 'missing'),
                    mcuid: CURRENT_MCUID,
                    proxy_port: PROXY_PORT,
                    radsrv: `${RADSRV_HOST}:${RADSRV_PORT}`
                }));
                return;
            }

            // Ustaw token ręcznie
            if (url === '/proxy/set-token' && method === 'POST') {
                try {
                    const data = JSON.parse(body);
                    if (data.token) {
                        saveToken(data.token, data.mcuid || CURRENT_MCUID, data.crypto_key);
                        clientRes.writeHead(200, { 'Content-Type': 'application/json' });
                        clientRes.end(JSON.stringify({ success: true }));
                    } else {
                        clientRes.writeHead(400, { 'Content-Type': 'application/json' });
                        clientRes.end(JSON.stringify({ error: 'Missing token' }));
                    }
                } catch (e) {
                    clientRes.writeHead(400, { 'Content-Type': 'application/json' });
                    clientRes.end(JSON.stringify({ error: e.message }));
                }
                return;
            }

            // Rejestracja przez proxy
            if (url.startsWith('/proxy/register')) {
                const params = new URLSearchParams(url.split('?')[1] || '');
                const locationId = params.get('location_id') || 10002;
                const posNum = params.get('pos_num') || Math.floor(Math.random() * 900) + 100;
                
                registerInEuroPlatform(locationId, posNum)
                    .then(result => {
                        clientRes.writeHead(200, { 'Content-Type': 'application/json' });
                        clientRes.end(JSON.stringify(result));
                    })
                    .catch(err => {
                        clientRes.writeHead(500, { 'Content-Type': 'application/json' });
                        clientRes.end(JSON.stringify({ error: err.message }));
                    });
                return;
            }

            // === SEND RECEIPT (wysyłanie transakcji) ===
            if (url.includes('/v2/pos/online/receipts/send_receipt')) {
                // W trybie PRODUKCJI przekaż do RadServ
                if (IS_PRODUCTION) {
                    console.log('[Proxy] PRODUKCJA: Przekazuję send_receipt do RadServ');
                    // Nie przerywamy - request pójdzie do RadServ na końcu tego handlera
                } else {
                    // W trybie TESTOWYM symulujemy sukces
                    console.log('[Proxy] TEST: Symuluję send_receipt lokalnie');
                    
                    let receiptData = {};
                    try {
                        receiptData = JSON.parse(body);
                    } catch (e) {
                        console.log('[Proxy] Błąd parsowania body:', e.message);
                        clientRes.writeHead(400, { 'Content-Type': 'application/json' });
                        clientRes.end(JSON.stringify({ error: 'Invalid JSON' }));
                        return;
                    }

                    console.log('[Proxy] 📥 Otrzymałem transakcję (TEST):', {
                        transaction_id: receiptData.transaction_id,
                        total: receiptData.total,
                        positions_count: receiptData.positions?.length || 0
                    });

                    const response = {
                        success: true,
                        transaction_id: receiptData.transaction_id,
                        message: 'Transakcja zapisana w EuroPlatform (środowisko testowe)',
                        timestamp: new Date().toISOString(),
                        proxy: true
                    };

                    clientRes.writeHead(200, { 'Content-Type': 'application/json' });
                    clientRes.end(JSON.stringify(response));
                    console.log(`[Proxy] ✅ Transakcja TEST zapisana: ${receiptData.transaction_id} (${Date.now() - startTime}ms)`);
                    return;
                }
            }

            // === CALCULATE PROMOCJI ===
            if (url.includes('/v2/pos/online/promo/calculate')) {
                // W trybie PRODUKCJI przekaż bezpośrednio do RadServ (który zarządza tokenem)
                if (IS_PRODUCTION) {
                    console.log('[Proxy] PRODUKCJA: Przekazuję calculate do RadServ');
                    // Nie przerywamy - request pójdzie do RadServ na końcu tego handlera
                } else {
                    // W trybie TESTOWYM symulujemy promocje lokalnie
                    console.log('[Proxy] TEST: Przetwarzam calculate lokalnie');
                
                    // Parsuj body
                    let items = [];
                    let loyaltyCard = null;
                    try {
                        const reqData = JSON.parse(body);
                        items = reqData.items || [];
                        loyaltyCard = reqData.loyalty_card || null;
                    } catch (e) {
                        console.log('[Proxy] Błąd parsowania body:', e.message);
                        items = [];
                    }

                    // Symulacja promocji dla testów
                    const processedItems = items.map(item => {
                        const ean = item.ean || '';
                        const price = item.price || 0;
                        let quantity = item.quantity || 1;
                        let discount = 0;
                        let discountPercent = 0;
                        let appliedPromos = [];
                        let totalPriceForAll = price * quantity;
                        let freeItems = 0;

                        // Symulacja: 10% rabatu na produkty 590* (ale nie 5901234*)
                        if (ean.startsWith('590') && !ean.startsWith('5901234')) {
                            discountPercent = 10;
                            discount = price * 0.10 * quantity;
                            totalPriceForAll = price * quantity * 0.90;
                            appliedPromos.push({
                                id: 'PROMO_10PCT',
                                name: 'Rabat 10% na wybrane produkty',
                                type: 'percentage',
                                value: 10
                            });
                        }

                        // Symulacja: 2+1 gratis na produkty 5901234*
                        if (ean.startsWith('5901234') && quantity >= 3) {
                            freeItems = Math.floor(quantity / 3);
                            const paidItems = quantity - freeItems;
                            const FREE_ITEM_PRICE = 0.01;
                            totalPriceForAll = (paidItems * price) + (freeItems * FREE_ITEM_PRICE);
                            totalPriceForAll = Math.round(totalPriceForAll * 100) / 100;
                            discount = (price * quantity) - totalPriceForAll;
                            discountPercent = (discount / (price * quantity)) * 100;
                            appliedPromos.push({
                                id: 'PROMO_2PLUS1',
                                name: 'Promocja 2+1 gratis',
                                type: 'multipack',
                                freeItems: freeItems
                            });
                        }

                        // Produkty bez EAN - 15% rabatu przy 4+ sztukach
                        if ((!ean || ean.length < 8) && quantity >= 4) {
                            discountPercent = 15;
                            discount = price * 0.15 * quantity;
                            totalPriceForAll = price * quantity * 0.85;
                            appliedPromos.push({
                                id: 'PROMO_NO_EAN',
                                name: 'Rabat 15% przy zakupie 4+ sztuk',
                                type: 'quantity_discount'
                            });
                        }
                        
                        return {
                            ean: ean,
                            name: item.name || '',
                            quantity: quantity,
                            original_price: price,
                            total_price: Math.round(totalPriceForAll * 100) / 100,
                            discount: Math.round(discount * 100) / 100,
                            discount_percent: Math.round(discountPercent * 10) / 10,
                            free_items: freeItems,
                            applied_promotions: appliedPromos
                        };
                    });

                    const totalOriginal = processedItems.reduce((sum, item) => sum + (item.original_price * item.quantity), 0);
                    const totalFinal = processedItems.reduce((sum, item) => sum + item.total_price, 0);

                    const response = {
                        success: true,
                        items: processedItems,
                        promotions_applied: [],
                        total_original: Math.round(totalOriginal * 100) / 100,
                        total_final: Math.round(totalFinal * 100) / 100,
                        total_discount: Math.round((totalOriginal - totalFinal) * 100) / 100,
                        loyalty_card: loyaltyCard,
                        environment: 'EP/TEST',
                        proxy: true,
                        timestamp: new Date().toISOString()
                    };

                    clientRes.writeHead(200, { 'Content-Type': 'application/json' });
                    clientRes.end(JSON.stringify(response));
                    console.log(`[Proxy] Calculate: ${items.length} produktów, łącznie ${totalFinal.toFixed(2)} PLN (${Date.now() - startTime}ms)`);
                    return;
                }
            }

            // === PRZEKAŻ DO RADSRV ===
            const options = {
                hostname: '127.0.0.1', // RadServ lokalnie
                port: RADSRV_PORT,
                path: url,
                method: method,
                headers: {
                    ...clientReq.headers,
                    'host': RADSRV_HOST
                },
                rejectUnauthorized: false
            };

            // Dodaj token do nagłówka dla wybranych endpointów
            if (CURRENT_TOKEN && (url.includes('/v2/pos/') || url.includes('/v2/promos/'))) {
                options.headers['Authorization'] = `Bearer ${CURRENT_TOKEN}`;
                console.log('[Proxy] Dodano token do requestu');
            }

            const proxyReq = https.request(options, (proxyRes) => {
                let responseData = '';
                proxyRes.on('data', chunk => responseData += chunk);
                proxyRes.on('end', () => {
                    // Sprawdź czy 499 (token not found) - wtedy spróbuj z tokenem
                    if (proxyRes.statusCode === 499) {
                        console.log('[Proxy] RadServ zwrócił 499 - token not found');
                        clientRes.writeHead(499, { 'Content-Type': 'application/json' });
                        clientRes.end(JSON.stringify({
                            error: 'Token not found in RadServ',
                            hint: 'Użyj /proxy/register aby zarejestrować nowy token',
                            proxy_token: CURRENT_TOKEN ? 'available' : 'missing'
                        }));
                        return;
                    }

                    clientRes.writeHead(proxyRes.statusCode, proxyRes.headers);
                    clientRes.end(responseData);
                    console.log(`[Proxy] ${method} ${url} -> ${proxyRes.statusCode} (${Date.now() - startTime}ms)`);
                });
            });

            proxyReq.on('error', (err) => {
                console.log('[Proxy] Błąd połączenia z RadServ:', err.message);
                clientRes.writeHead(502, { 'Content-Type': 'application/json' });
                clientRes.end(JSON.stringify({ error: 'RadServ niedostępny', details: err.message }));
            });

            if (body) {
                proxyReq.write(body);
            }
            proxyReq.end();
        });
    });

    server.listen(PROXY_PORT, '0.0.0.0', () => {
        const mode = IS_PRODUCTION ? 'PRODUKCJA' : 'TEST';
        const modeColor = IS_PRODUCTION ? '\x1b[32m' : '\x1b[33m'; // Green for prod, yellow for test
        const reset = '\x1b[0m';
        
        console.log('');
        console.log('╔════════════════════════════════════════════════════════════╗');
        console.log('║        EUROPLATFORM PROXY SERVER - NEXUS POS               ║');
        console.log('╠════════════════════════════════════════════════════════════╣');
        console.log(`║  Tryb:     ${modeColor}${mode.padEnd(12)}${reset}                              ║`);
        console.log(`║  Proxy:    http://localhost:${PROXY_PORT}                        ║`);
        console.log(`║  RadServ:  https://${RADSRV_HOST}:${RADSRV_PORT}             ║`);
        if (IS_PRODUCTION) {
            console.log(`║  Sklep:    Marta Karabuła DELIKATESY                       ║`);
            console.log(`║  Lokacja:  ${PRODUCTION_LOCATION_ID} (stanowisko ${PRODUCTION_POS_NUM})                          ║`);
        } else {
            console.log(`║  Token:    ${CURRENT_TOKEN ? 'ZAŁADOWANY' : 'BRAK'}                                  ║`);
            console.log(`║  MCUID:    ${CURRENT_MCUID || 'BRAK'.padEnd(24)}                ║`);
        }
        console.log('╠════════════════════════════════════════════════════════════╣');
        console.log('║  W trybie PRODUKCJI requesty idą do RadServ                ║');
        console.log('║  W trybie TEST requesty są symulowane lokalnie             ║');
        console.log('╚════════════════════════════════════════════════════════════╝');
        console.log('');
    });

    return server;
}

// === START ===
console.log('[Proxy] Uruchamianie...');
loadToken();
createProxy();
