#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Zarejestruj NOWE urządzenie na tym komputerze.
Używa nowego MPUID (stanowisko 50).
"""

import json
import ssl
import urllib.request
import urllib.error
import time

RADSRV_URL = "https://127.0.0.1:10443"

ctx = ssl.create_default_context()
ctx.check_hostname = False
ctx.verify_mode = ssl.CERT_NONE

# NOWE STANOWISKO!
LOCATION_ID = "36499"
MP_VENDOR_CODE = "INSFT"
POS_NUM = "50"  # Nowe stanowisko
MPUID = f"7378837970840003649900{POS_NUM}"

def make_request(url, data, method='POST'):
    body = json.dumps(data).encode('utf-8')
    req = urllib.request.Request(url, data=body, method=method)
    req.add_header('Content-Type', 'application/json')
    
    try:
        with urllib.request.urlopen(req, context=ctx, timeout=30) as resp:
            result = resp.read().decode('utf-8')
            return resp.status, json.loads(result) if result else {}
    except urllib.error.HTTPError as e:
        error_body = e.read().decode('utf-8') if e.fp else ""
        try:
            return e.code, json.loads(error_body) if error_body else {}
        except:
            return e.code, {"error": error_body}
    except Exception as e:
        return None, {"error": str(e)}

print("╔═══════════════════════════════════════════════════════════╗")
print("║  🆕 REJESTRACJA NOWEGO URZĄDZENIA                        ║")
print("╚═══════════════════════════════════════════════════════════╝\n")

print(f"MPUID: {MPUID}")
print(f"Location ID: {LOCATION_ID}")
print(f"Stanowisko: {POS_NUM}")
print(f"Vendor: {MP_VENDOR_CODE}\n")

# Krok 1: Rejestracja
print("=" * 70)
print("KROK 1: POST /v2/auth/registration")
print("=" * 70)

data = {
    "mpuid": MPUID,
    "location_id": LOCATION_ID,
    "mp_vendor_code": MP_VENDOR_CODE,
    "source": "rad3",
    "pos_num": POS_NUM
}

status, result = make_request(f"{RADSRV_URL}/v2/auth/registration", data)
print(f"Status: {status}")
print(f"Response: {json.dumps(result, indent=2)}")

if status == 201:
    print("\n✅ Rejestracja rozpoczęta!")
    print("Czekam 5 sekund na przetworzenie...")
    time.sleep(5)
    
    # Krok 2: Potwierdzenie
    print("\n" + "=" * 70)
    print("KROK 2: PATCH /v2/auth/confirm")
    print("=" * 70)
    
    status2, result2 = make_request(f"{RADSRV_URL}/v2/auth/confirm", data, method='PATCH')
    print(f"Status: {status2}")
    print(f"Response: {json.dumps(result2, indent=2)}")
    
    if status2 == 200:
        print("\n🎉🎉🎉 SUKCES! URZĄDZENIE ZAREJESTROWANE! 🎉🎉🎉")
        print(f"\nMPUID: {MPUID}")
        print("\n⚠️ RadServ powinien się zrestartować automatycznie.")
        print("   Poczekaj 10 sekund i uruchom TEST_REAL_TOKENS.py")
    else:
        print(f"\n❌ Potwierdzenie nie powiodło się")
        
        if status2 == 499:
            print("\n⚠️ Token not found - RadServ nie zapisał danych rejestracji")
            print("   Sprawdź logi: Get-Content 'C:\\rad\\trace.log' -Tail 50")
elif status == 494:
    print("\n⚠️ MPUID już zarejestrowane!")
    print(f"   Spróbuj innego stanowiska (zmień POS_NUM)")
elif status == 500:
    print("\n❌ Błąd serwera")
    print("   Sprawdź logi RadServ")
else:
    print(f"\n❌ Nieoczekiwany status: {status}")
