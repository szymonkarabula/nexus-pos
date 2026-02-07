#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Wyślij paragon używając wewnętrznego mechanizmu RadServ
(bez szyfrowania po stronie klienta)
"""

import json
import ssl
import urllib.request
from datetime import datetime

RADSRV_URL = "https://127.0.0.1:10443"
MCUID = "676773000000000364990077"

# Stary token z PC POS - spróbuję czy RadServ zaakceptuje jakikolwiek token
OLD_TOKEN = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJleHAiOjIwODQ1MzA2OTYsImlhdCI6MTc2ODk5Nzg5NywiaXNzIjoiY29tcC1jaSIsIm1wdWlkIjoiNzM3ODgzNzk3MDg0MDAwMzY0OTkwMDAxIn0.wMGfpPcRmTTCiZTK0AXm_Ii57VzDtcq2yRJPwpaW-Lc"

ctx = ssl.create_default_context()
ctx.check_hostname = False
ctx.verify_mode = ssl.CERT_NONE

def send_request(endpoint, data, use_token=False, content_type='application/json'):
    url = f"{RADSRV_URL}{endpoint}"
    body = json.dumps(data, ensure_ascii=False).encode('utf-8')
    
    req = urllib.request.Request(url, data=body, method='POST')
    req.add_header('Content-Type', content_type)
    if use_token:
        req.add_header('Authorization', f'Bearer {OLD_TOKEN}')
    
    try:
        with urllib.request.urlopen(req, context=ctx, timeout=30) as resp:
            result = resp.read().decode('utf-8')
            try:
                return resp.status, json.loads(result)
            except:
                return resp.status, {"raw": result[:300]}
    except urllib.error.HTTPError as e:
        error_body = e.read().decode('utf-8') if e.fp else ""
        try:
            return e.code, json.loads(error_body) if error_body else {}
        except:
            return e.code, {"error": str(e.code), "body": error_body[:200]}
    except Exception as e:
        return None, {"error": str(e)}

print("╔═══════════════════════════════════════════════════════════╗")
print("║  📤 WYSYŁANIE PARAGONU - PRÓBY RÓŻNYCH METOD             ║")
print("╚═══════════════════════════════════════════════════════════╝\n")

now = datetime.now()
receipt = {
    "terminalUniqueNumber": MCUID,
    "radId": MCUID,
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
        "prodCode": "NEXUS001",
        "prodBarcode": "NEXUS001",
        "price": "10.00",
        "prodName": "NEXUS POS TEST",
        "currency": "PLN",
        "position": "1",
        "value": "10.00",
        "receiptNumber": "1",
        "group": "1"
    }],
    "receipt": [{
        "totalPositions": "1",
        "dailyReportNumber": "1",
        "timestampDate": now.strftime("%Y.%m.%d"),
        "timestampTime": now.strftime("%H:%M:%S"),
        "printerId": "NEXUS001",
        "printoutNumber": "1",
        "currency": "PLN",
        "fiscalization": "true",
        "value": "10.00",
        "cash": "10.00",
        "receiptNumber": "1",
        "cardNumber": ""
    }]
}

# Test 1: JSON bez tokenu
print("=" * 70)
print("TEST 1: JSON bez tokenu")
print("=" * 70)
status, result = send_request('/v2/pos/online/receipts/send_receipt', receipt, use_token=False)
print(f"Status: {status}")
print(f"Response: {json.dumps(result, indent=2)[:200]}")

# Test 2: JSON z tokenem
print("\n" + "=" * 70)
print("TEST 2: JSON ze starym tokenem")
print("=" * 70)
status, result = send_request('/v2/pos/online/receipts/send_receipt', receipt, use_token=True)
print(f"Status: {status}")
print(f"Response: {json.dumps(result, indent=2)[:200]}")

# Test 3: Logbook - bez tokenu
print("\n" + "=" * 70)
print("TEST 3: Logbook report (wewnętrzny endpoint)")
print("=" * 70)

logbook_data = {
    "receipts": [receipt]
}
status, result = send_request('/v2/logbook/report', logbook_data)
print(f"Status: {status}")
print(f"Response: {json.dumps(result, indent=2)[:200]}")

# Test 4: Sprawdź czy RadServ ma pending receipts
print("\n" + "=" * 70)
print("TEST 4: Status RadServ")
print("=" * 70)
status, result = send_request('/v2/mp/status', {})
print(f"Status: {status}")
if status == 200:
    pending = result.get('number_of_pending_receipts', 0)
    print(f"Pending receipts: {pending}")
    print(f"Last Edge comm: {result.get('last_edge_communication', 'N/A')}")
