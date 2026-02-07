"""
Skrypt Python do obfuskacji tylko pliku Nexus-Pos.html
Wywołuje skrypt Node.js z większym limitem pamięci.

Uruchom: python obfuscate-html.py
"""

import subprocess
import sys
import os
import re
from pathlib import Path
import time

def main():
    print("=" * 50)
    print("Obfuskacja pliku Nexus-Pos.html")
    print("=" * 50)
    print()
    
    # Sprawdź czy jesteśmy w odpowiednim katalogu
    script_dir = Path(__file__).parent
    html_file = script_dir / "Nexus-Pos.html"
    js_script = script_dir / "obfuscate-html-only.js"
    
    if not html_file.exists():
        print(f"BŁĄD: Plik Nexus-Pos.html nie istnieje w: {script_dir}")
        print("Upewnij się, że jesteś w katalogu głównym projektu")
        sys.exit(1)
    
    if not js_script.exists():
        print(f"BŁĄD: Skrypt obfuscate-html-only.js nie istnieje w: {script_dir}")
        sys.exit(1)
    
    # Sprawdź czy Node.js jest dostępny
    try:
        result = subprocess.run(["node", "--version"], 
                              capture_output=True, 
                              text=True, 
                              timeout=5)
        if result.returncode != 0:
            raise FileNotFoundError
        print(f"[OK] Node.js znaleziony: {result.stdout.strip()}")
    except (FileNotFoundError, subprocess.TimeoutExpired):
        print("BŁĄD: Node.js nie jest zainstalowany lub nie znajduje się w PATH")
        print("Zainstaluj Node.js lub dodaj go do PATH")
        sys.exit(1)
    
    # Sprawdź rozmiar pliku przed obfuskacją
    file_size_mb = html_file.stat().st_size / (1024 * 1024)
    print(f"[OK] Plik HTML znaleziony: {html_file}")
    print(f"  Rozmiar: {file_size_mb:.2f} MB")
    print()
    
    # Uruchom obfuskację z większym limitem pamięci (8GB)
    print("Uruchamianie obfuskacji z limitem pamięci 8GB...")
    print("-" * 50)
    
    try:
        # Uruchom proces z przechwytywaniem outputu
        process = subprocess.Popen(
            ["node", "--max-old-space-size=8192", str(js_script)],
            cwd=str(script_dir),
            stdout=subprocess.PIPE,
            stderr=subprocess.STDOUT,
            text=True,
            bufsize=1,
            universal_newlines=True
        )
        
        # Przetwarzaj output linia po linii
        total_scripts = None
        current_script = 0
        last_status = None
        progress_regex = re.compile(r'PROGRESS:(\d+):(\d+)(?::(\w+))?')
        info_regex = re.compile(r'\[ObfuscateHTML\]')
        
        print("\nPostep obfuskacji:")
        print("-" * 50)
        
        for line in process.stdout:
            line_stripped = line.strip()
            
            # Sprawdź czy to linia z postępem
            progress_match = progress_regex.search(line)
            if progress_match:
                current_script = int(progress_match.group(1))
                total_scripts = int(progress_match.group(2))
                status = progress_match.group(3) if progress_match.group(3) else 'PROCESSING'
                
                # Narysuj pasek postępu
                percentage = (current_script / total_scripts) * 100
                bar_length = 40
                filled_length = int(bar_length * current_script // total_scripts)
                bar = '#' * filled_length + '.' * (bar_length - filled_length)
                
                # Status tekstowy
                status_text = {
                    'START': 'Obfuskowanie...',
                    'DONE': 'Zakonczono',
                    'ERROR': 'Blad!',
                    'PROCESSING': 'Przetwarzanie...'
                }.get(status, '')
                
                # Wyczyść linię i wypisz nowy pasek z statusem
                status_line = f'\r[{bar}] {current_script}/{total_scripts} ({percentage:.1f}%) - {status_text}'
                print(status_line, end='', flush=True)
                last_status = status
            elif info_regex.search(line) and line_stripped:
                # Informacyjne linie - wypisz w nowej linii (zakończ poprzednią linię paska)
                if total_scripts and last_status:
                    print()  # Nowa linia przed informacją
                print(line_stripped)
                last_status = None
        
        # Zakończ pasek postępu nową linią
        if total_scripts:
            print("\n")  # Nowa linia po pasku postępu
            print("-" * 50)
        
        # Czekaj na zakończenie procesu
        return_code = process.wait()
        
        # Utwórz wynik dla zgodności z subprocess.run
        class Result:
            returncode = return_code
        result = Result()
        
        print("-" * 50)
        
        if result.returncode == 0:
            print()
            print("=" * 50)
            print("[OK] Obfuskacja zakonczona pomyslnie!")
            print("=" * 50)
            print(f"Kopia zapasowa: {html_file}.backup")
            print()
            
            # Sprawdź nowy rozmiar
            if html_file.exists():
                new_size_mb = html_file.stat().st_size / (1024 * 1024)
                print(f"Nowy rozmiar pliku: {new_size_mb:.2f} MB")
                if new_size_mb > file_size_mb * 2:
                    print(f"[UWAGA] Rozmiar pliku wzrosl znacznie!")
        else:
            print()
            print("=" * 50)
            print("❌ Obfuskacja nie powiodła się!")
            print("=" * 50)
            print("Plik został przywrócony z kopii zapasowej (jeśli istniała)")
            sys.exit(1)
            
    except subprocess.TimeoutExpired:
        print()
        print("❌ BŁĄD: Obfuskacja przekroczyła limit czasu (10 minut)")
        print("Plik może być zbyt duży lub wystąpił problem z pamięcią")
        sys.exit(1)
    except KeyboardInterrupt:
        print()
        print("\n[UWAGA] Przerwano przez uzytkownika")
        sys.exit(1)
    except Exception as e:
        print()
        print(f"❌ BŁĄD: {str(e)}")
        sys.exit(1)

if __name__ == "__main__":
    main()

