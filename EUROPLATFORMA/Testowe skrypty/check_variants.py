import base64
from Crypto.Cipher import AES
from Crypto.Util.Padding import pad

key_raw = '240196219089247165183064080254026053206200097078029068112115101138030223125179214079228084061134030147224022217015019102033214087165212243042062218154071089172056120139068248181042111137148212048183070129194107143062'
data = '{"radId": "737883797084000364990001"}'

# Wariant HEX
key_hex = bytes.fromhex(key_raw)[:32]
cipher_hex = AES.new(key_hex, AES.MODE_CBC, bytes(16))
enc_hex = base64.b64encode(cipher_hex.encrypt(pad(data.encode('utf-8'), 16))).decode('ascii')
print(f"HEX B64: {enc_hex}")

# Wariant 3-DIGIT
key_3dig = bytes([int(key_raw[i:i+3]) for i in range(0, 96, 3)])
cipher_3dig = AES.new(key_3dig, AES.MODE_CBC, bytes(16))
enc_3dig = base64.b64encode(cipher_3dig.encrypt(pad(data.encode('utf-8'), 16))).decode('ascii')
print(f"3DIG B64: {enc_3dig}")
