#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Rejestracja urządzenia w RadServ przez API
To jest kluczowe - bez rejestracji RadServ odrzuca wszystkie requesty!
"""

import json
import ssl
import urllib.request
import os
import time

# Dane do rejestracji (podaj swoje!)
LOCATION_ID = "36499"
POS_NUM = "2"  # Numer stanowiska (musi być unikalny!)
PIN = "399975"  # PIN rejestracyjny
MP_VENDOR_CODE = "NEXUS"  # Kod producenta (NEXUS, INSFT, CCI)
CRM_ID = "24866"  # ID CRM (opcjonalne)

RAD_DIR = r"C:\rad"
REGISTRATION_FILE = os.path.join(RAD_DIR, "generic", "registration_data.json")

ctx = ssl.create_default_context()
ctx.check_hostname = False
ctx.verify_mode = ssl.CERT_NONE

def check_registration():
    """Sprawdź czy urządzenie jest już zarejestrowane"""
    if os.path.exists(REGISTRATION_FILE):
        size = os.path.getsize(REGISTRATION_FILE)
        print(f"✅ Plik registration_data.json istnieje ({size} bajtów)")
        print(f"   Lokalizacja: {REGISTRATION_FILE}")
        return True
    else:
        print(f"❌ Plik registration_data.json NIE istnieje")
        print(f"   Lokalizacja: {REGISTRATION_FILE}")
        return False

def register_device():
    """Rejestruj urządzenie przez API RadServ"""
    print("\n=== REJESTRACJA URZĄDZENIA ===")
    
    # Generuj MPUID (format: 737883797084000{location_id}{pos_num})
    mpuid = f"737883797084000{LOCATION_ID}{POS_NUM.zfill(4)}"
    print(f"MPUID: {mpuid}")
    
    # KROK 1: POST /v2/auth/registration
    print("\n[1/2] POST /v2/auth/registration")
    url = "https://127.0.0.1:10443/v2/auth/registration"
    
    data = {
        "mp_vendor_code": MP_VENDOR_CODE,
        "mpuid": mpuid,
        "location_id": LOCATION_ID,
        "pos_num": POS_NUM,
        "source": "rad3",
        "pin": PIN,
        "crm_id": CRM_ID
    }
    
    body = json.dumps(data, ensure_ascii=False, separators=(',', ':')).encode('utf-8')
    
    req = urllib.request.Request(url, data=body, method='POST')
    req.add_header('Content-Type', 'application/json')
    
    try:
        with urllib.request.urlopen(req, context=ctx, timeout=30) as response:
            status = response.status
            result = json.loads(response.read().decode('utf-8'))
            print(f"   Status: {status}")
            print(f"   Response: {json.dumps(result, indent=2)}")
            
            if status == 201:
                token = result.get('token')
                crypto_key = result.get('crypto_key')
                print(f"\n✅ Rejestracja zainicjowana!")
                print(f"   Token: {token[:50]}...")
                print(f"   Crypto Key: {crypto_key[:50]}...")
                return token, crypto_key
            else:
                print(f"❌ Błąd rejestracji: {result}")
                return None, None
    except urllib.error.HTTPError as e:
        error_body = e.read().decode('utf-8') if e.fp else ""
        print(f"❌ HTTP {e.code}: {error_body[:200]}")
        return None, None
    except Exception as e:
        print(f"❌ Błąd: {e}")
        return None, None

def confirm_registration(token):
    """Potwierdź rejestrację"""
    print("\n[2/2] PATCH /v2/auth/confirm")
    url = "https://127.0.0.1:10443/v2/auth/confirm"
    
    data = {
        "token": token
    }
    
    body = json.dumps(data, ensure_ascii=False, separators=(',', ':')).encode('utf-8')
    
    req = urllib.request.Request(url, data=body, method='PATCH')
    req.add_header('Content-Type', 'application/json')
    req.add_header('Authorization', f'Bearer {token}')
    
    try:
        with urllib.request.urlopen(req, context=ctx, timeout=30) as response:
            status = response.status
            result = json.loads(response.read().decode('utf-8'))
            print(f"   Status: {status}")
            print(f"   Response: {json.dumps(result, indent=2)}")
            
            if status == 200:
                print("\n✅ Rejestracja potwierdzona!")
                return True
            else:
                print(f"❌ Błąd potwierdzenia: {result}")
                return False
    except urllib.error.HTTPError as e:
        error_body = e.read().decode('utf-8') if e.fp else ""
        print(f"❌ HTTP {e.code}: {error_body[:200]}")
        return False
    except Exception as e:
        print(f"❌ Błąd: {e}")
        return False

def wait_for_restart():
    """Czekaj aż RadServ się zrestartuje i załaduje nowe dane"""
    print("\n=== CZEKAM NA RESTART RADSRV ===")
    print("RadServ powinien się zrestartować automatycznie...")
    
    for i in range(30):
        time.sleep(2)
        if os.path.exists(REGISTRATION_FILE):
            size = os.path.getsize(REGISTRATION_FILE)
            if size > 0:
                print(f"✅ registration_data.json utworzony! ({size} bajtów)")
                return True
        print(f"   Czekam... ({i+1}/30)")
    
    print("⚠️ Timeout - sprawdź czy RadServ się zrestartował")
    return False

print("╔═══════════════════════════════════════════════════════════╗")
print("║  🔐 REJESTRACJA URZĄDZENIA W RADSRV                       ║")
print("╚═══════════════════════════════════════════════════════════╝\n")

# Sprawdź czy już zarejestrowane
if check_registration():
    print("\n⚠️ Urządzenie wydaje się być już zarejestrowane.")
    response = input("Czy chcesz zarejestrować ponownie? (t/n): ")
    if response.lower() != 't':
        print("Anulowano.")
        exit(0)

# Rejestracja
token, crypto_key = register_device()

if not token:
    print("\n❌ Rejestracja nie powiodła się!")
    exit(1)

# Potwierdzenie
if not confirm_registration(token):
    print("\n❌ Potwierdzenie nie powiodło się!")
    exit(1)

# Czekaj na restart
if wait_for_restart():
    print("\n🎉🎉🎉 REJESTRACJA ZAKOŃCZONA SUKCESEM! 🎉🎉🎉")
    print("\nTeraz możesz użyć TEST_WITH_LOCAL_TOKENS.py do wysłania paragonu!")
else:
    print("\n⚠️ Rejestracja zakończona, ale sprawdź czy RadServ się zrestartował")
    print("   Możesz potrzebować ręcznego restartu usługi RadServ")

print("\n=== KONIEC ===")
