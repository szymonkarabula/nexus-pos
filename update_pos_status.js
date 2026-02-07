const https = require('https');

/**
 * SKRYPT: Aktualizacja Diagnostyki POS w RadServ (Metoda POST /v2/mp/status)
 * Cel: Wysłanie informacji o POS (Vendor: INSFT, Version: 3.5.2)
 */

const CONFIG = {
    host: '127.0.0.1',
    port: 10443,
    mpuid: '737883797084000364990099',
    token: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJleHAiOjIwODQ2NDA3MzMsImlhdCI6MTc3MDAzOTk1MywiaXNzIjoiY29tcC1jaSIsIm1wdWlkIjoiNzM3ODgzNzk3MDg0MDAwMzY0OTkwMDk5In0.tOII9O0i_UL_FuJnhb9C0KDzNZ4ubHQexfl6KK-B0SU'
};

process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';

async function sendStatus() {
    console.log(`🚀 START: Wysyłanie statusu POS dla ${CONFIG.mpuid}`);

    // Próbujemy wysłać dane w body POST /v2/mp/status
    // Często RadServ przyjmuje tu informacje o wersji POS
    const statusData = {
        "pos_vendor": "INSFT",
        "pos_version": "3.5.2",
        "pos_name": "PC POS",
        "mpuid": CONFIG.mpuid
    };

    const data = JSON.stringify(statusData);

    const options = {
        hostname: CONFIG.host,
        port: CONFIG.port,
        path: '/v2/mp/status',
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'User-Agent': 'PcmPlatform',
            'Authorization': `Bearer ${CONFIG.token}`,
            'Content-Length': Buffer.byteLength(data)
        }
    };

    const req = https.request(options, (res) => {
        let body = '';
        res.on('data', chunk => body += chunk);
        res.on('end', () => {
            console.log(`Status: ${res.statusCode}`);
            console.log(`Response: ${body}`);
            if (res.statusCode === 200) {
                console.log('✅ SUKCES! Status POS wysłany.');
            } else {
                console.log('❌ Błąd wysyłania statusu.');
            }
        });
    });

    req.on('error', e => console.error('Błąd:', e.message));
    req.write(data);
    req.end();
}

sendStatus();
