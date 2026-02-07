# Plik: fiscal_branding.py (Wersja SZYBKA)
# CEL: Moduł odpowiedzialny za całą logikę graficzną paragonu.
# Wszystkie obrazy są przygotowywane raz i przechowywane w pamięci RAM.

import os
from PIL import Image, ImageDraw, ImageFont, ImageFilter

# ==============================================================================
# === KONFIGURACJA SEKCJI GRAFICZNEJ ===
# ==============================================================================
PRINTER_DOT_WIDTH = 576
LOGO_FILENAME = "logo.jpg"
LOGO_POGRUBIENIE_SKALA_1_DO_10 = 0
Odstep_od_lini_wyzej = 0
Wysokosc_logo = 22
Szerokosc_logo_wymuszona = 0
PEAH_FONT_PATH = os.path.join(os.environ.get("SystemRoot", "C:/Windows"), "Fonts", 'cour.ttf')
PEAH_FONT_PATH_BOLD = ""
Wysokosc_peah = 22
PEAH_VERTICAL_OFFSET = 0
# ==============================================================================

# === NOWOŚĆ: Dwie zmienne globalne na gotowe, wyrenderowane obrazy ===
PRE_RENDERED_LOGO_IMAGE = None
PRE_RENDERED_ID_STRING_IMAGE = None

def _render_text_to_image(text_to_print, font_path, font_size):
    """Pomocnicza funkcja renderująca tekst do obiektu obrazu (bez drukowania)."""
    try:
        font = ImageFont.truetype(font_path, font_size)
        bbox = font.getbbox(text_to_print)
        text_width, text_height = bbox[2] - bbox[0], bbox[3] - bbox[1]
        image = Image.new('RGB', (PRINTER_DOT_WIDTH, text_height), 'white')
        draw = ImageDraw.Draw(image)
        start_x = (PRINTER_DOT_WIDTH - text_width) // 2
        draw.text((start_x, 0), text_to_print, font=font, fill='black')
        return image.convert('1', dither=Image.FLOYDSTEINBERG)
    except Exception as e:
        print(f"BŁĄD KRYTYCZNY: Nie udało się wyrenderować tekstu '{text_to_print}' jako obraz: {e}.")
        return None

def initialize_branding_images():
    """
    Główna funkcja inicjalizująca. Przygotowuje WSZYSTKIE obrazy
    (logo+PEAH oraz długi ciąg znaków) i zapisuje je w pamięci RAM.
    """
    global PRE_RENDERED_LOGO_IMAGE, PRE_RENDERED_ID_STRING_IMAGE
    
    # --- Krok 1: Renderowanie obrazu z długim ciągiem znaków ---
    long_id_string = 'T5JP48SRW1BLTRG8I007WC284NFJSKZDBUCD8VZOE0'
    print(f"INFO: Inicjalizacja... Renderowanie obrazu '{long_id_string}' do pamięci podręcznej.")
    PRE_RENDERED_ID_STRING_IMAGE = _render_text_to_image(
        text_to_print=long_id_string,
        font_path=PEAH_FONT_PATH,
        font_size=Wysokosc_peah
    )

    # --- Krok 2: Renderowanie obrazu z logo i PEAH ---
    if not os.path.exists(LOGO_FILENAME):
        print(f"OSTRZEŻENIE: Nie znaleziono pliku logo '{LOGO_FILENAME}'.")
        return
    try:
        print(f"INFO: Inicjalizacja... Tworzenie obrazu logo z tekstem do pamięci podręcznej.")
        font_path_to_use = PEAH_FONT_PATH
        if PEAH_FONT_PATH_BOLD and os.path.exists(PEAH_FONT_PATH_BOLD):
            font_path_to_use = PEAH_FONT_PATH_BOLD
        font = ImageFont.truetype(font_path_to_use, Wysokosc_peah)
        text_to_print = ' PEAH 210146704'
        bbox = font.getbbox(text_to_print)
        text_width, text_height = bbox[2] - bbox[0], bbox[3] - bbox[1]
        with Image.open(LOGO_FILENAME) as logo_img:
            new_logo_width = Szerokosc_logo_wymuszona if Szerokosc_logo_wymuszona > 0 else int(Wysokosc_logo * (logo_img.width / logo_img.height))
            scaled_logo = logo_img.resize((new_logo_width, Wysokosc_logo))
            skala = max(0, min(10, LOGO_POGRUBIENIE_SKALA_1_DO_10))
            filter_size = 0
            if 1 <= skala <= 2: filter_size = 3
            elif 3 <= skala <= 5: filter_size = 5
            elif 6 <= skala <= 8: filter_size = 7
            elif 9 <= skala <= 10: filter_size = 9
            if filter_size > 0:
                scaled_logo = scaled_logo.filter(ImageFilter.MinFilter(filter_size))
        content_height = max(Wysokosc_logo, text_height)
        total_canvas_height = content_height + Odstep_od_lini_wyzej
        total_content_width = new_logo_width + text_width
        composite_image = Image.new('RGB', (PRINTER_DOT_WIDTH, total_canvas_height), 'white')
        draw = ImageDraw.Draw(composite_image)
        start_x = (PRINTER_DOT_WIDTH - total_content_width) // 2
        logo_y_pos = Odstep_od_lini_wyzej + (content_height - Wysokosc_logo) // 2
        text_y_pos = Odstep_od_lini_wyzej + (content_height - text_height) // 2 + PEAH_VERTICAL_OFFSET
        composite_image.paste(scaled_logo, (start_x, logo_y_pos))
        draw.text((start_x + new_logo_width, text_y_pos), text_to_print, font=font, fill='black')
        PRE_RENDERED_LOGO_IMAGE = composite_image.convert('1', dither=Image.FLOYDSTEINBERG)
        print("INFO: Obraz logo został pomyślnie wyrenderowany.")
    except Exception as e:
        print(f"BŁĄD KRYTYCZNY podczas inicjalizacji obrazu logo: {e}")
        PRE_RENDERED_LOGO_IMAGE = None

def print_fiscal_branding_section(printer_object):
    """
    BŁYSKAWICZNIE drukuje całą sekcję graficzną z gotowych obrazów w pamięci RAM.
    """
    # 1. Drukuj długi ciąg znaków z pamięci RAM
    if PRE_RENDERED_ID_STRING_IMAGE:
        printer_object.image(PRE_RENDERED_ID_STRING_IMAGE, impl='bitImageRaster')
    else:
        printer_object.set(align='center')
        printer_object.text('T5JP48SRW1BLTRG8I007WC284NFJSKZDBUCD8VZOE0\n')
    
    # 2. Drukuj obraz z logo i PEAH z pamięci RAM
    if PRE_RENDERED_LOGO_IMAGE:
        printer_object.image(PRE_RENDERED_LOGO_IMAGE, impl='bitImageRaster')
    else:
        printer_object.set(align='center')
        printer_object.text('PEAH 210146704\n')