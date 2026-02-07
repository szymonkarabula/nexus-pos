#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
FULL REGISTER + SEND 5 RECEIPTS (PURE CCI - Direct to Cloud)
"""

import json
import time
import requests
import urllib3
from datetime import datetime
from Crypto.Cipher import AES
from Crypto.Util.Padding import pad
import base64
import os
import random

urllib3.disable_warnings(urllib3.exceptions.InsecureRequestWarning)

EP_URL = "https://edge-api.europlatform.pl"
LOCATION_ID = "36499"
PIN = "399975"

# Nowy numer stanowiska (losowy, żeby uniknąć kolizji)
POS_NUM = f"{random.randint(100, 999):04d}"
MPUID = f"676773000000000{LOCATION_ID}{POS_NUM}"

print("╔═══════════════════════════════════════════════════════════╗")
print("║  🚀 FULL REGISTER + SEND 5 (PURE CCI DIRECT)             ║")
print("╚═══════════════════════════════════════════════════════════╝\n")

def encrypt(text, key_hex):
    key = bytes.fromhex(key_hex)
    iv = bytes(16)
    cipher = AES.new(key, AES.MODE_CBC, iv)
    padded = pad(text.encode('utf-8'), AES.block_size)
    return base64.b64encode(cipher.encrypt(padded)).decode('utf-8')

# 1. REJESTRACJA
print(f"1️⃣ REJESTRACJA nowego stanowiska...")
print(f"   MPUID: {MPUID}")
print(f"   POS: {POS_NUM}")

reg_payload = {
    "mp_vendor_code": "CCI",
    "mpuid": MPUID,
    "location_id": LOCATION_ID,
    "source": "rad3",
    "pin": PIN
}

try:
    res = requests.post(f"{EP_URL}/v2/auth/registration", json=reg_payload, verify=False, timeout=10)
    
    if res.status_code in [200, 201]:
        data = res.json()
        TOKEN = data['token']
        KEY = data['crypto_key']
        print(f"   ✅ Zarejestrowano pomyślnie!")
        print(f"   Token: {TOKEN[:30]}...")
        print(f"   Key: {KEY}")
    else:
        print(f"   ❌ Błąd rejestracji: {res.status_code} {res.text}")
        exit(1)
except Exception as e:
    print(f"   ❌ Wyjątek: {e}")
    exit(1)

# 2. DIAGNOSTYKA (żeby status był zielony)
print(f"\n2️⃣ WYSYŁANIE DIAGNOSTYKI (Heartbeat)...")

diag_payload = {
    "mp_ver": "7.9.66.158",
    "companies": [{
        "nip": "",
        "locations": [{
            "devices": [{
                "mcuid": MPUID,
                "pos_ver": "7.9.66.158",
                "last_receipt_no": "0"
            }],
            "id": LOCATION_ID
        }]
    }],
    "mp_firmware_ver": "7.9.66",
    "mpuid": MPUID,
    "mp_firmware_sub_ver": "158",
    "time": str(int(time.time())),
    "mp_vendor_code": "CCI"
}

enc_diag = encrypt(json.dumps(diag_payload), KEY)
headers = {"Authorization": f"Bearer {TOKEN}", "Content-Type": "application/text"}

try:
    res = requests.post(f"{EP_URL}/v2/mp/diagnostics", data=enc_diag, headers=headers, verify=False, timeout=10)
    if res.status_code == 200:
        print("   ✅ Diagnostyka OK - status powinien być ZIELONY")
    else:
        print(f"   ⚠️ Diagnostyka: {res.status_code}")
except Exception as e:
    print(f"   ⚠️ Błąd diagnostyki: {e}")

print("\n   Czekam 2 sekundy na przetworzenie...")
time.sleep(2)

# 3. WYSYŁKA 5 PARAGONÓW
print(f"\n3️⃣ WYSYŁANIE 5 PARAGONÓW...")

for i in range(5):
    now = datetime.now()
    receipt_no = str(int(time.time()) + i)
    amount = f"{random.randint(10, 99)}.{random.randint(10, 99)}"
    
    receipt_data = {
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
            "prodCode": f"NEXUS_PROD_{i+1}",
            "prodBarcode": f"590000000{i+1:04d}",
            "price": amount,
            "prodName": f"PRODUKT NEXUS #{i+1}",
            "currency": "PLN",
            "position": "1",
            "value": amount,
            "receiptNumber": receipt_no,
            "group": "1"
        }],
        "receipt": [{
            "totalPositions": "1",
            "dailyReportNumber": "1",
            "timestampDate": now.strftime("%Y.%m.%d"),
            "timestampTime": now.strftime("%H:%M:%S"),
            "printerId": f"NEXUS-{POS_NUM}",
            "printoutNumber": receipt_no,
            "currency": "PLN",
            "fiscalization": "true",
            "value": amount,
            "cash": amount,
            "receiptNumber": receipt_no,
            "cardNumber": ""
        }]
    }
    
    enc_receipt = encrypt(json.dumps(receipt_data), KEY)
    
    try:
        res = requests.post(f"{EP_URL}/receipts/send_receipt", data=enc_receipt, headers=headers, verify=False, timeout=10)
        if res.status_code == 200:
            print(f"   ✅ Paragon #{i+1} wysłany! (Nr: {receipt_no}, Kwota: {amount} PLN)")
        else:
            print(f"   ❌ Paragon #{i+1} błąd: {res.status_code}")
    except Exception as e:
        print(f"   ❌ Paragon #{i+1} wyjątek: {e}")
    
    time.sleep(1)

print(f"\n╔═══════════════════════════════════════════════════════════╗")
print(f"║  ✅ ZAKOŃCZONO                                            ║")
print(f"║  Stanowisko: {POS_NUM}                                       ║")
print(f"║  MPUID: {MPUID}              ║")
print(f"╚═══════════════════════════════════════════════════════════╝")
print(f"\n🔍 Sprawdź teraz panel EuroPlatform!")
