# Plik: print_bridge.py
import sys
import json
from escpos.printer import Usb

def print_receipt(data):
    # Używamy precyzyjnych identyfikatorów Twojej drukarki.
    p = Usb(0x1FC9, 0x2016)

    transaction = data.get('transaction', {})
    settings = data.get('settings', {})
    company_data = settings.get('companyData', {})
    
    is_fiscal = transaction.get('isFiscal', False)
    is_correction = 'originalTxId' in transaction
    
    p.codepage = 'cp852'

    # --- NAGŁÓWEK ---
    p.set(align='center', bold=True)
    p.textln(company_data.get('name', 'NAZWA FIRMY'))
    p.set(bold=False)
    p.textln(company_data.get('owner', 'Właściciel'))
    p.textln(company_data.get('address', 'Adres firmy'))
    p.textln(f"NIP: {company_data.get('nip', '000-000-00-00')}")
    p.textln("-" * 48)

    # --- TYTUŁ ---
    if is_fiscal:
        title = "KOREKTA DO PARAGONU" if is_correction else "PARAGON FISKALNY"
    else:
        title = "PARAGON NIEOFISKALNY"
    
    p.set(align='center', bold=True, width=2, height=2)
    p.textln(title)
    p.set(width=1, height=1)
    p.textln("-" * 48)

    # --- POZYCJE ---
    p.set(align='left')
    vat_letters = {'23.00': 'A', '8.00': 'B', '5.00': 'C', '0.00': 'D'}
    
    for item in transaction.get('items', []):
        product = item.get('product', {})
        name = product.get('Nazwa', 'Brak nazwy').upper()
        qty = item.get('quantity', 0)
        price = product.get('Cena_Brutto_Calculated', 0)
        total = qty * price
        vat_rate_key = f"{float(product.get('Stawka_VAT', 0)):.2f}"
        vat_letter = vat_letters.get(vat_rate_key, 'E')

        p.textln(name)
        line_left = f"  {qty} * {price:.2f}"
        line_right = f"{total:.2f}{vat_letter}"
        line = line_left.ljust(48 - len(line_right)) + line_right
        p.textln(line)

    p.textln("-" * 48)
    
    # --- PODSUMOWANIE ---
    p.set(align='right', bold=True, width=2, height=2)
    p.textln(f"SUMA PLN {transaction.get('totalAmount', 0):.2f}")
    p.set(width=1, height=1, bold=False, align='left')
    
    p.textln("-" * 48)
    p.set(align='center')
    p.textln("dziekujemy i zapraszamy ponownie")
    
    # --- ZAKOŃCZENIE ---
    p.cut()
    # p.cashdraw(2) # Komenda otwarcia szuflady - odkomentuj, jeśli potrzebujesz

if __name__ == "__main__":
    try:
        input_data_str = sys.stdin.read()
        input_data = json.loads(input_data_str)
        print_receipt(input_data)
        sys.exit(0)
    except Exception as e:
        with open("py_print_error.log", "w", encoding="utf-8") as f:
            f.write(str(e))
        sys.exit(1)