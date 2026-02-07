#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
HTTPS Proxy Sniffer dla PC POS / RadServ / EuroPlatform
========================================================

Ten program przechwytuje i loguje całą komunikację HTTP/HTTPS między:
- PC POS → RadServ (localhost:10443)
- RadServ → EuroPlatform (edge-api.europlatform.pl)

Uruchomienie:
    python proxy_sniffer.py

Autor: Cursor AI
Data: 2026-01-21
"""

import socket
import ssl
import threading
import json
import os
import sys
import datetime
import re
from pathlib import Path

# ============================================================================
# KONFIGURACJA
# ============================================================================

PROXY_HOST = "127.0.0.1"
PROXY_PORT = 10444  # Nasz proxy nasłuchuje tutaj

# Gdzie przekazywać ruch (prawdziwy RadServ)
TARGET_HOST = "127.0.0.1"
TARGET_PORT = 10443

# Katalog na logi
LOG_DIR = Path(__file__).parent / "logs"
LOG_DIR.mkdir(exist_ok=True)

# Plik z logami
LOG_FILE = LOG_DIR / f"traffic_{datetime.datetime.now().strftime('%Y%m%d_%H%M%S')}.log"
JSON_LOG_FILE = LOG_DIR / f"traffic_{datetime.datetime.now().strftime('%Y%m%d_%H%M%S')}.json"

# Kolory dla terminala (Windows)
class Colors:
    HEADER = '\033[95m'
    BLUE = '\033[94m'
    CYAN = '\033[96m'
    GREEN = '\033[92m'
    YELLOW = '\033[93m'
    RED = '\033[91m'
    ENDC = '\033[0m'
    BOLD = '\033[1m'

# ============================================================================
# LOGGER
# ============================================================================

class TrafficLogger:
    def __init__(self):
        self.request_counter = 0
        self.log_file = open(LOG_FILE, 'w', encoding='utf-8')
        self.json_log = []
        self.lock = threading.Lock()
        
    def log(self, message, color=None):
        timestamp = datetime.datetime.now().strftime('%Y-%m-%d %H:%M:%S.%f')[:-3]
        log_line = f"[{timestamp}] {message}"
        
        with self.lock:
            # Konsola
            if color:
                print(f"{color}{log_line}{Colors.ENDC}")
            else:
                print(log_line)
            
            # Plik
            self.log_file.write(log_line + "\n")
            self.log_file.flush()
    
    def log_request(self, request_id, method, path, headers, body):
        entry = {
            "id": request_id,
            "timestamp": datetime.datetime.now().isoformat(),
            "direction": "REQUEST",
            "method": method,
            "path": path,
            "headers": dict(headers),
            "body": body
        }
        
        with self.lock:
            self.json_log.append(entry)
            self._save_json()
        
        self.log("=" * 80, Colors.CYAN)
        self.log(f"📤 REQUEST #{request_id}", Colors.GREEN)
        self.log(f"   Method: {method}", Colors.GREEN)
        self.log(f"   Path: {path}", Colors.GREEN)
        self.log(f"   Headers:", Colors.YELLOW)
        for key, value in headers.items():
            # Wyróżnij nagłówek Authorization
            if key.lower() == 'authorization':
                self.log(f"      🔑 {key}: {value}", Colors.RED)
            else:
                self.log(f"      {key}: {value}")
        
        if body:
            self.log(f"   Body:", Colors.YELLOW)
            try:
                parsed = json.loads(body)
                formatted = json.dumps(parsed, indent=6, ensure_ascii=False)
                for line in formatted.split('\n'):
                    self.log(f"      {line}")
            except:
                self.log(f"      {body[:2000]}")
    
    def log_response(self, request_id, status_code, headers, body):
        entry = {
            "id": request_id,
            "timestamp": datetime.datetime.now().isoformat(),
            "direction": "RESPONSE",
            "status_code": status_code,
            "headers": dict(headers),
            "body": body
        }
        
        with self.lock:
            self.json_log.append(entry)
            self._save_json()
        
        color = Colors.GREEN if status_code < 400 else Colors.RED
        self.log(f"📥 RESPONSE #{request_id}", color)
        self.log(f"   Status: {status_code}", color)
        self.log(f"   Headers:", Colors.YELLOW)
        for key, value in headers.items():
            self.log(f"      {key}: {value}")
        
        if body:
            self.log(f"   Body:", Colors.YELLOW)
            try:
                parsed = json.loads(body)
                formatted = json.dumps(parsed, indent=6, ensure_ascii=False)
                for line in formatted.split('\n'):
                    self.log(f"      {line}")
            except:
                # Może być binarny
                if len(body) < 2000:
                    self.log(f"      {body}")
                else:
                    self.log(f"      [Binary data, {len(body)} bytes]")
        
        self.log("=" * 80, Colors.CYAN)
    
    def _save_json(self):
        with open(JSON_LOG_FILE, 'w', encoding='utf-8') as f:
            json.dump(self.json_log, f, indent=2, ensure_ascii=False)
    
    def get_next_request_id(self):
        with self.lock:
            self.request_counter += 1
            return self.request_counter

logger = TrafficLogger()

# ============================================================================
# HTTP PARSER
# ============================================================================

def parse_http_request(data):
    """Parsuje surowe dane HTTP request"""
    try:
        # Rozdziel nagłówki od body
        if b'\r\n\r\n' in data:
            header_data, body = data.split(b'\r\n\r\n', 1)
        else:
            header_data = data
            body = b''
        
        header_lines = header_data.decode('utf-8', errors='replace').split('\r\n')
        
        # Pierwsza linia: GET /path HTTP/1.1
        first_line = header_lines[0]
        parts = first_line.split(' ')
        method = parts[0] if len(parts) > 0 else ''
        path = parts[1] if len(parts) > 1 else ''
        
        # Nagłówki
        headers = {}
        for line in header_lines[1:]:
            if ':' in line:
                key, value = line.split(':', 1)
                headers[key.strip()] = value.strip()
        
        return method, path, headers, body.decode('utf-8', errors='replace')
    except Exception as e:
        logger.log(f"Error parsing request: {e}", Colors.RED)
        return None, None, {}, ""

def parse_http_response(data):
    """Parsuje surowe dane HTTP response"""
    try:
        # Rozdziel nagłówki od body
        if b'\r\n\r\n' in data:
            header_data, body = data.split(b'\r\n\r\n', 1)
        else:
            header_data = data
            body = b''
        
        header_lines = header_data.decode('utf-8', errors='replace').split('\r\n')
        
        # Pierwsza linia: HTTP/1.1 200 OK
        first_line = header_lines[0]
        parts = first_line.split(' ')
        status_code = int(parts[1]) if len(parts) > 1 else 0
        
        # Nagłówki
        headers = {}
        for line in header_lines[1:]:
            if ':' in line:
                key, value = line.split(':', 1)
                headers[key.strip()] = value.strip()
        
        return status_code, headers, body.decode('utf-8', errors='replace')
    except Exception as e:
        logger.log(f"Error parsing response: {e}", Colors.RED)
        return 0, {}, ""

# ============================================================================
# PROXY HANDLER
# ============================================================================

def handle_client(client_socket, client_address):
    """Obsługuje połączenie od klienta (PC POS)"""
    request_id = logger.get_next_request_id()
    
    logger.log(f"🔌 New connection from {client_address}", Colors.BLUE)
    
    try:
        # Odbierz dane od klienta
        client_socket.settimeout(30)
        request_data = b''
        
        while True:
            try:
                chunk = client_socket.recv(8192)
                if not chunk:
                    break
                request_data += chunk
                
                # Sprawdź czy mamy kompletny request
                if b'\r\n\r\n' in request_data:
                    # Sprawdź Content-Length
                    headers_end = request_data.find(b'\r\n\r\n')
                    headers_part = request_data[:headers_end].decode('utf-8', errors='replace')
                    
                    content_length = 0
                    for line in headers_part.split('\r\n'):
                        if line.lower().startswith('content-length:'):
                            content_length = int(line.split(':')[1].strip())
                            break
                    
                    body_start = headers_end + 4
                    body_received = len(request_data) - body_start
                    
                    if body_received >= content_length:
                        break
            except socket.timeout:
                break
        
        if not request_data:
            logger.log(f"❌ Empty request from {client_address}", Colors.RED)
            return
        
        # Parsuj request
        method, path, headers, body = parse_http_request(request_data)
        
        if method:
            logger.log_request(request_id, method, path, headers, body)
        
        # Połącz z RadServ
        logger.log(f"🔗 Connecting to RadServ {TARGET_HOST}:{TARGET_PORT}", Colors.BLUE)
        
        target_socket = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
        target_socket.settimeout(30)
        
        # SSL context (ignoruj weryfikację certyfikatu)
        ssl_context = ssl.create_default_context()
        ssl_context.check_hostname = False
        ssl_context.verify_mode = ssl.CERT_NONE
        
        target_socket = ssl_context.wrap_socket(target_socket, server_hostname=TARGET_HOST)
        target_socket.connect((TARGET_HOST, TARGET_PORT))
        
        # Wyślij request do RadServ
        target_socket.sendall(request_data)
        
        # Odbierz odpowiedź
        response_data = b''
        while True:
            try:
                chunk = target_socket.recv(8192)
                if not chunk:
                    break
                response_data += chunk
            except socket.timeout:
                break
            except ssl.SSLError:
                break
        
        target_socket.close()
        
        # Parsuj odpowiedź
        if response_data:
            status_code, resp_headers, resp_body = parse_http_response(response_data)
            logger.log_response(request_id, status_code, resp_headers, resp_body)
        
        # Wyślij odpowiedź do klienta
        client_socket.sendall(response_data)
        
    except Exception as e:
        logger.log(f"❌ Error handling client: {e}", Colors.RED)
        import traceback
        traceback.print_exc()
    finally:
        client_socket.close()

# ============================================================================
# SSL PROXY SERVER
# ============================================================================

def generate_self_signed_cert():
    """Generuje self-signed certyfikat jeśli nie istnieje"""
    cert_file = Path(__file__).parent / "proxy_cert.pem"
    key_file = Path(__file__).parent / "proxy_key.pem"
    
    if cert_file.exists() and key_file.exists():
        return str(cert_file), str(key_file)
    
    logger.log("🔐 Generating self-signed certificate...", Colors.YELLOW)
    
    try:
        from cryptography import x509
        from cryptography.x509.oid import NameOID
        from cryptography.hazmat.primitives import hashes
        from cryptography.hazmat.backends import default_backend
        from cryptography.hazmat.primitives.asymmetric import rsa
        from cryptography.hazmat.primitives import serialization
        import datetime
        
        # Generuj klucz prywatny
        key = rsa.generate_private_key(
            public_exponent=65537,
            key_size=2048,
            backend=default_backend()
        )
        
        # Zapisz klucz
        with open(key_file, "wb") as f:
            f.write(key.private_bytes(
                encoding=serialization.Encoding.PEM,
                format=serialization.PrivateFormat.TraditionalOpenSSL,
                encryption_algorithm=serialization.NoEncryption()
            ))
        
        # Generuj certyfikat
        subject = issuer = x509.Name([
            x509.NameAttribute(NameOID.COUNTRY_NAME, u"PL"),
            x509.NameAttribute(NameOID.STATE_OR_PROVINCE_NAME, u"Mazowieckie"),
            x509.NameAttribute(NameOID.LOCALITY_NAME, u"Warszawa"),
            x509.NameAttribute(NameOID.ORGANIZATION_NAME, u"POS Sniffer"),
            x509.NameAttribute(NameOID.COMMON_NAME, u"localhost"),
        ])
        
        cert = x509.CertificateBuilder().subject_name(
            subject
        ).issuer_name(
            issuer
        ).public_key(
            key.public_key()
        ).serial_number(
            x509.random_serial_number()
        ).not_valid_before(
            datetime.datetime.utcnow()
        ).not_valid_after(
            datetime.datetime.utcnow() + datetime.timedelta(days=365)
        ).add_extension(
            x509.SubjectAlternativeName([
                x509.DNSName(u"localhost"),
                x509.IPAddress(ipaddress.IPv4Address(u"127.0.0.1")),
            ]),
            critical=False,
        ).sign(key, hashes.SHA256(), default_backend())
        
        # Zapisz certyfikat
        with open(cert_file, "wb") as f:
            f.write(cert.public_bytes(serialization.Encoding.PEM))
        
        logger.log(f"✅ Certificate generated: {cert_file}", Colors.GREEN)
        return str(cert_file), str(key_file)
        
    except ImportError:
        logger.log("⚠️ cryptography library not installed, using openssl...", Colors.YELLOW)
        
        # Użyj openssl
        import subprocess
        
        cmd = [
            'openssl', 'req', '-x509', '-newkey', 'rsa:2048',
            '-keyout', str(key_file), '-out', str(cert_file),
            '-days', '365', '-nodes',
            '-subj', '/CN=localhost/O=POS Sniffer/C=PL'
        ]
        
        try:
            subprocess.run(cmd, check=True, capture_output=True)
            logger.log(f"✅ Certificate generated with openssl: {cert_file}", Colors.GREEN)
            return str(cert_file), str(key_file)
        except Exception as e:
            logger.log(f"❌ Failed to generate certificate: {e}", Colors.RED)
            return None, None

def start_proxy_server():
    """Uruchamia serwer proxy HTTPS"""
    
    logger.log("=" * 80, Colors.HEADER)
    logger.log("🔍 POS Traffic Sniffer", Colors.HEADER)
    logger.log("=" * 80, Colors.HEADER)
    logger.log(f"📁 Log file: {LOG_FILE}", Colors.CYAN)
    logger.log(f"📁 JSON log: {JSON_LOG_FILE}", Colors.CYAN)
    logger.log("")
    
    # Generuj certyfikat
    cert_file, key_file = generate_self_signed_cert()
    
    if not cert_file:
        logger.log("❌ Cannot start without SSL certificate", Colors.RED)
        return
    
    # Utwórz socket
    server_socket = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
    server_socket.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
    server_socket.bind((PROXY_HOST, PROXY_PORT))
    server_socket.listen(10)
    
    # SSL context
    ssl_context = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
    ssl_context.load_cert_chain(cert_file, key_file)
    
    logger.log(f"🚀 Proxy server started on https://{PROXY_HOST}:{PROXY_PORT}", Colors.GREEN)
    logger.log(f"🎯 Forwarding to https://{TARGET_HOST}:{TARGET_PORT}", Colors.GREEN)
    logger.log("")
    logger.log("📋 INSTRUKCJA:", Colors.YELLOW)
    logger.log("   1. Zmień w pcpos7.conf:", Colors.YELLOW)
    logger.log(f"      hostname: https://127.0.0.1:{PROXY_PORT}", Colors.YELLOW)
    logger.log("   2. Uruchom PC POS", Colors.YELLOW)
    logger.log("   3. Wykonaj transakcję", Colors.YELLOW)
    logger.log("   4. Sprawdź logi w katalogu 'logs/'", Colors.YELLOW)
    logger.log("")
    logger.log("⏳ Waiting for connections... (Ctrl+C to stop)", Colors.CYAN)
    logger.log("")
    
    try:
        while True:
            client_socket, client_address = server_socket.accept()
            
            try:
                # Wrap z SSL
                ssl_client = ssl_context.wrap_socket(client_socket, server_side=True)
                
                # Obsłuż w osobnym wątku
                thread = threading.Thread(
                    target=handle_client,
                    args=(ssl_client, client_address)
                )
                thread.daemon = True
                thread.start()
                
            except ssl.SSLError as e:
                logger.log(f"⚠️ SSL error: {e}", Colors.YELLOW)
                client_socket.close()
            except Exception as e:
                logger.log(f"❌ Accept error: {e}", Colors.RED)
                client_socket.close()
                
    except KeyboardInterrupt:
        logger.log("\n🛑 Shutting down...", Colors.YELLOW)
    finally:
        server_socket.close()
        logger.log("👋 Goodbye!", Colors.GREEN)

# ============================================================================
# MAIN
# ============================================================================

if __name__ == "__main__":
    import ipaddress
    
    # Włącz kolory w Windows
    if sys.platform == "win32":
        os.system('color')
        # Włącz ANSI escape codes
        import ctypes
        kernel32 = ctypes.windll.kernel32
        kernel32.SetConsoleMode(kernel32.GetStdHandle(-11), 7)
    
    print("""
    ╔═══════════════════════════════════════════════════════════════╗
    ║                                                               ║
    ║   🔍 POS TRAFFIC SNIFFER                                      ║
    ║   Przechwytuje komunikację PC POS ↔ RadServ ↔ EuroPlatform   ║
    ║                                                               ║
    ╚═══════════════════════════════════════════════════════════════╝
    """)
    
    start_proxy_server()
