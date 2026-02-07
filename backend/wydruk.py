import win32print
import datetime
import random
import string
import os

# Importy do obsługi grafiki (wymagane: pip install Pillow)
from PIL import Image, ImageDraw, ImageFont, ImageOps

class ReceiptBuilder:
    def __init__(self, width=48):
        self.width = width
        self.buffer = b""
        
        # === KOMENDY ESC/POS ===
        self.CMD_INIT = b'\x1b@'
        
        # Naprawa polskich znaków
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
        
        # Rozmiary
        self.CMD_SIZE_NORMAL = b'\x1d!\x00'
        self.CMD_SIZE_LARGE = b'\x1d!\x11' 
        
        self.CMD_CUT = b'\x1dV\x00'
        self.CMD_LF = b'\n'

        # Inicjalizacja
        self.buffer += self.CMD_INIT
        self.buffer += self.CMD_OFF_CHINESE
        self.buffer += self.CMD_CODEPAGE_852
        self.buffer += self.CMD_SPACING_DEFAULT 

    def _encode(self, text):
        try:
            return text.encode('cp852')
        except UnicodeEncodeError:
            trans_table = str.maketrans("ąśżźćńłóęĄŚŻŹĆŃŁÓĘ", "aszzcnloeASZZCNLOE")
            return text.translate(trans_table).encode('ascii', 'ignore')

    def add_text(self, text, align='left', bold=False):
        if align == 'center': self.buffer += self.CMD_ALIGN_CENTER
        elif align == 'right': self.buffer += self.CMD_ALIGN_RIGHT
        else: self.buffer += self.CMD_ALIGN_LEFT

        if bold: self.buffer += self.CMD_BOLD_ON
        else: self.buffer += self.CMD_BOLD_OFF

        self.buffer += self._encode(text)
        self.buffer += self.CMD_LF

    def add_line(self, left, right, bold=False):
        self.buffer += self.CMD_ALIGN_LEFT
        self.buffer += self.CMD_SIZE_NORMAL
        
        if bold: self.buffer += self.CMD_BOLD_ON
        else: self.buffer += self.CMD_BOLD_OFF

        left_str = str(left)
        right_str = str(right)
        spaces = self.width - len(left_str) - len(right_str)
        if spaces < 0: spaces = 0
        
        line = left_str + (" " * spaces) + right_str
        self.buffer += self._encode(line)
        self.buffer += self.CMD_LF

    def add_total_line(self, left, right):
        self.buffer += self.CMD_ALIGN_LEFT
        self.buffer += self.CMD_BOLD_ON
        self.buffer += self.CMD_SIZE_LARGE 

        left_str = str(left)
        right_str = str(right)
        effective_width = self.width // 2
        
        spaces = effective_width - len(left_str) - len(right_str)
        if spaces < 0: spaces = 0
        
        line = left_str + (" " * spaces) + right_str
        self.buffer += self._encode(line)
        self.buffer += self.CMD_LF
        
        self.buffer += self.CMD_SIZE_NORMAL 
        self.buffer += self.CMD_BOLD_OFF

    def add_product_line(self, name, qty, price, vat_letter):
        self.buffer += self.CMD_ALIGN_LEFT
        self.buffer += self.CMD_BOLD_OFF
        self.buffer += self.CMD_SIZE_NORMAL

        QTY_PRICE_WIDTH = 12
        TOTAL_WIDTH = 10
        NAME_MAX_WIDTH = self.width - QTY_PRICE_WIDTH - TOTAL_WIDTH - 2

        if len(name) > NAME_MAX_WIDTH:
            name_display = name[:NAME_MAX_WIDTH-1] + "."
        else:
            name_display = name

        qty_price_part = f"{qty}*{price:.2f}".replace('.', ',')
        total_part = f"{(qty*price):.2f}{vat_letter}".replace('.', ',')
        
        name_padded = name_display.ljust(NAME_MAX_WIDTH)
        qty_price_padded = qty_price_part.ljust(QTY_PRICE_WIDTH)
        
        left_side = f"{name_padded} {qty_price_padded}"
        spaces = self.width - len(left_side) - len(total_part)
        if spaces < 0: spaces = 0
        
        line = left_side + (" " * spaces) + total_part
        self.buffer += self._encode(line)
        self.buffer += self.CMD_LF

    def add_separator(self):
        self.buffer += self.CMD_SPACING_TIGHT
        self.buffer += self.CMD_SIZE_NORMAL
        self.buffer += self._encode("-" * self.width)
        self.buffer += self.CMD_LF
        self.buffer += self.CMD_SPACING_DEFAULT

    # =================================================================
    # FUNKCJA HYBRYDOWA: OBRAZEK + TEKST (ZE ZWĘŻANIEM ZNAKÓW)
    # =================================================================
    def add_bgo_image_row(self, logo_path, number_text, line_height=21, font_size=15, text_scale_x=1.0):
        """
        Tworzy linię z logiem i tekstem.
        
        :param line_height: wysokość linii w pikselach.
        :param font_size: rozmiar czcionki w punktach.
        :param text_scale_x: Współczynnik zwężenia tekstu (np. 0.7 to 70% szerokości).
                             < 1.0 zwęża znaki.
        """
        self.buffer += self.CMD_ALIGN_CENTER
        
        try:
            # 1. Sprawdzenie pliku
            if not os.path.exists(logo_path):
                print(f"BŁĄD: Nie znaleziono pliku {logo_path}")
                self.add_text(number_text, align='center')
                return

            # 2. Wczytanie i skalowanie logo
            logo = Image.open(logo_path).convert('RGBA')
            
            # Konfiguracja płótna
            CANVAS_WIDTH = 500
            target_height = line_height 
            
            # Skalowanie logo do zadanej wysokości
            aspect_ratio = logo.width / logo.height
            target_logo_width = int(target_height * aspect_ratio)
            logo = logo.resize((target_logo_width, target_height), Image.Resampling.LANCZOS)
            
            # 3. Przygotowanie czcionki
            try:
                font = ImageFont.truetype("arial.ttf", font_size)
            except:
                font = ImageFont.load_default()

            # 4. Generowanie obrazka z SAMYM tekstem (tymczasowego)
            # Mierzymy tekst w normalnej proporcji
            text_bbox = font.getbbox(number_text)
            original_text_width = text_bbox[2] - text_bbox[0]
            text_height_actual = text_bbox[3] - text_bbox[1]
            
            # Tworzymy obrazek o wymiarach tekstu + margines na "ogonki"
            # Używamy RGBA żeby tło było przezroczyste (łatwiej wkleić)
            temp_txt_img = Image.new('RGBA', (original_text_width, text_height_actual + 10), (255, 255, 255, 0))
            temp_draw = ImageDraw.Draw(temp_txt_img)
            
            # Rysujemy tekst (czarny)
            temp_draw.text((0, 0), number_text, font=font, fill=(0, 0, 0))
            
            # 5. ZWĘŻANIE TEKSTU (SKALOWANIE W OSI X)
            new_text_width = int(original_text_width * text_scale_x)
            if new_text_width < 1: new_text_width = 1
            
            # Skalujemy obrazek z tekstem (tylko szerokość, wysokość bez zmian)
            compressed_txt_img = temp_txt_img.resize((new_text_width, temp_txt_img.height), Image.Resampling.LANCZOS)

            # 6. Tworzenie głównego płótna (Białe tło)
            canvas = Image.new('RGB', (CANVAS_WIDTH, target_height), "white")

            # 7. Pozycjonowanie całości
            SPACING = 8 # Odstęp między obrazkiem a tekstem
            
            total_content_width = target_logo_width + SPACING + new_text_width
            start_x = (CANVAS_WIDTH - total_content_width) // 2
            
            # Wklejenie logo
            if logo_path.endswith('.png'):
                 canvas.paste(logo, (start_x, 0), logo)
            else:
                 canvas.paste(logo, (start_x, 0))
            
            # Wklejenie ściśniętego tekstu
            # Centrowanie w pionie
            text_y = (target_height - text_height_actual) // 2 - 3
            
            # Używamy samego obrazka jako maski, aby zachować przezroczystość tła tekstu
            canvas.paste(compressed_txt_img, (start_x + target_logo_width + SPACING, text_y), compressed_txt_img)

            # 8. Konwersja i zapis do bufora
            raster_data = self._convert_image_to_escpos(canvas)
            self.buffer += raster_data
            self.buffer += self.CMD_LF

        except Exception as e:
            print(f"Błąd generowania obrazka BGO: {e}")
            self.add_text(number_text, align='center')

    def _convert_image_to_escpos(self, img_original):
        """
        Konwertuje obiekt PIL Image na komendę GS v 0
        """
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
        self.feed(6) 
        self.buffer += self.CMD_CUT

    def get_raw_data(self):
        return self.buffer

