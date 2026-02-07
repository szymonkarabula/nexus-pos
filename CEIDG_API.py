import requests
import json
from datetime import date

# ================= KONFIGURACJA =================
# Twój Token JWT (ważny w 2025)
API_KEY_CEIDG = "eyJraWQiOiJjZWlkZyIsImFsZyI6IkhTNTEyIn0.eyJnaXZlbl9uYW1lIjoiU1pZTU9OIiwicGVzZWwiOiI5NTAxMTYxMDI1NCIsImlhdCI6MTc2NjMxOTUzNywiZmFtaWx5X25hbWUiOiJLQVJBQlXFgUEiLCJjbGllbnRfaWQiOiJVU0VSLTk1MDExNjEwMjU0LVNaWU1PTi1LQVJBQlXFgUEifQ.oKbuTB81Q1WB-dMN6dkJvCeUrFC4lqGniFJC12YV8attaotCDQSPw6yIDAmJQl7bbyOJMUWHM9oRgdwXZkplGQ"

# Lista NIP-ów do sprawdzenia (JDG + Spółka Jawna)
NIP_TARGETS = ["5130257527", "6812056608", "9451570046", "5130250353", "6812056287 "] 
# ================================================

def print_section(name):
    print(f"\n--- {name} ---")

def print_header(title):
    print("\n" + "#"*70)
    print(f" {title}")
    print("#"*70)

# --- FORMATOWANIE ADRESU ---
def format_address(adr):
    if not adr: return "---"
    ulica = f"{adr.get('ulica', '')} {adr.get('budynek', '')}"
    if adr.get('lokal'): ulica += f"/{adr.get('lokal')}"
    miasto = f"{adr.get('kod', '')} {adr.get('miasto', '')}"
    return f"{ulica.strip()}, {miasto.strip()}"

# --- FORMATOWANIE PKD ---
def format_pkd(pkd_obj):
    if not pkd_obj: return "---"
    if isinstance(pkd_obj, str): return pkd_obj # Czasem CEIDG zwraca string
    kod = f"{pkd_obj.get('kodDzial') or ''}{pkd_obj.get('kodKlasy') or ''}{pkd_obj.get('kodPodklasy') or ''}{pkd_obj.get('kod') or ''}"
    opis = pkd_obj.get('opis') or pkd_obj.get('nazwa') or ''
    return f"{kod} - {opis}"

# ================= API 1: CEIDG (Dla JDG) =================
def get_ceidg_full(nip):
    url = "https://dane.biznes.gov.pl/api/ceidg/v3/firmy"
    headers = {'Authorization': f'Bearer {API_KEY_CEIDG}', 'Accept': 'application/json'}
    try:
        # Krok 1: Szukanie ID
        res = requests.get(url, params={'nip': nip}, headers=headers)
        if res.status_code == 200:
            data = res.json()
            if 'firmy' in data and len(data['firmy']) > 0:
                cid = data['firmy'][0]['id']
                # Krok 2: Pobieranie szczegółów
                det_res = requests.get(f"https://dane.biznes.gov.pl/api/ceidg/v3/firma/{cid}", headers=headers)
                if det_res.status_code == 200:
                    det_data = det_res.json()
                    # Normalizacja (czasem jest lista w kluczu 'firma', czasem obiekt)
                    return det_data['firma'][0] if ('firma' in det_data and isinstance(det_data['firma'], list)) else det_data
        return None
    except Exception as e:
        return None

# ================= API 2: BIAŁA LISTA VAT (Dla wszystkich) =================
def get_vat_status(nip):
    today = date.today().strftime("%Y-%m-%d")
    url = f"https://wl-api.mf.gov.pl/api/search/nip/{nip}?date={today}"
    try:
        res = requests.get(url, headers={'User-Agent': 'Mozilla/5.0'})
        if res.status_code == 200:
            data = res.json()
            if data.get('result') and data['result'].get('subject'):
                return data['result']['subject']
        return None
    except: return None

