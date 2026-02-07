/**
 * Tworzenie ZASZYFROWANEGO pliku last_pos_diagnostics w RadServ
 * RadServ używa AES-256-CBC z 16-zero IV
 */
const crypto = require('crypto');
const fs = require('fs');

// Odczytaj klucz z tokenu CCI POS 40
const creds = JSON.parse(fs.readFileSync('direct_cci_pos40_token.json', 'utf8'));
const KEY = creds.crypto_key;
const MCUID = creds.mpuid;
const LOCATION_ID = '36499';
const POS_NUM = '40';

console.log('╔════════════════════════════════════════════════════════╗');
console.log('║  🔐 TWORZENIE ZASZYFROWANEGO last_pos_diagnostics     ║');
console.log('╚════════════════════════════════════════════════════════╝\n');

console.log(`🔑 Klucz: ${KEY.substring(0, 20)}...`);
console.log(`📍 MCUID: ${MCUID}\n`);

// Dane diagnostyki POS
const diagnosticsData = {
    "mp_ver": "3.5.2",
    "mp_version": "3.5.2",
    "pos_ver": "3.5.2",
    "mp_vendor_code": "INSFT",
    "vendor": "Insoft PC POS",
    "companies": [{
        "nip": "9451570046",
        "locations": [{
            "devices": [{
                "mcuid": MCUID,
                "pos_ver": "3.5.2",
                "last_receipt_no": "100"
            }],
            "id": LOCATION_ID
        }]
    }],
    "mp_firmware_ver": "3.5",
    "mpuid": MCUID,
    "mp_firmware_sub_ver": "2",
    "time": Math.floor(Date.now() / 1000).toString(),
    "timestamp": new Date().toISOString(),
    "source": "rad3",
    "location_id": LOCATION_ID,
    "pos_num": POS_NUM,
    "last_receipt_no": "100",
    "last_sync": new Date().toISOString()
};

// Szyfrowanie jak RadServ (AES-256-CBC)
function encrypt(text, keyHex) {
    const key = Buffer.from(keyHex, 'hex').slice(0, 32);
    const iv = Buffer.alloc(16, 0); // 16 zerowych bajtów
    const cipher = crypto.createCipheriv('aes-256-cbc', key, iv);
    let encrypted = cipher.update(text, 'utf8');
    encrypted = Buffer.concat([encrypted, cipher.final()]);
    return encrypted;
}

const plaintext = JSON.stringify(diagnosticsData);
console.log('📋 Dane (plaintext):', plaintext.substring(0, 100) + '...');

const encrypted = encrypt(plaintext, KEY);
console.log(`\n🔒 Zaszyfrowane: ${encrypted.length} bajtów`);

const filePath = 'C:\\rad\\generic\\last_pos_diagnostics';

try {
    fs.writeFileSync(filePath, encrypted);
    console.log('\n✅ Plik zaszyfrowany utworzony!');
    console.log(`📏 Rozmiar: ${fs.statSync(filePath).size} bajtów`);
    
    // Weryfikacja - próba odszyfrowania
    console.log('\n🔍 Weryfikacja...');
    const readBack = fs.readFileSync(filePath);
    const key = Buffer.from(KEY, 'hex').slice(0, 32);
    const iv = Buffer.alloc(16, 0);
    const decipher = crypto.createDecipheriv('aes-256-cbc', key, iv);
    let decrypted = decipher.update(readBack);
    decrypted = Buffer.concat([decrypted, decipher.final()]);
    console.log('✅ Odszyfrowanie OK:', decrypted.toString('utf8').substring(0, 50) + '...');
    
    console.log('\n🔄 Teraz zrestartuj RadServ i sprawdź diagnostykę!');
} catch (err) {
    console.error('\n❌ BŁĄD:', err.message);
}
