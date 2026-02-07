/**
 * PRINT_RAW.EXE - Ultra-szybkie drukowanie gotowego bufora ESC/POS
 * 
 * Użycie: print_raw.exe "Nazwa Drukarki" "ścieżka/do/pliku.bin"
 * 
 * Wysyła zawartość pliku binarnego bezpośrednio do drukarki przez Windows API.
 * Czas wykonania: ~50-100ms (bez overhead PowerShell/Node.js)
 */

#define WIN32_LEAN_AND_MEAN
#include <windows.h>
#include <winspool.h>
#include <iostream>
#include <fstream>
#include <vector>
#include <string>

#pragma comment(lib, "winspool.lib")

// Struktura wymagana przez StartDocPrinter
typedef struct {
    LPSTR pDocName;
    LPSTR pOutputFile;
    LPSTR pDatatype;
} DOC_INFO_1A;

bool printRawData(const std::string& printerName, const std::vector<unsigned char>& data) {
    HANDLE hPrinter = nullptr;
    DOC_INFO_1A docInfo;
    DWORD bytesWritten = 0;
    
    // Otwórz drukarkę
    if (!OpenPrinterA(const_cast<char*>(printerName.c_str()), &hPrinter, nullptr)) {
        std::cerr << "ERROR: OpenPrinter failed for: " << printerName << " (error: " << GetLastError() << ")" << std::endl;
        return false;
    }
    
    // Konfiguruj dokument
    docInfo.pDocName = (LPSTR)"NexusRawPrint";
    docInfo.pOutputFile = nullptr;
    docInfo.pDatatype = (LPSTR)"RAW";
    
    // Rozpocznij dokument
    if (!StartDocPrinterA(hPrinter, 1, (LPBYTE)&docInfo)) {
        std::cerr << "ERROR: StartDocPrinter failed (error: " << GetLastError() << ")" << std::endl;
        ClosePrinter(hPrinter);
        return false;
    }
    
    // Rozpocznij stronę
    if (!StartPagePrinter(hPrinter)) {
        std::cerr << "ERROR: StartPagePrinter failed (error: " << GetLastError() << ")" << std::endl;
        EndDocPrinter(hPrinter);
        ClosePrinter(hPrinter);
        return false;
    }
    
    // Wyślij dane
    if (!WritePrinter(hPrinter, (LPVOID)data.data(), (DWORD)data.size(), &bytesWritten)) {
        std::cerr << "ERROR: WritePrinter failed (error: " << GetLastError() << ")" << std::endl;
        EndPagePrinter(hPrinter);
        EndDocPrinter(hPrinter);
        ClosePrinter(hPrinter);
        return false;
    }
    
    // Zakończ
    EndPagePrinter(hPrinter);
    EndDocPrinter(hPrinter);
    ClosePrinter(hPrinter);
    
    std::cout << "OK:" << bytesWritten << std::endl;
    return true;
}

int main(int argc, char* argv[]) {
    if (argc < 3) {
        std::cerr << "Usage: print_raw.exe \"Printer Name\" \"path/to/file.bin\"" << std::endl;
        return 1;
    }
    
    std::string printerName = argv[1];
    std::string filePath = argv[2];
    
    // Wczytaj plik binarny
    std::ifstream file(filePath, std::ios::binary | std::ios::ate);
    if (!file.is_open()) {
        std::cerr << "ERROR: Cannot open file: " << filePath << std::endl;
        return 2;
    }
    
    std::streamsize size = file.tellg();
    file.seekg(0, std::ios::beg);
    
    std::vector<unsigned char> buffer(size);
    if (!file.read(reinterpret_cast<char*>(buffer.data()), size)) {
        std::cerr << "ERROR: Cannot read file: " << filePath << std::endl;
        return 3;
    }
    file.close();
    
    // Drukuj
    if (!printRawData(printerName, buffer)) {
        return 4;
    }
    
    return 0;
}
