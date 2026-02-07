const admin = require('firebase-admin');
const path = require('path');
const fs = require('fs');

async function testFirestore() {
    const keyPath = path.join(__dirname, 'firebase-admin-key.json');
    const serviceAccount = require(keyPath);
    admin.initializeApp({ credential: admin.credential.cert(serviceAccount) });
    const db = admin.firestore();

    const clientId = "u3rsMGbfxEbA5hnZpSj5ZnC0Z4F3";
    const storeId = "Sochaczew-Trojanowska";
    const terminalId = "Kasa 3";

    const paths = [
        `clients/${clientId}/stores/${storeId}/terminals/${terminalId}/settings/all`,
        `clients/${clientId}/stores/${storeId}/terminals/${terminalId}/info/data`,
        `clients/${clientId}/settings/europlatform`
    ];

    for (const p of paths) {
        console.log(`📡 Sprawdzam: ${p}`);
        const doc = await db.doc(p).get();
        if (doc.exists) {
            const data = doc.data();
            console.log(`✅ ZNALEZIONO DANE W ${p}:`);
            if (data.europlatform) {
                console.log('--- SEKCIJA EUROPLATFORM ---');
                console.log(JSON.stringify(data.europlatform, null, 2));
            } else {
                console.log(JSON.stringify(data, null, 2));
            }
        }
    }
    process.exit(0);
}

testFirestore();
