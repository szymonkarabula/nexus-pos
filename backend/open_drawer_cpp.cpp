#include <windows.h>
#include <winspool.h>
#include <algorithm>
#include <cstdint>
#include <cstring>
#include <fstream>
#include <iostream>
#include <sstream>
#include <string>
#include <vector>

#include "json.hpp"

using namespace std;
using json = nlohmann::json;

namespace
{
void log(const string& msg)
{
    cerr << "[C++ Drawer] " << msg << endl;
}

wstring toWide(const string& utf8)
{
    if (utf8.empty())
        return {};

    int len = MultiByteToWideChar(CP_UTF8, 0, utf8.c_str(), static_cast<int>(utf8.size()), nullptr, 0);
    if (len <= 0)
        return {};

    wstring wide(len, L'\0');
    MultiByteToWideChar(CP_UTF8, 0, utf8.c_str(), static_cast<int>(utf8.size()), wide.empty() ? nullptr : &wide[0], len);
    return wide;
}

wstring resolvePrinterName(const string& requestedName)
{
    log("resolvePrinterName: Szukam drukarki: " + requestedName);
    if (requestedName.empty())
    {
        log("resolvePrinterName: Pusta nazwa, zwracam pusty string");
        return {};
    }

    wstring requestedWide = toWide(requestedName);
    wstring requestedLower = requestedWide;
    transform(requestedLower.begin(), requestedLower.end(), requestedLower.begin(), ::towlower);

    DWORD flags = PRINTER_ENUM_LOCAL | PRINTER_ENUM_CONNECTIONS;
    DWORD needed = 0;
    DWORD returned = 0;
    EnumPrintersW(flags, nullptr, 2, nullptr, 0, &needed, &returned);
    log("resolvePrinterName: EnumPrinters potrzebuje " + to_string(needed) + " bajtów, znaleziono " + to_string(returned) + " drukarek");

    if (needed == 0)
    {
        log("resolvePrinterName: Brak drukarek, zwracam oryginalną nazwę");
        return requestedWide;
    }

    vector<BYTE> buffer(needed);
    if (!EnumPrintersW(flags, nullptr, 2, buffer.data(), needed, &needed, &returned))
    {
        DWORD err = GetLastError();
        log("resolvePrinterName: EnumPrinters failed. WinErr=" + to_string(err) + ", zwracam oryginalną nazwę");
        return requestedWide;
    }

    PRINTER_INFO_2W* info = reinterpret_cast<PRINTER_INFO_2W*>(buffer.data());
    log("resolvePrinterName: Przeszukuję " + to_string(returned) + " drukarek...");
    for (DWORD i = 0; i < returned; ++i)
    {
        if (!info[i].pPrinterName)
            continue;
        wstring name = info[i].pPrinterName;
        string nameUtf8(name.begin(), name.end());
        wstring lower = name;
        transform(lower.begin(), lower.end(), lower.begin(), ::towlower);
        log("resolvePrinterName: Sprawdzam drukarkę #" + to_string(i) + ": " + nameUtf8);
        if (lower.find(requestedLower) != wstring::npos)
        {
            log("resolvePrinterName: ZNALEZIONO dopasowanie: " + nameUtf8);
            return name;
        }
    }
    log("resolvePrinterName: Brak dopasowania, zwracam oryginalną nazwę: " + requestedName);
    return requestedWide;
}

bool sendDrawerCommand(const wstring& printerName, string& error)
{
    log("sendDrawerCommand: Otwieranie drukarki: " + string(printerName.begin(), printerName.end()));
    
    HANDLE hPrinter = nullptr;
    PRINTER_DEFAULTSW defaults = {};
    defaults.DesiredAccess = PRINTER_ACCESS_USE;
    
    if (!OpenPrinterW(const_cast<LPWSTR>(printerName.c_str()), &hPrinter, &defaults))
    {
        DWORD lastError = GetLastError();
        error = "Nie można otworzyć drukarki. WinErr=" + to_string(lastError);
        log("BŁĄD: " + error);
        return false;
    }
    
    log("SUKCES: Drukarka otwarta");
    
    // Komenda ESC/POS do otwarcia szuflady: ESC p 0 30 255 0
    // Format: 1B 70 00 1E FF 00
    const unsigned char drawerCommand[] = {0x1B, 0x70, 0x00, 0x1E, 0xFF, 0x00};
    const DWORD commandSize = sizeof(drawerCommand);
    
    log("Wysyłanie komendy otwarcia szuflady (" + to_string(commandSize) + " bajtów)...");
    
    DWORD written = 0;
    DOC_INFO_1W docInfo = {};
    docInfo.pDocName = L"Drawer Open";
    docInfo.pDatatype = L"RAW";
    docInfo.pOutputFile = nullptr;
    
    if (!StartDocPrinterW(hPrinter, 1, reinterpret_cast<BYTE*>(&docInfo)))
    {
        DWORD lastError = GetLastError();
        error = "StartDocPrinter failed. WinErr=" + to_string(lastError);
        log("BŁĄD: " + error);
        ClosePrinter(hPrinter);
        return false;
    }
    
    log("SUKCES: Dokument rozpoczęty");
    
    if (!StartPagePrinter(hPrinter))
    {
        DWORD lastError = GetLastError();
        error = "StartPagePrinter failed. WinErr=" + to_string(lastError);
        log("BŁĄD: " + error);
        EndDocPrinter(hPrinter);
        ClosePrinter(hPrinter);
        return false;
    }
    
    log("SUKCES: Strona rozpoczęta");
    
    if (!WritePrinter(hPrinter, const_cast<LPBYTE>(drawerCommand), commandSize, &written))
    {
        DWORD lastError = GetLastError();
        error = "WritePrinter failed. WinErr=" + to_string(lastError);
        log("BŁĄD: " + error);
        EndPagePrinter(hPrinter);
        EndDocPrinter(hPrinter);
        ClosePrinter(hPrinter);
        return false;
    }
    
    if (written != commandSize)
    {
        error = "Napisałem tylko " + to_string(written) + " z " + to_string(commandSize) + " bajtów";
        log("OSTRZEŻENIE: " + error);
    }
    else
    {
        log("SUKCES: Komenda wysłana (" + to_string(written) + " bajtów)");
    }
    
    if (!EndPagePrinter(hPrinter))
    {
        DWORD lastError = GetLastError();
        log("OSTRZEŻENIE: EndPagePrinter zwrócił błąd. WinErr=" + to_string(lastError));
    }
    else
    {
        log("SUKCES: Strona zakończona");
    }
    
    if (!EndDocPrinter(hPrinter))
    {
        DWORD lastError = GetLastError();
        log("OSTRZEŻENIE: EndDocPrinter zwrócił błąd. WinErr=" + to_string(lastError));
    }
    else
    {
        log("SUKCES: Dokument zakończony");
    }
    
    if (!ClosePrinter(hPrinter))
    {
        DWORD lastError = GetLastError();
        log("OSTRZEŻENIE: ClosePrinter zwrócił błąd. WinErr=" + to_string(lastError));
    }
    else
    {
        log("SUKCES: Drukarka zamknięta");
    }
    
    log("Wysłano " + to_string(written) + " bajtów.");
    return true;
}

string readInputPayload(int argc, wchar_t* argv[])
{
    if (argc >= 2)
    {
        wstring pathWide = argv[1];
        ifstream file(pathWide);
        if (!file)
            throw runtime_error("Nie można otworzyć pliku: " + string(pathWide.begin(), pathWide.end()));
        stringstream buffer;
        buffer << file.rdbuf();
        return buffer.str();
    }

    return string((istreambuf_iterator<char>(cin)),
                   istreambuf_iterator<char>());
}
} // namespace

