#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
FINALNY SKRYPT - WYSYŁANIE PARAGONU DO EUROPLATFORM
"""

import json
import ssl
import urllib.request
from datetime import datetime
from Crypto.Cipher import AES
from Crypto.Util.Padding import pad
import base64

RADSRV_URL = "https://127.0.0.1:10443"
MPUID = "737883797084000364990001"
TOKEN = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJleHAiOjIwODQ1MzA2OTYsImlhdCI6MTc2ODk5Nzg5NywiaXNzIjoiY29tcC1jaSIsIm1wdWlkIjoiNzM3ODgzNzk3MDg0MDAwMzY0OTkwMDAxIn0.wMGfpPcRmTTCiZTK0AXm_Ii57VzDtcq2yRJPwpaW-Lc"

# Klucz z PC POS - ciąg 3-cyfrowych liczb
RAW_KEY = "240196219089247165183064080254026053206200097078029068112115101138030223125179214079228084061134030147224022217015019102033214087165212243042062218154071089172056120139068248181042111137148212048183070129194107143062"

def parse_key(raw):
    """Parsuj klucz - każde 3 cyfry to jeden bajt"""
    key_bytes = []
    for i in range(0, len(raw), 3):
        if i + 3 <= len(raw):
            byte_val = int(raw[i:i+3])
            key_bytes.append(byte_val % 256)
    return bytes(key_bytes)

AES_KEY = parse_key(RAW_KEY)[:32]  # Pierwsze 32 bajty dla AES-256
IV = bytes(16)  # 16 zerowych bajtów

print("╔═══════════════════════════════════════════════════════════╗")
print("║  🚀 FINALNY TEST - WYSYŁANIE PARAGONU!                   ║")
print("╚═══════════════════════════════════════════════════════════╝\n")

print(f"MPUID: {MPUID}")
print(f"Token: {TOKEN[:50]}...")
print(f"Klucz (hex): {AES_KEY.hex()}")
print(f"Długość klucza: {len(AES_KEY)} bajtów")

ctx = ssl.create_default_context()
ctx.check_hostname = False
ctx.verify_mode = ssl.CERT_NONE

def encrypt(plaintext):
    """Szyfruj AES-256-CBC z IV=0"""
    cipher = AES.new(AES_KEY, AES.MODE_CBC, IV)
    padded = pad(plaintext.encode('utf-8'), AES.block_size)
    encrypted = cipher.encrypt(padded)
    return base64.b64encode(encrypted).decode('utf-8')

def send_encrypted(endpoint, data):
    """Wyślij zaszyfrowane dane"""
    url = f"{RADSRV_URL}{endpoint}"
    plaintext = json.dumps(data, ensure_ascii=False)
    encrypted = encrypt(plaintext)
    
    req = urllib.request.Request(url, data=encrypted.encode('utf-8'), method='POST')
    req.add_header('Content-Type', 'application/text')
    req.add_header('Authorization', f'Bearer {TOKEN}')
    
    try:
        with urllib.request.urlopen(req, context=ctx, timeout=30) as resp:
            result = resp.read().decode('utf-8')
            return resp.status, result
    except urllib.error.HTTPError as e:
        error_body = e.read().decode('utf-8') if e.fp else ""
        return e.code, error_body
    except Exception as e:
        return None, str(e)

# Test 1: get_events
print("\n" + "=" * 70)
print("TEST 1: get_events")
print("=" * 70)

data = {"radId": MPUID}
status, result = send_encrypted('/v2/devices/get_events', data)
print(f"Status: {status}")
print(f"Response: {result[:200]}...")

if status == 200:
    print("✅ get_events działa!")

# Test 2: send_receipt
print("\n" + "=" * 70)
print("TEST 2: send_receipt - WYSYŁANIE PARAGONU!")
print("=" * 70)

now = datetime.now()
receipt = {
    "terminalUniqueNumber": MPUID,
    "radId": MPUID,
    "receiptDetails": [{
        "isReturn": False,
        "totalPositions": "1",
        "isCancelled": False,
        "quantity": "1.0000",
        "timestampDate": now.strftime("%Y.%m.%d"),
        "vat": "A",
        "timestampTime": now.strftime("%H:%M:%S"),
        "discount": "0.00",
        "isPackage": False,
        "prodCode": "NEXUS001",
        "prodBarcode": "NEXUS001",
        "price": "10.00",
        "prodName": "NEXUS POS TEST",
        "currency": "PLN",
        "position": "1",
        "value": "10.00",
        "receiptNumber": "30000",
        "group": "1"
    }],
    "receipt": [{
        "totalPositions": "1",
        "dailyReportNumber": "999",
        "timestampDate": now.strftime("%Y.%m.%d"),
        "timestampTime": now.strftime("%H:%M:%S"),
        "printerId": "NEXUS001",
        "printoutNumber": "30000",
        "currency": "PLN",
        "fiscalization": "true",
        "value": "10.00",
        "cash": "10.00",
        "receiptNumber": "30000",
        "cardNumber": ""
    }]
}

status, result = send_encrypted('/v2/pos/online/receipts/send_receipt', receipt)
print(f"Status: {status}")
print(f"Response: {result[:300]}")

if status == 200:
    print("\n🎉🎉🎉 PARAGON WYSŁANY DO EUROPLATFORM! 🎉🎉🎉")
else:
    print(f"\n❌ Błąd: {status}")
