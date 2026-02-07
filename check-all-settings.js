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

    const settingsPath = `clients/${clientId}/stores/${storeId}/terminals/${terminalId}/settings`;
    console.log(`📡 Przeszukuję kolekcję: ${settingsPath}`);

    const snapshot = await db.collection(settingsPath).get();
    snapshot.forEach(doc => {
        console.log(`📄 Dokument: ${doc.id}`);
        console.log(JSON.stringify(doc.data(), null, 2));
    });
    process.exit(0);
}

testFirestore();
