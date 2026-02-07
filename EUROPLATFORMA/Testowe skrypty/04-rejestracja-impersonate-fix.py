#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
NEXUS IMPERSONATE FIX - Pełne podszywanie się pod Insoft PC POS
"""

import json
import time
import requests
import urllib3
from datetime import datetime
from Crypto.Cipher import AES
from Crypto.Util.Padding import pad, unpad
import base64
import os

# Wyłącz ostrzeżenia SSL
urllib3.disable_warnings(urllib3.exceptions.InsecureRequestWarning)

# ============================================================================
# KONFIGURACJA
# ============================================================================

EP_HOST = "edge-api.europlatform.pl"
EP_URL = f"https://{EP_HOST}"
LOCATION_ID = "36499"
PIN = "399975"
TOKENS_FILE = "nexus_tokens.json"

# Używamy nowego slotu, żeby mieć czystą kartę
POS_NUM = "0005" 

# PREFIX INSOFTU (ASCII "INSOFT")
INSOFT_PREFIX = "737883797084" 
MPUID = f"{INSOFT_PREFIX}000{LOCATION_ID}{POS_NUM}"

# ============================================================================
# KRYPTOGRAFIA
# ============================================================================

def encrypt(text, key_hex):
    try:
        key = bytes.fromhex(key_hex)
        iv = bytes(16) # Zero IV
        cipher = AES.new(key, AES.MODE_CBC, iv)
        padded = pad(text.encode('utf-8'), AES.block_size)
        return base64.b64encode(cipher.encrypt(padded)).decode('utf-8')
    except Exception as e:
        print(f"Błąd szyfrowania: {e}")
        raise

# ============================================================================
# LOGIKA
# ============================================================================

def save_token(mpuid, token_data):
    tokens = {}
    if os.path.exists(TOKENS_FILE):
        try:
            with open(TOKENS_FILE, 'r') as f:
                tokens = json.load(f)
        except:
            pass
    tokens[mpuid] = token_data
    with open(TOKENS_FILE, 'w') as f:
        json.dump(tokens, f, indent=2)

def register_as_insoft():
    print(f"🎭 Rejestracja jako INSOFT PC POS (MPUID: {MPUID})...")
    
    payload = {
        "mp_vendor_code": "INSFT",  # <--- TU BYŁ BŁĄD (było CCI)
        "mpuid": MPUID,
        "location_id": LOCATION_ID,
        "source": "rad3",
        "pin": PIN
    }
    
    try:
        res = requests.post(
            f"{EP_URL}/v2/auth/registration",
            json=payload,
            verify=False,
            timeout=10
        )
        
        if res.status_code in [200, 201]:
            data = res.json()
            print("✅ Zarejestrowano pomyślnie!")
            save_token(MPUID, {
                "token": data['token'],
                "key": data['crypto_key']
            })
            return data['token'], data['crypto_key']
        else:
            print(f"❌ Błąd rejestracji: {res.status_code} {res.text}")
            return None, None
    except Exception as e:
        print(f"❌ Błąd połączenia: {e}")
        return None, None

def confirm_registration(token, key):
    print(f"🔐 Potwierdzanie rejestracji...")
    payload = {
        "mp_vendor_code": "INSFT",
        "mpuid": MPUID,
        "location_id": LOCATION_ID,
        "source": "rad3",
        "pin": PIN
    }
    encrypted_body = encrypt(json.dumps(payload), key)
    headers = {"Authorization": f"Bearer {token}", "Content-Type": "application/text"}
    
    # Próbujemy PATCH registration (często działa lepiej niż confirm)
    requests.patch(f"{EP_URL}/v2/auth/registration", data=encrypted_body, headers=headers, verify=False)

def send_diagnostics(token, key):
    print(f"💓 Wysyłanie DIAGNOSTYKI (Status: GREEN)...")
    timestamp = str(int(time.time()))
    
    diag_payload = {
        "mp_ver": "7.9.66.158", # Udajemy wersję PC POS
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
        "time": timestamp,
        "mp_vendor_code": "INSFT" # <--- Konsekwentnie INSFT
    }
    
    encrypted_body = encrypt(json.dumps(diag_payload), key)
    headers = {"Authorization": f"Bearer {token}", "Content-Type": "application/text"}
    
    res = requests.post(f"{EP_URL}/v2/mp/diagnostics", data=encrypted_body, headers=headers, verify=False)
    if res.status_code == 200:
        print("✅ Diagnostyka OK")
    else:
        print(f"⚠️ Diagnostyka błąd: {res.status_code}")

def send_receipt(token, key, i):
    print(f"🧾 [{i+1}] Wysyłanie paragonu...")
    now = datetime.now()
    receipt_no = str(int(time.time()) + i)
    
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
            "prodCode": f"INSOFT_TEST_{i}",
            "prodBarcode": "5900000000123", # Prawdziwy format EAN
            "price": "1.23",
            "prodName": f"TEST INSOFT #{i}",
            "currency": "PLN",
            "position": "1",
            "value": "1.23",
            "receiptNumber": receipt_no,
            "group": "1"
        }],
        "receipt": [{
            "totalPositions": "1",
            "dailyReportNumber": "1",
            "timestampDate": now.strftime("%Y.%m.%d"),
            "timestampTime": now.strftime("%H:%M:%S"),
            "printerId": "EBT2101695501", # <--- Udajemy tę samą drukarkę co PC POS!
            "printoutNumber": receipt_no,
            "currency": "PLN",
            "fiscalization": "true",
            "value": "1.23",
            "cash": "1.23",
            "receiptNumber": receipt_no,
            "cardNumber": ""
        }]
    }
    
    encrypted_body = encrypt(json.dumps(receipt_data), key)
    headers = {"Authorization": f"Bearer {token}", "Content-Type": "application/text"}
    
    res = requests.post(f"{EP_URL}/receipts/send_receipt", data=encrypted_body, headers=headers, verify=False)
    
    if res.status_code == 200:
        print(f"✅ Paragon wysłany! (Nr: {receipt_no})")
    else:
        print(f"❌ Błąd: {res.status_code} {res.text}")

def main():
    print("╔═══════════════════════════════════════════════════════════╗")
    print("║  🎭 NEXUS IMPERSONATOR - Udajemy Insoft PC POS           ║")
    print("╚═══════════════════════════════════════════════════════════╝\n")
    
    # 1. Rejestracja
    token, key = register_as_insoft()
    if not token:
        return
        
    # 2. Potwierdzenie
    confirm_registration(token, key)
    
    # 3. Diagnostyka (ważne!)
    send_diagnostics(token, key)
    
    print("\nCzekam 2 sekundy na przetworzenie diagnostyki...\n")
    time.sleep(2)
    
    # 4. Wysyłka 3 paragonów
    for i in range(3):
        send_receipt(token, key, i)
        time.sleep(1)

if __name__ == "__main__":
    main()
