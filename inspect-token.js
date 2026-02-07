const fs = require('fs');
const path = require('path');

const appData = process.env.USERPROFILE || process.env.HOME;
const nexusPath = path.join(appData, 'AppData', 'Roaming', 'nexus-pos');
const rad3Path = path.join(nexusPath, 'RAD3');

function decodeJwt(token) {
    try {
        const base64Url = token.split('.')[1];
        const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
        const jsonPayload = decodeURIComponent(atob(base64).split('').map(function(c) {
            return '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2);
        }).join(''));
        return JSON.parse(jsonPayload);
    } catch (e) {
        return null;
    }
}

// Polyfill for atob in Node.js
function atob(str) {
    return Buffer.from(str, 'base64').toString('binary');
}

if (fs.existsSync(rad3Path)) {
    const folders = fs.readdirSync(rad3Path);
    for (const folder of folders) {
        const fPath = path.join(rad3Path, folder);
        if (!fs.lstatSync(fPath).isDirectory()) continue;

        const tokenPath = path.join(fPath, 'rad3_token.dat');
        
        if (fs.existsSync(tokenPath)) {
            console.log(`\n📂 Folder: ${folder}`);
            let token = fs.readFileSync(tokenPath, 'utf8').trim();
            
            console.log(`🔑 Token raw length: ${token.length}`);
            console.log(`🔑 Token start: ${token.substring(0, 20)}...`);

            if (!token.startsWith('eyJ')) {
                 console.log('⚠️ Token nie zaczyna się od eyJ - próbuję odkodować z Base64...');
                 try {
                     token = Buffer.from(token, 'base64').toString('utf8');
                     console.log(`🔑 Token decoded length: ${token.length}`);
                     console.log(`🔑 Token decoded start: ${token.substring(0, 20)}...`);
                 } catch (e) {
                     console.log('❌ Błąd dekodowania Base64');
                 }
            }

            const decoded = decodeJwt(token);
            if (decoded) {
                console.log('✅ JWT Decoded:');
                console.log(`   - exp: ${decoded.exp} (${new Date(decoded.exp * 1000).toISOString()})`);
                console.log(`   - iat: ${decoded.iat} (${new Date(decoded.iat * 1000).toISOString()})`);
                console.log(`   - sub: ${decoded.sub}`);
                
                if (decoded.exp * 1000 < Date.now()) {
                    console.error('❌ TOKEN WYGASŁ!');
                } else {
                    console.log('✅ Token jest ważny.');
                }
            } else {
                console.error('❌ Nie udało się zdekodować JWT.');
            }
        }
    }
} else {
    console.log('❌ Folder RAD3 nie istnieje.');
}
