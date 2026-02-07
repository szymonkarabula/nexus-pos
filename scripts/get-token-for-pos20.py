#!/usr/bin/env python3
import json
import requests
import urllib3
urllib3.disable_warnings(urllib3.exceptions.InsecureRequestWarning)

EP_URL = "https://edge-api.europlatform.pl"
MPUID = "676773000000000364990020"
LOCATION_ID = "36499"
PIN = "399975"

print(f"Próba uzyskania tokena dla MPUID: {MPUID}")

reg_payload = {
    "mp_vendor_code": "CCI",
    "mpuid": MPUID,
    "location_id": LOCATION_ID,
    "source": "rad3",
    "pin": PIN
}

try:
    res = requests.post(f"{EP_URL}/v2/auth/registration", json=reg_payload, verify=False, timeout=10)
    print(f"Status: {res.status_code}")
    print(f"Body: {res.text}")
    
    if res.status_code in [200, 201]:
        data = res.json()
        print(f"\n✅ TOKEN: {data.get('token', 'BRAK')}")
        print(f"✅ KEY: {data.get('crypto_key', 'BRAK')}")
        
        # Zapisz do pliku
        with open('pos20_credentials.json', 'w') as f:
            json.dump(data, f, indent=2)
        print("\nZapisano do pos20_credentials.json")
except Exception as e:
    print(f"Błąd: {e}")
