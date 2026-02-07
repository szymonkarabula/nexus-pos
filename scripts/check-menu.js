const https = require('https');

https.get('https://127.0.0.1:10443/menu', { rejectUnauthorized: false }, (res) => {
    let data = '';
    res.on('data', chunk => data += chunk);
    res.on('end', () => {
        // Znajdź wszystkie linki
        const links = data.match(/href="([^"]+)"/g) || [];
        console.log('Dostępne ścieżki w menu RadServ:');
        links.forEach(link => console.log('  ', link.replace('href="', '').replace('"', '')));
    });
}).on('error', e => console.error('Błąd:', e.message));
