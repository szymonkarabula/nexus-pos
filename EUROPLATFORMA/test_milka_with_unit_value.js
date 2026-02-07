const https = require('https');
const fs = require('fs');
const crypto = require('crypto');

const CONFIG = {
  host: '127.0.0.1',
  port: 10443,
  mpuid: '737883797084000364990020',
  tokenFile: 'Gotowe skrypty/tokens/station_737883797084000364990020.json'
};

process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';

function loadToken() {
  const data = JSON.parse(fs.readFileSync(CONFIG.tokenFile, 'utf8'));
  console.log(`✅ Token loaded for station ${data.mpuid}`);
  return data;
}

function encrypt(plaintext, keyHex) {
  const key = Buffer.from(keyHex, 'hex').slice(0, 32);
  const iv = Buffer.alloc(16, 0);
  const cipher = crypto.createCipheriv('aes-256-cbc', key, iv);
  let encrypted = cipher.update(plaintext, 'utf8', 'base64');
  encrypted += cipher.final('base64');
  return encrypted;
}

function decrypt(ciphertext, keyHex) {
  const key = Buffer.from(keyHex, 'hex').slice(0, 32);
  const iv = Buffer.alloc(16, 0);
  const decipher = crypto.createDecipheriv('aes-256-cbc', key, iv);
  let decrypted = decipher.update(ciphertext, 'base64', 'utf8');
  decrypted += decipher.final('utf8');
  return decrypted;
}

