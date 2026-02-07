#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Sprawdź status RadServ i jego konfigurację
"""

import json
import ssl
import urllib.request
import urllib.error

RADSRV_URL = "https://127.0.0.1:10443"

ctx = ssl.create_default_context()
ctx.check_hostname = False
ctx.verify_mode = ssl.CERT_NONE

def check_status():
    """Sprawdź status RadServ"""
    url = f"{RADSRV_URL}/v2/mp/status"
    req = urllib.request.Request(url, data=b'{}', method='POST')
    req.add_header('Content-Type', 'application/json')
    
    try:
        with urllib.request.urlopen(req, context=ctx, timeout=10) as resp:
            result = resp.read().decode('utf-8')
            return resp.status, json.loads(result)
    except urllib.error.HTTPError as e:
        return e.code, {"error": str(e)}
    except Exception as e:
        return None, {"error": str(e)}

def check_diagnostics():
    """Sprawdź diagnostykę RadServ"""
    url = f"{RADSRV_URL}/menu/diagnostics"
    req = urllib.request.Request(url, method='GET')
    
    try:
        with urllib.request.urlopen(req, context=ctx, timeout=10) as resp:
            return resp.status, resp.read().decode('utf-8')
    except Exception as e:
        return None, {"error": str(e)}

print("╔═══════════════════════════════════════════════════════════╗")
print("║  🔍 SPRAWDZANIE STATUSU RADSRV                           ║")
print("╚═══════════════════════════════════════════════════════════╝\n")

# Test 1: Status
print("=== TEST 1: Status RadServ ===")
status, result = check_status()
print(f"Status: {status}")
if status == 200:
    print("✅ RadServ działa!")
    print(f"\nSzczegóły:")
    print(json.dumps(result, indent=2, ensure_ascii=False))
    
    # Sprawdź czy jest zarejestrowany
    if 'extended' in result:
        try:
            extended = json.loads(result['extended'])
            radsrv_info = extended.get('radsrv', {})
            print(f"\n📊 Informacje RadServ:")
            print(f"   Wersja: {radsrv_info.get('version', 'N/A')}")
            print(f"   Backup: {radsrv_info.get('backup_version', 'N/A')}")
        except:
            pass
else:
    print(f"❌ Błąd: {result}")

# Test 2: Diagnostyka HTML
print("\n=== TEST 2: Diagnostyka HTML ===")
status, html = check_diagnostics()
if status == 200:
    print("✅ Diagnostyka dostępna!")
    # Wyciągnij kluczowe informacje
    if 'MCUID' in html:
        idx = html.find('MCUID')
        snippet = html[idx:idx+200]
        print(f"\n📋 Fragment diagnostyki:")
        print(f"   {snippet}")
    
    # Sprawdź czy jest zarejestrowany
    if 'not registered' in html.lower() or 'nie zarejestrowany' in html.lower():
        print("\n⚠️ RadServ NIE JEST ZAREJESTROWANY!")
    elif 'registered' in html.lower() or 'zarejestrowany' in html.lower():
        print("\n✅ RadServ JEST ZAREJESTROWANY!")
else:
    print(f"❌ Nie można pobrać diagnostyki: {html}")

print("\n" + "=" * 70)
print("WNIOSEK:")
print("=" * 70)
print("Jeśli RadServ nie jest zarejestrowany lub ma inny MCUID,")
print("to token z PC POS nie zadziała (498 Invalid Token).")
print("\nRozwiązanie:")
print("1. Skopiuj pliki z C:\\rad\\ z PC POS (remote_config.json, registration_data.json)")
print("2. LUB zarejestruj RadServ na tym komputerze z tym samym MPUID")
