#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Test pełnej sekwencji: calculate2 -> send_receipt
Może trzeba najpierw wywołać calculate2?
"""

import json
import base64
import ssl
import urllib.request
from datetime import datetime
from Crypto.Cipher import AES
from Crypto.Util.Padding import pad

TOKEN = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJleHAiOjIwODQ1MzA2OTYsImlhdCI6MTc2ODk5Nzg5NywiaXNzIjoiY29tcC1jaSIsIm1wdWlkIjoiNzM3ODgzNzk3MDg0MDAwMzY0OTkwMDAxIn0.wMGfpPcRmTTCiZTK0AXm_Ii57VzDtcq2yRJPwpaW-Lc'
KEY_RAW = '240196219089247165183064080254026053206200097078029068112115101138030223125179214079228084061134030147224022217015019102033214087165212243042062218154071089172056120139068248181042111137148212048183070129194107143062'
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

def send_encrypted(endpoint, data):
    url = f"https://127.0.0.1:10443{endpoint}"
    key = parse_key(KEY_RAW)
    plaintext = json.dumps(data, ensure_ascii=False, separators=(',', ':'))
    encrypted = encrypt(plaintext, key)
    
    ctx = ssl.create_default_context()
    ctx.check_hostname = False
    ctx.verify_mode = ssl.CERT_NONE
    
    req = urllib.request.Request(url, data=encrypted.encode('utf-8'), method='POST')
    req.add_header('Content-Type', 'application/text')
    req.add_header('Authorization', f'Bearer {TOKEN}')
    req.add_header('User-Agent', 'NexusPOS')
    
    try:
        with urllib.request.urlopen(req, context=ctx, timeout=10) as response:
            return response.status, response.read().decode('utf-8')
    except urllib.error.HTTPError as e:
        return e.code, (e.read().decode('utf-8') if e.fp else "")
    except Exception as e:
        return None, str(e)

print("╔═══════════════════════════════════════════════════════════╗")
print("║  🔄 TEST PEŁNEJ SEKWENCJI                                ║")
print("╚═══════════════════════════════════════════════════════════╝\n")

now = datetime.now()
date = now.strftime("%Y.%m.%d")
time_str = now.strftime("%H:%M:%S")

# KROK 1: calculate2 (PRZED fiskalizacją)
print("=== KROK 1: calculate2 (przed fiskalizacją) ===")
calc_data = {
    "terminalUniqueNumber": MPUID,
    "radId": MPUID,
    "receiptDetails": [{
        "isReturn": False,
        "totalPositions": "1",
        "isCancelled": False,
        "quantity": "1.000",
        "timestampDate": date,
        "vat": "A",
        "timestampTime": time_str,
        "discount": "0.00",
        "isPackage": False,
        "prodCode": "TEST",
        "prodBarcode": "TEST",
        "price": "1.00",
        "prodName": "TEST{=}szt{=}0{=}23.00",
        "currency": "PLN",
        "position": "1",
        "value": "1.00",
        "receiptNumber": "9999",
        "group": "1"
    }],
    "receipt": [{
        "totalPositions": "1",
        "dailyReportNumber": "0",
        "timestampDate": date,
        "timestampTime": time_str,
        "printerId": "",
        "printoutNumber": "0",
        "currency": "PLN\\t\\t2\\ttest\\t\\t",
        "value": "1.00",
        "cash": "0.00",
        "receiptNumber": "9999",
        "cardNumber": ""
    }]
}

status, body = send_encrypted('/v2/pos/online/promo/calculate2', calc_data)
print(f"Status: {status}")
if status == 200:
    print("✅ calculate2 OK!")
    try:
        result = json.loads(body)
        online_request_id = result.get('onlineRequestId')
        print(f"   onlineRequestId: {onlineRequest_id}")
    except:
        print(f"   Response: {body[:200]}")
else:
    print(f"❌ calculate2 błąd: {body[:200]}")

print()

# KROK 2: send_receipt (PO fiskalizacji)
print("=== KROK 2: send_receipt (po fiskalizacji) ===")
receipt_data = {
    "terminalUniqueNumber": MPUID,
    "radId": MPUID,
    "receiptDetails": [{
        "isReturn": False,
        "totalPositions": "1",
        "isCancelled": False,
        "quantity": "1.0000",  # 4 miejsca po fiskalizacji
        "timestampDate": date,
        "vat": "A",
        "timestampTime": time_str,
        "discount": "0.00",
        "isPackage": False,
        "prodCode": "TEST",
        "prodBarcode": "TEST",
        "price": "1.00",
        "prodName": "TEST{=}szt{=}0{=}23.00",
        "currency": "PLN",
        "position": "1",
        "value": "1.00",
        "receiptNumber": "9999",
        "group": "1"
    }],
    "receipt": [{
        "totalPositions": "1",
        "dailyReportNumber": "999",
        "timestampDate": date,
        "timestampTime": time_str,
        "printerId": "TEST",
        "printoutNumber": "9999",
        "currency": "PLN\\t2\\ttest\\tPLN 0 1.00\\t",
        "fiscalization": "true",
        "value": "1.00",
        "cash": "1.00",
        "receiptNumber": "9999",
        "cardNumber": ""
    }]
}

status, body = send_encrypted('/v2/pos/online/receipts/send_receipt', receipt_data)
print(f"Status: {status}")
if status == 200:
    print("🎉🎉🎉 SUKCES! PARAGON WYSŁANY! 🎉🎉🎉")
    print(f"Response: {body}")
else:
    print(f"❌ Błąd: {body[:200]}")

print("\n=== KONIEC ===")
