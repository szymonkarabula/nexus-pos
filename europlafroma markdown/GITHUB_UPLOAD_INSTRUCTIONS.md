# Instrukcja wgrania projektu na GitHub

## Krok 1: Utwórz prywatne repozytorium na GitHub

1. Zaloguj się na https://github.com
2. Kliknij przycisk "+" w prawym górnym rogu
3. Wybierz "New repository"
4. Wypełnij:
   - **Repository name:** `nexus-pos` (lub dowolna inna nazwa)
   - **Description:** (opcjonalnie) "Nexus POS - System kasowy"
   - **Visibility:** Wybierz **Private** (prywatne)
   - **NIE zaznaczaj** "Initialize this repository with a README"
5. Kliknij "Create repository"

## Krok 2: Połącz lokalne repozytorium z GitHub

Po utworzeniu repozytorium GitHub pokaże Ci instrukcje. Wykonaj następujące komendy w terminalu:

```bash
# Dodaj remote (zamień YOUR_USERNAME na swoją nazwę użytkownika GitHub)
git remote add origin https://github.com/YOUR_USERNAME/nexus-pos.git

# Zmień nazwę głównej gałęzi na main (jeśli potrzeba)
git branch -M main

# Wyślij kod na GitHub
git push -u origin main
```

## Alternatywnie: Użyj GitHub CLI (jeśli masz zainstalowane)

Jeśli masz zainstalowane GitHub CLI (`gh`), możesz użyć:

```bash
# Utwórz prywatne repozytorium i wgraj kod w jednej komendzie
gh repo create nexus-pos --private --source=. --remote=origin --push
```

## Uwagi

- Projekt został już zainicjalizowany jako repozytorium git
- Wszystkie pliki zostały dodane do commita
- Pliki wrażliwe (bazy danych, konfiguracje) są w `.gitignore`
- Plik `firebase-admin-key.json` został dodany - rozważ dodanie go do `.gitignore` jeśli zawiera wrażliwe dane

## Jeśli potrzebujesz zaktualizować .gitignore

Jeśli chcesz wykluczyć więcej plików (np. `firebase-admin-key.json`), dodaj je do `.gitignore` i wykonaj:

```bash
git rm --cached firebase-admin-key.json
git commit -m "Remove sensitive file from tracking"
git push
```



