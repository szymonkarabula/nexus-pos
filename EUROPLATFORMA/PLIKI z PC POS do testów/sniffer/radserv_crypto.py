#!/usr/bin/env python3
"""
Szyfrowanie komunikacji PC POS → RadServ

Algorytm: AES/CBC/PKCS5Padding
IV: 16 bajtów zer
Klucz: z pliku rad3_cryptokey.dat

Autor: Analiza dekompilacji dbpos.jar
Data: 21.01.2026
"""

import base64
import json
import sys
from pathlib import Path

try:
    from Crypto.Cipher import AES
    from Crypto.Util.Padding import pad, unpad
except ImportError:
    print("Instaluj: pip install pycryptodome")
    sys.exit(1)


def load_crypto_key_hex(filepath: str) -> bytes:
    """
    Ładuje klucz z pliku rad3_cryptokey.dat (format HEX)
    Konwertuje ciąg hex na bajty i bierze pierwsze 32 (AES-256) lub 16 (AES-128)
    """
    with open(filepath, 'r') as f:
        hex_string = f.read().strip()
    
    # Konwersja hex → bajty
    key_bytes = bytes.fromhex(hex_string)
    
    print(f"[INFO] Załadowano klucz: {len(hex_string)} znaków → {len(key_bytes)} bajtów")
    
    # AES wymaga 16, 24 lub 32 bajtów
    if len(key_bytes) >= 32:
        return key_bytes[:32]  # AES-256
    elif len(key_bytes) >= 24:
        return key_bytes[:24]  # AES-192
    elif len(key_bytes) >= 16:
        return key_bytes[:16]  # AES-128
    else:
        raise ValueError(f"Klucz za krótki: {len(key_bytes)} bajtów (min 16)")


def load_crypto_key_3digit(filepath: str) -> bytes:
    """
    Alternatywna interpretacja - każde 3 cyfry to jeden bajt (0-255)
    """
    with open(filepath, 'r') as f:
        content = f.read().strip()
    
    key_bytes = []
    for i in range(0, len(content), 3):
        segment = content[i:i+3]
        if len(segment) == 3:
            key_bytes.append(int(segment))
    
    key_bytes = bytes(key_bytes)
    print(f"[INFO] Załadowano klucz (3-digit): {len(content)} znaków → {len(key_bytes)} bajtów")
    
    if len(key_bytes) >= 32:
        return key_bytes[:32]
    elif len(key_bytes) >= 16:
        return key_bytes[:16]
    else:
        raise ValueError(f"Klucz za krótki: {len(key_bytes)} bajtów")


def encrypt(plaintext: str, key: bytes) -> str:
    """
    Szyfruje tekst algorytmem AES/CBC/PKCS5Padding
    
    Args:
        plaintext: Tekst do zaszyfrowania (JSON)
        key: Klucz AES (16/24/32 bajty)
    
    Returns:
        Zaszyfrowany tekst w Base64
    """
    # IV = 16 bajtów zer (jak w kodzie Java)
    iv = bytes(16)
    
    cipher = AES.new(key, AES.MODE_CBC, iv)
    
    # PKCS5/PKCS7 padding (są kompatybilne dla bloków 16B)
    padded = pad(plaintext.encode('utf-8'), AES.block_size)
    
    encrypted = cipher.encrypt(padded)
    
    return base64.b64encode(encrypted).decode('ascii')


def decrypt(ciphertext: str, key: bytes) -> str:
    """
    Deszyfruje tekst algorytmem AES/CBC/PKCS5Padding
    
    Args:
        ciphertext: Zaszyfrowany tekst w Base64
        key: Klucz AES (16/24/32 bajty)
    
    Returns:
        Odszyfrowany tekst
    """
    # IV = 16 bajtów zer
    iv = bytes(16)
    
    cipher = AES.new(key, AES.MODE_CBC, iv)
    
    encrypted = base64.b64decode(ciphertext)
    decrypted = cipher.decrypt(encrypted)
    
    # Usuń PKCS5/PKCS7 padding
    try:
        return unpad(decrypted, AES.block_size).decode('utf-8')
    except ValueError as e:
        print(f"[ERROR] Błąd padding - zły klucz lub uszkodzone dane: {e}")
        return None


def load_token(filepath: str) -> str:
    """Ładuje token JWT z pliku rad3_token.dat"""
    with open(filepath, 'r') as f:
        return f.read().strip()


