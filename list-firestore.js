const admin = require('firebase-admin');
const path = require('path');
const fs = require('fs');

async function testFirestore() {
    console.log('🚀 Rozpoczynam listowanie dokumentów z Firestore...');

    const keyPath = path.join(__dirname, 'firebase-admin-key.json');
    if (!fs.existsSync(keyPath)) {
        console.error('❌ BŁĄD: Brak pliku firebase-admin-key.json');
        process.exit(1);
    }

    const serviceAccount = require(keyPath);

    admin.initializeApp({
        credential: admin.credential.cert(serviceAccount)
    });

    const db = admin.firestore();

    const clientId = "u3rsMGbfxEbA5hnZpSj5ZnC0Z4F3";
    const storeId = "Sochaczew-Trojanowska";
    
    const terminalsPath = `clients/${clientId}/stores/${storeId}/terminals`;
    console.log(`📡 Listuję terminale w: ${terminalsPath}`);

    try {
        const terminalsSnapshot = await db.collection(terminalsPath).listDocuments();
        console.log(`Znaleziono ${terminalsSnapshot.length} terminali:`);
        for (const doc of terminalsSnapshot) {
            console.log(`⮕ ID terminala: "${doc.id}"`);
            
            // Sprawdź czy ma podkolekcję settings
            const settingsSnapshot = await doc.collection('settings').listDocuments();
            if (settingsSnapshot.length > 0) {
                console.log(`  └─ Settings:`);
                for (const sDoc of settingsSnapshot) {
                    console.log(`     └─ "${sDoc.id}"`);
                    const sData = await sDoc.get();
                    if (sDoc.id === 'europlatform') {
                        console.log('        [DANE EUROPLATFORM]:', JSON.stringify(sData.data(), null, 2));
                    }
                }
            }
        }
    } catch (error) {
        console.error('❌ BŁĄD:', error);
    } finally {
        process.exit(0);
    }
}

testFirestore();