int wmain(int argc, wchar_t* argv[])
{
    log("=== START C++ DRAWER OPEN ===");
    try
    {
        log("Wczytywanie danych wejściowych...");
        string raw = readInputPayload(argc, argv);
        log("Wczytano " + to_string(raw.size()) + " bajtów danych");
        if (raw.empty())
        {
            log("BŁĄD: Brak danych wejściowych");
            cout << R"({"success":false,"error":"Brak danych wejściowych"})";
            return 0;
        }

        log("Parsowanie JSON...");
        json input = json::parse(raw);
        
        string printerUtf8 = input.value("printerName", "");
        log("Wybrana drukarka (z JSON): " + printerUtf8);
        if (printerUtf8.empty())
        {
            log("BŁĄD: Nie wybrano drukarki");
            cout << R"({"success":false,"error":"Nie wybrano drukarki"})";
            return 0;
        }

        log("Rozwiązywanie nazwy drukarki...");
        wstring printerName = resolvePrinterName(printerUtf8);
        string printerNameUtf8(printerName.begin(), printerName.end());
        log("Finalna nazwa drukarki: " + printerNameUtf8);
        
        string error;
        log("Wysyłanie komendy otwarcia szuflady...");
        if (!sendDrawerCommand(printerName, error))
        {
            log("BŁĄD WYSYŁANIA: " + error);
            json response = {
                {"success", false},
                {"error", error}
            };
            cout << response.dump();
            return 0;
        }
        log("SUKCES: Szuflada otwarta pomyślnie");

        json response = {
            {"success", true}
        };
        cout << response.dump();
    }
    catch (const exception& ex)
    {
        log(string("Wyjątek: ") + ex.what());
        json response = {
            {"success", false},
            {"error", ex.what()}
        };
        cout << response.dump();
    }
    
    return 0;
}


