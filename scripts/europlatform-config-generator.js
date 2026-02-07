/**
 * ╔══════════════════════════════════════════════════════════════════════════════╗
 * ║  EUROPLATFORM CONFIG GENERATOR                                               ║
 * ║  Skrypt pobierający wszystkie dane i zapisujący do pliku konfiguracyjnego   ║
 * ╚══════════════════════════════════════════════════════════════════════════════╝
 * 
 * Ten skrypt:
 * 1. Pobiera dane z RadServ (MCUID, locationId, posNum, środowisko, wersja)
 * 2. Pobiera token i cryptoKey z plików rad3
 * 3. Pobiera EAH z danych fiskalnych (SQLite)
 * 4. Zapisuje wszystko do europlatform-config.json
 */

const https = require('https');
const fs = require('fs').promises;
const fsSync = require('fs');
const path = require('path');

// Ścieżki
const APPDATA_PATH = process.env.APPDATA 
    ? path.join(process.env.APPDATA, 'nexus-pos')
    : path.join(require('os').homedir(), '.nexus-pos');

const CONFIG_FILE = path.join(APPDATA_PATH, 'europlatform-config.json');
const RADSRV_URL = 'https://rad.mparagon.pl:10443';

// Agent HTTPS bez weryfikacji certyfikatu (dla lokalnego RadServ)
const httpsAgent = new https.Agent({ rejectUnauthorized: false });

/**
 * Wykonaj request HTTP
 */
function httpRequest(url, method = 'GET', data = null) {
    return new Promise((resolve, reject) => {
        const urlObj = new URL(url);
        const options = {
            hostname: urlObj.hostname,
            port: urlObj.port || 443,
            path: urlObj.pathname + urlObj.search,
            method: method,
            rejectUnauthorized: false,
            headers: {
                'Content-Type': 'application/json',
                'Accept': '*/*'
            }
        };

        if (data && method === 'POST') {
            const postData = JSON.stringify(data);
            options.headers['Content-Length'] = Buffer.byteLength(postData);
        }

        const req = https.request(options, (res) => {
            let body = '';
            res.on('data', chunk => body += chunk);
            res.on('end', () => {
                resolve({
                    status: res.statusCode,
                    headers: res.headers,
                    body: body
                });
            });
        });

        req.on('error', reject);
        req.setTimeout(5000, () => {
            req.destroy();
            reject(new Error('Timeout'));
        });

        if (data && method === 'POST') {
            req.write(JSON.stringify(data));
        }
        req.end();
    });
}

/**
 * Pobierz dane z diagnostyki RadServ (HTML parsing)
 */
