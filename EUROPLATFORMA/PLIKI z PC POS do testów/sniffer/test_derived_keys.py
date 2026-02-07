#!/usr/bin/env python3
"""
Test kluczy pochodnych - moze klucz jest generowany z mpuid, tokena, lub kombinacji
"""

import base64
import hashlib
import hmac
from Crypto.Cipher import AES
from Crypto.Util.Padding import pad

# Dane z plikow
RAW_KEY = "240196219089247165183064080254026053206200097078029068112115101138030223125179214079228084061134030147224022217015019102033214087165212243042062218154071089172056120139068248181042111137148212048183070129194107143062"

TOKEN = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJleHAiOjIwODQ1MzA2OTYsImlhdCI6MTc2ODk5Nzg5NywiaXNzIjoiY29tcC1jaSIsIm1wdWlkIjoiNzM3ODgzNzk3MDg0MDAwMzY0OTkwMDAxIn0.wMGfpPcRmTTCiZTK0AXm_Ii57VzDtcq2yRJPwpaW-Lc"

MPUID = "737883797084000364990001"

# Oczekiwany wynik
EXPECTED = "j2vh/TrAY8X2OiiZ2dpbWiwfAunvvufeQgMmiMnnGRFSxp5MTMCngx2sNz0uNRuj"
TEST_PLAINTEXT = '{"radId": "737883797084000364990001"}'

IV = bytes(16)

def encrypt(plaintext: str, key: bytes) -> str:
    cipher = AES.new(key, AES.MODE_CBC, IV)
    padded = pad(plaintext.encode('utf-8'), AES.block_size)
    encrypted = cipher.encrypt(padded)
    return base64.b64encode(encrypted).decode('ascii')

def test_key(name: str, key: bytes):
    if len(key) not in [16, 24, 32]:
        print(f"[SKIP] {name}: nieprawidlowa dlugosc ({len(key)})")
        return
    result = encrypt(TEST_PLAINTEXT, key)
    match = "[MATCH!!!]" if result == EXPECTED else ""
    partial = "[PARTIAL]" if not match and result[:10] == EXPECTED[:10] else ""
    print(f"{match}{partial} {name}")
    if match or partial:
        print(f"        Klucz: {key.hex()}")
        print(f"        Wynik: {result}")

print("=" * 70)
print("TEST KLUCZY POCHODNYCH")
print("=" * 70)
print(f"Oczekiwany: {EXPECTED}")
print()

# 1. Klucz z raw_key jako 3-cyfrowe
key_3digit = bytes([int(RAW_KEY[i:i+3]) % 256 for i in range(0, 96, 3)])
test_key("3-digit z raw_key (32 bajty)", key_3digit)

# 2. Klucz z raw_key jako hex
key_hex = bytes.fromhex(RAW_KEY)[:32]
test_key("hex z raw_key (32 bajty)", key_hex)

# 3. Klucz z MD5/SHA mpuid
test_key("MD5(mpuid)", hashlib.md5(MPUID.encode()).digest())
test_key("SHA256(mpuid)[:32]", hashlib.sha256(MPUID.encode()).digest()[:32])

# 4. Klucz z MD5/SHA tokena
test_key("MD5(token)", hashlib.md5(TOKEN.encode()).digest())
test_key("SHA256(token)[:32]", hashlib.sha256(TOKEN.encode()).digest()[:32])

# 5. Kombinacje
test_key("MD5(mpuid + raw_key)", hashlib.md5((MPUID + RAW_KEY).encode()).digest())
test_key("MD5(raw_key + mpuid)", hashlib.md5((RAW_KEY + MPUID).encode()).digest())
test_key("SHA256(mpuid + raw_key)[:32]", hashlib.sha256((MPUID + RAW_KEY).encode()).digest()[:32])

# 6. HMAC
test_key("HMAC-SHA256(mpuid, raw_key)[:32]", hmac.new(MPUID.encode(), RAW_KEY.encode(), hashlib.sha256).digest()[:32])
test_key("HMAC-SHA256(raw_key, mpuid)[:32]", hmac.new(RAW_KEY.encode(), MPUID.encode(), hashlib.sha256).digest()[:32])

# 7. XOR mpuid z kluczem
mpuid_bytes = MPUID.encode()
key_hex_full = bytes.fromhex(RAW_KEY)
xor_key = bytes([key_hex_full[i % len(key_hex_full)] ^ mpuid_bytes[i % len(mpuid_bytes)] for i in range(32)])
test_key("XOR(hex_key, mpuid)", xor_key)

# 8. Moze klucz to token signature?
# Token ma format: header.payload.signature
token_parts = TOKEN.split('.')
if len(token_parts) == 3:
    sig_b64 = token_parts[2]
    # Popraw base64 padding
    sig_b64_padded = sig_b64 + '=' * (4 - len(sig_b64) % 4)
    try:
        sig_bytes = base64.urlsafe_b64decode(sig_b64_padded)
        test_key("Token signature (JWT)", sig_bytes[:32] if len(sig_bytes) >= 32 else sig_bytes + bytes(32 - len(sig_bytes)))
    except:
        pass

# 9. Moze klucz jest PBKDF2?
from Crypto.Protocol.KDF import PBKDF2
test_key("PBKDF2(raw_key, mpuid, 1000)", PBKDF2(RAW_KEY, MPUID.encode(), dkLen=32, count=1000))
test_key("PBKDF2(mpuid, raw_key, 1000)", PBKDF2(MPUID, RAW_KEY.encode(), dkLen=32, count=1000))

# 10. Moze IV nie jest 0?
print()
print("=" * 70)
print("TEST Z ROZNYMI IV")
print("=" * 70)

def encrypt_with_iv(plaintext: str, key: bytes, iv: bytes) -> str:
    cipher = AES.new(key, AES.MODE_CBC, iv)
    padded = pad(plaintext.encode('utf-8'), AES.block_size)
    encrypted = cipher.encrypt(padded)
    return base64.b64encode(encrypted).decode('ascii')

# Przetestuj z rozymi IV
for iv_source, iv_name in [
    (MPUID.encode()[:16], "mpuid[:16]"),
    (hashlib.md5(MPUID.encode()).digest(), "MD5(mpuid)"),
    (hashlib.md5(RAW_KEY.encode()).digest(), "MD5(raw_key)"),
    (key_3digit[:16], "3-digit[:16]"),
    (key_hex[:16], "hex[:16]"),
]:
    result = encrypt_with_iv(TEST_PLAINTEXT, key_3digit, iv_source)
    match = "[MATCH!!!]" if result == EXPECTED else ""
    if match:
        print(f"{match} IV={iv_name}, key=3-digit")
        print(f"        Wynik: {result}")
    
    result = encrypt_with_iv(TEST_PLAINTEXT, key_hex, iv_source)
    match = "[MATCH!!!]" if result == EXPECTED else ""
    if match:
        print(f"{match} IV={iv_name}, key=hex")
        print(f"        Wynik: {result}")

print()
print("=" * 70)
print("Jesli nic nie pasuje, prawdopodobnie jest dodatkowa")
print("transformacja ktorej nie znamy, lub przyklad jest z innej sesji.")
print("=" * 70)
