import win32print
import sys
import json
import io

# === KONFIGURACJA UTF-8 ===
sys.stdin = io.TextIOWrapper(sys.stdin.buffer, encoding='utf-8')
sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8')
sys.stderr = io.TextIOWrapper(sys.stderr.buffer, encoding='utf-8')

def log(msg):
    sys.stderr.write(f"[PYTHON DIRECT] {msg}\n")
    sys.stderr.flush()

def print_direct_to_port():
    try:
        # 1. ODCZYT DANYCH
        raw_in = sys.stdin.read()
        if not raw_in: return {'success': False, 'error': 'Brak danych'}
        
        data = json.loads(raw_in)
        print_data = data.get('printData') or data
        settings = print_data.get('settings', {})
        target_name = settings.get('selectedPrinter')

        if not target_name:
            return {'success': False, 'error': 'Nie wybrano drukarki.'}

        log(f"Szukam portu dla drukarki: '{target_name}'")

        # 2. ZNAJDŹ PORT DRUKARKI (TO JEST KLUCZOWE)
        target_port = None
        printers = win32print.EnumPrinters(win32print.PRINTER_ENUM_LOCAL | win32print.PRINTER_ENUM_CONNECTIONS)
        
        for p in printers:
            # p[2] to nazwa drukarki
            if target_name.lower() in p[2].lower():
                # Pobieramy szczegóły drukarki (Level 2 daje nazwę portu)
                hPrinter = win32print.OpenPrinter(p[2])
                try:
                    info = win32print.GetPrinter(hPrinter, 2)
                    target_port = info['pPortName']
                    log(f"Znaleziono drukarkę: {p[2]}")
                    log(f"Port fizyczny: {target_port}")
                finally:
                    win32print.ClosePrinter(hPrinter)
                break
        
        if not target_port:
            return {'success': False, 'error': f"Nie udało się ustalić portu dla drukarki '{target_name}'."}

        # Jeśli port to np. "USB001", musimy użyć formatu "\\.\USB001"
        if target_port.startswith("USB"):
            # Dla USB używamy nazwy drukarki w trybie RAW, bo bezpośredni zapis do \\.\USBx jest zablokowany w nowszych Windowsach
            # Ale spróbujemy triku z "RAW_HANDLE"
            log("Wykryto port USB. Próba zapisu bezpośredniego RAW (metoda 2)...")
            return print_raw_handle(target_name)
            
        # Dla portów COM/LPT (rzadkie, ale możliwe)
        full_port_path = target_port if ":" in target_port else f"\\\\.\\{target_port}"
        
        log(f"Próba otwarcia portu: {full_port_path}")

        # 3. PAYLOAD
        payload = b'\x1b@\x1b\x74\x12\x1b\x61\x01\x1d!\x11'
        payload += "WYDRUK BEZPOSREDNI\n".encode('cp852')
        payload += b'\x1d!\x00'
        payload += "--------------------------------\n".encode('cp852')
        payload += f"Port: {target_port}\n".encode('cp852')
        payload += "Polskie znaki: A C E L N O S Z Z\n".encode('cp852')
        payload += "--------------------------------\n".encode('cp852')
        payload += b'\n\n\n\n\n\x1dV\x00'

        # 4. ZAPIS DO PLIKU (PORTU)
        with open(full_port_path, "wb") as port:
            port.write(payload)
            log("Zapisano dane do portu.")
            
        return {'success': True}

    except Exception as e:
        # Jeśli bezpośredni zapis do portu się nie uda (częste na USB w Win10/11),
        # wracamy do metody RAW_HANDLE, która jest najpewniejsza.
        log(f"Błąd zapisu do portu: {e}. Próba metody RAW HANDLE...")
        return print_raw_handle(target_name)

def print_raw_handle(printer_name):
    # Ta metoda otwiera drukarkę i wysyła bajty całkowicie omijając formatowanie stron
    try:
        hPrinter = win32print.OpenPrinter(printer_name)
        try:
            # Typ danych "RAW" jest kluczowy
            hJob = win32print.StartDocPrinter(hPrinter, 1, ("NEXUS RAW", None, "RAW"))
            win32print.StartPagePrinter(hPrinter)
            
            payload = b'\x1b@\x1b\x74\x12\x1b\x61\x01\x1d!\x11'
            payload += "METODA RAW HANDLE\n".encode('cp852')
            payload += b'\x1d!\x00'
            payload += "--------------------------------\n".encode('cp852')
            payload += "Ominieto kolejke systemowa\n".encode('cp852')
            payload += "--------------------------------\n".encode('cp852')
            payload += b'\n\n\n\n\n\x1dV\x00'
            
            win32print.WritePrinter(hPrinter, payload)
            win32print.EndPagePrinter(hPrinter)
            win32print.EndDocPrinter(hPrinter)
            log("Wysłano dane przez RAW HANDLE.")
        finally:
            win32print.ClosePrinter(hPrinter)
        return {'success': True}
    except Exception as e:
        return {'success': False, 'error': str(e)}