async function getRadServDiagnostics() {
    console.log('[1/4] Pobieranie danych z RadServ...');
    
    try {
        const response = await httpRequest(`${RADSRV_URL}/menu/diagnostics`, 'GET');
        
        if (response.status !== 200) {
            console.log('   ❌ RadServ niedostępny');
            return null;
        }

        const html = response.body;
        console.log('   ✓ Połączono z RadServ');

        // Parsowanie HTML
        const result = {
            available: true,
            mcuid: null,
            mpuid: null,
            locationId: null,
            posNum: null,
            environment: null,
            radsrvVersion: null,
            isRegistered: false
        };

        // MCUID - szukaj 24-cyfrowego numeru po "MCUID"
        const mcuidMatch = html.match(/MCUID[\s\S]*?<p>(\d{24})/i) ||
                          html.match(/mcuid.*?(\d{24})/i) ||
                          html.match(/(7378837\d{17})/);  // Fallback dla znanego prefiksu
        if (mcuidMatch) {
            result.mcuid = mcuidMatch[1].trim();
            console.log(`   ✓ MCUID: ${result.mcuid}`);
        }

        // MPUID - szukaj 24-25 cyfrowego numeru
        const mpuidMatch = html.match(/MPUID[\s\S]*?<p>(\d{24,25})/i) ||
                          html.match(/mpuid.*?(\d{24,25})/i);
        if (mpuidMatch) {
            const mpuidValue = mpuidMatch[1].trim();
            // Upewnij się że to nie jest "false" lub inny nieprawidłowy string
            if (mpuidValue && /^\d{24,25}$/.test(mpuidValue)) {
                result.mpuid = mpuidValue;
                console.log(`   ✓ MPUID: ${result.mpuid}`);
            }
        }

        // Środowisko
        const envMatch = html.match(/(EP\/PROD|EP\/TEST|EP\/DEV)/i);
        if (envMatch) {
            result.environment = envMatch[1].trim();
        }

        // Wersja RadServ - szukaj "Wersja RAD: X.Y.Z"
        const versionMatch = html.match(/Wersja RAD[^0-9]*([0-9.]+)/i) ||
                            html.match(/version[^0-9]*([0-9.]+)/i);
        if (versionMatch) {
            result.radsrvVersion = versionMatch[1].trim();
        }

        // Parsowanie MCUID jeśli znaleziono (24 znaki)
        if (result.mcuid && result.mcuid.length === 24 && result.mcuid !== '000000000000000000000000') {
            const mcuid = result.mcuid;
            
            // Struktura MCUID: [12 cyfr nr drukarki] + [8 cyfr locationId] + [4 cyfry posNum]
            // Przykład: 737883797084 00036499 0010
            const locationPart = mcuid.substring(12, 20);  // 00036499
            const posNumPart = mcuid.substring(20, 24);    // 0010
            
            result.locationId = parseInt(locationPart, 10).toString();  // "36499"
            result.posNum = parseInt(posNumPart, 10).toString();        // "10"
            result.isRegistered = true;
            
            console.log(`   ✓ ID Lokacji: ${result.locationId}`);
            console.log(`   ✓ Numer stanowiska: ${result.posNum}`);
        }

        // Sprawdź rejestrację
        // 000000000000000000000000 oznacza brak rejestracji
        if ((html.includes('zarejestrowane') || html.includes('registered')) && result.mcuid !== '000000000000000000000000') {
            result.isRegistered = true;
        } else if (result.mcuid === '000000000000000000000000') {
            result.isRegistered = false;
        }

        // Parsuj dane detalisty (firma, adres)
        // Format HTML: <h2>Dane detalisty</h2><p><b>Marta Karabuła DELIKATESY</b></p><p>ul. Trojanowska 1<br>Sochaczew 96-500</p>
        const retailerMatch = html.match(/Dane detalisty[\s\S]*?<p><b>([^<]+)<\/b><\/p>\s*<p>([^<]+)<br>([^<]+)<\/p>/i);
        if (retailerMatch) {
            result.retailerName = retailerMatch[1].trim();
            result.retailerAddress = retailerMatch[2].trim();
            result.retailerCity = retailerMatch[3].trim();
            console.log(`   ✓ Dane detalisty: ${result.retailerName}`);
            console.log(`   ✓ Adres: ${result.retailerAddress}, ${result.retailerCity}`);
        }

        return result;

    } catch (error) {
        console.log(`   ❌ Błąd: ${error.message}`);
        return null;
    }
}

/**
 * Pobierz wersję RadServ z API
 */
async function getRadServVersion() {
    try {
        const response = await httpRequest(`${RADSRV_URL}/v2/mp/version`, 'POST', {});
        if (response.status === 200) {
            const data = JSON.parse(response.body);
            return data.version || null;
        }
    } catch (e) {
        // Ignoruj błędy
    }
    return null;
}

/**
 * Dekoduj payload z tokena JWT
 */
function decodeJwtPayload(token) {
    try {
        const parts = token.split('.');
        if (parts.length !== 3) return null;
        
        const payload = Buffer.from(parts[1], 'base64').toString('utf8');
        return JSON.parse(payload);
    } catch {
        return null;
    }
}

/**
 * Pobierz token i cryptoKey z plików rad3
 */
