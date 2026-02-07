const fs = require('fs');
const path = require('path');
const axios = require('axios');
const https = require('https');

async function extractAndSaveStatus() {
    console.log('\n==================================================');
    console.log('💎 HAKERSKA EKSTRAKCJA I SYNCHRONIZACJA DANYCH 💎');
    console.log('==================================================');

    const appData = process.env.USERPROFILE || process.env.HOME;
    const nexusPath = path.join(appData, 'AppData', 'Roaming', 'nexus-pos');
    const configPath = path.join(nexusPath, 'europlatform-config.json');
    
    let finalData = {
        station: {},
        credentials: {},
        connection: { 
            radservAvailable: true, 
            isRegistered: true,
            environment: 'EP/PROD'
        },
        generatedAt: new Date().toISOString()
    };

    // 1. POBIERANIE Z RADSERV (MCUID/MPUID)
    try {
        const agent = new https.Agent({ rejectUnauthorized: false });
        const resp = await axios.get('https://rad.mparagon.pl:10443/menu/diagnostics', { 
            httpsAgent: agent, 
            timeout: 5000,
            headers: { 'User-Agent': 'PcmPlatform' }
        });
        
        const html = resp.data;
        const mcuid = (html.match(/<h2>MCUID<\/h2>\s*<p>([^<]+)/) || [])[1]?.trim();
        const env = (html.match(/Środowisko:\s*([^<\n]+)/) || [])[1]?.trim();

        if (mcuid && mcuid.length === 24) {
            // LOGIKA: 737883797084 00036499 0010
            const locationPart = mcuid.substring(12, 20); // "00036499"
            const posPart = mcuid.substring(20, 24);      // "0010"

            finalData.station.mcuid = mcuid;
            finalData.station.mpuid = mcuid;
            finalData.station.locationId = parseInt(locationPart, 10).toString(); // "36499"
            finalData.station.posNum = parseInt(posPart, 10).toString();          // "10"
            finalData.connection.environment = env || 'EP/PROD';

            console.log(`✅ WYKRYTO MCUID: ${mcuid}`);
            console.log(`✅ ID LOKACJI:   ${finalData.station.locationId}`);
            console.log(`✅ NR STANOWISKA: ${finalData.station.posNum}`);
        }
    } catch (e) {
        console.log('❌ Błąd RadServ:', e.message);
    }

    // 2. SZUKANIE KLUCZY W FOLDERACH RAD3
    const rad3Path = path.join(nexusPath, 'RAD3');
    if (fs.existsSync(rad3Path)) {
        const folders = fs.readdirSync(rad3Path);
        for (const folder of folders) {
            const fPath = path.join(rad3Path, folder);
            if (!fs.lstatSync(fPath).isDirectory()) continue;

            const tokenPath = path.join(fPath, 'rad3_token.dat');
            const keyPath = path.join(fPath, 'rad3_cryptokey.dat');

                if (fs.existsSync(tokenPath) && fs.existsSync(keyPath)) {
                    finalData.credentials.token = fs.readFileSync(tokenPath, 'utf8').trim();
                    finalData.credentials.cryptoKey = fs.readFileSync(keyPath, 'utf8').trim();
                    console.log(`✅ ZNALEZIONO KLUCZE W FOLDERZE: ${folder}`);
                    
                    // NADPISANIE MPUID NA PODSTAWIE FOLDERU (aby pasowało do tokena)
                    if (finalData.station.mcuid) {
                        const folderPosNum = parseInt(folder, 10);
                        if (!isNaN(folderPosNum)) {
                            const printerId = finalData.station.mcuid.substring(0, 12);
                            const locationIdPadded = finalData.station.mcuid.substring(12, 20);
                            const posNumPadded = folderPosNum.toString().padStart(4, '0');
                            
                            const newMpuid = `${printerId}${locationIdPadded}${posNumPadded}`;
                            
                            if (newMpuid !== finalData.station.mpuid) {
                                console.log(`⚠️ KOREKTA MPUID (dopasowanie do tokena):`);
                                console.log(`   STARY: ${finalData.station.mpuid} (ze stacji)`);
                                console.log(`   NOWY:  ${newMpuid} (z folderu ${folder})`);
                                
                                finalData.station.mpuid = newMpuid;
                                finalData.station.posNum = folderPosNum.toString();
                            }
                        }
                    }
                    
                    break; 
                }
        }
    }

    // 3. ZAPIS DO PLIKU LOKALNEGO
    try {
        fs.writeFileSync(configPath, JSON.stringify(finalData, null, 2));
        console.log(`\n💾 DANE ZAPISANE DO: ${configPath}`);
        console.log('==================================================');
        console.log('🚀 Nexus POS po restarcie automatycznie wyśle te dane do Firestore!');
    } catch (e) {
        console.log('❌ Błąd zapisu pliku:', e.message);
    }
}

extractAndSaveStatus();
