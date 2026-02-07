const admin = require('firebase-admin');
const path = require('path');
const fs = require('fs');

async function testFirestore() {
    console.log('🚀 Rozpoczynam pobieranie danych EuroPlatform z Firestore...');

    const keyPath = path.join(__dirname, 'firebase-admin-key.json');
    if (!fs.existsSync(keyPath)) {
        console.error('❌ BŁĄD: Brak pliku firebase-admin-key.json w katalogu głównym projektu.');
        process.exit(1);
    }

    const serviceAccount = require(keyPath);

    admin.initializeApp({
        credential: admin.credential.cert(serviceAccount)
    });

    const db = admin.firestore();

    const clientId = "u3rsMGbfxEbA5hnZpSj5ZnC0Z4F3";
    const storeId = "Sochaczew-Trojanowska";
    const terminalId = "Kasa 3";

    const docPath = `clients/${clientId}/stores/${storeId}/terminals/${terminalId}/settings/europlatform`;
    
    console.log(`📡 Pobieram dokument: ${docPath}`);

    try {
        const doc = await db.doc(docPath).get();
        
        if (!doc.exists) {
            console.log('⚠️ Dokument nie istnieje w Firestore!');
        } else {
            const data = doc.data();
            console.log('==================================================');
            console.log('💎 DANE EUROPLATFORM Z FIRESTORE 💎');
            console.log(JSON.stringify(data, null, 2));
            console.log('==================================================');
            
            // Logowanie kluczowych pól dla pewności
            console.log('⮕ MPUID:', data.mpuid || 'BRAK');
            console.log('⮕ MCUID:', data.mcuid || 'BRAK');
            console.log('⮕ Token JWT:', data.token ? `ZAŁADOWANO (${data.token.length} znaków)` : 'BRAK');
            console.log('⮕ CryptoKey:', data.cryptoKey ? `ZAŁADOWANO (${data.cryptoKey.length} znaków)` : 'BRAK');
            console.log('⮕ Środowisko:', data.environment || 'NIEZNANE');
            console.log('⮕ Zarejestrowany:', data.isRegistered ? 'TAK' : 'NIE');
        }
    } catch (error) {
        console.error('❌ BŁĄD PODCZAS POBIERANIA:', error);
    } finally {
        console.log('✅ Koniec testu.');
        process.exit(0);
    }
}

testFirestore();
