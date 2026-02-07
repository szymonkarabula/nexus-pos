# Dokumentacja Środowiska Testowego EuroPlatform

**Data utworzenia:** 2026-01-22T18:45:51.310057

**Środowisko:** EP/TEST
**Host:** edge-api-test.europlatform.pl:443
**RadServ:** https://127.0.0.1:10443 (v3.5.1)

{
  "data_utworzenia": "2026-01-22T18:45:51.310057",
  "srodowisko": "EP/TEST",
  "host": "edge-api-test.europlatform.pl:443",
  "radsrv_url": "https://127.0.0.1:10443",
  "radsrv_version": "3.5.1",
  "architektura": {
    "opis": "RadServ działa jako proxy między POS a Edge API",
    "flow": "POS -> RadServ (localhost:10443) -> Edge API (edge-api-test.europlatform.pl:443)",
    "szyfrowanie": "AES-256-CBC, IV=16 zer, PKCS7 padding, Base64 output"
  },
  "rejestracja": {
    "endpoint": "/v2/auth/registration",
    "metoda": "POST",
    "host": "edge-api-test.europlatform.pl:443 (bezpośrednio) LUB 127.0.0.1:10443 (przez RadServ)",
    "pola_wymagane": {
      "mp_vendor_code": "string (NEXUS, INSFT, CCI)",
      "mpuid": "string (24 cyfry: 737883797084000 + location_id + pos_num)",
      "location_id": "string",
      "source": "string (rad3)"
    },
    "pola_opcjonalne": {
      "pin": "string"
    },
    "uwaga": "Edge API NIE akceptuje pola 'pos_num' - numer stanowiska jest w MPUID!",
    "odpowiedz_sukces": {
      "status": 201,
      "body": {
        "token": "JWT token",
        "crypto_key": "216-znakowy klucz (3-cyfrowe liczby)"
      }
    },
    "bledy": {
      "492": "Location nieaktywny lub MPUID już zarejestrowany",
      "493": "REGISTER_NO_FREE_SLOTS - wszystkie sloty zajęte",
      "494": "MPUID ALREADY REGISTERED",
      "500": "Błąd serwera"
    }
  },
  "endpointy_radsrv": {
    "bez_tokena": {
      "/v2/mp/status": {
        "metoda": "POST",
        "szyfrowanie": false,
        "content_type": "application/json",
        "opis": "Status RadServ"
      },
      "/v2/mp/version": {
        "metoda": "POST",
        "szyfrowanie": false,
        "content_type": "application/json",
        "opis": "Wersja RadServ"
      }
    },
    "z_tokenem_zaszyfrowane": {
      "/v2/devices/get_events": {
        "metoda": "POST",
        "szyfrowanie": true,
        "content_type": "application/text",
        "headers": {
          "Authorization": "Bearer <token>",
          "Content-Type": "application/text"
        },
        "opis": "Pobieranie eventów",
        "body_przyklad": {
          "radId": "<mpuid>"
        }
      },
      "/v2/mp/diagnostics": {
        "metoda": "POST",
        "szyfrowanie": true,
        "content_type": "application/text",
        "opis": "Wysyłanie diagnostyki",
        "body_przyklad": {
          "mpuid": "<mpuid>",
          "mp_vendor_code": "NEXUS"
        }
      },
      "/v2/promos/get_promos": {
        "metoda": "POST",
        "szyfrowanie": true,
        "content_type": "application/text",
        "opis": "Pobieranie promocji"
      },
      "/v2/promos/promos_inactivated": {
        "metoda": "POST",
        "szyfrowanie": true,
        "content_type": "application/text",
        "opis": "Dezaktywowane promocje"
      },
      "/v2/pos/online/promo/calculate2": {
        "metoda": "POST",
        "szyfrowanie": true,
        "content_type": "application/text",
        "opis": "Kalkulacja promocji PRZED fiskalizacją"
      },
      "/v2/pos/online/receipts/send_receipt": {
        "metoda": "POST",
        "szyfrowanie": true,
        "content_type": "application/text",
        "opis": "Wysłanie paragonu PO fiskalizacji"
      }
    }
  },
  "endpointy_edge_api": {
    "uwaga": "Większość endpointów zwraca 415 (Unsupported Media Type) lub 404",
    "działające": {
      "/v2/auth/registration": "Działa (201/492/493/494)",
      "/v2/receipts/send_receipt": "Wymaga tokena (499)"
    },
    "nie_działające": [
      "/v2/mp/version",
      "/v2/mp/status",
      "/v2/pos/online/promo/calculate2",
      "/v2/pos/online/receipts/send_receipt"
    ],
    "uwaga_2": "Edge API endpointy są dostępne TYLKO przez RadServ, nie bezpośrednio!"
  },
  "szyfrowanie": {
    "algorytm": "AES-256-CBC",
    "klucz": "32 bajty (pierwsze 32 z 216-znakowego stringa)",
    "parsowanie_klucza": "Co 3 cyfry, modulo 256",
    "iv": "16 bajtów zerowych",
    "padding": "PKCS7",
    "output": "Base64",
    "przyklad": {
      "plaintext": "{\"radId\": \"737883797084000364990001\"}",
      "ciphertext": "j2vh/TrAY8X2OiiZ2dpbWiwfAunvvufeQgMmiMnnGRFSxp5MTMCngx2sNz0uNRuj"
    }
  },
  "tokeny": {
    "lokalizacja_pcpos": "C:\\Program Files\\Insoft\\pcpos7\\RAD3\\",
    "pliki": {
      "rad3_token.dat": "JWT token (196 bajtów)",
      "rad3_cryptokey.dat": "Klucz szyfrowania (216 znaków)"
    },
    "lokalizacja_radsrv": "C:\\rad\\",
    "pliki_radsrv": {
      "remote_config.json": "Token Edge API (zaszyfrowany, 6192 bajtów)",
      "generic/registration_data.json": "Dane rejestracji (zaszyfrowany, 1344 bajty)"
    },
    "format_tokenu": "JWT (3 części: header.payload.signature)",
    "payload_przyklad": {
      "exp": 2084530696,
      "iat": 1768997897,
      "iss": "comp-ci",
      "mpuid": "737883797084000364990001"
    }
  },
  "promocje": {
    "pobieranie": {
      "endpoint": "/v2/promos/get_promos",
      "metoda": "POST",
      "szyfrowanie": true,
      "token": true
    },
    "kalkulacja": {
      "endpoint": "/v2/pos/online/promo/calculate2",
      "metoda": "POST",
      "szyfrowanie": true,
      "token": true,
      "kiedy": "PRZED fiskalizacją",
      "odpowiedz": {
        "onlineRequestId": "number - użyj w send_receipt"
      }
    }
  },
  "paragony": {
    "endpoint": "/v2/pos/online/receipts/send_receipt",
    "metoda": "POST",
    "szyfrowanie": true,
    "token": true,
    "kiedy": "PO fiskalizacji",
    "wymagane_pola": {
      "receipt": {
        "fiscalization": "true",
        "printerId": "Numer drukarki fiskalnej",
        "printoutNumber": "Numer paragonu fiskalnego",
        "dailyReportNumber": "Numer raportu dobowego"
      }
    }
  },
  "konfiguracja": {
    "plik": "C:\\rad\\config2.json",
    "srodowisko_testowe": {
      "environment": "EP/TEST",
      "host": "edge-api-test.europlatform.pl",
      "port": 443
    },
    "srodowisko_produkcyjne": {
      "environment": "EP/PROD",
      "host": "edge-api.europlatform.pl",
      "port": 443
    }
  },
  "znane_problemy": {
    "1": "Edge API nie akceptuje pola 'pos_num' - tylko RadServ",
    "2": "Większość endpointów Edge API zwraca 415/404 - użyj przez RadServ",
    "3": "Token musi być w nagłówku Authorization: Bearer <token>",
    "4": "Zaszyfrowane requesty używają Content-Type: application/text",
    "5": "Niezaszyfrowane requesty używają Content-Type: application/json"
  },
  "checklist_implementacji": [
    "1. Zarejestruj urządzenie przez /v2/auth/registration",
    "2. Zapisz token i crypto_key",
    "3. Używaj RadServ (localhost:10443) nie Edge API bezpośrednio",
    "4. Szyfruj requesty AES-256-CBC z IV=zero",
    "5. Używaj Content-Type: application/text dla zaszyfrowanych",
    "6. Używaj Authorization: Bearer <token> w nagłówkach",
    "7. Wywołaj calculate2 PRZED fiskalizacją",
    "8. Wywołaj send_receipt PO fiskalizacji z danymi fiskalnymi"
  ]
}