async function getTokenFromFiles(expectedPosNum = null, basePath = APPDATA_PATH) {
    console.log('[2/4] Szukanie tokena w plikach rad3...');
    
    const locations = [
        path.join(basePath, 'rad3'),
        path.join(basePath, 'RAD3')
    ];
    
    // ... reszta funkcji ...
    
    let token = null;
    let cryptoKey = null;
    let stationNumber = null;
    let mpuidFromToken = null;
    let allFoundTokens = [];  // Zbierz wszystkie znalezione tokeny
    
    for (const basePath of locations) {
        try {
            await fs.access(basePath);
        } catch {
            continue;
        }
        
        console.log(`   📂 Przeszukuję folder: ${basePath}`);
        const items = await fs.readdir(basePath, { withFileTypes: true });
        
        for (const item of items) {
            if (!item.isDirectory()) continue;
            
            // Wyciągnij numer stanowiska z nazwy folderu
            let currentStationNumber = null;
            const match = item.name.match(/(\d+)/);
            if (match) {
                currentStationNumber = match[1];
            }
            
            const folderPath = path.join(basePath, item.name);
            const tokenPath = path.join(folderPath, 'rad3_token.dat');
            const cryptoKeyPath = path.join(folderPath, 'rad3_cryptokey.dat');
            
            let foundToken = null;
            let foundCryptoKey = null;
            let foundMpuid = null;
            
            // Odczytaj token
            try {
                await fs.access(tokenPath);
                const tokenContent = (await fs.readFile(tokenPath, 'utf8')).trim();
                
                // Token może być w base64 lub raw JWT
                if (tokenContent.startsWith('eyJ')) {
                    foundToken = tokenContent;
                } else {
                    foundToken = Buffer.from(tokenContent, 'base64').toString('utf8');
                }
                
                // Wyciągnij MPUID z tokena JWT
                const payload = decodeJwtPayload(foundToken);
                if (payload && payload.mpuid) {
                    foundMpuid = payload.mpuid;
                }
                
                console.log(`   ✓ Token znaleziony w folderze "${item.name}" (MPUID: ${foundMpuid || 'brak'})`);
            } catch {
                // Brak pliku
            }
            
            // Odczytaj cryptoKey
            try {
                await fs.access(cryptoKeyPath);
                foundCryptoKey = (await fs.readFile(cryptoKeyPath, 'utf8')).trim();
                console.log(`   ✓ CryptoKey znaleziony w folderze "${item.name}"`);
            } catch {
                // Brak pliku
            }
            
            // Dodaj do listy znalezionych
            if (foundToken) {
                allFoundTokens.push({
                    folderName: item.name,
                    stationNumber: currentStationNumber,
                    token: foundToken,
                    cryptoKey: foundCryptoKey,
                    mpuid: foundMpuid
                });
            }
        }
    }
    
    // Wybierz najlepszy token
    if (allFoundTokens.length > 0) {
        // Jeśli mamy expectedPosNum, spróbuj znaleźć pasujący
        if (expectedPosNum) {
            const matching = allFoundTokens.find(t => {
                // Sprawdź czy MPUID kończy się na numer stanowiska
                if (t.mpuid) {
                    const mpuidPosNum = parseInt(t.mpuid.slice(-4), 10).toString();
                    return mpuidPosNum === expectedPosNum;
                }
                // Lub czy folder ma pasujący numer
                return t.stationNumber === expectedPosNum;
            });
            
            if (matching) {
                console.log(`   ✓ Wybrano token pasujący do stanowiska ${expectedPosNum}`);
                return {
                    token: matching.token,
                    cryptoKey: matching.cryptoKey,
                    stationNumber: matching.stationNumber,
                    mpuidFromToken: matching.mpuid
                };
            }
        }
        
        // Użyj pierwszego znalezionego tokena
        const first = allFoundTokens[0];
        console.log(`   ✓ Używam pierwszego znalezionego tokena z folderu "${first.folderName}"`);
        return {
            token: first.token,
            cryptoKey: first.cryptoKey,
            stationNumber: first.stationNumber,
            mpuidFromToken: first.mpuid
        };
    }
    
    console.log('   ⚠ Brak plików tokena w żadnym folderze rad3');
    return { token: null, cryptoKey: null, stationNumber: null, mpuidFromToken: null };
}

/**
 * Pobierz EAH z pliku company-data.json lub ustawień fiskalnych
 */
async function getEahNumber(basePath = APPDATA_PATH) {
    console.log('[3/4] Pobieranie numeru EAH...');
    
    // ...
    
    // Najpierw sprawdź company-data.json
    const companyDataPath = path.join(basePath, 'company-data.json');
    
    // ...
    
    // Spróbuj odczytać z bazy SQLite przez better-sqlite3 (jeśli dostępne)
    try {
        const dbPath = path.join(basePath, 'nexus-pos-data.db');
        await fs.access(dbPath);
        
        // Próba użycia better-sqlite3
        try {
            const Database = require('better-sqlite3');
            const db = new Database(dbPath, { readonly: true });
            
            const row = db.prepare('SELECT value FROM settings WHERE key = ?').get('fiscal');
            if (row) {
                const fiscal = JSON.parse(row.value);
                if (fiscal.companyData && fiscal.companyData.bgoNumber) {
                    const bgoNumber = fiscal.companyData.bgoNumber;
                    const eahNumber = extractDigits(bgoNumber);
                    
                    if (eahNumber) {
                        db.close();
                        console.log(`   ✓ EAH z bazy SQLite: ${eahNumber}`);
                        return {
                            eahNumber: eahNumber,
                            bgoNumber: bgoNumber,
                            source: 'sqlite-database'
                        };
                    }
                }
            }
            
            db.close();
        } catch (sqliteError) {
            // better-sqlite3 niedostępne z CLI
            console.log('   ℹ SQLite niedostępne z CLI - EAH zostanie pobrany przez Nexus');
        }
        
        return {
            eahNumber: null,
            bgoNumber: null,
            source: 'database-pending'
        };
    } catch {
        console.log('   ⚠ Brak pliku company-data.json i bazy danych');
    }
    
    return {
        eahNumber: null,
        bgoNumber: null,
        source: 'not-found'
    };
}