def print_voucher():
    """Drukuje bon rabatowy używając danych ESC/POS z JSON"""
    try:
        import base64
        
        # Odczytaj dane z argumentu lub stdin
        if len(sys.argv) >= 2:
            with open(sys.argv[1], 'r', encoding='utf-8') as f:
                raw_in = f.read()
        else:
            raw_in = sys.stdin.read()
        
        if not raw_in:
            return {'success': False, 'error': 'Brak danych'}
        
        data = json.loads(raw_in)
        printer_name = data.get('printerName')
        escpos_data_base64 = data.get('escposData')
        header_image_base64 = data.get('headerImage')
        
        if not printer_name:
            return {'success': False, 'error': 'Nie podano nazwy drukarki'}
        
        # 1. Jeśli jest obrazek nagłówka, wydrukuj go najpierw
        if header_image_base64:
            log("Drukowanie obrazka nagłówka...")
            img_result = print_image_escpos(printer_name, header_image_base64)
            if not img_result.get('success'):
                log(f"Ostrzeżenie: Nie udało się wydrukować obrazka: {img_result.get('error')}")

        if not escpos_data_base64:
            return {'success': False, 'error': 'Nie podano danych ESC/POS'}
        
        # 2. Dekoduj i wydrukuj resztę bonu
        try:
            escpos_payload = base64.b64decode(escpos_data_base64)
        except Exception as e:
            return {'success': False, 'error': f'Błąd dekodowania base64: {str(e)}'}
        
        log(f"Drukowanie bonu na drukarce: {printer_name}")
        return print_raw_handle_voucher(printer_name, escpos_payload)
        
    except Exception as e:
        log(f"Błąd drukowania bonu: {str(e)}")
        return {'success': False, 'error': str(e)}

def print_raw_handle_voucher(printer_name, escpos_payload):
    """Drukuje bon używając win32print RAW"""
    try:
        hPrinter = win32print.OpenPrinter(printer_name)
        try:
            # Typ danych "RAW" jest kluczowy
            hJob = win32print.StartDocPrinter(hPrinter, 1, ("NEXUS Voucher", None, "RAW"))
            win32print.StartPagePrinter(hPrinter)
            
            # Wyślij dane ESC/POS
            win32print.WritePrinter(hPrinter, escpos_payload)
            win32print.EndPagePrinter(hPrinter)
            win32print.EndDocPrinter(hPrinter)
            log("Bon wydrukowany pomyślnie przez RAW HANDLE.")
        finally:
            win32print.ClosePrinter(hPrinter)
        return {'success': True}
    except Exception as e:
        return {'success': False, 'error': str(e)}

def print_image_escpos(printer_name, image_base64, width_mm=58):
    """Drukuje obrazek (logo) na drukarce ESC/POS"""
    try:
        import base64
        from PIL import Image
        import io

        # 1. Dekoduj obrazek
        img_data = base64.b64decode(image_base64)
        img = Image.open(io.BytesIO(img_data))
        
        # 2. Konwertuj na czarno-biały (1-bit)
        img = img.convert('L') # Grayscale
        # Thresholding
        img = img.point(lambda x: 0 if x < 128 else 255, '1')
        
        # 3. Skaluj do szerokości drukarki (zazwyczaj 384px dla 58mm lub 576px dla 80mm)
        target_width = 384 if width_mm <= 60 else 576
        w_percent = (target_width / float(img.size[0]))
        h_size = int((float(img.size[1]) * float(w_percent)))
        img = img.resize((target_width, h_size), Image.NEAREST)
        
        # 4. Generuj komendy ESC/POS (GS v 0)
        width_bytes = (img.size[0] + 7) // 8
        height_pixels = img.size[1]
        
        # GS v 0 m xL xH yL yH d1...dk
        header = bytes([0x1D, 0x76, 0x30, 0x00, 
                       width_bytes & 0xFF, (width_bytes >> 8) & 0xFF, 
                       height_pixels & 0xFF, (height_pixels >> 8) & 0xFF])
        
        payload = bytearray(header)
        
        for y in range(height_pixels):
            for x_byte in range(width_bytes):
                byte = 0
                for bit in range(8):
                    x = x_byte * 8 + bit
                    if x < img.size[0]:
                        if img.getpixel((x, y)) == 0:
                            byte |= (1 << (7 - bit))
                payload.append(byte)
        
        # 5. Wyślij do drukarki
        return print_raw_handle_voucher(printer_name, bytes(payload))
        
    except Exception as e:
        log(f"Błąd drukowania obrazka: {str(e)}")
        return {'success': False, 'error': str(e)}