def print_receipt_to_usb(printer_name):
    # Dane
    company_data = {
        "name": "DELIKATESY CENTRUM",
        "owner": "Jan Kowalski",
        "address": "ul. Długa 15, 00-001 Warszawa",
        "nip": "525-000-11-22",
        "bdo": "000000123",
        "bgoNumber": "999999" 
    }
    
    header_timestamp = datetime.datetime.now().strftime("%Y-%m-%d %H:%M")
    receipt_num = "W005"
    fiscal_num = "F00123"
    cashier = "Piotr"
    
    items = [
        {"name": "BUŁKA WIELOZIARNISTA", "qty": 2, "price": 1.90, "vat": "A"},
        {"name": "MLEKO ŁACIATE 3.2%", "qty": 1, "price": 4.50, "vat": "C"},
        {"name": "WODA CISOWIANKA 1.5L", "qty": 6, "price": 2.20, "vat": "A"},
        {"name": "CZEKOLADA MILKA", "qty": 1, "price": 5.99, "vat": "A"},
        {"name": "KRAKERSY LAJKONIK", "qty": 2, "price": 3.50, "vat": "A"}
    ]
    total_sum = sum(item['qty'] * item['price'] for item in items)
    total_str = f"{total_sum:.2f}".replace('.', ',')
    
    # === GENEROWANIE PARAGONU ===
    builder = ReceiptBuilder(width=48)
    
    builder.add_text(company_data["name"], align='center', bold=True)
    builder.add_text(company_data["owner"], align='center')
    builder.add_text(company_data["address"], align='center')
    builder.add_line(f"NIP: {company_data['nip']}", "")
    builder.add_line(header_timestamp, receipt_num)
    
    builder.add_separator()
    builder.add_text("PARAGON FISKALNY", align='center', bold=True)
    builder.add_separator()

    for item in items:
        builder.add_product_line(item['name'], item['qty'], item['price'], item['vat'])

    builder.add_separator()
    
    builder.add_line("RAZEM", f"PLN {total_str}", bold=True)
    
    builder.add_separator()
    builder.add_line("SP.OP. A             34.09 PTU 23%", "6.37")
    builder.add_line("SP.OP. C              4.50 PTU  5%", "0.21")
    builder.add_line("SUMA PTU", "6.58")
    builder.add_separator()

    builder.add_total_line("SUMA PLN", total_str)
    builder.add_separator()

    builder.add_text("ROZLICZENIE PŁATNOŚCI:", align='center', bold=False)
    builder.add_line("Gotówka:", total_str)
    builder.add_line("Reszta:", "0,00")
    
    builder.add_separator()
    
    footer_left = f"{fiscal_num} #{cashier}"
    footer_right = datetime.datetime.now().strftime("%Y-%m-%d %H:%M")
    builder.add_line(footer_left, footer_right)
    
    random_hash = ''.join(random.choices(string.ascii_uppercase + string.digits, k=40))
    builder.add_text(random_hash, align='center')
    
    # ============================================================
    # WSTAWIENIE GRAFIKI (LOGO + TEKST "EAH NUMER" - ZWĘŻONY)
    # ============================================================
    
    raw_bgo = company_data['bgoNumber']
    digits_only = ''.join(filter(str.isdigit, raw_bgo))
    final_text = f"EAH {digits_only}"
    
    # --- TUTAJ ZMIENIASZ WYMIARY I ZWĘŻENIE ---
    # text_scale_x=0.80 oznacza, że tekst będzie miał 75% swojej normalnej szerokości.
    # Im mniejsza liczba, tym węższy tekst.
    builder.add_bgo_image_row("logo_eah.jpg", final_text, line_height=21, font_size=25, text_scale_x=0.87)
    
    # ============================================================
    
    builder.add_separator()
    builder.add_text("dziękujemy i zapraszamy ponownie", align='center')
    
    builder.cut()

    # Wysyłka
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
        print(f"Wydrukowano pomyślnie na: {printer_name}")
        return True
    except Exception as e:
        print(f"Błąd drukowania: {e}")
        return False

def list_printers():
    printers = win32print.EnumPrinters(win32print.PRINTER_ENUM_LOCAL | win32print.PRINTER_ENUM_CONNECTIONS)
    return [p[2] for p in printers]

if __name__ == "__main__":
    available_printers = list_printers()
    print("Dostępne drukarki:")
    for i, p in enumerate(available_printers):
        print(f"{i+1}. {p}")
    
    try:
        selection = int(input("\nWybierz numer drukarki termicznej: ")) - 1
        if 0 <= selection < len(available_printers):
            print_receipt_to_usb(available_printers[selection])
        else:
            print("Nieprawidłowy wybór.")
    except ValueError:
        print("To nie jest liczba.")