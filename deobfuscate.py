#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Skrypt do deofuskacji plików JavaScript i HTML
Przywraca oryginalne pliki z kopii zapasowych lub próbuje zdeofuskować kod
"""

import os
import sys
import re
import shutil
import base64
import json
from pathlib import Path
from typing import List, Tuple, Optional

# Kolory dla terminala
class Colors:
    GREEN = '\033[92m'
    YELLOW = '\033[93m'
    RED = '\033[91m'
    BLUE = '\033[94m'
    RESET = '\033[0m'
    BOLD = '\033[1m'

def print_success(msg):
    print(f"{Colors.GREEN}✓{Colors.RESET} {msg}")

def print_error(msg):
    print(f"{Colors.RED}✗{Colors.RESET} {msg}")

def print_warning(msg):
    print(f"{Colors.YELLOW}⚠{Colors.RESET} {msg}")

def print_info(msg):
    print(f"{Colors.BLUE}ℹ{Colors.RESET} {msg}")

def find_all_js_files(root_dir: str) -> List[Path]:
    """Znajduje wszystkie pliki .js w projekcie (pomija node_modules i inne wykluczone foldery)"""
    js_files = []
    excluded_dirs = {'node_modules', '.git', 'build', 'release', 'dist', 'trash', 'fontawesome'}
    
    for root, dirs, files in os.walk(root_dir):
        # Usuń wykluczone foldery z listy do przeszukania
        dirs[:] = [d for d in dirs if d not in excluded_dirs]
        
        for file in files:
            if file.endswith('.js') and not file.endswith('.min.js'):
                file_path = Path(root) / file
                js_files.append(file_path)
    
    return js_files

def restore_from_backup(file_path: Path) -> bool:
    """Przywraca plik z kopii zapasowej jeśli istnieje"""
    backup_path = file_path.with_suffix(file_path.suffix + '.backup')
    
    if backup_path.exists():
        try:
            shutil.copy2(backup_path, file_path)
        except Exception as e:
            print_error(f"Nie można przywrócić {file_path.name} z kopii zapasowej: {e}")
            return False
        return True
    return False

def is_obfuscated_code(code: str) -> bool:
    """Sprawdza czy kod jest zofuskowany"""
    # Wskaźniki ofuskacji:
    # 1. Bardzo długie linie (kompaktowy kod)
    # 2. Base64 stringi
    # 3. Hexadecymalne nazwy zmiennych (0x1234, _0x1234)
    # 4. String array patterns
    # 5. Brak czytelnych nazw funkcji
    
    if len(code) < 100:
        return False
    
    # Sprawdź czy kod jest w jednej linii (kompaktowy)
    lines = code.split('\n')
    if len(lines) < 5 and len(code) > 1000:
        return True
    
    # Sprawdź wzorce ofuskacji
    obfuscation_patterns = [
        r'_0x[a-f0-9]+',  # Hexadecymalne nazwy zmiennych
        r'0x[a-f0-9]{4,}',  # Hexadecymalne wartości
        r'[A-Za-z0-9+/]{50,}={0,2}',  # Base64 stringi
        r'function\s+_0x',  # Zofuskowane funkcje
        r'\["\\x[0-9a-f]{2}"\]',  # Unicode escape sequences
    ]
    
    code_sample = code[:5000]  # Sprawdź pierwsze 5000 znaków
    matches = sum(1 for pattern in obfuscation_patterns if re.search(pattern, code_sample))
    
    return matches >= 2

def beautify_javascript(code: str) -> str:
    """Podstawowe formatowanie JavaScript (bez pełnej deofuskacji)"""
    # To jest tylko podstawowe formatowanie - pełna deofuskacja wymaga specjalistycznych narzędzi
    try:
        # Próba użycia jsbeautifier jeśli jest dostępny
        try:
            import jsbeautifier
            opts = jsbeautifier.default_options()
            opts.indent_size = 2
            opts.preserve_newlines = True
            opts.max_preserve_newlines = 2
            opts.keep_array_indentation = False
            opts.break_chained_methods = False
            return jsbeautifier.beautify(code, opts)
        except ImportError:
            # Spróbuj użyć Node.js i js-beautify jeśli dostępny
            try:
                import subprocess
                import tempfile
                import json
                
                # Sprawdź czy node jest dostępny
                result = subprocess.run(['node', '--version'], 
                                     capture_output=True, 
                                     timeout=5,
                                     stderr=subprocess.DEVNULL)
                if result.returncode == 0:
                    # Spróbuj użyć js-beautify przez Node.js
                    tmp_in_path = None
                    try:
                        with tempfile.NamedTemporaryFile(mode='w', suffix='.js', delete=False, encoding='utf-8') as tmp_in:
                            tmp_in.write(code)
                            tmp_in_path = tmp_in.name
                        
                        # Użyj js-beautify jeśli jest zainstalowany
                        # Escapuj ścieżkę dla bezpieczeństwa
                        safe_path = tmp_in_path.replace('\\', '\\\\').replace('"', '\\"')
                        result = subprocess.run(
                            ['node', '-e', 
                             f'''
                             const fs = require("fs");
                             const code = fs.readFileSync("{safe_path}", "utf8");
                             try {{
                                 const beautify = require("js-beautify");
                                 const beautified = beautify.js(code, {{
                                     indent_size: 2,
                                     preserve_newlines: true,
                                     max_preserve_newlines: 2
                                 }});
                                 process.stdout.write(beautified);
                             }} catch(e) {{
                                 // js-beautify nie jest zainstalowany, użyj podstawowego formatowania
                                 process.stdout.write(code);
                             }}
                             '''],
                            capture_output=True,
                            text=True,
                            timeout=30
                        )
                        
                        if result.returncode == 0 and result.stdout:
                            if os.path.exists(tmp_in_path):
                                os.unlink(tmp_in_path)
                            return result.stdout
                    except Exception as e:
                        if tmp_in_path and os.path.exists(tmp_in_path):
                            try:
                                os.unlink(tmp_in_path)
                            except:
                                pass
            except Exception:
                pass
        
        # Podstawowe formatowanie ręczne (bardzo ograniczone)
        # Dodaj nowe linie po średnikach i nawiasach klamrowych
        code = re.sub(r';(?=[^\s])', ';\n', code)
        code = re.sub(r'\{', '{\n', code)
        code = re.sub(r'\}', '\n}\n', code)
        return code
    except Exception as e:
        print_warning(f"Błąd podczas formatowania: {e}")
        return code

def decode_base64_strings(code: str) -> str:
    """Próbuje zdekodować base64 stringi w kodzie"""
    def decode_match(match):
        try:
            decoded = base64.b64decode(match.group(0)).decode('utf-8')
            return f'"{decoded}"'  # Zwróć jako string
        except:
            return match.group(0)  # Jeśli nie można zdekodować, zwróć oryginał
    
    # Znajdź base64 stringi (długie ciągi base64)
    pattern = r'["\']([A-Za-z0-9+/]{20,}={0,2})["\']'
    code = re.sub(pattern, decode_match, code)
    return code

def deobfuscate_js_file(file_path: Path, use_backup: bool = True) -> bool:
    """Deofuskuje pojedynczy plik JS"""
    try:
        # Najpierw spróbuj przywrócić z kopii zapasowej
        if use_backup and restore_from_backup(file_path):
            print_success(f"Przywrócono {file_path.name} z kopii zapasowej")
            return True
        
        # Jeśli nie ma kopii zapasowej, spróbuj zdeofuskować
        with open(file_path, 'r', encoding='utf-8', errors='ignore') as f:
            code = f.read()
        
        if not is_obfuscated_code(code):
            print_info(f"{file_path.name} nie jest zofuskowany, pomijam")
            return False
        
        print_info(f"Próba deofuskacji {file_path.name}...")
        
        # Podstawowe deofuskacja (ograniczona)
        deobfuscated = code
        deobfuscated = decode_base64_strings(deobfuscated)
        deobfuscated = beautify_javascript(deobfuscated)
        
        # Zapisz zofuskowany kod
        backup_path = file_path.with_suffix(file_path.suffix + '.obfuscated')
        if not backup_path.exists():
            shutil.copy2(file_path, backup_path)
            print_info(f"Utworzono kopię zofuskowanego pliku: {backup_path.name}")
        
        with open(file_path, 'w', encoding='utf-8') as f:
            f.write(deobfuscated)
        
        print_success(f"Zdeofuskowano {file_path.name} (podstawowa deofuskacja)")
        return True
        
    except Exception as e:
        print_error(f"Błąd podczas deofuskacji {file_path.name}: {e}")
        return False

def deobfuscate_html_file(html_path: Path, use_backup: bool = True) -> bool:
    """Deofuskuje plik HTML - przywraca inline skrypty"""
    try:
        # Najpierw spróbuj przywrócić z kopii zapasowej
        if use_backup and restore_from_backup(html_path):
            print_success(f"Przywrócono {html_path.name} z kopii zapasowej")
            return True
        
        # Jeśli nie ma kopii zapasowej, spróbuj zdeofuskować inline skrypty
        with open(html_path, 'r', encoding='utf-8', errors='ignore') as f:
            html_content = f.read()
        
        # Znajdź wszystkie inline skrypty
        script_pattern = r'<script(?![^>]*\ssrc\s*=\s*["\'][^"\']+["\'])([^>]*?)>([\s\S]*?)</script>'
        scripts_found = 0
        
        def deobfuscate_script(match):
            nonlocal scripts_found
            attributes = match.group(1)
            script_content = match.group(2).strip()
            
            if not script_content or len(script_content) < 50:
                return match.group(0)  # Pusty lub bardzo krótki skrypt - zostaw bez zmian
            
            if is_obfuscated_code(script_content):
                scripts_found += 1
                print_info(f"  Znaleziono zofuskowany inline skrypt ({len(script_content)} znaków)")
                
                # Podstawowa deofuskacja
                deobfuscated = decode_base64_strings(script_content)
                deobfuscated = beautify_javascript(deobfuscated)
                
                attr_str = f' {attributes}' if attributes.strip() else ''
                return f'<script{attr_str}>\n{deobfuscated}\n</script>'
            
            return match.group(0)  # Nie zofuskowany - zostaw bez zmian
        
        # Zastąp zofuskowane skrypty
        deobfuscated_html = re.sub(script_pattern, deobfuscate_script, html_content, flags=re.IGNORECASE)
        
        if scripts_found > 0:
            # Utwórz kopię zapasową
            backup_path = html_path.with_suffix(html_path.suffix + '.obfuscated')
            if not backup_path.exists():
                shutil.copy2(html_path, backup_path)
                print_info(f"Utworzono kopię zofuskowanego pliku: {backup_path.name}")
            
            # Zapisz zdeofuskowany HTML
            with open(html_path, 'w', encoding='utf-8') as f:
                f.write(deobfuscated_html)
            
            print_success(f"Zdeofuskowano {scripts_found} inline skryptów w {html_path.name}")
            return True
        else:
            print_info(f"Nie znaleziono zofuskowanych inline skryptów w {html_path.name}")
            return False
        
    except Exception as e:
        print_error(f"Błąd podczas deofuskacji {html_path.name}: {e}")
        return False

def main():
    """Główna funkcja deofuskacji"""
    print(f"{Colors.BOLD}{Colors.BLUE}")
    print("=" * 70)
    print("  DEOFUSKACJA PLIKÓW JAVASCRIPT I HTML")
    print("=" * 70)
    print(f"{Colors.RESET}\n")
    
    # Znajdź katalog główny projektu
    script_dir = Path(__file__).parent.absolute()
    project_root = script_dir
    
    print_info(f"Katalog projektu: {project_root}\n")
    
    # Lista plików do przetworzenia
    files_processed = 0
    files_restored = 0
    files_deobfuscated = 0
    
    # 1. Przetwórz główny plik HTML
    html_file = project_root / 'Nexus-Pos.html'
    if html_file.exists():
        print(f"\n{Colors.BOLD}Przetwarzanie pliku HTML:{Colors.RESET}")
        if deobfuscate_html_file(html_file):
            files_processed += 1
            if (project_root / 'Nexus-Pos.html.backup').exists():
                files_restored += 1
            else:
                files_deobfuscated += 1
    else:
        print_warning(f"Plik {html_file.name} nie istnieje")
    
    # 2. Znajdź wszystkie pliki JS
    print(f"\n{Colors.BOLD}Przetwarzanie plików JavaScript:{Colors.RESET}")
    js_files = find_all_js_files(str(project_root))
    
    print_info(f"Znaleziono {len(js_files)} plików JS do sprawdzenia\n")
    
    # Przetwórz każdy plik JS
    for js_file in js_files:
        if deobfuscate_js_file(js_file):
            files_processed += 1
            if (js_file.with_suffix(js_file.suffix + '.backup')).exists():
                files_restored += 1
            else:
                files_deobfuscated += 1
    
    # Podsumowanie
    print(f"\n{Colors.BOLD}{'=' * 70}{Colors.RESET}")
    print(f"{Colors.BOLD}PODSUMOWANIE:{Colors.RESET}")
    print(f"  Przetworzonych plików: {files_processed}")
    print(f"  Przywróconych z kopii zapasowych: {files_restored}")
    print(f"  Zdeofuskowanych: {files_deobfuscated}")
    print(f"{Colors.BOLD}{'=' * 70}{Colors.RESET}\n")
    
    if files_processed == 0:
        print_warning("Nie znaleziono zofuskowanych plików do przetworzenia")
        print_info("Sprawdź czy pliki są rzeczywiście zofuskowane")
    else:
        print_success("Deofuskacja zakończona!")
        print_info("UWAGA: Pełna deofuskacja może wymagać specjalistycznych narzędzi")
        print_info("Jeśli kod nadal jest trudny do odczytania, rozważ:")
        print_info("  1. Przywróć oryginalne pliki z Git: git checkout js/ Nexus-Pos.html")
        print_info("  2. Zainstaluj jsbeautifier: pip install jsbeautifier")
        print_info("  3. Użyj narzędzi online: deobfuscator.io")
        print_info("  4. Zainstaluj js-beautify w Node.js: npm install -g js-beautify")

if __name__ == '__main__':
    try:
        main()
    except KeyboardInterrupt:
        print(f"\n{Colors.YELLOW}Przerwano przez użytkownika{Colors.RESET}")
        sys.exit(1)
    except Exception as e:
        print_error(f"Krytyczny błąd: {e}")
        import traceback
        traceback.print_exc()
        sys.exit(1)

