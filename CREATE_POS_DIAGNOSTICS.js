/**
 * Tworzenie pliku last_pos_diagnostics w RadServ
 * Aby wymusić diagnostykę POS
 */
const fs = require('fs');
const path = require('path');

const MCUID = '676773000000000364990040'; // Stanowisko 40
const LOCATION_ID = '36499';
const POS_NUM = '40';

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

const filePath = 'C:\\rad\\generic\\last_pos_diagnostics';

console.log('╔════════════════════════════════════════════════════════╗');
console.log('║  📝 TWORZENIE PLIKU last_pos_diagnostics              ║');
console.log('╚════════════════════════════════════════════════════════╝\n');

console.log('📍 Ścieżka:', filePath);
console.log('📋 Dane:', JSON.stringify(diagnosticsData, null, 2));

try {
    fs.writeFileSync(filePath, JSON.stringify(diagnosticsData));
    console.log('\n✅ Plik utworzony!');
    console.log(`📏 Rozmiar: ${fs.statSync(filePath).size} bajtów`);
    console.log('\n🔄 Teraz zrestartuj RadServ i sprawdź diagnostykę!');
} catch (err) {
    console.error('\n❌ BŁĄD:', err.message);
    console.log('\n💡 Spróbuj uruchomić jako Administrator lub ręcznie skopiuj plik.');
}
