const admin = require('firebase-admin');
const path = require('path');
const fs = require('fs');

/**
 * SKRYPT TESTOWY: POBIERANIE DANYCH EUROPLATFORM Z FIRESTORE
 */
async function fetchAllEuroPlatformData() {
    console.log('🚀 [EuroPlatform-Test] Rozpoczynam pobieranie danych...');

    // 1. Inicjalizacja Firebase
    const keyPath = path.join(__dirname, 'firebase-admin-key.json');
    if (!fs.existsSync(keyPath)) {
        console.error('❌ BŁĄD: Brak pliku firebase-admin-key.json');
        process.exit(1);
    }

    const serviceAccount = require(keyPath);
    if (!admin.apps.length) {
        admin.initializeApp({
            credential: admin.credential.cert(serviceAccount)
        });
    }
    const db = admin.firestore();

    // 2. Pobierz konfigurację POS
    const homeDir = process.env.USERPROFILE || process.env.HOME;
    const configPath = path.join(homeDir, 'AppData', 'Roaming', 'nexus-pos', 'pos-config.json');
    
    if (!fs.existsSync(configPath)) {
        console.error('❌ BŁĄD: Brak pliku pos-config.json w %APPDATA%');
        process.exit(1);
    }

    const config = JSON.parse(fs.readFileSync(configPath, 'utf8'));
    const { clientId, storeId, terminalId } = config;

    console.log(`📍 Ścieżka bazowa: clients/${clientId}/stores/${storeId}/terminals/${terminalId}`);

    // 3. Sprawdzane ścieżki
    const paths = [
        `clients/${clientId}/stores/${storeId}/terminals/${terminalId}/settings/europlatform`,
        `clients/${clientId}/stores/${storeId}/terminals/${terminalId}/settings/all`
    ];

    let foundData = false;

    for (const docPath of paths) {
        console.log(`\n🔍 Sprawdzam ścieżkę: ${docPath}`);
        try {
            const doc = await db.doc(docPath).get();
            if (doc.exists) {
                const data = doc.data();
                const epData = data.europlatform || (docPath.endsWith('europlatform') ? data : null);
                
                if (epData) {
                    foundData = true;
                    console.log('✅ ZNALEZIONO DANE EUROPLATFORM!');
                    console.log('==================================================');
                    console.log(JSON.stringify(epData, (key, value) => {
                        // Maskuj wrażliwe dane dla bezpieczeństwa logów (opcjonalnie)
                        // if (key === 'token' || key === 'cryptoKey') return value ? `*** (${value.length} znaków) ***` : null;
                        return value;
                    }, 2));
                    console.log('==================================================');
                    
                    // Podsumowanie statusu
                    console.log('📊 STATUS KONFIGURACJI:');
                    console.log(`⮕ MPUID: ${epData.mpuid || 'Brak'}`);
                    console.log(`⮕ MCUID: ${epData.mcuid || 'Brak'}`);
                    console.log(`⮕ Lokalizacja ID: ${epData.locationId || 'Brak'}`);
                    console.log(`⮕ Token JWT: ${epData.token ? '✅ OBECNY' : '❌ BRAK'}`);
                    console.log(`⮕ CryptoKey: ${epData.cryptoKey ? '✅ OBECNY' : '❌ BRAK'}`);
                    console.log(`⮕ Zarejestrowany: ${epData.isRegistered ? 'TAK' : 'NIE'}`);
                    console.log(`⮕ Środowisko: ${epData.environment || 'Brak'}`);
                } else {
                    console.log('ℹ️ Dokument istnieje, ale nie zawiera sekcji "europlatform".');
                }
            } else {
                console.log('❌ Dokument nie istnieje.');
            }
        } catch (e) {
            console.error(`❌ Błąd podczas pobierania ${docPath}:`, e.message);
        }
    }

    if (!foundData) {
        console.log('\n⚠️ NIE ZNALEZIONO ŻADNYCH DANYCH EUROPLATFORM W FIRESTORE.');
        console.log('💡 Sugestia: Otwórz ustawienia EuroPlatform w Nexus POS i kliknij "Zapisz", aby wymusić synchronizację.');
    }

    console.log('\n✅ Koniec skryptu.');
    process.exit(0);
}

fetchAllEuroPlatformData();
