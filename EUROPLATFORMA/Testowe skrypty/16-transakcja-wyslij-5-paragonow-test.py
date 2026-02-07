#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
SEND 5 RECEIPTS - Nexus Direct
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
TOKENS_FILE = "nexus_tokens.json"
TARGET_MPUID_SUFFIX = "0004" # Używamy tego co zadziałało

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

def decrypt(encrypted_b64, key_hex):
    try:
        key = bytes.fromhex(key_hex)
        iv = bytes(16) # Zero IV
        cipher = AES.new(key, AES.MODE_CBC, iv)
        encrypted = base64.b64decode(encrypted_b64)
        decrypted = cipher.decrypt(encrypted)
        return unpad(decrypted, AES.block_size).decode('utf-8')
    except Exception as e:
        print(f"Błąd deszyfrowania: {e}")
        raise

# ============================================================================
# LOGIKA
# ============================================================================

def load_tokens():
    if os.path.exists(TOKENS_FILE):
        try:
            with open(TOKENS_FILE, 'r') as f:
                return json.load(f)
        except:
            pass
    return {}

def send_receipt(mpuid, token, key, i):
    print(f"🧾 [{i+1}/5] Wysyłanie paragonu...")
    
    now = datetime.now()
    receipt_no = str(int(time.time()) + i) # Unikalny numer
    
    receipt_data = {
        "terminalUniqueNumber": mpuid,
        "radId": mpuid,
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
            "prodCode": f"TEST_5PACK_{i+1}",
            "prodBarcode": "1234567890123",
            "price": "1.00",
            "prodName": f"TEST NEXUS 5-PACK #{i+1}",
            "currency": "PLN",
            "position": "1",
            "value": "1.00",
            "receiptNumber": receipt_no,
            "group": "1"
        }],
        "receipt": [{
            "totalPositions": "1",
            "dailyReportNumber": "1",
            "timestampDate": now.strftime("%Y.%m.%d"),
            "timestampTime": now.strftime("%H:%M:%S"),
            "printerId": "NEXUS-5PACK",
            "printoutNumber": receipt_no,
            "currency": "PLN",
            "fiscalization": "true",
            "value": "1.00",
            "cash": "1.00",
            "receiptNumber": receipt_no,
            "cardNumber": ""
        }]
    }
    
    try:
        encrypted_body = encrypt(json.dumps(receipt_data), key)
        headers = {
            "Authorization": f"Bearer {token}",
            "Content-Type": "application/text"
        }
        
        res = requests.post(
            f"{EP_URL}/receipts/send_receipt",
            data=encrypted_body,
            headers=headers,
            verify=False,
            timeout=10
        )
        
        if res.status_code == 200:
            print(f"✅ Paragon #{i+1} wysłany! (Nr: {receipt_no})")
            return True
        else:
            print(f"❌ Błąd wysyłania #{i+1}: {res.status_code} {res.text}")
            return False
            
    except Exception as e:
        print(f"❌ Błąd połączenia: {e}")
        return False

def main():
    print("╔═══════════════════════════════════════════════════════════╗")
    print("║  🚀 NEXUS 5-PACK SENDER                                  ║")
    print("╚═══════════════════════════════════════════════════════════╝\n")
    
    tokens = load_tokens()
    
    # Znajdź token dla ...0004
    target_mpuid = None
    for mpuid in tokens:
        if mpuid.endswith(TARGET_MPUID_SUFFIX):
            target_mpuid = mpuid
            break
            
    if not target_mpuid:
        print(f"❌ Nie znaleziono tokena dla końcówki {TARGET_MPUID_SUFFIX}")
        # Bierzemy pierwszy lepszy
        if tokens:
            target_mpuid = list(tokens.keys())[0]
            print(f"⚠️ Używam pierwszego dostępnego: {target_mpuid}")
        else:
            print("❌ Brak tokenów w pliku.")
            return

    print(f"Używam MPUID: {target_mpuid}")
    creds = tokens[target_mpuid]
    
    for i in range(5):
        send_receipt(target_mpuid, creds['token'], creds['key'], i)
        time.sleep(1) # Krótka przerwa między paragonami

    print("\n✅ Zakończono wysyłanie serii.")

if __name__ == "__main__":
    main()
