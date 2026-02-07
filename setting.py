import tkinter as tk
from tkinter import messagebox, ttk
import json
import pyodbc
import os

CONFIG_FILE = 'connector_config.json'

# Domyślna konfiguracja
DEFAULT_CONFIG = {
    "sql_server": "(local)\\INSOFT2014",
    "db_name": "delikateski",
    "db_user": "pos_user",
    "db_pass": "NexusExport123!",
    "client_id": "u3rsMGbfxEbA5hnZpSj5ZnC0Z4F3", # Twój Client ID
    "firebase_key": "firebase-admin-key.json"
}

def load_config():
    if os.path.exists(CONFIG_FILE):
        with open(CONFIG_FILE, 'r') as f:
            return json.load(f)
    return DEFAULT_CONFIG

def save_config():
    config = {
        "sql_server": entry_server.get(),
        "db_name": entry_dbname.get(),
        "db_user": entry_user.get(),
        "db_pass": entry_pass.get(),
        "client_id": entry_client.get(),
        "firebase_key": entry_key.get()
    }
    with open(CONFIG_FILE, 'w') as f:
        json.dump(config, f, indent=4)
    messagebox.showinfo("Sukces", "Zapisano ustawienia pomyślnie!")

def create_sql_user():
    """Tworzy użytkownika SQL używając Autoryzacji Windows (jako Administrator)"""
    server = entry_server.get()
    dbname = entry_dbname.get()
    user = entry_user.get()
    password = entry_pass.get()

    try:
        # Łączymy się jako Administrator (Windows Authentication - Trusted_Connection=yes)
        # Wymaga uruchomienia tego skryptu na koncie użytkownika Windows, który ma dostęp do SQL (np. Administrator)
        conn_str = f"DRIVER={{ODBC Driver 17 for SQL Server}};SERVER={server};DATABASE={dbname};Trusted_Connection=yes;"
        cnxn = pyodbc.connect(conn_str, autocommit=True)
        cursor = cnxn.cursor()

        # 1. Tworzenie Loginu (na poziomie serwera)
        try:
            cursor.execute(f"CREATE LOGIN [{user}] WITH PASSWORD=N'{password}', DEFAULT_DATABASE=[{dbname}], CHECK_EXPIRATION=OFF, CHECK_POLICY=OFF")
        except pyodbc.Error:
            print("Login prawdopodobnie już istnieje (pomijam).")

        # 2. Tworzenie Użytkownika (na poziomie bazy)
        cursor.execute(f"USE [{dbname}]")
        try:
            cursor.execute(f"CREATE USER [{user}] FOR LOGIN [{user}]")
        except pyodbc.Error:
            print("Użytkownik w bazie już istnieje (pomijam).")

        # 3. Nadawanie uprawnień (db_datareader, db_datawriter)
        cursor.execute(f"EXEC sp_addrolemember N'db_datareader', N'{user}'")
        cursor.execute(f"EXEC sp_addrolemember N'db_datawriter', N'{user}'")
        
        messagebox.showinfo("Sukces", f"Użytkownik '{user}' został utworzony i ma uprawnienia do bazy '{dbname}'.")
        cnxn.close()

    except Exception as e:
        messagebox.showerror("Błąd", f"Nie udało się utworzyć użytkownika.\nUpewnij się, że jesteś zalogowany w Windows jako Administrator.\n\nSzczegóły: {e}")

# --- GUI ---
root = tk.Tk()
root.title("Konfigurator Nexus POS -> PC-Market")
root.geometry("500x450")

conf = load_config()

tk.Label(root, text="Adres Serwera SQL (np. (local)\INSOFT2014):").pack(pady=2)
entry_server = tk.Entry(root, width=50)
entry_server.insert(0, conf.get("sql_server"))
entry_server.pack()

tk.Label(root, text="Nazwa Bazy Danych (np. delikateski):").pack(pady=2)
entry_dbname = tk.Entry(root, width=50)
entry_dbname.insert(0, conf.get("db_name"))
entry_dbname.pack()

tk.Label(root, text="Użytkownik SQL (Domyślnie pos_user):").pack(pady=2)
entry_user = tk.Entry(root, width=50)
entry_user.insert(0, conf.get("db_user"))
entry_user.pack()

tk.Label(root, text="Hasło SQL:").pack(pady=2)
entry_pass = tk.Entry(root, width=50) # show="*" aby ukryć
entry_pass.insert(0, conf.get("db_pass"))
entry_pass.pack()

tk.Button(root, text="🔧 UTWÓRZ UŻYTKOWNIKA SQL AUTOMATYCZNIE", command=create_sql_user, bg="#dddddd").pack(pady=10)

tk.Label(root, text="Client ID (z Firestore):").pack(pady=2)
entry_client = tk.Entry(root, width=50)
entry_client.insert(0, conf.get("client_id"))
entry_client.pack()

tk.Label(root, text="Plik klucza Firebase (JSON):").pack(pady=2)
entry_key = tk.Entry(root, width=50)
entry_key.insert(0, conf.get("firebase_key"))
entry_key.pack()

tk.Button(root, text="💾 ZAPISZ KONFIGURACJĘ", command=save_config, bg="#4CAF50", fg="white", font=("Arial", 10, "bold")).pack(pady=20)

root.mainloop()