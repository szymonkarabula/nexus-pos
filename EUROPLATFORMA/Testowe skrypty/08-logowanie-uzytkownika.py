#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
NEXUS LOGIN - Zaloguj się do istniejącego stanowiska i wyślij paragon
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

def send_diagnostics(mpuid, token, key):
    print(f"💓 Wysyłanie DIAGNOSTYKI (Heartbeat)...")
    timestamp = str(int(time.time()))
    
    diag_payload = {
        "mp_ver": "7.9.66.158",
        "companies": [{
            "nip": "",
            "locations": [{
                "devices": [{
                    "mcuid": mpuid,
                    "pos_ver": "7.9.66.158",
                    "last_receipt_no": "0"
                }],
                "id": LOCATION_ID
            }]
        }],
        "mp_firmware_ver": "7.9.66",
        "mpuid": mpuid,
        "mp_firmware_sub_ver": "158",
        "time": timestamp,
        "mp_vendor_code": "INSFT"
    }
    
    try:
        encrypted_body = encrypt(json.dumps(diag_payload), key)
        headers = {
            "Authorization": f"Bearer {token}",
            "Content-Type": "application/text"
        }
        
        res = requests.post(
            f"{EP_URL}/v2/mp/diagnostics",
            data=encrypted_body,
            headers=headers,
            verify=False,
            timeout=10
        )
        
        if res.status_code == 200:
            print("✅ Diagnostyka przyjęta! Status: ONLINE")
            return True
        else:
            print(f"⚠️ Diagnostyka błąd: {res.status_code} {res.text}")
            return False
            
    except Exception as e:
        print(f"❌ Błąd diagnostyki: {e}")
        return False

def send_receipt(mpuid, token, key):
    print(f"🧾 Wysyłanie paragonu...")
    
    now = datetime.now()
    receipt_no = str(int(time.time()) % 10000)
    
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
            "prodCode": "LOGIN_TEST",
            "prodBarcode": "1234567890123",
            "price": "10.00",
            "prodName": "LOGOWANIE UDANE",
            "currency": "PLN",
            "position": "1",
            "value": "10.00",
            "receiptNumber": receipt_no,
            "group": "1"
        }],
        "receipt": [{
            "totalPositions": "1",
            "dailyReportNumber": "1",
            "timestampDate": now.strftime("%Y.%m.%d"),
            "timestampTime": now.strftime("%H:%M:%S"),
            "printerId": "NEXUS-LOGIN",
            "printoutNumber": receipt_no,
            "currency": "PLN",
            "fiscalization": "true",
            "value": "10.00",
            "cash": "10.00",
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
            print("✅ Paragon wysłany pomyślnie!")
            return True
        else:
            print(f"❌ Błąd wysyłania paragonu: {res.status_code} {res.text}")
            return False
            
    except Exception as e:
        print(f"❌ Błąd połączenia: {e}")
        return False

def main():
    print("╔═══════════════════════════════════════════════════════════╗")
    print("║  🔑 NEXUS LOGIN - Wybierz stanowisko                     ║")
    print("╚═══════════════════════════════════════════════════════════╝\n")
    
    tokens = load_tokens()
    
    if not tokens:
        print("Brak zapisanych tokenów. Uruchom najpierw nexus_direct_fix.py")
        return

    print("Dostępne stanowiska:")
    mpuids = list(tokens.keys())
    for i, mpuid in enumerate(mpuids):
        print(f"{i+1}. {mpuid}")
    
    try:
        choice = input("\nWybierz numer (lub wklej MPUID): ")
        
        if choice.isdigit() and 1 <= int(choice) <= len(mpuids):
            mpuid = mpuids[int(choice)-1]
        elif choice in tokens:
            mpuid = choice
        else:
            print("❌ Nieprawidłowy wybór")
            return
            
        print(f"\nLogowanie jako: {mpuid}")
        creds = tokens[mpuid]
        
        # 1. Heartbeat
        send_diagnostics(mpuid, creds['token'], creds['key'])
        
        # 2. Paragon
        send_receipt(mpuid, creds['token'], creds['key'])
        
        print("\n✅ Zalogowano i wysłano dane. Sprawdź portal.")
        
    except KeyboardInterrupt:
        print("\nAnulowano.")

if __name__ == "__main__":
    main()
