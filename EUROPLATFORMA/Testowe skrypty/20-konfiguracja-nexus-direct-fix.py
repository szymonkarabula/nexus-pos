#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
NEXUS DIRECT FIX v4 - Naprawa widoczności paragonów w EuroPlatform

Zmiany v4:
- Poprawka dla PATCH /v2/auth/confirm (użycie szyfrowania i application/text)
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
import random

# Wyłącz ostrzeżenia SSL
urllib3.disable_warnings(urllib3.exceptions.InsecureRequestWarning)

# ============================================================================
# KONFIGURACJA
# ============================================================================

EP_HOST = "edge-api.europlatform.pl"
EP_URL = f"https://{EP_HOST}"

# Twoje dane
LOCATION_ID = "36499"
PIN = "399975"

# Plik z tokenami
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

def load_token(mpuid):
    if os.path.exists(TOKENS_FILE):
        try:
            with open(TOKENS_FILE, 'r') as f:
                tokens = json.load(f)
                return tokens.get(mpuid)
        except:
            pass
    return None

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

def register(mpuid):
    print(f"®️ Rejestracja MPUID: {mpuid}...")
    
    payload = {
        "mp_vendor_code": "CCI", 
        "mpuid": mpuid,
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
            save_token(mpuid, {
                "token": data['token'],
                "key": data['crypto_key']
            })
            print("✅ Zarejestrowano pomyślnie!")
            return data
        else:
            print(f"❌ Błąd rejestracji: {res.status_code} {res.text}")
            return None
    except Exception as e:
        print(f"❌ Błąd połączenia: {e}")
        return None

def confirm_registration(mpuid, token, key):
    print(f"🔐 Potwierdzanie rejestracji (PATCH /confirm)...")
    
    payload = {
        "mp_vendor_code": "CCI",
        "mpuid": mpuid,
        "location_id": LOCATION_ID,
        "source": "rad3",
        "pin": PIN
    }
    
    try:
        # Szyfrujemy payload
        encrypted_body = encrypt(json.dumps(payload), key)
        
        headers = {
            "Authorization": f"Bearer {token}",
            "Content-Type": "application/text"
        }
        
        res = requests.patch(
            f"{EP_URL}/v2/auth/confirm",
            data=encrypted_body,
            headers=headers,
            verify=False,
            timeout=10
        )
        
        if res.status_code == 200:
            print("✅ Potwierdzono rejestrację!")
            return True
        elif res.status_code == 404:
             print("⚠️ Endpoint /v2/auth/confirm nie istnieje.")
             # Może to jest /v2/auth/registration z PATCH?
             print("   Próbuję PATCH /v2/auth/registration...")
             res2 = requests.patch(
                f"{EP_URL}/v2/auth/registration",
                data=encrypted_body,
                headers=headers,
                verify=False,
                timeout=10
             )
             if res2.status_code == 200:
                 print("✅ Potwierdzono (przez registration PATCH)!")
                 return True
             else:
                 print(f"⚠️ Błąd PATCH registration: {res2.status_code}")
             return False
        else:
            print(f"⚠️ Błąd potwierdzania: {res.status_code} {res.text}")
            return False
    except Exception as e:
        print(f"❌ Błąd confirm: {e}")
        return False

def get_events(mpuid, token, key):
    print(f"📥 Pobieranie zdarzeń (get_events)...")
    payload = {"radId": mpuid}
    
    try:
        encrypted_body = encrypt(json.dumps(payload), key)
        headers = {
            "Authorization": f"Bearer {token}",
            "Content-Type": "application/text"
        }
        
        res = requests.post(
            f"{EP_URL}/v2/devices/get_events",
            data=encrypted_body,
            headers=headers,
            verify=False,
            timeout=10
        )
        
        if res.status_code == 200:
            print("✅ get_events OK")
            return True
        else:
            print(f"⚠️ get_events błąd: {res.status_code}")
            return False
    except Exception as e:
        print(f"❌ Błąd get_events: {e}")
        return False

def send_diagnostics(mpuid, token, key, vendor_code="INSFT"):
    print(f"💓 Wysyłanie DIAGNOSTYKI (Vendor: {vendor_code})...")
    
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
        "mp_vendor_code": vendor_code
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
            print(f"✅ Diagnostyka przyjęta ({vendor_code})!")
            return True
        else:
            print(f"⚠️ Diagnostyka błąd ({vendor_code}): {res.status_code} {res.text}")
            return False
            
    except Exception as e:
        print(f"❌ Błąd diagnostyki: {e}")
        return False

def send_receipt(mpuid, token, key):
    print(f"🧾 Wysyłanie testowego paragonu...")
    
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
            "prodCode": "TEST",
            "prodBarcode": "1234567890123",
            "price": "1.00",
            "prodName": "TEST NEXUS DIRECT",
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
            "printerId": "NEXUS-PRINTER",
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
            print("✅ Paragon wysłany pomyślnie!")
            try:
                if not res.text.strip().startswith('{'):
                    decrypted = decrypt(res.text, key)
                    print(f"   Odpowiedź: {decrypted}")
                else:
                    print(f"   Odpowiedź: {res.text}")
            except:
                pass
            return True
        else:
            print(f"❌ Błąd wysyłania paragonu: {res.status_code} {res.text}")
            return False
            
    except Exception as e:
        print(f"❌ Błąd połączenia: {e}")
        return False

# ============================================================================
# MAIN
# ============================================================================

if __name__ == "__main__":
    print("╔═══════════════════════════════════════════════════════════╗")
    print("║  🚀 NEXUS DIRECT FIX v4 - Bypass PC POS & Fix Visibility ║")
    print("╚═══════════════════════════════════════════════════════════╝\n")
    
    # Generujemy dla Nexus 3 (pos=4) - nowy MPUID
    pos_num = "0004"
    mpuid = f"737883797084000{LOCATION_ID}{pos_num}"
    
    print(f"Używam MPUID: {mpuid}")
    
    creds = load_token(mpuid)
    if not creds:
        print("Brak tokenu lokalnie, rejestruję...")
        data = register(mpuid)
        if data:
            creds = {"token": data['token'], "key": data['crypto_key']}
        else:
            print("Nie udało się zarejestrować. Koniec.")
            exit(1)
    
    token = creds['token']
    key = creds['key']
    
    # 1. Próba potwierdzenia rejestracji
    confirm_registration(mpuid, token, key)
    
    # 2. Pobierz eventy
    get_events(mpuid, token, key)
    
    # 3. Wyślij DIAGNOSTYKĘ
    if not send_diagnostics(mpuid, token, key, "INSFT"):
        print("   Próbuję jako CCI...")
        send_diagnostics(mpuid, token, key, "CCI")
        
    print("\nCzekam 2 sekundy...")
    time.sleep(2)
    
    # 4. Wyślij Paragon
    send_receipt(mpuid, token, key)

    print("\nGotowe! Sprawdź teraz stronę EuroPlatform.")
