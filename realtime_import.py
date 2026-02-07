import pyodbc
import firebase_admin
from firebase_admin import credentials, firestore
from datetime import datetime
import threading
import time
import json
import os
import signal

# Ładowanie konfiguracji z pliku utworzonego przez settings.py
CONFIG_FILE = 'connector_config.json'
if not os.path.exists(CONFIG_FILE):
    print(f"BŁĄD: Brak pliku {CONFIG_FILE}. Uruchom najpierw settings.py!")
    exit(1)

with open(CONFIG_FILE, 'r') as f:
    CONF = json.load(f)

# Konfiguracja z pliku
DB_SERVER = CONF["sql_server"]
DB_NAME = CONF["db_name"]
DB_USER = CONF["db_user"]
DB_PASS = CONF["db_pass"]
FIREBASE_KEY_PATH = CONF["firebase_key"]
CLIENT_ID = CONF["client_id"]

# Globalna flaga zatrzymania
STOP_EVENT = threading.Event()

def log(message):
    print(f"[{datetime.now().strftime('%H:%M:%S')}] {message}")

def connect_db():
    try:
        conn_str = f"DRIVER={{ODBC Driver 17 for SQL Server}};SERVER={DB_SERVER};DATABASE={DB_NAME};UID={DB_USER};PWD={DB_PASS};"
        return pyodbc.connect(conn_str, timeout=5)
    except Exception as e:
        log(f"Błąd SQL: {e}")
        return None

def get_kasa_id_map():
    cnxn = connect_db()
    if not cnxn: return {}
    mapping = {}
    try:
        cursor = cnxn.cursor()
        cursor.execute("SELECT NrUnikatowy, KasaId FROM dbo.Kasa WHERE NrUnikatowy IS NOT NULL")
        for row in cursor.fetchall():
            mapping[row.NrUnikatowy] = row.KasaId
        cnxn.close()
    except: pass
    return mapping

def parse_vat(vat_str):
    try:
        if not vat_str: return 2300
        val = float(str(vat_str).replace(',', '.'))
        return int(val * 100)
    except:
        return 2300

def find_towid_by_ean(cursor, ean):
    try:
        cursor.execute("SELECT TOP 1 TowId FROM dbo.Towar WHERE Kod = ?", ean)
        row = cursor.fetchone()
        return row[0] if row else None
    except: return None

