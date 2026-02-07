#!/usr/bin/env python3
"""
Test szyfrowania AES/CBC v2 - weryfikacja round-trip i analiza logow
"""

import base64
import os
import re
from datetime import datetime

try:
    from Crypto.Cipher import AES
    from Crypto.Util.Padding import pad, unpad
except ImportError:
    print("Brak pycryptodome - zainstaluj: pip install pycryptodome")
    exit(1)

# ==================== KONFIGURACJA ====================

RAD3_DIR = r"C:\Program Files\Insoft\pcpos7\RAD3"
LOG_DIR = r"C:\Program Files\Insoft\pcpos7\Log"
KEY_FILE = os.path.join(RAD3_DIR, "rad3_cryptokey.dat")
TOKEN_FILE = os.path.join(RAD3_DIR, "rad3_token.dat")

# IV = 16 bajtow zer
IV = bytes(16)

# ==================== FUNKCJE ====================

def load_key_as_hex(filepath: str) -> bytes:
    """
    Laduje klucz z pliku jako HEX (wedlug kodu Java ahh.a)
    Kazde 2 znaki = 1 bajt hex
    """
    with open(filepath, 'r') as f:
        raw = f.read().strip()
    
    # Konwersja HEX -> bajty (tak jak w Java: Integer.valueOf(s, 16))
    full_bytes = bytes.fromhex(raw)
    
    print(f"[KEY] Plik: {filepath}")
    print(f"[KEY] Dlugosc raw: {len(raw)} znakow")
    print(f"[KEY] Dlugosc bajtow: {len(full_bytes)} bajtow")
    print(f"[KEY] Pierwsze 32 bajty (hex): {full_bytes[:32].hex()}")
    print(f"[KEY] Pierwsze 32 bajty (dec): {list(full_bytes[:32])}")
    print()
    
    return full_bytes[:32]  # AES-256

def load_key_as_3digit(filepath: str) -> bytes:
    """
    Laduje klucz jako 3-cyfrowe liczby (alternatywna interpretacja)
    Kazde 3 cyfry = 1 bajt (0-255)
    """
    with open(filepath, 'r') as f:
        raw = f.read().strip()
    
    result = []
    for i in range(0, len(raw), 3):
        if len(raw[i:i+3]) == 3:
            val = int(raw[i:i+3])
            result.append(val if val <= 255 else val % 256)
    
    return bytes(result[:32])

def encrypt(plaintext: str, key: bytes) -> str:
    """Szyfruje AES/CBC/PKCS5Padding -> Base64"""
    cipher = AES.new(key, AES.MODE_CBC, IV)
    padded = pad(plaintext.encode('utf-8'), AES.block_size)
    encrypted = cipher.encrypt(padded)
    return base64.b64encode(encrypted).decode('ascii')

def decrypt(ciphertext_b64: str, key: bytes) -> str:
    """Deszyfruje Base64 -> AES/CBC/PKCS5Padding"""
    try:
        cipher = AES.new(key, AES.MODE_CBC, IV)
        encrypted = base64.b64decode(ciphertext_b64)
        decrypted = cipher.decrypt(encrypted)
        return unpad(decrypted, AES.block_size).decode('utf-8')
    except Exception as e:
        return f"[DECRYPT ERROR: {e}]"

# ==================== TESTY ====================

def test_roundtrip(key: bytes, key_name: str):
    """Test round-trip: zaszyfruj i odszyfruj"""
    print(f"=== TEST ROUND-TRIP ({key_name}) ===")
    
    test_data = [
        '{"radId": "737883797084000364990001"}',
        '{"test": "hello"}',
        'Simple text',
    ]
    
    all_passed = True
    for plaintext in test_data:
        encrypted = encrypt(plaintext, key)
        decrypted = decrypt(encrypted, key)
        
        passed = decrypted == plaintext
        status = "[OK]" if passed else "[FAIL]"
        
        print(f"  {status} '{plaintext[:40]}...'")
        if not passed:
            print(f"       Decrypted: '{decrypted}'")
            all_passed = False
    
    print()
    return all_passed

