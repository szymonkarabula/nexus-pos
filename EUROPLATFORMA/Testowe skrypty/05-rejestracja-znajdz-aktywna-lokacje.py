#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Znajdź aktywne location_id w środowisku testowym
"""

import json
import ssl
import urllib.request
import time

EDGE_API_TEST = "edge-api-test.europlatform.pl"

ctx = ssl.create_default_context()
ctx.check_hostname = False
ctx.verify_mode = ssl.CERT_NONE

def test_location(location_id):
    """Test czy location_id jest aktywny"""
    mpuid = f"737883797084000{location_id}0001"
    
    url = f"https://{EDGE_API_TEST}:443/v2/auth/registration"
    data = {
        "mp_vendor_code": "NEXUS",
        "mpuid": mpuid,
        "location_id": location_id,
        "source": "rad3"
    }
    
    body = json.dumps(data, ensure_ascii=False, separators=(',', ':')).encode('utf-8')
    req = urllib.request.Request(url, data=body, method='POST')
    req.add_header('Content-Type', 'application/json')
    
    try:
        with urllib.request.urlopen(req, context=ctx, timeout=10) as resp:
            status = resp.status
            result = resp.read().decode('utf-8')
            return status, result
    except urllib.error.HTTPError as e:
        error_body = e.read().decode('utf-8') if e.fp else ""
        return e.code, error_body
    except Exception as e:
        return None, str(e)

print("╔═══════════════════════════════════════════════════════════╗")
print("║  🔍 ZNAJDŹ AKTYWNE LOCATION_ID (EP/TEST)                   ║")
print("╚═══════════════════════════════════════════════════════════╝\n")

# Różne location_id do przetestowania
locations = [
    "10000", "10001", "10002", "10003", "10004", "10005",
    "1", "2", "10", "100", "1000",
    "TEST", "test", "TEST01", "TEST1",
    "9999", "99999", "999999",
]

print("Testuję różne location_id...\n")

for loc_id in locations:
    status, result = test_location(loc_id)
    
    if status == 201:
        data = json.loads(result)
        token = data.get('token')
        print(f"🎉🎉🎉 SUKCES! location_id={loc_id}")
        print(f"   Token: {token[:50]}...")
        print(f"   MPUID: 737883797084000{loc_id}0001")
        
        # Zapisz tokeny
        with open(f"rad3_token_test_{loc_id}.dat", 'w') as f:
            f.write(token)
        with open(f"rad3_cryptokey_test_{loc_id}.dat", 'w') as f:
            f.write(data.get('crypto_key', ''))
        print(f"   Tokeny zapisane!")
        break
    elif status == 492:
        try:
            error_data = json.loads(result)
            msg = error_data.get('message', '')
            if 'inactive' in msg.lower():
                print(f"❌ {loc_id}: Location nieaktywny")
            elif 'already registered' in msg.lower():
                print(f"⚠️  {loc_id}: Już zarejestrowany (ale aktywny!)")
            else:
                print(f"❌ {loc_id}: {msg[:50]}")
        except:
            print(f"❌ {loc_id}: 492 (błąd)")
    elif status == 493:
        print(f"❌ {loc_id}: 493 REGISTER_NO_FREE_SLOTS")
    elif status == 200:
        try:
            error_data = json.loads(result)
            print(f"❌ {loc_id}: {error_data.get('errorDescription', '')[:50]}")
        except:
            print(f"❌ {loc_id}: 200 (nieoczekiwany)")
    else:
        print(f"❌ {loc_id}: Status {status}")
    
    time.sleep(0.5)  # Mała przerwa

print("\n=== KONIEC ===")
