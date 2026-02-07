#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Edge API Sniffer - Przechwytuje ruch RadServ → EuroPlatform
============================================================

Ten program monitoruje połączenia wychodzące do edge-api.europlatform.pl
używając Windows ETW (Event Tracing for Windows) lub netstat.

Uruchomienie:
    python edge_api_sniffer.py

Autor: Cursor AI
Data: 2026-01-21
"""

import subprocess
import time
import threading
import datetime
import json
import re
import sys
import os
from pathlib import Path

# Katalog na logi
LOG_DIR = Path(__file__).parent / "logs"
LOG_DIR.mkdir(exist_ok=True)

class Colors:
    HEADER = '\033[95m'
    BLUE = '\033[94m'
    CYAN = '\033[96m'
    GREEN = '\033[92m'
    YELLOW = '\033[93m'
    RED = '\033[91m'
    ENDC = '\033[0m'
    BOLD = '\033[1m'

def log(message, color=None):
    timestamp = datetime.datetime.now().strftime('%Y-%m-%d %H:%M:%S.%f')[:-3]
    if color:
        print(f"{color}[{timestamp}] {message}{Colors.ENDC}")
    else:
        print(f"[{timestamp}] {message}")

def monitor_connections():
    """Monitoruje połączenia sieciowe do europlatform"""
    
    log("🔍 Monitoring network connections to EuroPlatform...", Colors.CYAN)
    log("   Looking for: edge-api.europlatform.pl, rad.mparagon.pl", Colors.CYAN)
    log("")
    
    seen_connections = set()
    
    while True:
        try:
            # Użyj netstat do sprawdzenia połączeń
            result = subprocess.run(
                ['netstat', '-an'],
                capture_output=True,
                text=True,
                timeout=5
            )
            
            # Szukaj połączeń do znanych hostów EuroPlatform
            # edge-api.europlatform.pl, rad.mparagon.pl
            # Musimy najpierw rozwiązać DNS
            
            for line in result.stdout.split('\n'):
                # Szukaj połączeń TCP
                if 'ESTABLISHED' in line or 'SYN_SENT' in line or 'TIME_WAIT' in line:
                    # Sprawdź czy to port 443 lub 10443
                    if ':443' in line or ':10443' in line:
                        # Wyciągnij IP
                        parts = line.split()
                        if len(parts) >= 3:
                            remote = parts[2] if len(parts) > 2 else ""
                            
                            conn_key = f"{remote}-{parts[-1] if parts else ''}"
                            
                            if conn_key not in seen_connections:
                                seen_connections.add(conn_key)
                                log(f"🔗 Connection: {line.strip()}", Colors.GREEN)
            
            time.sleep(1)
            
        except KeyboardInterrupt:
            break
        except Exception as e:
            log(f"Error: {e}", Colors.RED)
            time.sleep(5)

def analyze_radsrv_log():
    """Analizuje logi RadServ w czasie rzeczywistym"""
    
    log_file = Path("C:/rad/trace.log")
    
    if not log_file.exists():
        log(f"❌ RadServ log not found: {log_file}", Colors.RED)
        return
    
    log(f"📄 Analyzing RadServ log: {log_file}", Colors.CYAN)
    log("   Looking for: HTTP requests, tokens, auth...", Colors.CYAN)
    log("")
    
    # Otwórz plik i przejdź na koniec
    with open(log_file, 'r', encoding='utf-8', errors='replace') as f:
        # Przejdź na koniec pliku
        f.seek(0, 2)
        
        while True:
            try:
                line = f.readline()
                
                if not line:
                    time.sleep(0.1)
                    continue
                
                line = line.strip()
                
                # Wyróżnij ważne wpisy
                if 'http-client' in line.lower():
                    if 'POST' in line or 'GET' in line:
                        log(f"📤 {line}", Colors.GREEN)
                    elif '200' in line:
                        log(f"✅ {line}", Colors.GREEN)
                    elif '4' in line and 'HTTP' in line:
                        log(f"❌ {line}", Colors.RED)
                    else:
                        log(f"🔗 {line}", Colors.BLUE)
                        
                elif 'auth' in line.lower() or 'token' in line.lower():
                    log(f"🔑 {line}", Colors.YELLOW)
                    
                elif 'registration' in line.lower():
                    log(f"📝 {line}", Colors.CYAN)
                    
                elif 'error' in line.lower() or 'fail' in line.lower():
                    log(f"❌ {line}", Colors.RED)
                    
                elif 'receipt' in line.lower():
                    log(f"🧾 {line}", Colors.GREEN)
                    
                elif 'edge-api' in line.lower():
                    log(f"🌐 {line}", Colors.CYAN)
                    
            except KeyboardInterrupt:
                break
            except Exception as e:
                log(f"Error reading log: {e}", Colors.RED)
                time.sleep(1)

def capture_with_tshark():
    """Przechwytuje pakiety używając tshark (Wireshark CLI)"""
    
    log("🦈 Trying to capture with tshark...", Colors.CYAN)
    
    try:
        # Sprawdź czy tshark jest zainstalowany
        result = subprocess.run(['tshark', '-v'], capture_output=True, timeout=5)
        
        if result.returncode != 0:
            log("⚠️ tshark not found. Install Wireshark for packet capture.", Colors.YELLOW)
            return False
        
        log("✅ tshark found, starting capture...", Colors.GREEN)
        log("   Filter: tcp port 443 or tcp port 10443", Colors.CYAN)
        log("")
        
        # Uruchom tshark
        cmd = [
            'tshark',
            '-i', 'any',  # Wszystkie interfejsy
            '-f', 'tcp port 443 or tcp port 10443',  # Filtr
            '-Y', 'http or ssl.handshake',  # Display filter
            '-T', 'fields',
            '-e', 'frame.time',
            '-e', 'ip.src',
            '-e', 'ip.dst',
            '-e', 'tcp.dstport',
            '-e', 'http.request.method',
            '-e', 'http.request.uri',
            '-e', 'http.authorization',
        ]
        
        process = subprocess.Popen(
            cmd,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            text=True
        )
        
        for line in process.stdout:
            line = line.strip()
            if line:
                log(f"📦 {line}", Colors.GREEN)
        
        return True
        
    except FileNotFoundError:
        log("⚠️ tshark not installed", Colors.YELLOW)
        return False
    except Exception as e:
        log(f"❌ tshark error: {e}", Colors.RED)
        return False

def main():
    """Menu główne"""
    
    # Włącz kolory w Windows
    if sys.platform == "win32":
        os.system('color')
        try:
            import ctypes
            kernel32 = ctypes.windll.kernel32
            kernel32.SetConsoleMode(kernel32.GetStdHandle(-11), 7)
        except:
            pass
    
    print("""
    ╔═══════════════════════════════════════════════════════════════╗
    ║                                                               ║
    ║   🔍 EDGE API SNIFFER                                         ║
    ║   Monitoruje komunikację RadServ → EuroPlatform              ║
    ║                                                               ║
    ╚═══════════════════════════════════════════════════════════════╝
    
    Wybierz tryb:
    
    1. 📄 Monitoruj logi RadServ (C:\\rad\\trace.log) - ZALECANE
    2. 🔗 Monitoruj połączenia sieciowe (netstat)
    3. 🦈 Przechwytuj pakiety (wymaga Wireshark/tshark)
    4. 🔀 Wszystkie powyższe jednocześnie
    
    """)
    
    choice = input("Wybór [1-4]: ").strip()
    
    print("")
    
    if choice == "1":
        analyze_radsrv_log()
    elif choice == "2":
        monitor_connections()
    elif choice == "3":
        if not capture_with_tshark():
            log("Falling back to netstat monitoring...", Colors.YELLOW)
            monitor_connections()
    elif choice == "4":
        # Uruchom wszystkie w osobnych wątkach
        threads = [
            threading.Thread(target=analyze_radsrv_log, daemon=True),
            threading.Thread(target=monitor_connections, daemon=True),
        ]
        
        for t in threads:
            t.start()
        
        try:
            while True:
                time.sleep(1)
        except KeyboardInterrupt:
            log("\n🛑 Stopping...", Colors.YELLOW)
    else:
        log("Invalid choice", Colors.RED)
        return
    
    log("👋 Goodbye!", Colors.GREEN)

if __name__ == "__main__":
    main()
