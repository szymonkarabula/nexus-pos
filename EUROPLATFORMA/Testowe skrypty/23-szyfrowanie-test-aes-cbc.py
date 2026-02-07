#!/usr/bin/env python3
"""
Test różnych interpretacji klucza z rad3_cryptokey.dat
dla algorytmu AES/CBC/PKCS5Padding

Cel: znaleźć poprawną interpretację klucza która da oczekiwany wynik
"""

import base64
import hashlib
from typing import List, Tuple

# Próbujemy zaimportować pycryptodome
try:
    from Crypto.Cipher import AES
    from Crypto.Util.Padding import pad, unpad
    CRYPTO_AVAILABLE = True
except ImportError:
    CRYPTO_AVAILABLE = False
    print("UWAGA: Brak biblioteki pycryptodome!")
    print("Zainstaluj: pip install pycryptodome")
    print()

# ==================== DANE TESTOWE ====================

# Klucz z pliku rad3_cryptokey.dat
RAW_KEY = "240196219089247165183064080254026053206200097078029068112115101138030223125179214079228084061134030147224022217015019102033214087165212243042062218154071089172056120139068248181042111137148212048183070129194107143062"

# Przykład z logów do weryfikacji
TEST_PLAINTEXT = '{"radId": "737883797084000364990001"}'
EXPECTED_CIPHERTEXT = "j2vh/TrAY8X2OiiZ2dpbWiwfAunvvufeQgMmiMnnGRFSxp5MTMCngx2sNz0uNRuj"

# IV = 16 bajtów zer (z dekompilacji Java)
IV = bytes(16)

# ==================== FUNKCJE KONWERSJI KLUCZA ====================

def key_as_3digit_numbers(raw: str, num_bytes: int = 32) -> bytes:
    """
    Interpretacja: każde 3 cyfry to jedna liczba 0-255 = jeden bajt
    np. "240196219..." -> [240, 196, 219, ...]
    """
    result = []
    for i in range(0, len(raw), 3):
        if len(raw[i:i+3]) == 3:
            val = int(raw[i:i+3])
            if val > 255:
                # Jeśli wartość > 255, może to nie jest poprawna interpretacja
                val = val % 256  # lub możemy zwrócić None
            result.append(val)
    return bytes(result[:num_bytes])

def key_as_hex(raw: str, num_bytes: int = 32) -> bytes:
    """
    Interpretacja: string hex (każde 2 znaki = 1 bajt)
    np. "240196..." -> bytes.fromhex("240196...")
    """
    try:
        full = bytes.fromhex(raw)
        return full[:num_bytes]
    except ValueError:
        return None

def key_as_3digit_then_hash_md5(raw: str) -> bytes:
    """
    Interpretacja: 3-cyfrowe liczby, potem MD5 hash (16 bajtów)
    """
    key_bytes = key_as_3digit_numbers(raw, 72)  # wszystkie bajty
    return hashlib.md5(key_bytes).digest()

def key_as_3digit_then_hash_sha256(raw: str) -> bytes:
    """
    Interpretacja: 3-cyfrowe liczby, potem SHA-256 hash (32 bajty)
    """
    key_bytes = key_as_3digit_numbers(raw, 72)
    return hashlib.sha256(key_bytes).digest()

def key_as_raw_string_md5(raw: str) -> bytes:
    """
    Interpretacja: surowy string -> MD5
    """
    return hashlib.md5(raw.encode('utf-8')).digest()

def key_as_raw_string_sha256(raw: str) -> bytes:
    """
    Interpretacja: surowy string -> SHA-256
    """
    return hashlib.sha256(raw.encode('utf-8')).digest()

def key_reversed_3digit(raw: str, num_bytes: int = 32) -> bytes:
    """
    Interpretacja: 3-cyfrowe liczby, odwrócona kolejność
    """
    key = key_as_3digit_numbers(raw, 72)
    return bytes(reversed(key))[:num_bytes]

