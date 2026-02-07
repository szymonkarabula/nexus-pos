/**
 * Załaduj dane istniejącego stanowiska 0020 do Nexusa
 */

console.log('╔═══════════════════════════════════════════════════════════════╗');
console.log('║  📥 ŁADOWANIE ISTNIEJĄCEGO STANOWISKA 0020                   ║');
console.log('╚═══════════════════════════════════════════════════════════════╝\n');

// Dane stanowiska 0020 (z poprzednich testów)
const stationData = {
    mpuid: '737883797084000364990020',
    token: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJleHAiOjIwODU1NzM0ODMsImlhdCI6MTc3MDA0OTI0MSwiaXNzIjoiY29tcC1jaSIsIm1wdWlkIjoiNzM3ODgzNzk3MDg0MDAwMzY0OTkwMDIwIn0.LXQIbtRhhelUeNjWHm09yFky2kHyutkozH0J9gcR69Q',
    crypto_key: 'CCDC8F6710C2D014EDB5AA7E78E70A29869B873B1717E52A4B272A8297EA969C',
    posNum: '0020',
    locationId: '36499',
    eah: '737883797084'
};

console.log('📊 Dane stanowiska:');
console.log(`   MPUID: ${stationData.mpuid}`);
console.log(`   Stanowisko: ${stationData.posNum}`);
console.log(`   Lokacja: ${stationData.locationId}`);
console.log(`   EAH: ${stationData.eah}`);
console.log(`   Token: ${stationData.token.substring(0, 30)}...`);
console.log();

// Zapisz do localStorage (jeśli jesteś w przeglądarce)
if (typeof localStorage !== 'undefined') {
    localStorage.setItem('europlatform_mpuid', stationData.mpuid);
    localStorage.setItem('europlatform_token', stationData.token);
    localStorage.setItem('europlatform_crypto_key', stationData.crypto_key);
    localStorage.setItem('europlatform_pos_num', stationData.posNum);
    localStorage.setItem('europlatform_location_id', stationData.locationId);
    localStorage.setItem('europlatform_eah', stationData.eah);
    localStorage.setItem('europlatform_enabled', 'true');
    
    // Zapisz też do europlatform_settings
    const epSettings = JSON.parse(localStorage.getItem('europlatform_settings') || '{}');
    epSettings.mpuid = stationData.mpuid;
    epSettings.posNum = stationData.posNum;
    epSettings.locationId = stationData.locationId;
    epSettings.printerId = stationData.eah;
    epSettings.enabled = true;
    localStorage.setItem('europlatform_settings', JSON.stringify(epSettings));
    
    console.log('✅ Dane zapisane w localStorage');
    console.log('✅ EuroPlatform gotowy do użycia!');
    console.log();
    console.log('🎯 Możesz teraz:');
    console.log('   1. Zamknąć ten modal');
    console.log('   2. Odświeżyć ustawienia EuroPlatform');
    console.log('   3. Przetestować transakcję z kartą lojalnościową');
} else {
    console.log('⚠️  localStorage niedostępny - wklej ten kod w konsoli przeglądarki:');
    console.log();
    console.log(`localStorage.setItem('europlatform_mpuid', '${stationData.mpuid}');`);
    console.log(`localStorage.setItem('europlatform_token', '${stationData.token}');`);
    console.log(`localStorage.setItem('europlatform_crypto_key', '${stationData.crypto_key}');`);
    console.log(`localStorage.setItem('europlatform_pos_num', '${stationData.posNum}');`);
    console.log(`localStorage.setItem('europlatform_location_id', '${stationData.locationId}');`);
    console.log(`localStorage.setItem('europlatform_eah', '${stationData.eah}');`);
    console.log(`localStorage.setItem('europlatform_enabled', 'true');`);
}

console.log();
console.log('╔═══════════════════════════════════════════════════════════════╗');
console.log('║  ✅ GOTOWE!                                                   ║');
console.log('╚═══════════════════════════════════════════════════════════════╝');
