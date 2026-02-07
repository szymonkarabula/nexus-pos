const https = require('https');
const fs = require('fs');
const CONFIG = require('./config');
const { encryptData, decryptData } = require('./encryption');

async function confirmPromo(tokenData, calculatedCartResponse) {
    const now = new Date();
    const timestampDate = now.getFullYear() + '.' + String(now.getMonth() + 1).padStart(2, '0') + '.' + String(now.getDate()).padStart(2, '0');
    const timestampTime = String(now.getHours()).padStart(2, '0') + ':' + String(now.getMinutes()).padStart(2, '0') + ':' + String(now.getSeconds()).padStart(2, '0');

    // Pobieramy dane z odpowiedzi calculate2
    const receiptDetails = calculatedCartResponse.receiptDetails;
    const onlineRequestId = calculatedCartResponse.onlineRequestId;

    if (!onlineRequestId) {
        throw new Error("Brak onlineRequestId w odpowiedzi z calculate2! Nie można potwierdzić promocji.");
    }

    // Obliczamy sumę wartości po rabatach
    const totalValueAfterDiscount = receiptDetails.reduce((sum, item) => sum + parseFloat(item.value), 0).toFixed(2);

    // Przygotowujemy payload do confirm
    // UWAGA: Struktura musi być identyczna jak w PC POS
    const requestData = {
        onlineRequestId: onlineRequestId,
        radId: tokenData.mpuid,
        receipt: [{
            cardNumber: "",
            cash: totalValueAfterDiscount, // Zakładamy płatność gotówką na pełną kwotę
            // Format currency z logów PC POS (Test C - Double Tab Fix): 
            // PLN [TAB] [TAB] 2 [TAB] kasjer [TAB] PLN 0 [WARTOSC] [TAB]
            currency: `PLN\t\t2\tkasjer\tPLN 0 ${totalValueAfterDiscount}\t`,
            dailyReportNumber: "552", // Przykładowy numer raportu dobowego
            fiscalization: "true",
            printerId: "EBT2101695501", // Przykładowy ID drukarki
            printoutNumber: String(Math.floor(Math.random() * 100000) + 1),
            receiptNumber: "123", // Tutaj można by przekazywać numer paragonu jako argument
            timestampDate: timestampDate,
            timestampTime: timestampTime,
            totalPositions: String(receiptDetails.length),
            value: totalValueAfterDiscount
        }],
        receiptDetails: receiptDetails, // Przekazujemy dokładnie to, co zwrócił calculate2 (z rabatami)
        terminalUniqueNumber: tokenData.mpuid
    };

    const plaintext = JSON.stringify(requestData);
    const encryptedBody = encryptData(plaintext, tokenData.cryptoKey);

    const options = {
        hostname: CONFIG.radservHost,
        port: CONFIG.radservPort,
        path: '/v2/pos/online/promo/confirm', // Endpoint do potwierdzania promocji
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'User-Agent': CONFIG.userAgent,
            'Authorization': `Bearer ${tokenData.token}`,
            'Accept': '*/*'
        },
        rejectUnauthorized: false
    };

    return new Promise((resolve, reject) => {
        const req = https.request(options, (res) => {
            let responseData = '';
            res.on('data', (chunk) => responseData += chunk);
            res.on('end', () => {
                console.log(`   Status Confirm: ${res.statusCode}`);
                if (res.statusCode === 200) {
                    // Odpowiedź może być zaszyfrowana lub jawna {"isAccepted": true}
                    try {
                        const jsonResponse = JSON.parse(responseData);
                        console.log('✅ Promocja potwierdzona (jawny JSON):', jsonResponse);
                        resolve(jsonResponse);
                    } catch (e) {
                        try {
                            const decryptedBody = decryptData(responseData.toString(), tokenData.cryptoKey);
                            const parsedResponse = JSON.parse(decryptedBody);
                            console.log('✅ Promocja potwierdzona (odszyfrowano):', parsedResponse);
                            resolve(parsedResponse);
                        } catch (decryptError) {
                            console.log('✅ Promocja potwierdzona (raw body):', responseData);
                            resolve({ isAccepted: true, raw: responseData });
                        }
                    }
                } else {
                    reject(new Error(`Błąd potwierdzania promocji: ${res.statusCode} - ${responseData}`));
                }
            });
        });
        req.on('error', reject);
        req.write(encryptedBody);
        req.end();
    });
}

if (require.main === module) {
    console.log('Ten skrypt powinien być wywoływany z danymi z calculate2.');
}

module.exports = { confirmPromo };
