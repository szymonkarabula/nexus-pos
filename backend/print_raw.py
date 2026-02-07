#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""
NEXUS POS - Szybki wydruk RAW ESC/POS
Wysyła gotowy bufor binarny bezpośrednio do drukarki.

Kolejność szukania drukarki:
1. Argument z linii poleceń (jeśli podany)
2. Ustawienia z settings.json Nexusa (selectedPrinter)
3. Auto-detekcja drukarki termicznej
"""

import sys
import os
import json
import re

try:
    import win32print
except ImportError:
    print("ERROR: Brak modułu win32print. Zainstaluj: pip install pywin32")
    sys.exit(10)


def get_nexus_settings_path():
    """Znajdź ścieżkę do settings.json Nexusa"""
    appdata = os.environ.get('APPDATA', '')
    if appdata:
        # Sprawdź różne możliwe lokalizacje
        possible_paths = [
            os.path.join(appdata, 'nexus-pos', 'settings.json'),
            os.path.join(appdata, 'Nexus-Pos', 'settings.json'),
            os.path.join(appdata, 'NEXUS-POS', 'settings.json'),
        ]
        for p in possible_paths:
            if os.path.exists(p):
                return p
    return None


def get_printer_from_nexus_settings():
    """Pobierz nazwę drukarki z ustawień Nexusa"""
    settings_path = get_nexus_settings_path()
    if not settings_path:
        print("DEBUG: Nie znaleziono settings.json Nexusa", file=sys.stderr)
        return None
    
    try:
        with open(settings_path, 'r', encoding='utf-8') as f:
            settings = json.load(f)
        
        # Sprawdź różne pola gdzie może być zapisana drukarka
        printer = settings.get('selectedPrinter')
        if printer and printer not in ['undefined', 'null', '']:
            print(f"DEBUG: Znaleziono drukarkę w settings.json: {printer}", file=sys.stderr)
            return printer
        
        # Sprawdź też printer.name
        printer_settings = settings.get('printer', {})
        if isinstance(printer_settings, dict):
            printer = printer_settings.get('name')
            if printer and printer not in ['undefined', 'null', '']:
                print(f"DEBUG: Znaleziono drukarkę w printer.name: {printer}", file=sys.stderr)
                return printer
        
        print("DEBUG: Brak drukarki w settings.json", file=sys.stderr)
        return None
        
    except Exception as e:
        print(f"DEBUG: Błąd odczytu settings.json: {e}", file=sys.stderr)
        return None


def find_thermal_printer():
    """
    Auto-detekcja drukarki termicznej.
    Szuka po typowych wzorcach nazw drukarek POS/termicznych.
    """
    try:
        printers = win32print.EnumPrinters(
            win32print.PRINTER_ENUM_LOCAL | win32print.PRINTER_ENUM_CONNECTIONS
        )
    except Exception as e:
        print(f"DEBUG: Błąd EnumPrinters: {e}", file=sys.stderr)
        return None
    
    # Wzorce typowych drukarek termicznych/POS (case-insensitive)
    thermal_patterns = [
        r'XP-?80',        # XP-80, XP80, XP-80C
        r'POS-?80',       # POS-80, POS80
        r'POS-?58',       # POS-58, POS58
        r'thermal',       # Thermal, THERMAL
        r'receipt',       # Receipt
        r'paragon',       # Paragon
        r'EPSON.*TM',     # Epson TM series
        r'Star.*TSP',     # Star TSP series
        r'Bixolon',       # Bixolon
        r'Citizen',       # Citizen
        r'Sewoo',         # Sewoo
        r'RONGTA',        # Rongta
        r'HPRT',          # HPRT
        r'Zjiang',        # Zjiang
        r'GOOJPRT',       # Goojprt
        r'58mm',          # 58mm printers
        r'80mm',          # 80mm printers
    ]
    
    print(f"DEBUG: Znaleziono {len(printers)} drukarek systemowych", file=sys.stderr)
    
    for flags, desc, name, comment in printers:
        print(f"DEBUG: Sprawdzam: {name}", file=sys.stderr)
        for pattern in thermal_patterns:
            if re.search(pattern, name, re.IGNORECASE):
                print(f"DEBUG: ✅ Dopasowano wzorzec '{pattern}' do '{name}'", file=sys.stderr)
                return name
    
    # Fallback: pierwsza drukarka (jeśli żadna nie pasuje do wzorców)
    if printers:
        first_printer = printers[0][2]
        print(f"DEBUG: Żaden wzorzec nie pasuje, używam pierwszej: {first_printer}", file=sys.stderr)
        return first_printer
    
    return None


def send_raw_to_printer(printer_name, data):
    """Wyślij surowe dane do drukarki"""
    try:
        hPrinter = win32print.OpenPrinter(printer_name)
        try:
            win32print.StartDocPrinter(hPrinter, 1, ("NexusRAW", None, "RAW"))
            win32print.StartPagePrinter(hPrinter)
            written = win32print.WritePrinter(hPrinter, data)
            win32print.EndPagePrinter(hPrinter)
            win32print.EndDocPrinter(hPrinter)
            return True, written
        finally:
            win32print.ClosePrinter(hPrinter)
    except Exception as e:
        return False, str(e)


def main():
    if len(sys.argv) < 2:
        print("Usage: python print_raw.py <file_path> [printer_name]")
        print("")
        print("Kolejność szukania drukarki:")
        print("  1. Argument printer_name (jeśli podany)")
        print("  2. Ustawienia Nexusa (settings.json)")
        print("  3. Auto-detekcja drukarki termicznej")
        sys.exit(1)
    
    file_path = sys.argv[1]
    
    # Pobierz nazwę drukarki z argumentów
    printer_name = None
    if len(sys.argv) > 2:
        arg = sys.argv[2]
        if arg and arg not in ['undefined', 'null', '']:
            printer_name = arg
            print(f"DEBUG: Drukarka z argumentu: {printer_name}", file=sys.stderr)
    
    # Jeśli brak - pobierz z ustawień Nexusa
    if not printer_name:
        print("DEBUG: Brak drukarki w argumentach, sprawdzam settings.json...", file=sys.stderr)
        printer_name = get_printer_from_nexus_settings()
    
    # Jeśli nadal brak - auto-detekcja
    if not printer_name:
        print("DEBUG: Brak drukarki w settings.json, próbuję auto-detekcji...", file=sys.stderr)
        printer_name = find_thermal_printer()
        if printer_name:
            print(f"AUTO: {printer_name}")
        else:
            print("ERROR: Nie znaleziono drukarki")
            sys.exit(2)
    
    print(f"PRINTER: {printer_name}", file=sys.stderr)
    
    # Wczytaj dane z pliku
    try:
        with open(file_path, 'rb') as f:
            data = f.read()
        print(f"DEBUG: Wczytano {len(data)} bajtów z pliku", file=sys.stderr)
    except Exception as e:
        print(f"ERROR: Nie można otworzyć pliku: {e}")
        sys.exit(4)
    
    # Wyślij do drukarki
    success, result = send_raw_to_printer(printer_name, data)
    
    if success:
        print(f"OK:{result}")  # result = liczba zapisanych bajtów
        sys.exit(0)
    else:
        print(f"ERROR: {result}")
        sys.exit(3)


if __name__ == '__main__':
    main()
