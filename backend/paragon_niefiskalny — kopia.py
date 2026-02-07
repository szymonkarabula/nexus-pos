import win32print
import datetime
import random
import string
import os
import math

# Importy do obsługi grafiki (wymagane: pip install Pillow)
from PIL import Image, ImageDraw, ImageFont, ImageOps

class ReceiptBuilder:
    def __init__(self, width=48): # Domyślna szerokość dla drukarek 80mm to często 42-48 znaków
        self.width = width
        self.buffer = b""
        
        # === KOMENDY ESC/POS ===
        self.CMD_INIT = b'\x1b@'
        
        # Naprawa polskich znaków (CP852 - standard w Polsce dla drukarek termicznych)
        self.CMD_OFF_CHINESE = b'\x1c\x2e'
        self.CMD_CODEPAGE_852 = b'\x1bt\x12' 
        
        # KOMENDY ODSTĘPÓW
        self.CMD_SPACING_DEFAULT = b'\x1b2'   # Normalny odstęp
        self.CMD_SPACING_TIGHT = b'\x1b3\x14' # Ciasny odstęp
        
        # Wyrównanie
        self.CMD_ALIGN_LEFT = b'\x1ba\x00'
        self.CMD_ALIGN_CENTER = b'\x1ba\x01'
        self.CMD_ALIGN_RIGHT = b'\x1ba\x02'
        
        # Pogrubienie
        self.CMD_BOLD_ON = b'\x1bE\x01'
        self.CMD_BOLD_OFF = b'\x1bE\x00'
        
        # Rozmiary czcionek
        self.CMD_SIZE_NORMAL = b'\x1d!\x00'
        self.CMD_SIZE_LARGE = b'\x1d!\x11'    # Podwójna wysokość i szerokość
        self.CMD_SIZE_TALL = b'\x1d!\x01'     # Podwójna wysokość (dla SUMA PLN)
        self.CMD_SIZE_SMALL = b'\x1bM\x01'    # Mała czcionka (Font B - opcjonalne)
        self.CMD_SIZE_STD = b'\x1bM\x00'      # Standardowa czcionka (Font A)

        self.CMD_CUT = b'\x1dV\x00'
        self.CMD_LF = b'\n'

        # Inicjalizacja drukarki
        self.buffer += self.CMD_INIT
        self.buffer += self.CMD_OFF_CHINESE
        self.buffer += self.CMD_CODEPAGE_852
        self.buffer += self.CMD_SPACING_DEFAULT 

    def _encode(self, text):
        """Koduje tekst do CP852, zamieniając znaki nieobsługiwane."""
        try:
            return str(text).encode('cp852')
        except UnicodeEncodeError:
            # Fallback: usuń ogonki jeśli drukarka nie ma CP852 (chociaż powinna mieć)
            trans_table = str.maketrans("ąśżźćńłóęĄŚŻŹĆŃŁÓĘ", "aszzcnloeASZZCNLOE")
            return str(text).translate(trans_table).encode('ascii', 'ignore')

    def add_raw(self, data):
        self.buffer += data

    def add_text(self, text, align='left', bold=False, size='normal'):
        """Dodaje linię tekstu z formatowaniem."""
        if align == 'center': self.buffer += self.CMD_ALIGN_CENTER
        elif align == 'right': self.buffer += self.CMD_ALIGN_RIGHT
        else: self.buffer += self.CMD_ALIGN_LEFT

        if bold: self.buffer += self.CMD_BOLD_ON
        else: self.buffer += self.CMD_BOLD_OFF
        
        if size == 'large': self.buffer += self.CMD_SIZE_LARGE
        elif size == 'tall': self.buffer += self.CMD_SIZE_TALL
        else: self.buffer += self.CMD_SIZE_NORMAL

        self.buffer += self._encode(text)
        self.buffer += self.CMD_LF
        
        # Reset formatowania po linii
        self.buffer += self.CMD_SIZE_NORMAL
        self.buffer += self.CMD_BOLD_OFF
        self.buffer += self.CMD_ALIGN_LEFT

    def add_line(self, left, right, bold=False, pad_char=" "):
        """Dodaje linię 'Lewa strona ..... Prawa strona'."""
        self.buffer += self.CMD_ALIGN_LEFT
        self.buffer += self.CMD_SIZE_NORMAL
        
        if bold: self.buffer += self.CMD_BOLD_ON
        else: self.buffer += self.CMD_BOLD_OFF

        left_str = str(left)
        right_str = str(right)
        spaces = self.width - len(left_str) - len(right_str)
        if spaces < 0: spaces = 0
        
        line = left_str + (pad_char * spaces) + right_str
        self.buffer += self._encode(line)
        self.buffer += self.CMD_LF
        self.buffer += self.CMD_BOLD_OFF

    def add_product_line(self, name, qty, price, total, vat_letter):
        """Formatowanie linii produktu zgodne z JS."""
        self.buffer += self.CMD_ALIGN_LEFT
        self.buffer += self.CMD_BOLD_OFF
        self.buffer += self.CMD_SIZE_NORMAL

        # Stałe szerokości z JS
        NAME_MAX_WIDTH = 20
        QTY_PRICE_WIDTH = 12
        
        # Formatowanie nazwy
        name_part = name.upper()
        if len(name_part) > NAME_MAX_WIDTH:
            name_part = name_part[:NAME_MAX_WIDTH-1] + "."
        
        # Formatowanie ilości i ceny: "1*12.34"
        # Używamy formatowania z kropką, potem zamiana na przecinek (standard PL)
        qty_price_part = f"{qty}*{price:.2f}"
        
        total_part = f"{total:.2f}{vat_letter}"
        
        name_padded = name_part.ljust(NAME_MAX_WIDTH)
        qty_price_padded = qty_price_part.ljust(QTY_PRICE_WIDTH)
        
        left_side = f"{name_padded}  {qty_price_padded}"
        
        spaces = self.width - len(left_side) - len(total_part)
        if spaces < 0: spaces = 0
        
        line = left_side + (" " * spaces) + total_part
        self.buffer += self._encode(line)
        self.buffer += self.CMD_LF

    def add_separator(self):
        """Cienka linia przerywana."""
        self.buffer += self.CMD_SPACING_TIGHT
        self.buffer += self.CMD_ALIGN_LEFT
        self.buffer += self._encode("-" * self.width)
        self.buffer += self.CMD_LF
        self.buffer += self.CMD_SPACING_DEFAULT

    # =================================================================
    # FUNKCJA HYBRYDOWA: OBRAZEK + TEKST (BGO) - ZACHOWANA ORYGINALNA
    # =================================================================
    def add_bgo_image_row(self, logo_path, number_text, line_height=21, font_size=15, text_scale_x=1.0):
        self.buffer += self.CMD_ALIGN_CENTER
        try:
            if not os.path.exists(logo_path):
                # Fallback tekstowy
                self.add_text(number_text, align='center')
                return

            logo = Image.open(logo_path).convert('RGBA')
            
            CANVAS_WIDTH = 550 # Zwiększone dla bezpieczeństwa przy szerokich drukarkach
            target_height = line_height 
            
            aspect_ratio = logo.width / logo.height
            target_logo_width = int(target_height * aspect_ratio)
            logo = logo.resize((target_logo_width, target_height), Image.Resampling.LANCZOS)
            
            try:
                font = ImageFont.truetype("arial.ttf", font_size)
            except:
                font = ImageFont.load_default()

            text_bbox = font.getbbox(number_text)
            original_text_width = text_bbox[2] - text_bbox[0]
            text_height_actual = text_bbox[3] - text_bbox[1]
            
            temp_txt_img = Image.new('RGBA', (original_text_width, text_height_actual + 10), (255, 255, 255, 0))
            temp_draw = ImageDraw.Draw(temp_txt_img)
            temp_draw.text((0, 0), number_text, font=font, fill=(0, 0, 0))
            
            new_text_width = int(original_text_width * text_scale_x)
            if new_text_width < 1: new_text_width = 1
            
            compressed_txt_img = temp_txt_img.resize((new_text_width, temp_txt_img.height), Image.Resampling.LANCZOS)

            canvas = Image.new('RGB', (CANVAS_WIDTH, target_height), "white")

            SPACING = 8 
            total_content_width = target_logo_width + SPACING + new_text_width
            start_x = (CANVAS_WIDTH - total_content_width) // 2
            
            if logo_path.endswith('.png'):
                 canvas.paste(logo, (start_x, 0), logo)
            else:
                 canvas.paste(logo, (start_x, 0))
            
            text_y = (target_height - text_height_actual) // 2 - 3
            canvas.paste(compressed_txt_img, (start_x + target_logo_width + SPACING, text_y), compressed_txt_img)

            raster_data = self._convert_image_to_escpos(canvas)
            self.buffer += raster_data
            self.buffer += self.CMD_LF

        except Exception as e:
            print(f"[BŁĄD GRAFIKI] {e}")
            self.add_text(number_text, align='center')

    def _convert_image_to_escpos(self, img_original):
        img = img_original.convert('L')
        img = ImageOps.invert(img) 
        img = img.convert('1')    
        
        width, height = img.size
        x_bytes = (width + 7) // 8
        
        header = b'\x1d\x76\x30\x00'
        header += bytes([x_bytes % 256, x_bytes // 256])
        header += bytes([height % 256, height // 256])
        
        pixels = img.tobytes()
        return header + pixels

    def feed(self, lines=1):
        self.buffer += self.CMD_LF * lines

    def cut(self):
        self.feed(4) 
        self.buffer += self.CMD_CUT

    def get_raw_data(self):
        return self.buffer


# ==============================================================================
# GŁÓWNA FUNKCJA DRUKUJĄCA (ODPOWIEDNIK EXPORTS.PRINT Z JS)
# ==============================================================================
def print_receipt(print_data, db_connection=None, counters=None):
    """
    Główna funkcja generująca paragon.
    :param print_data: Słownik z danymi (transaction, settings) identyczny jak w JS.
    :param db_connection: Opcjonalne połączenie do bazy (jeśli chcesz zapisywać w Pythonie).
    :param counters: Słownik z licznikami {'receiptCounter': int, 'fiscalReceiptCounter': int}.
    """
    
    # 1. Walidacja danych
    if not print_data or 'transaction' not in print_data or 'settings' not in print_data:
        return {'success': False, 'error': 'Niekompletne dane do wydruku.'}

    transaction = print_data['transaction']
    settings = print_data['settings']
    
    # Ustalenie szerokości wydruku (Domyślnie 44 znaki, typowe dla 80mm przy standardowej czcionce)
    # W JS było: settings.printWidth || 44
    RECEIPT_WIDTH = settings.get('printWidth', 44) 
    
    # Inicjalizacja Buildera
    builder = ReceiptBuilder(width=RECEIPT_WIDTH)

    # === LOGIKA WYBORU DRUKARKI I TYPU PARAGONU (Z JS) ===
    is_fiscal = transaction.get('isFiscal', False)
    
    printer_name = settings.get('fiscal', {}).get('fiscalPrinter') if is_fiscal else settings.get('selectedPrinter')
    
    if is_fiscal:
        title_text = "KOREKTA DO PARAGONU" if transaction.get('originalTxId') else "PARAGON FISKALNY"
    else:
        title_text = "PARAGON NIEOFISKALNY"

    if not printer_name:
        error_msg = 'Nie wybrano drukarki fiskalnej.' if is_fiscal else 'Nie wybrano drukarki paragonowej.'
        return {'success': False, 'error': error_msg}

    # === OBSŁUGA LICZNIKÓW ===
    # W Pythonie zakładamy, że liczniki przychodzą już albo zaktualizowane, albo musimy je zaktualizować
    # Tutaj symulujemy inkrementację lokalną dla wydruku, jak w JS
    if counters:
        current_receipt_num = counters['receiptCounter'] + 1
        current_fiscal_num = counters['fiscalReceiptCounter'] + 1 if is_fiscal else counters['fiscalReceiptCounter']
    else:
        # Fallback jeśli nie podano liczników
        current_receipt_num = 1
        current_fiscal_num = 1
    
    receipt_number_str = f"W{str(current_receipt_num).zfill(3)}"
    
    primary_identifier = f"F{str(current_fiscal_num).zfill(5)}" if is_fiscal else receipt_number_str

    # Logowanie jak w JS
    print(f"[PYTHON PRINT] Generowanie: ID #{primary_identifier}, Wydruk #{receipt_number_str}")

    # === DANE FIRMY (Z Settings lub Default) ===
    fiscal_settings = settings.get('fiscal', {})
    company_data = fiscal_settings.get('companyData', {
        'name': 'DOMYŚLNA NAZWA FIRMY',
        'owner': 'Domyślny Właściciel',
        'address': 'Domyślny Adres 123, 00-000 Miasto',
        'nip': '000-000-00-00',
        'bdo': '000000000',
        'bgoNumber': 'EAH 000000000'
    })

    # Formatowanie dat
    ts = datetime.datetime.fromisoformat(transaction['timestamp'].replace('Z', '+00:00'))
    date_str = ts.strftime("%Y-%m-%d")
    time_str = ts.strftime("%H:%M")

    # ====================================
    # BUDOWANIE TREŚCI PARAGONU
    # ====================================

    # 1. Nagłówek
    builder.add_text(company_data.get('name', ''), align='center', bold=False)
    builder.add_text(company_data.get('owner', ''), align='center')
    builder.add_text(company_data.get('address', ''), align='center')
    
    if company_data.get('bdo'):
         builder.add_text(company_data.get('bdo', ''), align='center')

    builder.add_line(f"NIP: {company_data.get('nip', '')}", "")
    builder.add_line(date_str, receipt_number_str) # Data po lewej, numer W... po prawej

    builder.add_separator()
    builder.add_text(title_text, align='center', bold=True, size='large') # Powiększony tytuł
    
    if transaction.get('originalTxId'):
        builder.add_text(f"ORYGINAŁ: {transaction['originalTxId']}", align='center', bold=True)
        
    builder.add_separator()

    # 2. Pozycje Paragonu (Pętla JS przeniesiona do Pythona)
    vat_letters = {'23.00': 'A', '8.00': 'B', '5.00': 'C', '0.00': 'D'}
    vat_summary = {}
    total_discount_value = 0.0
    total_surcharge_value = 0.0

    for item in transaction['items']:
        p = item['product']
        # Cena Brutto Kalkulowana (JS: Cena_Brutto_Calculated)
        price_gross_final = float(p.get('Cena_Brutto_Calculated', p.get('Cena_Detaliczna', 0)))
        item_total_gross_final = item['quantity'] * price_gross_final
        
        # Sprawdzenie czy to kaucja/zwrot
        is_special = p.get('is_deposit_item', False) or item.get('is_return_item', False)
        
        if not is_special:
            vat_rate_float = float(p.get('Stawka_VAT', 23))
            vat_rate_key = f"{vat_rate_float:.2f}"
            vat_letter = vat_letters.get(vat_rate_key, 'E')
            
            # --- Logika Modyfikacji (Rabaty/Narzuty) ---
            if item.get('original_brutto_price') is not None:
                orig_price = float(item['original_brutto_price'])
                orig_total = orig_price * item['quantity']
                
                # A) Wyświetl cenę oryginalną
                builder.add_product_line(p['Nazwa'], item['quantity'], orig_price, orig_total, vat_letter)
                
                # B) Oblicz różnicę
                diff = item_total_gross_final - orig_total
                mod_type = "RABAT" if item.get('modification_type') == 'discount' else "NARZUT"
                mod_val = item.get('modification_value', '')
                
                # C) Wyświetl linię korekty (wcięta)
                # "  RABAT (10%) -5.00" ......... "45.00"
                left_text = f"  {mod_type} ({mod_val}) {diff:.2f}"
                right_text = f"{item_total_gross_final:.2f}"
                builder.add_line(left_text, right_text)
                
                # Sumowanie
                if item.get('modification_type') == 'discount':
                    total_discount_value += abs(diff)
                elif item.get('modification_type') == 'surcharge':
                    total_surcharge_value += diff
            else:
                # Standardowa pozycja
                builder.add_product_line(p['Nazwa'], item['quantity'], price_gross_final, item_total_gross_final, vat_letter)

            # --- Obliczenia VAT (Naprawiona logika z JS) ---
            # 1. Netto dla całej pozycji
            price_net = float(p.get('Cena_Detaliczna', 0)) # Zakładamy że Cena_Detaliczna to baza netto lub brutto w zależności od systemu, 
                                                           # ale w JS było: totalItemNet = quantity * Cena_Detaliczna. 
                                                           # UPEWNIJ SIĘ CZY Cena_Detaliczna TO NETTO W TWOIM SYSTEMIE. 
                                                           # Jeśli JS tak liczył, to Python też tak musi.
            
            # UWAGA: W kodzie JS było: totalItemNet = item.quantity * item.product.Cena_Detaliczna;
            # A potem: vatAmount = totalItemNet * (vatRate / 100); 
            # To sugeruje, że Cena_Detaliczna to cena NETTO.
            
            total_item_net = item['quantity'] * price_net
            vat_amount = total_item_net * (vat_rate_float / 100.0)
            
            # Agregacja
            if vat_rate_key not in vat_summary:
                vat_summary[vat_rate_key] = {'gross': 0.0, 'vat': 0.0, 'letter': vat_letter, 'rate': vat_rate_key}
            
            vat_summary[vat_rate_key]['gross'] += item_total_gross_final
            vat_summary[vat_rate_key]['vat'] += vat_amount

        else:
            # Kaucje / Zwroty
            display_name = p['Nazwa'].upper()
            builder.add_line(display_name, f"{item_total_gross_final:.2f}")

    builder.add_separator()

    # 3. Sumy
    total_amount = float(transaction['totalAmount'])
    
    # RAZEM (Powiększone, pogrubione)
    # Używamy formatu "RAZEM" na lewo, kwota na prawo
    # Sztuczka ze spacjami w add_line działa, ale dla dużej czcionki lepiej użyć custom formatowania
    builder.buffer += builder.CMD_ALIGN_LEFT
    builder.buffer += builder.CMD_BOLD_ON
    builder.buffer += builder.CMD_SIZE_TALL # Podwójna wysokość dla widoczności
    
    left_str = "RAZEM"
    right_str = f"PLN {total_amount:.2f}"
    # Obliczanie spacji dla dużej czcionki jest trudniejsze, robimy prosty padding
    # Zakładamy, że przy podwójnej wysokości szerokość jest ta sama (chyba że CMD_SIZE_LARGE)
    # Tu użyłem SIZE_TALL (sama wysokość), więc szerokość znaków jest standardowa.
    spaces = RECEIPT_WIDTH - len(left_str) - len(right_str)
    builder.buffer += builder._encode(left_str + " " * max(0, spaces) + right_str)
    builder.buffer += builder.CMD_LF
    builder.buffer += builder.CMD_SIZE_NORMAL # Reset
    builder.buffer += builder.CMD_BOLD_OFF

    # Informacje o rabatach pod sumą
    if total_discount_value > 0.005:
        builder.add_line("W TYM RABATY", f"-{total_discount_value:.2f}")
    if total_surcharge_value > 0.005:
        builder.add_line("W TYM NARZUTY", f"+{total_surcharge_value:.2f}")

    builder.add_separator()

    # 4. Podsumowanie VAT
    # Sortowanie po literze A, B, C...
    sorted_vats = sorted(vat_summary.values(), key=lambda x: x['letter'])
    total_vat_all = 0.0
    
    for s in sorted_vats:
        # Format: "SP.OP. A     100.00 PTU 23%          23.00"
        # Lewa część: "SP.OP. A"
        left_part = f"SP.OP. {s['letter']}".ljust(10) 
        
        # Środek: Kwota Brutto + stawka
        middle_part = f"{s['gross']:.2f} PTU {float(s['rate']):.0f}%"
        
        combined_left = left_part + middle_part
        vat_val_str = f"{s['vat']:.2f}"
        
        builder.add_line(combined_left, vat_val_str)
        total_vat_all += s['vat']
        
    builder.add_line("SUMA PTU", f"{total_vat_all:.2f}")
    
    builder.add_separator()
    
    # 5. Stopka Płatności (Duża czcionka dla SUMA PLN)
    builder.buffer += builder.CMD_BOLD_ON
    builder.buffer += builder.CMD_SIZE_LARGE # Duże litery
    builder.buffer += builder.CMD_ALIGN_LEFT
    
    # Ręczne wyrównanie dla dużej czcionki (szerokość linii efektywnie o połowę mniejsza)
    effective_width = RECEIPT_WIDTH // 2
    txt_left = "SUMA PLN"
    txt_right = f"{total_amount:.2f}"
    spc = effective_width - len(txt_left) - len(txt_right)
    builder.buffer += builder._encode(txt_left + " " * max(0, spc) + txt_right)
    builder.buffer += builder.CMD_LF
    
    builder.buffer += builder.CMD_SIZE_NORMAL
    builder.buffer += builder.CMD_BOLD_OFF
    
    builder.add_separator()
    
    if transaction.get('nip'):
        builder.add_text("NIP NABYWCY:", align='center', bold=True)
        builder.add_text(transaction['nip'], align='center', bold=True)

    # 6. Identyfikatory stopki
    # Kasjer - tylko imię
    cashier_full = transaction.get('cashierName', 'Kasjer')
    cashier_first = cashier_full.split(' ')[0]
    
    footer_identifier = ""
    if is_fiscal:
        footer_identifier = f"{primary_identifier} / {receipt_number_str}"
    else:
        non_fiscal_num = transaction.get('nonFiscalReceiptNumber', 0)
        footer_identifier = f"F{str(non_fiscal_num).zfill(4)}"
    
    # Linia: ID #Kasjer ............. Czas
    left_foot = f"{footer_identifier} #{cashier_first}"
    builder.add_line(left_foot, time_str)
    
    builder.add_separator()
    
    # 7. Szczegóły płatności (Mix lub Single)
    pd = transaction['paymentDetails']
    
    if pd.get('paymentType') == 'mix':
        builder.add_text("PŁATNOŚCI CZĘŚCIOWE:", align='left')
        for method in pd.get('methods', []):
            label = "Inne:"
            t = method.get('type')
            if t == 'cash': label = "Gotówka:"
            elif t == 'card': label = "Karta:"
            elif t == 'eur': label = "EURO:"
            elif t == 'usd': label = "USD:"
            
            amt = float(method.get('amount', 0))
            builder.add_line(f"  {label}", f"{amt:.2f}")
    else:
        pt = pd.get('paymentType', 'cash')
        label = "Gotówka:"
        if pt == 'card': label = "Karta:"
        elif pt == 'eur': label = "EURO:"
        elif pt == 'usd': label = "USD:"
        
        rec = float(pd.get('amountReceived', 0))
        builder.add_line(label, f"{rec:.2f}")

    # Reszta
    change_given = float(pd.get('changeGiven', 0))
    if change_given > 0.005:
        builder.add_line("Reszta:", f"{change_given:.2f}")
        
    builder.add_separator()
    
    # 8. Random Hash
    # Generowanie w Pythonie:
    random_hash = ''.join(random.choices(string.ascii_uppercase + string.digits, k=38))
    builder.add_text(random_hash, align='center', size='small') # Mniejsza czcionka dla hasha
    
    # 9. LOGO + EAH (Kluczowa sekcja - BGO)
    # Pobieramy numer z company_data
    raw_bgo = company_data.get('bgoNumber', 'EAH 000000')
    # Filtrujemy tylko cyfry, aby odtworzyć format EAH XXXXX
    digits_only = ''.join(filter(str.isdigit, raw_bgo))
    final_bgo_text = f"EAH {digits_only}"
    
    # Ścieżka do logo - zakładamy, że plik 'logo_eah.jpg' leży obok skryptu
    # Jeśli w JS był Base64, tutaj musimy mieć plik. 
    # Zakładam, że masz plik 'logo_eah.jpg' w katalogu roboczym.
    logo_path = os.path.join(os.getcwd(), "logo_eah.jpg")
    
    # === WYWOŁANIE FUNKCJI GRAFICZNEJ Z DOKŁADNYMI PARAMETRAMI Z ZAMÓWIENIA ===
    builder.add_bgo_image_row(
        logo_path=logo_path,
        number_text=final_bgo_text,
        line_height=21,       # WYMAGANE
        font_size=25,         # WYMAGANE
        text_scale_x=0.87     # WYMAGANE
    )
    # ==========================================================================

    builder.add_separator()
    builder.add_text("dziękujemy i zapraszamy ponownie", align='center')
    
    builder.cut() # Ucięcie papieru

    # === WYSYŁKA NA DRUKARKĘ USB ===
    try:
        hPrinter = win32print.OpenPrinter(printer_name)
        try:
            hJob = win32print.StartDocPrinter(hPrinter, 1, ("NEXUS POS Receipt", None, "RAW"))
            try:
                win32print.StartPagePrinter(hPrinter)
                win32print.WritePrinter(hPrinter, builder.get_raw_data())
                win32print.EndPagePrinter(hPrinter)
            finally:
                win32print.EndDocPrinter(hPrinter)
        finally:
            win32print.ClosePrinter(hPrinter)
        
        # Sukces - zwracamy zaktualizowane liczniki (symulacja)
        if counters:
            counters['receiptCounter'] = current_receipt_num
            if is_fiscal:
                counters['fiscalReceiptCounter'] = current_fiscal_num
        
        return {'success': True, 'newCounters': counters}
        
    except Exception as e:
        print(f"[PRINT ERROR] {e}")
        return {'success': False, 'error': str(e)}

# ==============================================================================
# PRZYKŁAD UŻYCIA (TESTOWY)
# ==============================================================================
if __name__ == "__main__":
    # Symulacja danych wejściowych takich jakie generuje Twój system JS
    mock_data = {
        "transaction": {
            "isFiscal": True,
            "timestamp": datetime.datetime.now().isoformat(),
            "totalAmount": 125.50,
            "cashierName": "Piotr Nowak",
            "items": [
                {
                    "product": {"Nazwa": "Mleko 3.2%", "Cena_Detaliczna": 2.50, "Stawka_VAT": 5.00},
                    "quantity": 2,
                    "price": 2.50
                },
                {
                    # Przykład z rabatem
                    "product": {"Nazwa": "Wódka Wyborowa 0.7", "Cena_Detaliczna": 40.00, "Stawka_VAT": 23.00, "Cena_Brutto_Calculated": 35.00},
                    "quantity": 1,
                    "original_brutto_price": 40.00,
                    "modification_type": "discount",
                    "modification_value": "-12.5%",
                }
            ],
            "paymentDetails": {
                "paymentType": "mix",
                "amountReceived": 150.00,
                "changeGiven": 24.50,
                "methods": [
                    {"type": "cash", "amount": 50.00},
                    {"type": "card", "amount": 75.50}
                ]
            }
        },
        "settings": {
            "selectedPrinter": "POS-58", # Tutaj wpisz nazwę swojej drukarki w systemie Windows
            "fiscal": {
                "fiscalPrinter": "POS-58", # Tutaj wpisz nazwę swojej drukarki
                "companyData": {
                    "name": "DELIKATESY TESTOWE",
                    "owner": "Jan Testowy",
                    "address": "Uliczna 1/2, 00-123 Miasto",
                    "nip": "123-456-78-90",
                    "bgoNumber": "EAH 1234567890"
                }
            },
            "printWidth": 42
        }
    }

    mock_counters = {'receiptCounter': 100, 'fiscalReceiptCounter': 50}

    print("Dostępne drukarki:")
    printers = [p[2] for p in win32print.EnumPrinters(win32print.PRINTER_ENUM_LOCAL | win32print.PRINTER_ENUM_CONNECTIONS)]
    for p in printers:
        print(f"- {p}")

    # Uruchomienie
    result = print_receipt(mock_data, counters=mock_counters)
    print("Wynik:", result)