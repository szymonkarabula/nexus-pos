#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Spróbuj odświeżyć token dla już zarejestrowanego MPUID
"""

import json
import ssl
import urllib.request
import urllib.error

RADSRV_URL = "https://127.0.0.1:10443"

ctx = ssl.create_default_context()
ctx.check_hostname = False
ctx.verify_mode = ssl.CERT_NONE

MPUID = "737883797084000364990001"
LOCATION_ID = "36499"
MP_VENDOR_CODE = "INSFT"

def refresh_token():
    """PATCH /v2/auth/registration - odświeżenie tokena"""
    url = f"{RADSRV_URL}/v2/auth/registration"
    data = {
        "mpuid": MPUID,
        "location_id": LOCATION_ID,
        "mp_vendor_code": MP_VENDOR_CODE,
        "source": "rad3"
    }
    
    req = urllib.request.Request(url, data=json.dumps(data).encode('utf-8'), method='PATCH')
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

def check_mcuid():
    """POST /v2/auth/mcuidcheck - sprawdź MCUID"""
    url = f"{RADSRV_URL}/v2/auth/mcuidcheck"
    data = {
        "mpuid": MPUID
    }
    
    req = urllib.request.Request(url, data=json.dumps(data).encode('utf-8'), method='POST')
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
print("║  🔄 ODŚWIEŻANIE TOKENA DLA ZAREJESTROWANEGO MPUID       ║")
print("╚═══════════════════════════════════════════════════════════╝\n")

print(f"MPUID: {MPUID}\n")

# Test 1: Sprawdź MCUID
print("=" * 70)
print("TEST 1: Sprawdź MCUID")
print("=" * 70)

status, result = check_mcuid()
print(f"Status: {status}")
print(f"Response: {json.dumps(result, indent=2, ensure_ascii=False)}")

# Test 2: Odśwież token
print("\n" + "=" * 70)
print("TEST 2: PATCH /v2/auth/registration (odświeżenie)")
print("=" * 70)

status, result = refresh_token()
print(f"Status: {status}")
print(f"Response: {json.dumps(result, indent=2, ensure_ascii=False)}")

if status == 200:
    print("\n🎉🎉🎉 TOKEN ODŚWIEŻONY! 🎉🎉🎉")
    print("\n⚠️ RadServ powinien się zrestartować automatycznie.")
    print("   Poczekaj 10 sekund i sprawdź status ponownie.")
elif status == 499:
    print("\n⚠️ Token nie znaleziony - RadServ nie ma tego MPUID w konfiguracji")
    print("\n💡 ROZWIĄZANIE:")
    print("   Musisz skopiować pliki z C:\\rad\\ z PC POS:")
    print("   - remote_config.json")
    print("   - generic\\registration_data.json")
    print("   - config.json")
    print("   - config2.json")
else:
    print(f"\n❌ Nie udało się odświeżyć tokena: {status}")

print("\n" + "=" * 70)
print("WNIOSEK:")
print("=" * 70)
print("RadServ na tym komputerze NIE MA konfiguracji dla tego MPUID.")
print("Musisz skopiować pliki konfiguracyjne z PC POS lub")
print("zarejestrować NOWE urządzenie z innym MPUID.")