/**
 * Pobierz PIN z ustawień (jeśli był zapisany)
 */
async function getSavedPin() {
    console.log('[4/4] Sprawdzanie zapisanego PIN...');
    
    // PIN jest zwykle zapisywany w europlatform settings
    // Nie mamy bezpośredniego dostępu, więc zwracamy null
    console.log('   ℹ PIN będzie pobrany z ustawień Nexus');
    return null;
}

/**
 * Parsuj MPUID/MCUID i wyciągnij dane
 * Struktura: [12 cyfr nr drukarki] + [8 cyfr locationId] + [4-5 cyfr posNum]
 */
function parseMpuid(mpuid) {
    if (!mpuid || mpuid.length < 24) return null;
    
    // MPUID może mieć 24 lub 25 znaków
    const len = mpuid.length;
    
    // Wyciągnij części
    const printerSerial = mpuid.substring(0, 12);  // 737883797084
    const locationPart = mpuid.substring(12, 20); // 00036499
    const posNumPart = mpuid.substring(20);       // 0010 lub 00006
    
    return {
        printerSerial: printerSerial,
        locationId: parseInt(locationPart, 10).toString(),
        posNum: parseInt(posNumPart, 10).toString()
    };
}

/**
 * Generuj kompletną konfigurację
 * @param {string} customAppDataPath - Opcjonalna ścieżka do folderu danych aplikacji
 */