def find_encrypted_examples_in_logs():
    """Szuka przykladow zaszyfrowanych danych w logach"""
    print("=== SZUKANIE PRZYKLADOW W LOGACH ===")
    
    log_file = os.path.join(LOG_DIR, "MPLRad3_0.log")
    if not os.path.exists(log_file):
        print(f"  Brak pliku logow: {log_file}")
        return []
    
    examples = []
    
    with open(log_file, 'r', encoding='utf-8', errors='ignore') as f:
        content = f.read()
    
    # Szukaj Base64 stringow (prawdopodobnie zaszyfrowane)
    # Base64 pattern: litery, cyfry, +, /, = na koncu
    b64_pattern = re.compile(r'([A-Za-z0-9+/]{40,}={0,2})')
    
    # Szukaj par plaintext -> ciphertext w logach
    lines = content.split('\n')
    
    for i, line in enumerate(lines):
        # Szukaj JSON ktory moze byc zaszyfrowany
        if '{"radId"' in line or '{"terminalUniqueNumber"' in line:
            # To moze byc plaintext - sprawdz nastepna linie
            if i + 1 < len(lines):
                next_line = lines[i + 1]
                match = b64_pattern.search(next_line)
                if match:
                    examples.append({
                        'plaintext_line': line.strip(),
                        'ciphertext': match.group(1),
                        'line_num': i + 1
                    })
    
    print(f"  Znaleziono {len(examples)} potencjalnych przykladow")
    for ex in examples[:3]:  # pokaz pierwsze 3
        print(f"  Linia {ex['line_num']}: {ex['ciphertext'][:50]}...")
    
    print()
    return examples

def try_decrypt_known_ciphertext(key: bytes, key_name: str):
    """Proba odszyfrowania znanego ciphertext"""
    print(f"=== PROBA ODSZYFROWANIA ZNANEGO CIPHERTEXT ({key_name}) ===")
    
    known_ciphertexts = [
        ("j2vh/TrAY8X2OiiZ2dpbWiwfAunvvufeQgMmiMnnGRFSxp5MTMCngx2sNz0uNRuj", 
         "Oczekiwany: {\"radId\": \"737883797084000364990001\"}"),
    ]
    
    for ciphertext, expected in known_ciphertexts:
        result = decrypt(ciphertext, key)
        print(f"  Ciphertext: {ciphertext[:50]}...")
        print(f"  {expected}")
        print(f"  Wynik: {result[:100] if len(result) > 100 else result}")
    
    print()

def analyze_key_file_modification():
    """Sprawdza date modyfikacji pliku klucza"""
    print("=== ANALIZA PLIKOW KLUCZA ===")
    
    for filepath in [KEY_FILE, TOKEN_FILE]:
        if os.path.exists(filepath):
            mtime = os.path.getmtime(filepath)
            mtime_str = datetime.fromtimestamp(mtime).strftime('%Y-%m-%d %H:%M:%S')
            size = os.path.getsize(filepath)
            print(f"  {os.path.basename(filepath)}: {size} bajtow, modyfikowany: {mtime_str}")
    
    print()

def compare_keys():
    """Porownuje dwie interpretacje klucza"""
    print("=== POROWNANIE INTERPRETACJI KLUCZA ===")
    
    key_hex = load_key_as_hex(KEY_FILE)
    
    print("Klucz jako HEX (pierwsze 32 bajty):")
    print(f"  {key_hex.hex()}")
    print()
    
    key_3digit = load_key_as_3digit(KEY_FILE)
    print("Klucz jako 3-cyfrowe liczby (pierwsze 32 bajty):")
    print(f"  {key_3digit.hex()}")
    print()
    
    return key_hex, key_3digit

# ==================== MAIN ====================

if __name__ == "__main__":
    print("=" * 70)
    print("WERYFIKACJA SZYFROWANIA AES/CBC/PKCS5Padding")
    print("=" * 70)
    print()
    
    # Analiza plikow
    analyze_key_file_modification()
    
    # Porownanie kluczy
    key_hex, key_3digit = compare_keys()
    
    # Test round-trip dla obu interpretacji
    print("=" * 70)
    hex_ok = test_roundtrip(key_hex, "HEX")
    digit_ok = test_roundtrip(key_3digit, "3-DIGIT")
    
    # Proba odszyfrowania znanego ciphertext
    print("=" * 70)
    try_decrypt_known_ciphertext(key_hex, "HEX")
    try_decrypt_known_ciphertext(key_3digit, "3-DIGIT")
    
    # Szukaj przykladow w logach
    print("=" * 70)
    examples = find_encrypted_examples_in_logs()
    
    # Proba odszyfrowania przykladow z logow
    if examples:
        print("=== PROBA ODSZYFROWANIA PRZYKLADOW Z LOGOW ===")
        for ex in examples[:3]:
            print(f"\nLinia {ex['line_num']}:")
            result_hex = decrypt(ex['ciphertext'], key_hex)
            result_3digit = decrypt(ex['ciphertext'], key_3digit)
            
            print(f"  HEX key: {result_hex[:80]}...")
            print(f"  3-DIGIT key: {result_3digit[:80]}...")
    
    print()
    print("=" * 70)
    print("PODSUMOWANIE:")
    print(f"  Round-trip HEX: {'OK' if hex_ok else 'FAILED'}")
    print(f"  Round-trip 3-DIGIT: {'OK' if digit_ok else 'FAILED'}")
    print()
    print("Jesli round-trip dziala, ale znany ciphertext nie pasuje,")
    print("to przyklad z dokumentacji uzywal INNEGO klucza (przed ponowna rejestracja).")
    print("=" * 70)
