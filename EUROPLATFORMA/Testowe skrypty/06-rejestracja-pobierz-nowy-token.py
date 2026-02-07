#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Pobierz nowy token przez PATCH /v2/auth/registration
"""

import json
import ssl
import urllib.request

RADSRV_URL = "https://127.0.0.1:10443"
MCUID = "676773000000000364990077"

ctx = ssl.create_default_context()
ctx.check_hostname = False
ctx.verify_mode = ssl.CERT_NONE

def patch_request(url, data):
    body = json.dumps(data).encode('utf-8')
    req = urllib.request.Request(url, data=body, method='PATCH')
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
print("║  🔑 POBIERANIE NOWEGO TOKENU                             ║")
print("╚═══════════════════════════════════════════════════════════╝\n")

print(f"MCUID: {MCUID}\n")

# PATCH /v2/auth/registration - odświeżenie tokenu
print("=" * 70)
print("PATCH /v2/auth/registration")
print("=" * 70)

data = {
    "mpuid": MCUID,
    "location_id": "36499",
    "mp_vendor_code": "INSFT",
    "source": "rad3"
}

status, result = patch_request(f"{RADSRV_URL}/v2/auth/registration", data)
print(f"Status: {status}")
print(f"Response: {json.dumps(result, indent=2)}")

if status == 200 and 'token' in result:
    print("\n🎉🎉🎉 NOWY TOKEN POBRANY! 🎉🎉🎉")
    print(f"\n🔑 Token: {result['token'][:60]}...")
    print(f"🔐 Klucz: {result.get('crypto_key', 'brak')}")
    
    # Zapisz
    with open('FRESH_TOKEN.txt', 'w') as f:
        f.write(result['token'])
    if 'crypto_key' in result:
        with open('FRESH_KEY.txt', 'w') as f:
            f.write(result['crypto_key'])
    print("\n✅ Zapisano do plików!")
elif status == 499:
    print("\n⚠️ Token not found - RadServ nie ma tokenu dla tego MCUID")
    print("   Musisz sprawdzić pliki w C:\\rad\\")