async function generateConfig(customAppDataPath = null) {
    console.log('');
    console.log('╔══════════════════════════════════════════════════════════════╗');
    console.log('║  EUROPLATFORM CONFIG GENERATOR                               ║');
    console.log('╚══════════════════════════════════════════════════════════════╝');
    console.log('');
    
    // Ustal ścieżkę bazową (priorytet dla przekazanej, potem hardcoded)
    const basePath = customAppDataPath || APPDATA_PATH;
    const configFile = path.join(basePath, 'europlatform-config.json');
    
    console.log(`📂 Katalog danych: ${basePath}`);
    
    // Pobierz wszystkie dane (przekazując basePath do funkcji szukających plików)
    const radServData = await getRadServDiagnostics();
    const tokenData = await getTokenFromFiles(radServData?.posNum, basePath);
    const eahData = await getEahNumber(basePath);
    const pin = await getSavedPin();
    
    // Pobierz wersję RadServ z API (jeśli diagnostyka nie zwróciła)
    let radsrvVersion = radServData?.radsrvVersion;
    if (!radsrvVersion) {
        radsrvVersion = await getRadServVersion();
    }
    
    // PRIORYTET DANYCH:
    // 1. MCUID z diagnostyki RadServ (najbardziej wiarygodne)
    // 2. MPUID z tokena JWT (jeśli brak MCUID)
    // 3. Dane z parsowania MCUID/MPUID (locationId, posNum)
    
    let mcuid = radServData?.mcuid || null;
    let mpuid = radServData?.mpuid || null;  // Może być null jeśli HTML nie zawiera prawidłowego MPUID
    let locationId = radServData?.locationId || null;
    let posNum = radServData?.posNum || null;
    let isRegistered = radServData?.isRegistered || false;
    
    // Jeśli MPUID z diagnostyki jest pusty/nieprawidłowy, użyj MPUID z tokena JWT
    if (!mpuid && tokenData.mpuidFromToken) {
        mpuid = tokenData.mpuidFromToken;
        console.log(`   ℹ MPUID z tokena JWT: ${mpuid}`);
    }
    
    // Jeśli brak MCUID z diagnostyki, użyj MPUID z tokena jako fallback
    if (tokenData.mpuidFromToken && !mcuid) {
        const parsed = parseMpuid(tokenData.mpuidFromToken);
        if (parsed) {
            mcuid = tokenData.mpuidFromToken;  // Użyj jako MCUID (fallback)
            locationId = locationId || parsed.locationId;
            posNum = posNum || parsed.posNum;
            isRegistered = true;
            
            console.log(`   ⚠ Dane z MPUID tokena (fallback): locationId=${locationId}, posNum=${posNum}`);
        }
    }
    
    // Zapisz MPUID z tokena jako dodatkowe pole (dla debugowania)
    const mpuidFromJwt = tokenData.mpuidFromToken;
    
    // Zbuduj konfigurację
    const config = {
        // Metadane
        generatedAt: new Date().toISOString(),
        generatorVersion: '1.0.0',
        
        // Status połączenia
        connection: {
            radservAvailable: radServData?.available || false,
            radservVersion: radsrvVersion,
            isRegistered: isRegistered,
            environment: radServData?.environment || 'EP/PROD'
        },
        
        // Dane stanowiska
        station: {
            mcuid: mcuid,
            mpuid: mpuid,
            mpuidFromJwt: mpuidFromJwt,
            locationId: locationId,
            posNum: posNum,
            vendorCode: 'INSFT'
        },
        
        // Dane firmy
        company: {
            eahNumber: eahData.eahNumber,
            bgoNumber: eahData.bgoNumber,
            eahSource: eahData.source
        },
        
        // Dane detalisty (z diagnostyki RadServ)
        retailer: {
            name: radServData?.retailerName || null,
            address: radServData?.retailerAddress || null,
            city: radServData?.retailerCity || null
        },
        
        // Credentials
        credentials: {
            hasToken: !!tokenData.token,
            token: tokenData.token,
            hasCryptoKey: !!tokenData.cryptoKey,
            cryptoKey: tokenData.cryptoKey,
            stationNumber: tokenData.stationNumber
        },
        
        // PIN (pobierany później przez Nexus)
        pin: pin
    };
    
    // Zapisz do pliku
    console.log('');
    console.log('════════════════════════════════════════════════════════════════');
    console.log('Zapisywanie konfiguracji...');
    
    try {
        // Upewnij się że folder istnieje
        await fs.mkdir(basePath, { recursive: true });
        
        // Zapisz plik
        await fs.writeFile(configFile, JSON.stringify(config, null, 2), 'utf8');
        console.log(`✓ Konfiguracja zapisana do: ${configFile}`);
    } catch (error) {
        console.error(`✗ Błąd zapisu: ${error.message}`);
    }
    
    // Podsumowanie
    console.log('');
    console.log('════════════════════════════════════════════════════════════════');
    console.log('PODSUMOWANIE:');
    console.log('════════════════════════════════════════════════════════════════');
    console.log(`RadServ:        ${config.connection.radservAvailable ? '✓ Dostępny' : '✗ Niedostępny'}`);
    console.log(`Rejestracja:    ${config.connection.isRegistered ? '✓ Zarejestrowane' : '✗ Niezarejestrowane'}`);
    console.log(`MCUID:          ${config.station.mcuid || '✗ Brak'}`);
    console.log(`ID Lokacji:     ${config.station.locationId || '✗ Brak'}`);
    console.log(`Nr stanowiska:  ${config.station.posNum || '✗ Brak'}`);
    console.log(`EAH:            ${config.company.eahNumber || '✗ Brak (do pobrania z Nexus)'}`);
    console.log(`Token:          ${config.credentials.hasToken ? '✓ Zapisany' : '✗ Brak'}`);
    console.log(`CryptoKey:      ${config.credentials.hasCryptoKey ? '✓ Zapisany' : '✗ Brak'}`);
    console.log(`PIN:            ${config.pin || '✗ Brak (do wprowadzenia)'}`);
    console.log('');
    
    return config;
}

// Eksportuj dla użycia w Nexus
module.exports = { generateConfig, CONFIG_FILE, APPDATA_PATH };

// Uruchom jeśli wywołano bezpośrednio
if (require.main === module) {
    generateConfig()
        .then(() => {
            console.log('✓ Generowanie zakończone!');
            process.exit(0);
        })
        .catch(error => {
            console.error('✗ Błąd:', error.message);
            process.exit(1);
        });
}
