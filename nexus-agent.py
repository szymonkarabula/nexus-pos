#!/usr/bin/env python3
"""
Nexus Agent - Python Fallback Version
Uproszczona wersja agenta działająca w Pythonie jako fallback
"""

import os
import sys
import json
import time
import subprocess
import platform
from pathlib import Path
from datetime import datetime

# Firebase Admin SDK
try:
    import firebase_admin
    from firebase_admin import credentials, firestore
except ImportError:
    print("[Agent-Python] ❌ Brak modułu firebase-admin. Zainstaluj: pip install firebase-admin")
    sys.exit(1)

# === KONFIGURACJA ===
APP_DATA_DIR = Path(os.path.expanduser("~")) / "AppData" / "Roaming" / "nexus-pos"
CONFIG_PATH = APP_DATA_DIR / "pos-config.json"
LOCK_FILE = APP_DATA_DIR / "agent.lock"
SERVICE_ACCOUNT_PATHS = [
    Path(__file__).parent / "firebase-admin-key.json",
    Path(__file__).parent.parent / "firebase-admin-key.json",
    Path(__file__).parent.parent.parent / "firebase-admin-key.json",
]

def find_firebase_key():
    """Znajdź plik klucza Firebase"""
    for key_path in SERVICE_ACCOUNT_PATHS:
        if key_path.exists():
            print(f"[Agent-Python] ✅ Znaleziono firebase-admin-key.json: {key_path}")
            return str(key_path)
    print(f"[Agent-Python] ⚠️ Nie znaleziono firebase-admin-key.json")
    return None

def init_firebase():
    """Inicjalizuj Firebase"""
    try:
        key_path = find_firebase_key()
        if not key_path:
            print("[Agent-Python] ❌ Brak klucza Firebase")
            return None
        
        if not firebase_admin._apps:
            cred = credentials.Certificate(key_path)
            firebase_admin.initialize_app(cred)
        
        db = firestore.client()
        print("[Agent-Python] ✅ Firebase połączony")
        return db
    except Exception as e:
        print(f"[Agent-Python] ❌ Błąd Firebase: {e}")
        return None

def load_config():
    """Załaduj konfigurację"""
    try:
        if not CONFIG_PATH.exists():
            print(f"[Agent-Python] ❌ Brak konfiguracji: {CONFIG_PATH}")
            return None
        
        with open(CONFIG_PATH, 'r', encoding='utf-8') as f:
            config = json.load(f)
        
        print(f"[Agent-Python] ✅ Konfiguracja załadowana: clientId={config.get('clientId')}, storeId={config.get('storeId')}, terminalId={config.get('terminalId')}")
        return config
    except Exception as e:
        print(f"[Agent-Python] ❌ Błąd ładowania konfiguracji: {e}")
        return None

def find_nexus_exe():
    """Znajdź NEXUS POS.exe"""
    possible_paths = [
        Path(__file__).parent.parent.parent / "NEXUS POS.exe",
        Path(os.environ.get("LOCALAPPDATA", "")) / "Programs" / "NEXUS POS" / "NEXUS POS.exe",
        Path(os.environ.get("LOCALAPPDATA", "")) / "Programs" / "nexus-pos" / "NEXUS POS.exe",
        Path("C:\\Program Files\\NEXUS POS\\NEXUS POS.exe"),
    ]
    
    for exe_path in possible_paths:
        if exe_path.exists():
            print(f"[Agent-Python] ✅ Znaleziono NEXUS POS.exe: {exe_path}")
            return str(exe_path)
    
    print("[Agent-Python] ⚠️ Nie znaleziono NEXUS POS.exe")
    return None