def print_drawer_open():
    """Otwiera szufladę kasową używając komendy ESC/POS"""
    try:
        import base64
        
        # Odczytaj dane z argumentu lub stdin
        if len(sys.argv) >= 2:
            with open(sys.argv[1], 'r', encoding='utf-8') as f:
                raw_in = f.read()
        else:
            raw_in = sys.stdin.read()
        
        if not raw_in:
            return {'success': False, 'error': 'Brak danych'}
        
        data = json.loads(raw_in)
        printer_name = data.get('printerName')
        escpos_data_base64 = data.get('escposData')
        
        if not printer_name:
            return {'success': False, 'error': 'Nie podano nazwy drukarki'}
        
        if not escpos_data_base64:
            return {'success': False, 'error': 'Nie podano danych ESC/POS'}
        
        # Dekoduj dane ESC/POS z base64
        try:
            escpos_payload = base64.b64decode(escpos_data_base64)
        except Exception as e:
            return {'success': False, 'error': f'Błąd dekodowania base64: {str(e)}'}
        
        log(f"Otwieranie szuflady na drukarce: {printer_name}")
        log(f"Komenda ESC/POS: {escpos_payload.hex()}")
        
        # Użyj metody RAW HANDLE (najpewniejsza)
        return print_raw_handle_drawer(printer_name, escpos_payload)
        
    except Exception as e:
        log(f"Błąd otwierania szuflady: {str(e)}")
        return {'success': False, 'error': str(e)}

def print_raw_handle_drawer(printer_name, escpos_payload):
    """Otwiera szufladę używając win32print RAW"""
    try:
        log(f"Próba otwarcia szuflady na drukarce: '{printer_name}'")
        log(f"Rozmiar komendy ESC/POS: {len(escpos_payload)} bajtów")
        
        # Sprawdź czy drukarka istnieje w systemie
        printers = win32print.EnumPrinters(win32print.PRINTER_ENUM_LOCAL | win32print.PRINTER_ENUM_CONNECTIONS)
        printer_found = False
        for p in printers:
            if printer_name.lower() in p[2].lower():
                printer_found = True
                log(f"Znaleziono drukarkę w systemie: {p[2]}")
                break
        
        if not printer_found:
            log(f"UWAGA: Drukarka '{printer_name}' nie została znaleziona w systemie, ale próbuję otworzyć...")
            log(f"Dostępne drukarki: {[p[2] for p in printers[:5]]}")  # Pokaż pierwsze 5
        
        hPrinter = win32print.OpenPrinter(printer_name)
        try:
            # Typ danych "RAW" jest kluczowy
            hJob = win32print.StartDocPrinter(hPrinter, 1, ("NEXUS Drawer Open", None, "RAW"))
            win32print.StartPagePrinter(hPrinter)
            
            # Wyślij komendę ESC/POS do otwarcia szuflady
            win32print.WritePrinter(hPrinter, escpos_payload)
            win32print.EndPagePrinter(hPrinter)
            win32print.EndDocPrinter(hPrinter)
            log("Komenda otwarcia szuflady wysłana pomyślnie przez RAW HANDLE.")
        finally:
            win32print.ClosePrinter(hPrinter)
        return {'success': True}
    except Exception as e:
        error_msg = str(e)
        log(f"Błąd otwierania szuflady: {error_msg}")
        return {'success': False, 'error': error_msg}

if __name__ == "__main__":
    try:
        # Sprawdź czy to bon (przez argument lub typ w danych)
        if len(sys.argv) >= 2:
            try:
                with open(sys.argv[1], 'r', encoding='utf-8') as f:
                    data = json.loads(f.read())
                    data_type = data.get('type')
                    if data_type == 'voucher':
                        print(json.dumps(print_voucher()))
                    elif data_type == 'drawer_open':
                        print(json.dumps(print_drawer_open()))
                    else:
                        print(json.dumps(print_direct_to_port()))
            except Exception as e:
                log(f"Błąd główny (argv): {str(e)}")
                print(json.dumps({'success': False, 'error': str(e)}))
        else:
            print(json.dumps(print_direct_to_port()))
    except Exception as e:
        log(f"KRYTYCZNY BŁĄD PYTHON: {str(e)}")
        print(json.dumps({'success': False, 'error': str(e)}))