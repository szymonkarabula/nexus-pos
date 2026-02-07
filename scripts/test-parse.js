const https = require('https');
const agent = new https.Agent({ rejectUnauthorized: false });

https.get({
    hostname: 'rad.mparagon.pl',
    port: 10443,
    path: '/menu/diagnostics',
    agent
}, res => {
    let html = '';
    res.on('data', c => html += c);
    res.on('end', () => {
        console.log('=== Test parsowania ===');
        
        // MCUID
        const mcuidMatch = html.match(/676773\d+/);
        console.log('MCUID:', mcuidMatch ? mcuidMatch[0] : 'BRAK');
        
        // Retailer - nowy regex
        const retailerMatch = html.match(/<h2>Dane detalisty<\/h2>\s*<p><b>([^<]+)<\/b>/);
        console.log('Retailer:', retailerMatch ? retailerMatch[1].trim() : 'BRAK');
        
        // Adres
        const addressMatch = html.match(/<p><b>[^<]+<\/b><\/p>\s*<p>([^<]+)<br\s*\/?>([^<]+)/);
        console.log('Ulica:', addressMatch ? addressMatch[1].trim() : 'BRAK');
        console.log('Miasto:', addressMatch ? addressMatch[2].trim() : 'BRAK');
        
        // Środowisko
        const envMatch = html.match(/EP\/(PROD|TEST)/);
        console.log('Środowisko:', envMatch ? envMatch[0] : 'BRAK');
        
        // isRegistered
        const mcuid = mcuidMatch ? mcuidMatch[0] : null;
        const isRegistered = mcuid && mcuid !== '000000000000000000000000';
        console.log('\n=== WYNIK ===');
        console.log('isRegistered:', isRegistered);
    });
}).on('error', e => console.error('Blad:', e.message));
