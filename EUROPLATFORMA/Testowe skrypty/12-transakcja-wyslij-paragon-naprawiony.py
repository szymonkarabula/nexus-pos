#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
WYSYŁANIE PARAGONU - WERSJA Z POPRAWKAMI
Zgodnie z wskazówkami z analizy błędów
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

TOKEN = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJleHAiOjIwODQ1MzA2OTYsImlhdCI6MTc2ODk5Nzg5NywiaXNzIjoiY29tcC1jaSIsIm1wdWlkIjoiNzM3ODgzNzk3MDg0MDAwMzY0OTkwMDAxIn0.wMGfpPcRmTTCiZTK0AXm_Ii57VzDtcq2yRJPwpaW-Lc'
CRYPTO_KEY_RAW = '240196219089247165183064080254026053206200097078029068112115101138030223125179214079228084061134030147224022217015019102033214087165212243042062218154071089172056120139068248181042111137148212048183070129194107143062'
MPUID = '737883797084000364990001'

def parse_key(raw):
    result = []
    for i in range(0, len(raw), 3):
        if len(result) >= 32:
            break
        chunk = raw[i:i+3]
        if len(chunk) == 3:
            result.append(int(chunk) % 256)
    return bytes(result)

def encrypt(plaintext, key):
    iv = bytes(16)
    cipher = AES.new(key, AES.MODE_CBC, iv)
    padded = pad(plaintext.encode('utf-8'), AES.block_size)
    encrypted = cipher.encrypt(padded)
    return base64.b64encode(encrypted).decode('ascii')

def decrypt(ciphertext_b64, key):
    iv = bytes(16)
    cipher = AES.new(key, AES.MODE_CBC, iv)
    encrypted = base64.b64decode(ciphertext_b64)
    decrypted = cipher.decrypt(encrypted)
    return unpad(decrypted, AES.block_size).decode('utf-8')

def send_encrypted(endpoint, data):
    key = parse_key(CRYPTO_KEY_RAW)
    # WAŻNE: ensure_ascii=False żeby nie eskejpować znaków specjalnych
    plaintext = json.dumps(data, ensure_ascii=False, separators=(',', ':'))
    encrypted = encrypt(plaintext, key)
    
    print(f"\n📤 POST https://127.0.0.1:10443{endpoint}")
    print(f"   Plaintext: {plaintext[:150]}...")
    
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
            
            try:
                decrypted = decrypt(body, key)
                print(f"   Decrypted: {decrypted}")
                return status, decrypted
            except:
                print(f"   Body: {body[:200]}")
                return status, body
                
    except urllib.error.HTTPError as e:
        print(f"📥 Response: {e.code}")
        body = e.read().decode('utf-8') if e.fp else ""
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

def main():
    print("╔═══════════════════════════════════════════════════════════╗")
    print("║  🧾 WYSYŁAM PARAGON - WERSJA Z POPRAWKAMI                 ║")
    print("╚═══════════════════════════════════════════════════════════╝")
    
    now = datetime.now()
    date = now.strftime("%Y.%m.%d")
    time_str = now.strftime("%H:%M:%S")
    receipt_num = str(random.randint(1000, 9999))
    
    # POPRAWKI ZGODNIE Z WSKAZÓWKAMI:
    # 1. Wszystkie wartości numeryczne jako STRINGI
    # 2. fiscalization jako string "true"
    # 3. prodName bez podwójnego eskejpowania {=}
    # 4. Wszystkie pola boolean jako False/True (nie stringi)
    
    paragon = {
        "terminalUniqueNumber": MPUID,
        "radId": MPUID,
        "receiptDetails": [{
            "isReturn": False,  # boolean
            "totalPositions": "1",  # string
            "isCancelled": False,  # boolean
            "quantity": "1.0000",  # string z 4 miejscami
            "timestampDate": date,  # "2026.01.22"
            "vat": "A",  # string
            "timestampTime": time_str,  # "HH:MM:SS"
            "discount": "0.00",  # string
            "isPackage": False,  # boolean
            "prodCode": "NEXUS001",  # string
            "prodBarcode": "5901234567890",  # string
            "price": "12.99",  # string
            "prodName": "PRODUKT TESTOWY NEXUS{=}szt{=}0{=}23.00",  # BEZ eskejpowania {=}
            "currency": "PLN",  # string
            "position": "1",  # string
            "value": "12.99",  # string
            "receiptNumber": receipt_num,  # string
            "group": "1"  # string
        }],
        "receipt": [{
            "totalPositions": "1",  # string
            "dailyReportNumber": "999",  # string (może być "0" dla testu)
            "timestampDate": date,
            "timestampTime": time_str,
            "printerId": "NEXUS_TEST",  # string
            "printoutNumber": receipt_num,  # string
            "currency": "PLN\\t2\\tnexus\\tPLN 0 12.99\\t",  # string z \t
            "fiscalization": "true",  # STRING nie boolean!
            "value": "12.99",  # string
            "cash": "12.99",  # string
            "receiptNumber": receipt_num,  # string
            "cardNumber": ""  # string
        }]
    }
    
    print("\n=== WYSYŁAM send_receipt ===")
    status, body = send_encrypted('/v2/pos/online/receipts/send_receipt', paragon)
    
    if status == 200:
        print("\n🎉🎉🎉 SUKCES! PARAGON WYSŁANY! 🎉🎉🎉")
        if "isAccepted" in body:
            print("✅ EuroPlatform zaakceptował paragon!")
    elif status == 400:
        print("\n⚠️ Błąd 400 - uruchom debug_crypto.py żeby zobaczyć szczegóły")
        print(f"   Odpowiedź (zaszyfrowana): {body[:100]}...")
    else:
        print(f"\n❌ Błąd: {status}")

if __name__ == "__main__":
    main()