def key_as_decimal_pairs(raw: str, num_bytes: int = 32) -> bytes:
    """
    Interpretacja: każde 2 cyfry to liczba 0-99
    """
    result = []
    for i in range(0, len(raw), 2):
        if len(raw[i:i+2]) == 2:
            result.append(int(raw[i:i+2]))
    return bytes(result[:num_bytes])

# ==================== FUNKCJE SZYFROWANIA ====================

def encrypt_aes_cbc(plaintext: str, key: bytes) -> str:
    """Szyfruje AES/CBC/PKCS5Padding, zwraca Base64"""
    if not CRYPTO_AVAILABLE:
        return None
    
    if key is None or len(key) not in [16, 24, 32]:
        return None
    
    try:
        cipher = AES.new(key, AES.MODE_CBC, IV)
        padded = pad(plaintext.encode('utf-8'), AES.block_size)
        encrypted = cipher.encrypt(padded)
        return base64.b64encode(encrypted).decode('ascii')
    except Exception as e:
        return f"ERROR: {e}"

def decrypt_aes_cbc(ciphertext_b64: str, key: bytes) -> str:
    """Deszyfruje AES/CBC/PKCS5Padding"""
    if not CRYPTO_AVAILABLE:
        return None
    
    if key is None or len(key) not in [16, 24, 32]:
        return None
    
    try:
        cipher = AES.new(key, AES.MODE_CBC, IV)
        encrypted = base64.b64decode(ciphertext_b64)
        decrypted = cipher.decrypt(encrypted)
        return unpad(decrypted, AES.block_size).decode('utf-8')
    except Exception as e:
        return f"ERROR: {e}"

# ==================== TESTY ====================

def run_tests():
    print("=" * 70)
    print("TEST INTERPRETACJI KLUCZA rad3_cryptokey.dat")
    print("=" * 70)
    print()
    print(f"Klucz surowy: {RAW_KEY[:50]}... (długość: {len(RAW_KEY)} znaków)")
    print(f"Plaintext:    {TEST_PLAINTEXT}")
    print(f"Oczekiwany:   {EXPECTED_CIPHERTEXT}")
    print()
    
    # Lista wariantów do przetestowania
    variants: List[Tuple[str, bytes]] = [
        # Wariant 1: 3-cyfrowe liczby
        ("3-cyfrowe liczby -> 32 bajty (AES-256)", key_as_3digit_numbers(RAW_KEY, 32)),
        ("3-cyfrowe liczby -> 16 bajtów (AES-128)", key_as_3digit_numbers(RAW_KEY, 16)),
        ("3-cyfrowe liczby -> 24 bajty (AES-192)", key_as_3digit_numbers(RAW_KEY, 24)),
        
        # Wariant 2: Hex
        ("Hex string -> 32 bajty", key_as_hex(RAW_KEY, 32)),
        ("Hex string -> 16 bajtów", key_as_hex(RAW_KEY, 16)),
        
        # Wariant 3: Hash
        ("3-cyfrowe -> MD5 (16 bajtów)", key_as_3digit_then_hash_md5(RAW_KEY)),
        ("3-cyfrowe -> SHA-256 (32 bajty)", key_as_3digit_then_hash_sha256(RAW_KEY)),
        ("Raw string -> MD5", key_as_raw_string_md5(RAW_KEY)),
        ("Raw string -> SHA-256", key_as_raw_string_sha256(RAW_KEY)),
        
        # Wariant 4: Odwrócone
        ("3-cyfrowe odwrócone -> 32 bajty", key_reversed_3digit(RAW_KEY, 32)),
        ("3-cyfrowe odwrócone -> 16 bajtów", key_reversed_3digit(RAW_KEY, 16)),
        
        # Wariant 5: Pary dziesiętne
        ("Pary dziesiętne -> 32 bajty", key_as_decimal_pairs(RAW_KEY, 32)),
        ("Pary dziesiętne -> 16 bajtów", key_as_decimal_pairs(RAW_KEY, 16)),
    ]
    
    print("-" * 70)
    print("WYNIKI SZYFROWANIA:")
    print("-" * 70)
    
    found_match = False
    
    for name, key in variants:
        if key is None:
            print(f"\n{name}:")
            print(f"  Klucz: NIEPRAWIDŁOWY FORMAT")
            continue
        
        result = encrypt_aes_cbc(TEST_PLAINTEXT, key)
        
        print(f"\n{name}:")
        print(f"  Klucz (hex): {key.hex()[:64]}{'...' if len(key.hex()) > 64 else ''}")
        print(f"  Klucz (długość): {len(key)} bajtów")
        
        if result is None:
            print(f"  Wynik: BRAK BIBLIOTEKI CRYPTO")
        elif result.startswith("ERROR"):
            print(f"  Wynik: {result}")
        else:
            match = "[MATCH] DOPASOWANIE!" if result == EXPECTED_CIPHERTEXT else ""
            print(f"  Wynik: {result[:60]}...")
            if match:
                print(f"  {match}")
                found_match = True
    
    print()
    print("=" * 70)
    
    if found_match:
        print("SUKCES! Znaleziono poprawną interpretację klucza!")
    else:
        print("Żaden wariant nie dał oczekiwanego wyniku.")
        print()
        print("Możliwe przyczyny:")
        print("1. Klucz jest transformowany w sposób którego nie przewidzieliśmy")
        print("2. Przykład z logów używa innego klucza")
        print("3. Jest dodatkowa transformacja (np. XOR, konkatenacja)")
        print()
        print("Próba odwrotna - odszyfrowanie oczekiwanego ciphertext:")
        print("-" * 70)
        
        for name, key in variants[:5]:  # testujemy tylko kilka wariantów
            if key is None:
                continue
            result = decrypt_aes_cbc(EXPECTED_CIPHERTEXT, key)
            if result and not result.startswith("ERROR"):
                print(f"\n{name}:")
                print(f"  Odszyfrowane: {result}")
    
    print("=" * 70)

