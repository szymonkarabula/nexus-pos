#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
WYSYŁANIE PARAGONU DO EUROPLATFORM - Z SZYFROWANIEM
Uruchom: python WYSLIJ_PARAGON.py

Wymaga: pip install pycryptodome
"""

import json
import ssl
import base64
import urllib.request
from datetime import datetime
import random

try:
    from Crypto.Cipher import AES
    from Crypto.Util.Padding import pad, unpad
except ImportError:
    print("❌ Brak biblioteki pycryptodome!")
    print("   Zainstaluj: pip install pycryptodome")
    exit(1)

# ========== DANE Z PC POS ==========
TOKEN = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJleHAiOjIwODQ1MzA2OTYsImlhdCI6MTc2ODk5Nzg5NywiaXNzIjoiY29tcC1jaSIsIm1wdWlkIjoiNzM3ODgzNzk3MDg0MDAwMzY0OTkwMDAxIn0.wMGfpPcRmTTCiZTK0AXm_Ii57VzDtcq2yRJPwpaW-Lc'

CRYPTO_KEY_RAW = '240196219089247165183064080254026053206200097078029068112115101138030223125179214079228084061134030147224022217015019102033214087165212243042062218154071089172056120139068248181042111137148212048183070129194107143062'

MPUID = '737883797084000364990001'

# ========== SZYFROWANIE ==========
def parse_key(raw):
    """Parsuje klucz z formatu 3-cyfrowych liczb"""
    result = []
    for i in range(0, len(raw), 3):
        if len(result) >= 32:
            break
        chunk = raw[i:i+3]
        if len(chunk) == 3:
            result.append(int(chunk) % 256)
    return bytes(result)

def encrypt(plaintext, key):
    """Szyfruje AES/CBC/PKCS7 z IV=16 zer"""
    iv = bytes(16)
    cipher = AES.new(key, AES.MODE_CBC, iv)
    padded = pad(plaintext.encode('utf-8'), AES.block_size)
    encrypted = cipher.encrypt(padded)
    return base64.b64encode(encrypted).decode('ascii')

def decrypt(ciphertext_b64, key):
    """Odszyfrowuje"""
    iv = bytes(16)
    cipher = AES.new(key, AES.MODE_CBC, iv)
    encrypted = base64.b64decode(ciphertext_b64)
    decrypted = cipher.decrypt(encrypted)
    return unpad(decrypted, AES.block_size).decode('utf-8')

# ========== WYSYŁANIE ==========
def send_encrypted(endpoint, data):
    """Wysyła zaszyfrowane dane do RadServ"""
    key = parse_key(CRYPTO_KEY_RAW)
    plaintext = json.dumps(data, ensure_ascii=False)
    encrypted = encrypt(plaintext, key)
    
    print(f"\n📤 POST https://127.0.0.1:10443{endpoint}")
    print(f"   Plaintext: {plaintext[:100]}...")
    print(f"   Encrypted: {encrypted[:50]}...")
    
    url = f"https://127.0.0.1:10443{endpoint}"
    
    ctx = ssl.create_default_context()
    ctx.check_hostname = False
    ctx.verify_mode = ssl.CERT_NONE
    
    req = urllib.request.Request(url, data=encrypted.encode('utf-8'), method='POST')
    req.add_header('Content-Type', 'application/text')
    req.add_header('Authorization', f'Bearer {TOKEN}')
    req.add_header('User-Agent', 'NexusPOS')
    
    try:
        with urllib.request.urlopen(req, context=ctx, timeout=30) as response:
            status = response.status
            body = response.read().decode('utf-8')
            print(f"📥 Response: {status}")
            
            # Spróbuj odszyfrować odpowiedź
            try:
                decrypted = decrypt(body, key)
                print(f"   Decrypted: {decrypted}")
                return status, decrypted
            except:
                # Może to JSON
                print(f"   Body: {body[:200]}")
                return status, body
                
    except urllib.error.HTTPError as e:
        print(f"📥 Response: {e.code}")
        body = e.read().decode('utf-8') if e.fp else ""
        
        # Spróbuj odszyfrować błąd
        try:
            decrypted = decrypt(body, key)
            print(f"   Decrypted error: {decrypted}")
            return e.code, decrypted
        except:
            print(f"   Body: {body[:200]}")
            return e.code, body
            
    except Exception as e:
        print(f"❌ Error: {e}")
        return 0, str(e)

# ========== MAIN ==========
def main():
    print("╔═══════════════════════════════════════════════════════════╗")
    print("║  🧾 WYSYŁAM PARAGON DO EUROPLATFORM!                      ║")
    print("║  (Z szyfrowaniem AES/CBC)                                 ║")
    print("╚═══════════════════════════════════════════════════════════╝")
    
    now = datetime.now()
    date = now.strftime("%Y.%m.%d")
    time_str = now.strftime("%H:%M:%S")
    receipt_num = str(random.randint(1000, 9999))
    
    print(f"\nData: {date}, Czas: {time_str}, Paragon #{receipt_num}")
    print(f"MPUID: {MPUID}")
    print(f"Token: {TOKEN[:50]}...")
    
    # PARAGON TESTOWY - format DOKŁADNIE jak PC POS
    paragon = {
        "terminalUniqueNumber": MPUID,
        "radId": MPUID,
        "receiptDetails": [{
            "isReturn": False,
            "totalPositions": "1",
            "isCancelled": False,
            "quantity": "1.0000",
            "timestampDate": date,
            "vat": "A",
            "timestampTime": time_str,
            "discount": "0.00",
            "isPackage": False,
            "prodCode": "NEXUS001",
            "prodBarcode": "5901234567890",
            "price": "12.99",
            "prodName": "PRODUKT TESTOWY NEXUS{=}szt{=}0{=}23.00",
            "currency": "PLN",
            "position": "1",
            "value": "12.99",
            "receiptNumber": receipt_num,
            "group": "1"
        }],
        "receipt": [{
            "totalPositions": "1",
            "dailyReportNumber": "999",
            "timestampDate": date,
            "timestampTime": time_str,
            "printerId": "NEXUS_TEST",
            "printoutNumber": receipt_num,
            "currency": "PLN\\t2\\tnexus\\tPLN 0 12.99\\t",
            "fiscalization": "true",
            "value": "12.99",
            "cash": "12.99",
            "receiptNumber": receipt_num,
            "cardNumber": ""
        }]
    }
    
    print("\n=== WYSYŁAM send_receipt ===")
    status, body = send_encrypted('/v2/pos/online/receipts/send_receipt', paragon)
    
    if status == 200:
        print("\n🎉🎉🎉 SUKCES! PARAGON WYSŁANY! 🎉🎉🎉")
        if "isAccepted" in body:
            print("✅ EuroPlatform zaakceptował paragon!")
    elif status == 400:
        print("\n⚠️ Błąd 400 - sprawdzam szczegóły...")
        print(f"   Odpowiedź: {body}")
    else:
        print(f"\n❌ Błąd: {status}")

if __name__ == "__main__":
    main()