def test_all_key_formats(cryptokey_path: str, ciphertext: str, expected_plaintext: str):
    """
    Testuje różne formaty klucza aby znaleźć działający
    """
    print("\n" + "="*60)
    print("TESTOWANIE RÓŻNYCH FORMATÓW KLUCZA")
    print("="*60)
    
    with open(cryptokey_path, 'r') as f:
        raw_content = f.read().strip()
    
    # Wariant 1: Hex string
    try:
        key_hex = bytes.fromhex(raw_content)
        for size in [16, 24, 32]:
            if len(key_hex) >= size:
                key = key_hex[:size]
                result = decrypt(ciphertext, key)
                if result and result == expected_plaintext:
                    print(f"✅ SUKCES! Format: HEX, rozmiar: {size}B")
                    print(f"   Klucz: {key.hex()}")
                    return key
                else:
                    print(f"❌ HEX {size}B - nie pasuje")
    except Exception as e:
        print(f"❌ HEX - błąd: {e}")
    
    # Wariant 2: 3-cyfrowe bajty
    try:
        key_3digit = []
        for i in range(0, len(raw_content), 3):
            segment = raw_content[i:i+3]
            if len(segment) == 3:
                key_3digit.append(int(segment))
        key_3digit = bytes(key_3digit)
        
        for size in [16, 24, 32]:
            if len(key_3digit) >= size:
                key = key_3digit[:size]
                result = decrypt(ciphertext, key)
                if result and result == expected_plaintext:
                    print(f"✅ SUKCES! Format: 3-DIGIT, rozmiar: {size}B")
                    print(f"   Klucz: {key.hex()}")
                    return key
                else:
                    print(f"❌ 3-DIGIT {size}B - nie pasuje")
    except Exception as e:
        print(f"❌ 3-DIGIT - błąd: {e}")
    
    # Wariant 3: ASCII bajty
    try:
        key_ascii = raw_content.encode('ascii')
        for size in [16, 24, 32]:
            if len(key_ascii) >= size:
                key = key_ascii[:size]
                result = decrypt(ciphertext, key)
                if result and result == expected_plaintext:
                    print(f"✅ SUKCES! Format: ASCII, rozmiar: {size}B")
                    print(f"   Klucz: {key.hex()}")
                    return key
                else:
                    print(f"❌ ASCII {size}B - nie pasuje")
    except Exception as e:
        print(f"❌ ASCII - błąd: {e}")
    
    print("\n⚠️ Żaden format klucza nie pasuje!")
    return None


def main():
    print("="*60)
    print("PC POS → RadServ Crypto Tool")
    print("Algorytm: AES/CBC/PKCS5Padding, IV=zeros(16)")
    print("="*60)
    
    # Ścieżki do plików
    base_path = Path(r"C:\Program Files\Insoft\pcpos7\RAD3")
    cryptokey_path = base_path / "rad3_cryptokey.dat"
    token_path = base_path / "rad3_token.dat"
    
    # Sprawdź czy pliki istnieją
    if not cryptokey_path.exists():
        print(f"[ERROR] Brak pliku: {cryptokey_path}")
        return
    
    # Załaduj token
    if token_path.exists():
        token = load_token(str(token_path))
        print(f"\n[TOKEN] {token[:50]}...")
    
    # Znany plaintext i ciphertext z logów
    known_plaintext = '{"radId": "737883797084000364990001"}'
    known_ciphertext = "j2vh/TrAY8X2OiiZ2dpbWiwfAunvvufeQgMmiMnnGRFSxp5MTMCngx2sNz0uNRuj"
    
    print(f"\n[TEST] Znany plaintext: {known_plaintext}")
    print(f"[TEST] Znany ciphertext: {known_ciphertext}")
    
    # Testuj różne formaty klucza
    working_key = test_all_key_formats(str(cryptokey_path), known_ciphertext, known_plaintext)
    
    if working_key:
        print("\n" + "="*60)
        print("ZNALEZIONO DZIAŁAJĄCY KLUCZ!")
        print("="*60)
        print(f"Klucz (hex): {working_key.hex()}")
        print(f"Rozmiar: {len(working_key)} bajtów")
        
        # Test szyfrowania
        encrypted = encrypt(known_plaintext, working_key)
        print(f"\nTest szyfrowania:")
        print(f"  Zaszyfrowane: {encrypted}")
        print(f"  Oczekiwane:   {known_ciphertext}")
        print(f"  Zgodne: {encrypted == known_ciphertext}")
    else:
        print("\n" + "="*60)
        print("NIE ZNALEZIONO DZIAŁAJĄCEGO KLUCZA")
        print("="*60)
        print("Możliwe przyczyny:")
        print("1. Klucz jest przekształcany w sposób nieokreślony")
        print("2. Plik rad3_cryptokey.dat używa innego formatu")
        print("3. RadServ generuje klucz dynamicznie")


if __name__ == "__main__":
    main()