def execute_command(command, config, db):
    """Wykonaj komendę"""
    nexus_exe = find_nexus_exe()
    if not nexus_exe:
        return {"success": False, "error": "Nie znaleziono NEXUS POS.exe"}
    
    try:
        if command == "start_nexus":
            subprocess.Popen([nexus_exe], shell=True)
            return {"success": True, "message": "Nexus uruchomiony"}
        
        elif command == "stop_nexus":
            subprocess.run(["taskkill", "/F", "/IM", "NEXUS POS.exe"], 
                         capture_output=True, check=False)
            return {"success": True, "message": "Nexus zatrzymany"}
        
        elif command == "restart_nexus":
            subprocess.run(["taskkill", "/F", "/IM", "NEXUS POS.exe"], 
                         capture_output=True, check=False)
            time.sleep(2)
            subprocess.Popen([nexus_exe], shell=True)
            return {"success": True, "message": "Nexus zrestartowany"}
        
        else:
            return {"success": False, "error": f"Nieznana komenda: {command}"}
    
    except Exception as e:
        return {"success": False, "error": str(e)}

def listen_commands(db, config):
    """Nasłuchuj komend z Firestore (on_snapshot - tak jak JavaScript)"""
    commands_path = f"clients/{config['clientId']}/stores/{config['storeId']}/terminals/{config['terminalId']}/remote_commands"
    
    print(f"[Agent-Python] 👂 Nasłuchiwanie komend z: {commands_path}")
    
    def on_snapshot(doc_snapshot, changes, read_time):
        for change in changes:
            if change.type.name == 'ADDED':
                doc = change.document
                command_data = doc.to_dict()
                command = command_data.get('command')
                command_id = doc.id
                
                print(f"[Agent-Python] 📨 Otrzymano komendę: {command}")
                
                result = execute_command(command, config, db)
                
                # Zaktualizuj status komendy
                doc.reference.update({
                    'status': 'completed' if result.get('success') else 'failed',
                    'result': result,
                    'completedAt': firestore.SERVER_TIMESTAMP
                })
                
                print(f"[Agent-Python] ✅ Komenda wykonana: {result.get('message', result.get('error', 'OK'))}")
    
    # Nasłuchuj nowych komend przez on_snapshot (tak jak JavaScript)
    unsubscribe = db.collection(commands_path).where('status', '==', 'pending').on_snapshot(on_snapshot)
    
    # Utrzymaj połączenie (on_snapshot działa w tle)
    try:
        while True:
            time.sleep(1)
    except KeyboardInterrupt:
        print("[Agent-Python] Zatrzymywanie nasłuchiwania...")
        unsubscribe()

def main():
    """Główna funkcja"""
    print("[Agent-Python] 🚀 Uruchamianie Nexus Agent (Python Fallback)...")
    
    # Utwórz katalog AppData jeśli nie istnieje
    APP_DATA_DIR.mkdir(parents=True, exist_ok=True)
    
    # Sprawdź lock file
    if LOCK_FILE.exists():
        try:
            with open(LOCK_FILE, 'r') as f:
                pid = int(f.read().strip())
            # Sprawdź czy proces działa
            try:
                subprocess.run(["tasklist", "/FI", f"PID eq {pid}"], 
                             capture_output=True, check=True)
                print(f"[Agent-Python] ⚠️ Agent już działa (PID: {pid})")
                sys.exit(0)
            except:
                # Proces nie działa - usuń lock
                LOCK_FILE.unlink()
        except:
            pass
    
    # Utwórz lock file
    try:
        with open(LOCK_FILE, 'w') as f:
            f.write(str(os.getpid()))
    except Exception as e:
        print(f"[Agent-Python] ⚠️ Nie udało się utworzyć lock file: {e}")
    
    # Inicjalizuj Firebase
    db = init_firebase()
    if not db:
        print("[Agent-Python] ❌ Nie udało się połączyć z Firebase")
        sys.exit(1)
    
    # Załaduj konfigurację
    config = load_config()
    if not config:
        print("[Agent-Python] ❌ Brak konfiguracji")
        sys.exit(1)
    
    # Nasłuchuj komend
    try:
        listen_commands(db, config)
    except KeyboardInterrupt:
        print("[Agent-Python] Zatrzymywanie agenta...")
    finally:
        if LOCK_FILE.exists():
            LOCK_FILE.unlink()

if __name__ == "__main__":
    main()
