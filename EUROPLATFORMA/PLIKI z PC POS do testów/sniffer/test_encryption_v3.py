#!/usr/bin/env python3
"""
Test szyfrowania v3 - szukanie aktualnych przykladow z logow
"""

import base64
import os
import re
from datetime import datetime

try:
    from Crypto.Cipher import AES
    from Crypto.Util.Padding import pad, unpad
except ImportError:
    print("Brak pycryptodome")
    exit(1)

# Konfiguracja
KEY_FILE = r"C:\Program Files\Insoft\pcpos7\RAD3\rad3_cryptokey.dat"
LOG_FILE = r"C:\Program Files\Insoft\pcpos7\Log\MPLRad3_0.log"
IV = bytes(16)

def load_key_hex():
    with open(KEY_FILE, 'r') as f:
        raw = f.read().strip()
    return bytes.fromhex(raw)[:32]

def load_key_3digit():
    with open(KEY_FILE, 'r') as f:
        raw = f.read().strip()
    result = []
    for i in range(0, len(raw), 3):
        if len(raw[i:i+3]) == 3:
            val = int(raw[i:i+3])
            result.append(val if val <= 255 else val % 256)
    return bytes(result[:32])

def encrypt(plaintext: str, key: bytes) -> str:
    cipher = AES.new(key, AES.MODE_CBC, IV)
    padded = pad(plaintext.encode('utf-8'), AES.block_size)
    encrypted = cipher.encrypt(padded)
    return base64.b64encode(encrypted).decode('ascii')

def decrypt(ciphertext_b64: str, key: bytes) -> str:
    try:
        cipher = AES.new(key, AES.MODE_CBC, IV)
        encrypted = base64.b64decode(ciphertext_b64)
        decrypted = cipher.decrypt(encrypted)
        return unpad(decrypted, AES.block_size).decode('utf-8')
    except Exception as e:
        return None

def parse_log_entries():
    """Parsuje logi i wyodrebnia pary plaintext/ciphertext z datami"""
    with open(LOG_FILE, 'r', encoding='utf-8', errors='ignore') as f:
        content = f.read()
    
    entries = []
    current_entry = None
    
    # Pattern dla daty/czasu w logu
    date_pattern = re.compile(r'\[(\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2})')
    
    lines = content.split('\n')
    
    for i, line in enumerate(lines):
        # Szukaj JSON z radId lub podobnym
        if '{"radId"' in line or '{"terminalUniqueNumber"' in line:
            # Wyciagnij JSON
            json_match = re.search(r'(\{[^}]+\})', line)
            if json_match:
                # Szukaj daty w tej lub poprzednich liniach
                date_str = None
                for j in range(max(0, i-5), i+1):
                    dm = date_pattern.search(lines[j])
                    if dm:
                        date_str = dm.group(1)
                
                current_entry = {
                    'line': i,
                    'date': date_str,
                    'plaintext': json_match.group(1),
                    'ciphertext': None
                }
        
        # Szukaj Base64 (ciphertext) - dlugi string bez spacji
        elif current_entry and current_entry['ciphertext'] is None:
            b64_match = re.search(r'^([A-Za-z0-9+/]{30,}={0,2})$', line.strip())
            if b64_match:
                current_entry['ciphertext'] = b64_match.group(1)
                entries.append(current_entry)
                current_entry = None
    
    return entries

def main():
    print("=" * 70)
    print("ANALIZA LOGOW - SZUKANIE AKTUALNYCH PRZYKLADOW")
    print("=" * 70)
    print()
    
    # Data modyfikacji klucza
    key_mtime = datetime.fromtimestamp(os.path.getmtime(KEY_FILE))
    print(f"Data utworzenia klucza: {key_mtime}")
    print()
    
    key_hex = load_key_hex()
    key_3digit = load_key_3digit()
    
    print("Parsowanie logow...")
    entries = parse_log_entries()
    print(f"Znaleziono {len(entries)} par plaintext/ciphertext")
    print()
    
    # Testuj kazdy przyklad
    print("=" * 70)
    print("TESTOWANIE PRZYKLADOW:")
    print("=" * 70)
    
    hex_matches = 0
    digit_matches = 0
    
    for entry in entries:
        plaintext = entry['plaintext']
        ciphertext = entry['ciphertext']
        date = entry['date'] or "brak daty"
        
        # Proba odszyfrowania
        dec_hex = decrypt(ciphertext, key_hex)
        dec_3digit = decrypt(ciphertext, key_3digit)
        
        # Proba zaszyfrowania i porownania
        enc_hex = encrypt(plaintext, key_hex)
        enc_3digit = encrypt(plaintext, key_3digit)
        
        hex_cipher_match = (enc_hex == ciphertext)
        digit_cipher_match = (enc_3digit == ciphertext)
        
        if hex_cipher_match:
            hex_matches += 1
        if digit_cipher_match:
            digit_matches += 1
        
        print(f"\nData: {date}")
        print(f"Plaintext: {plaintext[:60]}...")
        print(f"Ciphertext: {ciphertext[:50]}...")
        
        if hex_cipher_match:
            print("  [MATCH HEX] Szyfrowanie kluczem HEX daje ten sam ciphertext!")
        if digit_cipher_match:
            print("  [MATCH 3-DIGIT] Szyfrowanie kluczem 3-DIGIT daje ten sam ciphertext!")
        
        if dec_hex and dec_hex == plaintext:
            print("  [DECRYPT HEX OK] Odszyfrowane poprawnie kluczem HEX")
        if dec_3digit and dec_3digit == plaintext:
            print("  [DECRYPT 3-DIGIT OK] Odszyfrowane poprawnie kluczem 3-DIGIT")
        
        if not (hex_cipher_match or digit_cipher_match or dec_hex or dec_3digit):
            print("  [NO MATCH] Zaden klucz nie pasowal")
    
    print()
    print("=" * 70)
    print("PODSUMOWANIE:")
    print(f"  Dopasowania HEX: {hex_matches}/{len(entries)}")
    print(f"  Dopasowania 3-DIGIT: {digit_matches}/{len(entries)}")
    print("=" * 70)
    
    # Teraz zrob wlasne szyfrowanie i pokaz co wychodzi
    print()
    print("=" * 70)
    print("GENEROWANIE NOWYCH PRZYKLADOW (aktualny klucz):")
    print("=" * 70)
    
    test_json = '{"radId": "737883797084000364990001"}'
    
    print(f"\nPlaintext: {test_json}")
    print(f"\nKlucz HEX (pierwsze 32 bajty): {key_hex.hex()}")
    print(f"Zaszyfrowane (HEX): {encrypt(test_json, key_hex)}")
    print()
    print(f"Klucz 3-DIGIT (pierwsze 32 bajty): {key_3digit.hex()}")
    print(f"Zaszyfrowane (3-DIGIT): {encrypt(test_json, key_3digit)}")

if __name__ == "__main__":
    main()
