#!/usr/bin/env python3
"""
Test roznych wariantow plaintext - moze sa roznice w formatowaniu JSON
"""

import base64
from Crypto.Cipher import AES
from Crypto.Util.Padding import pad

# Klucz z pliku
RAW_KEY = "240196219089247165183064080254026053206200097078029068112115101138030223125179214079228084061134030147224022217015019102033214087165212243042062218154071089172056120139068248181042111137148212048183070129194107143062"

# Oczekiwany ciphertext
EXPECTED = "j2vh/TrAY8X2OiiZ2dpbWiwfAunvvufeQgMmiMnnGRFSxp5MTMCngx2sNz0uNRuj"

IV = bytes(16)

def key_hex(raw): 
    return bytes.fromhex(raw)[:32]

def key_3digit(raw):
    result = []
    for i in range(0, len(raw), 3):
        if len(raw[i:i+3]) == 3:
            result.append(int(raw[i:i+3]) % 256)
    return bytes(result[:32])

def encrypt(plaintext: str, key: bytes) -> str:
    cipher = AES.new(key, AES.MODE_CBC, IV)
    padded = pad(plaintext.encode('utf-8'), AES.block_size)
    encrypted = cipher.encrypt(padded)
    return base64.b64encode(encrypted).decode('ascii')

def encrypt_bytes(plaintext_bytes: bytes, key: bytes) -> str:
    cipher = AES.new(key, AES.MODE_CBC, IV)
    padded = pad(plaintext_bytes, AES.block_size)
    encrypted = cipher.encrypt(padded)
    return base64.b64encode(encrypted).decode('ascii')

# Testowe warianty plaintext
variants = [
    # Podstawowy
    '{"radId": "737883797084000364990001"}',
    
    # Bez spacji po dwukropku
    '{"radId":"737883797084000364990001"}',
    
    # Ze spacjami
    '{ "radId": "737883797084000364990001" }',
    '{ "radId" : "737883797084000364990001" }',
    
    # Z rozna wielkoscia liter
    '{"radid": "737883797084000364990001"}',
    '{"RADID": "737883797084000364990001"}',
    
    # Z innymi cudzyslowami (apostrofy zamiast cudzyslowow)
    "{'radId': '737883797084000364990001'}",
    
    # Z terminalUniqueNumber
    '{"terminalUniqueNumber": "737883797084000364990001", "radId": "737883797084000364990001"}',
    
    # Tylko radId bez cudzyslowow wokol wartosci
    '{"radId": 737883797084000364990001}',
    
    # Z \n na koncu
    '{"radId": "737883797084000364990001"}\n',
    '{"radId": "737883797084000364990001"}\r\n',
    
    # Z BOM UTF-8
    '\ufeff{"radId": "737883797084000364990001"}',
]

print("=" * 70)
print("TEST ROZNYCH WARIANTOW PLAINTEXT")
print("=" * 70)
print(f"Oczekiwany ciphertext: {EXPECTED}")
print()

for key_name, key_func in [("HEX", key_hex), ("3-DIGIT", key_3digit)]:
    print(f"\n=== KLUCZ {key_name} ===")
    key = key_func(RAW_KEY)
    print(f"Klucz (hex): {key.hex()}")
    print()
    
    for plaintext in variants:
        result = encrypt(plaintext, key)
        
        # Porownaj poczatek
        match = result == EXPECTED
        partial_match = result[:10] == EXPECTED[:10]
        
        display_pt = repr(plaintext)[:60]
        
        if match:
            print(f"[MATCH!!!] {display_pt}")
            print(f"           -> {result}")
        elif partial_match:
            print(f"[PARTIAL]  {display_pt}")
            print(f"           -> {result}")

# Dodatkowy test - moze klucz jest uzywany inaczej?
print()
print("=" * 70)
print("DODATKOWE TESTY KLUCZA")
print("=" * 70)

# Moze caly klucz (108 bajtow) jest uzywany jako input do czegos?
full_key_hex = bytes.fromhex(RAW_KEY)
print(f"\nPelny klucz HEX: {len(full_key_hex)} bajtow")
print(f"Pierwsze 64: {full_key_hex[:32].hex()}")
print(f"Drugie 64:   {full_key_hex[32:64].hex()}")
print(f"Ostatnie:    {full_key_hex[64:].hex()}")

# Moze klucz jest XOR-owany z czyms?
# Sprawdzmy czy XOR pierwszych 32 z drugimi 32 da cos sensownego
xor_key = bytes([a ^ b for a, b in zip(full_key_hex[:32], full_key_hex[32:64])])
print(f"\nKlucz XOR (pierwsze 32 XOR drugie 32): {xor_key.hex()}")

test_pt = '{"radId": "737883797084000364990001"}'
result_xor = encrypt(test_pt, xor_key)
print(f"Szyfrowanie z kluczem XOR: {result_xor}")
if result_xor == EXPECTED:
    print("[MATCH!!!] Klucz XOR pasuje!")

# A moze hash MD5 lub SHA?
import hashlib

md5_key = hashlib.md5(RAW_KEY.encode()).digest()
result_md5 = encrypt(test_pt, md5_key)
print(f"\nKlucz MD5(raw_string): {md5_key.hex()}")
print(f"Szyfrowanie: {result_md5}")
if result_md5 == EXPECTED:
    print("[MATCH!!!] MD5 pasuje!")

sha256_key = hashlib.sha256(RAW_KEY.encode()).digest()
result_sha256 = encrypt(test_pt, sha256_key)
print(f"\nKlucz SHA256(raw_string): {sha256_key.hex()}")
print(f"Szyfrowanie: {result_sha256}")
if result_sha256 == EXPECTED:
    print("[MATCH!!!] SHA256 pasuje!")

# Moze klucz jest w innej kolejnosci? (little/big endian)
reversed_hex = bytes(reversed(full_key_hex[:32]))
result_rev = encrypt(test_pt, reversed_hex)
print(f"\nKlucz HEX odwrocony: {reversed_hex.hex()}")
print(f"Szyfrowanie: {result_rev}")
if result_rev == EXPECTED:
    print("[MATCH!!!] Odwrocony HEX pasuje!")

print()
print("=" * 70)
print("Jesli zaden wariant nie pasowal, problem moze byc w:")
print("1. Sposobie interpretacji klucza")
print("2. Dodatkowej transformacji przed szyfrowaniem")
print("3. Innym parametrze IV (nie same zera)")
print("=" * 70)