async function request(path, data, token, key) {
  const encrypted = encrypt(JSON.stringify(data), key);
  
  return new Promise((resolve, reject) => {
    const req = https.request({
      hostname: CONFIG.host,
      port: CONFIG.port,
      path: path,
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`,
        'User-Agent': 'PcmPlatform'
      }
    }, (res) => {
      let body = '';
      res.on('data', chunk => body += chunk);
      res.on('end', () => resolve({ status: res.statusCode, body }));
    });
    req.on('error', reject);
    req.write(encrypted);
    req.end();
  });
}

async function test() {
  console.log('╔════════════════════════════════════════════════════════════╗');
  console.log('║  🧪 TEST: MILKA Z POPRAWNYM FORMATEM prodName             ║');
  console.log('║     (z separatorami {=} i unit value)                     ║');
  console.log('╚════════════════════════════════════════════════════════════╝\n');
  
  const tokenData = loadToken();
  const now = new Date();
  const date = now.toISOString().slice(0,10).replace(/-/g, '.');
  const time = now.toTimeString().slice(0,8);
  const receiptNo = Math.floor(Math.random() * 9999).toString();
  
  // ✅✅✅ KLUCZOWA ZMIANA: Dodajemy {=}szt{=}0{=}21.99 do nazwy!
  const productName = "MILKA BUBBLY CARAMEL 250G{=}szt{=}0{=}21.99";
  
  const calcData = {
    "radId": CONFIG.mpuid,
    "receipt": [{
      "cardNumber": "9989123456789",
      "clientCode": "123456789",
      "cash": "0.00",
      "currency": "PLN\t\t2\tkasjer\t\t",
      "dailyReportNumber": "0",
      "printerId": "",
      "printoutNumber": "0",
      "receiptNumber": receiptNo,
      "timestampDate": date,
      "timestampTime": time,
      "totalPositions": "2",
      "value": "43.98"
    }],
    "receiptDetails": [
      {
        "currency": "PLN",
        "discount": "0.00",
        "group": "1",
        "isCancelled": false,
        "isPackage": false,
        "isReturn": false,
        "position": "1",
        "price": "21.99",
        "prodBarcode": "7622210217196",
        "prodCode": "7622210217196",
        "prodName": productName,  // ✅✅✅ Z UNIT VALUE!
        "quantity": "1.000",
        "receiptNumber": receiptNo,
        "timestampDate": date,
        "timestampTime": time,
        "totalPositions": "2",
        "value": "21.99",
        "vat": "A"
      },
      {
        "currency": "PLN",
        "discount": "0.00",
        "group": "1",
        "isCancelled": false,
        "isPackage": false,
        "isReturn": false,
        "position": "2",
        "price": "21.99",
        "prodBarcode": "7622210217196",
        "prodCode": "7622210217196",
        "prodName": productName,  // ✅✅✅ Z UNIT VALUE!
        "quantity": "1.000",
        "receiptNumber": receiptNo,
        "timestampDate": date,
        "timestampTime": time,
        "totalPositions": "2",
        "value": "21.99",
        "vat": "A"
      }
    ],
    "terminalUniqueNumber": CONFIG.mpuid
  };
  
  console.log('📋 Dane requestu:');
  console.log('   Produkt:', productName);
  console.log('   Cena regularna: 21.99 PLN x 2 = 43.98 PLN');
  console.log('   Karta: 9989123456789');
  console.log('   Receipt #:', receiptNo);
  console.log();
  
  console.log('📤 Wysyłam Calculate2...\n');
  const res = await request('/v2/pos/online/promo/calculate2', calcData, tokenData.token, tokenData.crypto_key);
  
  if (res.status !== 200) {
    console.error(`❌ Błąd HTTP: ${res.status}`);
    console.error(`   Body: ${res.body}`);
    return;
  }
  
  console.log('✅ Status: 200 OK\n');
  
  const decrypted = JSON.parse(decrypt(res.body, tokenData.crypto_key));
  
  console.log('═══════════════════════════════════════════════════════════');
  console.log('📥 ODPOWIEDŹ Z CHMURY:');
  console.log('═══════════════════════════════════════════════════════════\n');
  
  // Analiza rabatów
  let totalDiscount = 0;
  decrypted.receiptDetails.forEach((item, i) => {
    const disc = parseFloat(item.discount) || parseFloat(item.discountValue) || 0;
    totalDiscount += disc;
    
    console.log(`📦 Produkt ${i+1}:`);
    console.log(`   Nazwa: ${item.prodName}`);
    console.log(`   Cena przed: ${item.price} PLN`);
    console.log(`   Rabat: ${disc > 0 ? '✅' : '❌'} ${disc.toFixed(2)} PLN`);
    console.log(`   Cena po rabacie: ${item.value} PLN`);
    if (item.discountText) {
      console.log(`   Tekst promocji: "${item.discountText}"`);
    }
    console.log();
  });
  
  console.log('═══════════════════════════════════════════════════════════');
  console.log(`💰 SUMA RABATÓW: ${totalDiscount.toFixed(2)} PLN`);
  console.log(`💵 DO ZAPŁATY: ${decrypted.receipt[0].value || decrypted.receipt[0].totalValue} PLN`);
  
  if (decrypted.onlineRequestId) {
    console.log(`🔑 Online Request ID: ${decrypted.onlineRequestId}`);
  }
  console.log('═══════════════════════════════════════════════════════════\n');
  
  if (totalDiscount > 0) {
    console.log('╔════════════════════════════════════════════════════════════╗');
    console.log('║  🎉🎉🎉 SUKCES! PROMOCJA DZIAŁA! 🎉🎉🎉                    ║');
    console.log('╚════════════════════════════════════════════════════════════╝');
    console.log('\n✅ Poprawka zadziałała! Format prodName z {=} rozwiązał problem.');
    console.log('✅ Teraz możesz wysłać CONFIRM z onlineRequestId:', decrypted.onlineRequestId);
  } else {
    console.log('╔════════════════════════════════════════════════════════════╗');
    console.log('║  ⚠️ NADAL BRAK RABATU                                     ║');
    console.log('╚════════════════════════════════════════════════════════════╝');
    console.log('\nSprawdź logi RadServ:');
    console.log('Get-Content "C:\\rad\\trace.log" -Tail 50 | Select-String "error|Unit value"');
  }
}

test().catch(err => {
  console.error('\n💥 BŁĄD KRYTYCZNY:', err.message);
  console.error(err.stack);
});