# ================= API 3: KRS (Dla Spółek) =================
def get_krs_full(krs_no):
    url = f"https://api-krs.ms.gov.pl/api/krs/OdpisAktualny/{krs_no}?rejestr=P&format=json"
    try:
        res = requests.get(url)
        if res.status_code == 200:
            return res.json()['odpis']['dane']
        return None
    except: return None


# ================= GŁÓWNA LOGIKA PROGRAMU =================
print(f"Rozpoczynam pobieranie danych dla: {NIP_TARGETS}")

for nip in NIP_TARGETS:
    print_header(f"RAPORT DLA NIP: {nip}")
    
    # Zmienne flagowe
    is_jdg = False
    company_data = {}
    
    # ---------------------------------------------------------
    # 1. Sprawdzamy CEIDG
    # ---------------------------------------------------------
    ceidg = get_ceidg_full(nip)
    if ceidg:
        is_jdg = True
        print(">>> TYP PODMIOTU: Jednoosobowa Działalność Gospodarcza (JDG) <<<")
        
        # Podstawowe
        print_section("DANE PODSTAWOWE")
        print(f"Nazwa:           {ceidg.get('nazwa')}")
        wlasciciel = ceidg.get('wlasciciel', {})
        print(f"Właściciel:      {wlasciciel.get('imie')} {wlasciciel.get('nazwisko')}")
        print(f"Status:          {ceidg.get('status')}")
        print(f"Data założenia:  {ceidg.get('dataRozpoczecia')}")
        
        # Adresy
        print_section("ADRESY")
        adr_main = ceidg.get('adresDzialalnosci', {})
        adr_kor = ceidg.get('adresKorespondencyjny', {})
        print(f"Siedziba:        {format_address(adr_main)}")
        if adr_kor:
            print(f"Korespondencja:  {format_address(adr_kor)}")
            
        # Kontakt (Tylko w CEIDG)
        print_section("KONTAKT")
        print(f"Email:           {ceidg.get('email') or '---'}")
        print(f"Telefon:         {ceidg.get('telefon') or '---'}")
        print(f"WWW:             {ceidg.get('www') or '---'}")
        
        # PKD
        print_section("PKD (BRANŻA)")
        print(f"Przeważające:    {format_pkd(ceidg.get('pkdGlowny'))}")
        
        # Uprawnienia (Kluczowe dla Nexus POS)
        perms = ceidg.get('uprawnienia', [])
        if perms:
            print_section(f"ZEZWOLENIA / KONCESJE ({len(perms)})")
            for p in perms:
                d_od = p.get('dataOd')
                d_do = p.get('dataDo') or 'bezterminowo'
                print(f" * {p.get('nazwa') or p.get('rodzaj')}")
                print(f"   (Ważne: {d_od} - {d_do})")
        
        # Pełnomocnicy
        proxies = ceidg.get('pelnomocnicy', [])
        if proxies:
            print_section("PEŁNOMOCNICY")
            for p in proxies:
                print(f" * {p.get('imie')} {p.get('nazwisko')}")

    # ---------------------------------------------------------
    # 2. Sprawdzamy VAT (Biała Lista) - Dla JDG i Spółek
    # ---------------------------------------------------------
    vat = get_vat_status(nip)
    if vat:
        if not is_jdg:
            print(">>> TYP PODMIOTU: Spółka Prawa Handlowego (KRS) <<<")
            print_section("DANE Z REJESTRU VAT")
            print(f"Nazwa (VAT):     {vat.get('name')}")
            print(f"REGON:           {vat.get('regon')}")
            print(f"KRS:             {vat.get('krs')}")
        
        print_section("FINANSE (Biała Lista)")
        print(f"Status VAT:      {vat.get('statusVat')}")
        
        accounts = vat.get('accountNumbers', [])
        if accounts:
            print(f"Konta bankowe ({len(accounts)}):")
            for acc in accounts:
                # Formatowanie IBAN
                print(f" - {acc}")
        else:
            print("Konta bankowe:   BRAK zgłoszonych rachunków.")

        # -----------------------------------------------------
        # 3. Jeśli to Spółka (ma KRS) -> Pobieramy detale z MS
        # -----------------------------------------------------
        krs_num = vat.get('krs')
        if krs_num:
            krs_data = get_krs_full(krs_num)
            if krs_data:
                print_section("DANE SZCZEGÓŁOWE (KRS)")
                
                # Adres z KRS
                try:
                    s = krs_data['dzial1']['siedzibaIAdres']['adres']
                    print(f"Adres Rej.:      {s.get('ulica','')} {s.get('nrDomu','')}/{s.get('nrLokalu','')}, {s.get('kodPocztowy','')} {s.get('miejscowosc','')}")
                except: pass
                
                # Kapitał
                try:
                    kap = krs_data['dzial1']['kapital']['wysokoscKapitaluZakladowego']
                    print(f"Kapitał zakł.:   {kap.get('wartosc')} {kap.get('waluta')}")
                except: pass

                # Reprezentacja (Ważne dla B2B)
                print_section("REPREZENTACJA / WŁAŚCICIELE")
                found_rep = False
                
                # A. Wspólnicy (Sp.J., Sp.K.)
                wspolnicy = krs_data.get('dzial1', {}).get('wspolnicySpolki', []) or krs_data.get('dzial1', {}).get('wspolnicy', [])
                for w in wspolnicy:
                    if 'nazwisko' in w:
                         print(f" [Wspólnik]      {w['imiona']['imie']} {w['nazwisko']['nazwiskoI']}")
                         found_rep = True
                    elif 'identyfikator' in w:
                         print(f" [Wspólnik]      {w.get('nazwa')}") # Inna firma
                         found_rep = True
                
                # B. Zarząd (Sp. z o.o., S.A.)
                organ = krs_data.get('dzial2', {}).get('organUprawniony', {}).get('wchodzacyWSkladOrganu', [])
                for o in organ:
                    if 'nazwisko' in o:
                        funkcja = o.get('funkcjaWOrganie', 'Zarząd')
                        print(f" [{funkcja[:15]}] {o['imiona']['imie']} {o['nazwisko']['nazwiskoI']}")
                        found_rep = True
                
                if not found_rep: print("(Brak danych o osobach fizycznych w odpisie aktualnym)")

                # Dokumenty Finansowe (Weryfikacja czy firma działa)
                print_section("OSTATNIE SPRAWOZDANIA FINANSOWE")
                try:
                    docs = krs_data['dzial3']['wzmiankiOZlozonychDokumentach']['wzmianka']
                    if isinstance(docs, dict): docs = [docs]
                    # Filtrowanie tylko tych z datą
                    docs = [d for d in docs if d.get('zaOkresDo')]
                    docs.sort(key=lambda x: x['zaOkresDo'], reverse=True)
                    
                    if docs:
                        last = docs[0]
                        print(f"Ostatni okres:   {last.get('zaOkresOd')} - {last.get('zaOkresDo')}")
                        print(f"Data złożenia:   {last.get('dataZlozenia')}")
                    else:
                        print("BRAK ZŁOŻONYCH SPRAWOZDAŃ! (Ryzyko)")
                except:
                    print("Brak wzmianek o dokumentach.")

                # Zezwolenia w KRS (jeśli są)
                try:
                    perms_krs = krs_data['dzial3']['informacjaOKoncesjachLicencjachZezwoleniach']
                    if isinstance(perms_krs, dict): perms_krs = [perms_krs]
                    if perms_krs:
                        print_section(f"ZEZWOLENIA W KRS ({len(perms_krs)})")
                        for p in perms_krs:
                            print(f" * {p.get('rodzaj')} (Decyzja: {p.get('numerDecyzji')})")
                except: pass

    if not ceidg and not vat:
        print("!!! NIE ZNALEZIONO FIRMY W ŻADNYM REJESTRZE !!!")