# ==================== ANALIZA SZCZEGÓŁOWA ====================

def analyze_key():
    """Szczegółowa analiza klucza"""
    print()
    print("=" * 70)
    print("SZCZEGÓŁOWA ANALIZA KLUCZA")
    print("=" * 70)
    print()
    
    print(f"Długość surowego klucza: {len(RAW_KEY)} znaków")
    print(f"216 / 3 = {216/3} (liczby 3-cyfrowe)")
    print(f"216 / 2 = {216/2} (pary hex)")
    print()
    
    # Interpretacja jako 3-cyfrowe liczby
    print("Interpretacja jako 3-cyfrowe liczby (0-255):")
    nums = []
    for i in range(0, len(RAW_KEY), 3):
        if len(RAW_KEY[i:i+3]) == 3:
            nums.append(int(RAW_KEY[i:i+3]))
    
    print(f"  Liczba wartości: {len(nums)}")
    print(f"  Pierwsze 10: {nums[:10]}")
    print(f"  Wartości > 255: {[n for n in nums if n > 255]}")
    
    # Sprawdźmy czy wszystkie wartości są <= 255
    invalid = [n for n in nums if n > 255]
    if invalid:
        print(f"  UWAGA: {len(invalid)} wartości przekracza 255!")
        print(f"  Wartości: {invalid}")
    else:
        print(f"  [OK] Wszystkie wartosci sa w zakresie 0-255")
    
    print()
    
    # Bajtowa reprezentacja (pierwsze 32)
    key_32 = key_as_3digit_numbers(RAW_KEY, 32)
    print(f"Klucz jako 32 bajty (hex): {key_32.hex()}")
    print(f"Klucz jako bajty: {list(key_32)}")

# ==================== MAIN ====================

if __name__ == "__main__":
    if not CRYPTO_AVAILABLE:
        print("Instaluję wymagane biblioteki...")
        import subprocess
        subprocess.run(["pip", "install", "pycryptodome"], check=True)
        print()
        from Crypto.Cipher import AES
        from Crypto.Util.Padding import pad, unpad
        CRYPTO_AVAILABLE = True
    
    analyze_key()
    print()
    run_tests()