def process_single_receipt(doc, sql_kasa_id):
    """Przetwarza jeden paragon otrzymany z Eventu"""
    data = doc.to_dict()
    tx_id = doc.id

    # Zabezpieczenie przed pętlą (jeśli nasłuchujemy też zmian, które sami robimy)
    if data.get('synced_to_pcmarket') is True:
        return

    log(f"--> Otrzymano NOWY paragon: {tx_id}")

    cnxn = connect_db()
    if not cnxn:
        log(f"!!! Nie można przetworzyć {tx_id} - brak połączenia SQL")
        return

    cursor = cnxn.cursor()
    try:
        # --- LOGIKA IMPORTU (Skopiowana i zoptymalizowana z poprzedniej wersji) ---
        
        # 1. Nagłówek
        ts_str = data.get('timestamp', datetime.now().isoformat()).replace('Z', '')
        data_czas = datetime.fromisoformat(ts_str)
        total = float(data.get('totalAmount', 0))
        
        gotowka = 0.0
        karta = 0.0
        for m in data.get('paymentDetails', {}).get('methods', []):
            amt = float(m.get('amount', 0))
            if 'card' in m.get('type', '').lower(): karta += amt
            else: gotowka += amt

        cechy_par = f"NEXUS:{tx_id}"[:30]
        kasjer_name = data.get('cashierName', 'Internet')[:10]
        kasjer_str = f"N:001 I:CLOUD {kasjer_name}"

        sql_head = "INSERT INTO dbo.Paragon (KasaId, DataCzas, TypPar, Zmiana, Kasjer, Brutto, Gotowka, Karta, IloscPoz, CechyPar, Aktywny) OUTPUT INSERTED.ParId VALUES (?, ?, 0, ?, ?, ?, ?, ?, ?, ?, 1)"
        cursor.execute(sql_head, (sql_kasa_id, data_czas, data_czas, kasjer_str, total, gotowka, karta, len(data.get('items', [])), cechy_par))
        new_par_id = cursor.fetchone()[0]

        # 2. Pozycje
        for i, item in enumerate(data.get('items', [])):
            prod = item.get('product', {})
            tow_id = None
            
            # Próba ID
            cloud_id = prod.get('Id_Towaru')
            if cloud_id:
                try:
                    cursor.execute("SELECT 1 FROM dbo.Towar WHERE TowId = ?", cloud_id)
                    if cursor.fetchone(): tow_id = cloud_id
                except: pass
            
            # Próba EAN
            if not tow_id and prod.get('Kod_EAN'):
                tow_id = find_towid_by_ean(cursor, prod.get('Kod_EAN'))

            if not tow_id:
                log(f"   POMINIĘTO pozycję: {prod.get('Nazwa')} (Brak EAN w bazie)")
                continue

            ilosc = float(item.get('quantity', 1))
            cena_jedn = float(prod.get('Cena_Brutto_Calculated', 0))
            wartosc = cena_jedn * ilosc
            vat = parse_vat(prod.get('Stawka_VAT'))
            ean = prod.get('Kod_EAN', '')[:20]

            sql_item = "INSERT INTO dbo.PozPar (ParId, Kolejnosc, TowId, TypPozPar, Stawka, Ilosc, RabatKwot, WartoscBrutto, Kod) VALUES (?, ?, ?, 0, ?, ?, 0, ?, ?)"
            cursor.execute(sql_item, (new_par_id, i+1, tow_id, vat, ilosc, wartosc, ean))

        cnxn.commit()
        log(f"   [OK] Zapisano w SQL jako ParId={new_par_id}")

        # Oflagowanie w chmurze
        doc.reference.update({
            'synced_to_pcmarket': True,
            'synced_at': datetime.now().isoformat()
        })

    except Exception as e:
        cnxn.rollback()
        log(f"!!! Błąd importu: {e}")
    finally:
        cnxn.close()

def start_listeners():
    """
    Funkcja, która stawia nasłuchiwanie na każdej kasie.
    """
    if not firebase_admin._apps:
        cred = credentials.Certificate(FIREBASE_KEY_PATH)
        firebase_admin.initialize_app(cred)
    
    db = firestore.client()
    
    # Pobierz aktualną mapę kas z SQL
    kasa_map = get_kasa_id_map()
    if not kasa_map:
        log("Nie znaleziono żadnych kas w SQL (z NrUnikatowym). Nasłuchiwanie niemożliwe.")
        return

    log("Szukanie terminali do nasłuchiwania...")
    
    stores_ref = db.collection('clients').document(CLIENT_ID).collection('stores')
    watchers = []

    for store in stores_ref.stream():
        store_id = store.id
        terminals_ref = store.reference.collection('terminals')
        
        for terminal in terminals_ref.stream():
            term_id = terminal.id
            unique_id = f"{store_id}_{term_id}"
            
            if unique_id in kasa_map:
                sql_id = kasa_map[unique_id]
                log(f" + Uruchamianie nasłuchu dla: {unique_id} (SQL ID: {sql_id})")
                
                # DEFINICJA LISTENERA
                # Callback musi być zdefiniowany w pętli z przypisanym sql_id (closure)
                def on_snapshot(col_snapshot, changes, read_time, my_sql_id=sql_id):
                    for change in changes:
                        if change.type.name == 'ADDED':
                            # Nowy dokument dodany do transactions
                            process_single_receipt(change.document, my_sql_id)

                # Query: tylko te nieprzesłane
                query = terminal.reference.collection('transactions').where('synced_to_pcmarket', '==', False)
                
                # Attach listener
                watch = query.on_snapshot(on_snapshot)
                watchers.append(watch)
            else:
                log(f" - Pominięto terminal {unique_id} (brak w bazie SQL)")

    log(f"Nasłuchiwanie aktywne na {len(watchers)} terminalach. Czekam na sprzedaż... (Ctrl+C aby przerwać)")
    
    # Utrzymanie procesu przy życiu
    try:
        while not STOP_EVENT.is_set():
            time.sleep(1)
    except KeyboardInterrupt:
        log("Zatrzymywanie...")
        for w in watchers:
            w.unsubscribe()

if __name__ == '__main__':
    start_listeners()