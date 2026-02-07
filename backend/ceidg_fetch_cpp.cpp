#include <windows.h>
#include <winhttp.h>
#pragma comment(lib, "winhttp.lib")

#include <iostream>
#include <sstream>
#include <string>
#include <vector>

#include "json.hpp"

using json = nlohmann::json;

// Funkcja do konwersji string na wstring
std::wstring stringToWide(const std::string& str) {
    if (str.empty()) return std::wstring();
    int size_needed = MultiByteToWideChar(CP_UTF8, 0, &str[0], (int)str.size(), NULL, 0);
    std::wstring wstrTo(size_needed, 0);
    MultiByteToWideChar(CP_UTF8, 0, &str[0], (int)str.size(), &wstrTo[0], size_needed);
    return wstrTo;
}

// Funkcja do konwersji wstring na string
std::string wideToString(const std::wstring& wstr) {
    if (wstr.empty()) return std::string();
    int size_needed = WideCharToMultiByte(CP_UTF8, 0, &wstr[0], (int)wstr.size(), NULL, 0, NULL, NULL);
    std::string strTo(size_needed, 0);
    WideCharToMultiByte(CP_UTF8, 0, &wstr[0], (int)wstr.size(), &strTo[0], size_needed, NULL, NULL);
    return strTo;
}

// Funkcja do wykonania HTTP GET request
std::string httpGet(const std::wstring& host, const std::wstring& path, const std::vector<std::wstring>& headers = {}) {
    HINTERNET hSession = WinHttpOpen(L"CEIDG-Fetch/1.0",
        WINHTTP_ACCESS_TYPE_DEFAULT_PROXY,
        WINHTTP_NO_PROXY_NAME,
        WINHTTP_NO_PROXY_BYPASS, 0);

    if (!hSession) {
        return "";
    }

    HINTERNET hConnect = WinHttpConnect(hSession, host.c_str(),
        INTERNET_DEFAULT_HTTPS_PORT, 0);

    if (!hConnect) {
        WinHttpCloseHandle(hSession);
        return "";
    }

    HINTERNET hRequest = WinHttpOpenRequest(hConnect, L"GET", path.c_str(),
        NULL, WINHTTP_NO_REFERER,
        WINHTTP_DEFAULT_ACCEPT_TYPES,
        WINHTTP_FLAG_SECURE);

    if (!hRequest) {
        WinHttpCloseHandle(hConnect);
        WinHttpCloseHandle(hSession);
        return "";
    }

    // Dodaj nagłówki
    for (const auto& header : headers) {
        WinHttpAddRequestHeaders(hRequest, header.c_str(), -1, WINHTTP_ADDREQ_FLAG_ADD);
    }

    // Wyślij request
    if (!WinHttpSendRequest(hRequest,
        WINHTTP_NO_ADDITIONAL_HEADERS, 0,
        WINHTTP_NO_REQUEST_DATA, 0,
        0, 0)) {
        WinHttpCloseHandle(hRequest);
        WinHttpCloseHandle(hConnect);
        WinHttpCloseHandle(hSession);
        return "";
    }

    // Odbierz response
    if (!WinHttpReceiveResponse(hRequest, NULL)) {
        WinHttpCloseHandle(hRequest);
        WinHttpCloseHandle(hConnect);
        WinHttpCloseHandle(hSession);
        return "";
    }

    // Odczytaj dane
    std::string responseData;
    DWORD dwSize = 0;
    DWORD dwDownloaded = 0;
    LPSTR pszOutBuffer;

    do {
        dwSize = 0;
        if (!WinHttpQueryDataAvailable(hRequest, &dwSize)) {
            break;
        }

        if (dwSize == 0) {
            break;
        }

        pszOutBuffer = new char[dwSize + 1];
        if (!pszOutBuffer) {
            dwSize = 0;
            break;
        }

        ZeroMemory(pszOutBuffer, dwSize + 1);
        if (!WinHttpReadData(hRequest, (LPVOID)pszOutBuffer,
            dwSize, &dwDownloaded)) {
            delete[] pszOutBuffer;
            break;
        }

        responseData.append(pszOutBuffer, dwDownloaded);
        delete[] pszOutBuffer;
    } while (dwSize > 0);

    WinHttpCloseHandle(hRequest);
    WinHttpCloseHandle(hConnect);
    WinHttpCloseHandle(hSession);

    return responseData;
}

int main(int argc, char* argv[]) {
    // Walidacja argumentów
    if (argc < 2) {
        json error;
        error["success"] = false;
        error["error"] = "Brak argumentu NIP";
        std::cout << error.dump() << std::endl;
        return 1;
    }

    std::string nip = argv[1];
    
    // Walidacja NIP (10 cyfr)
    if (nip.length() != 10 || nip.find_first_not_of("0123456789") != std::string::npos) {
        json error;
        error["success"] = false;
        error["error"] = "Nieprawidłowy numer NIP";
        std::cout << error.dump() << std::endl;
        return 1;
    }

    try {
        // API key CEIDG (z CEIDG_API.py)
        std::wstring authHeader = L"Authorization: Bearer eyJraWQiOiJjZWlkZyIsImFsZyI6IkhTNTEyIn0.eyJnaXZlbl9uYW1lIjoiU1pZTU9OIiwicGVzZWwiOiI5NTAxMTYxMDI1NCIsImlhdCI6MTc2NjMxOTUzNywiZmFtaWx5X25hbWUiOiJLQVJBQlXFgUEiLCJjbGllbnRfaWQiOiJVU0VSLTk1MDExNjEwMjU0LVNaWU1PTi1LQVJBQlXFgUEifQ.oKbuTB81Q1WB-dMN6dkJvCeUrFC4lqGniFJC12YV8attaotCDQSPw6yIDAmJQl7bbyOJMUWHM9oRgdwXZkplGQ";
        std::wstring acceptHeader = L"Accept: application/json";

        // 1. Wyszukiwanie po NIP
        std::wstring searchPath = L"/api/ceidg/v3/firmy?nip=" + stringToWide(nip);
        std::string searchResponse = httpGet(L"dane.biznes.gov.pl", searchPath, { authHeader, acceptHeader });

        if (searchResponse.empty()) {
            json error;
            error["success"] = false;
            error["error"] = "Błąd połączenia z API CEIDG (wyszukiwanie)";
            std::cout << error.dump() << std::endl;
            return 1;
        }

        json searchData = json::parse(searchResponse);

        if (!searchData.contains("firmy") || searchData["firmy"].empty()) {
            json error;
            error["success"] = false;
            error["error"] = "Nie znaleziono firmy o podanym NIP";
            std::cout << error.dump() << std::endl;
            return 1;
        }

        std::string companyId = searchData["firmy"][0]["id"];

        // 2. Pobieranie szczegółów firmy
        std::wstring detailsPath = L"/api/ceidg/v3/firma/" + stringToWide(companyId);
        std::string detailsResponse = httpGet(L"dane.biznes.gov.pl", detailsPath, { authHeader, acceptHeader });

        if (detailsResponse.empty()) {
            json error;
            error["success"] = false;
            error["error"] = "Błąd połączenia z API CEIDG (szczegóły)";
            std::cout << error.dump() << std::endl;
            return 1;
        }

        json detailsData = json::parse(detailsResponse);

        // Ustalenie obiektu firmy
        json firma;
        if (detailsData.contains("firma")) {
            if (detailsData["firma"].is_array() && !detailsData["firma"].empty()) {
                firma = detailsData["firma"][0];
            } else if (detailsData["firma"].is_object()) {
                firma = detailsData["firma"];
            } else {
                firma = detailsData;
            }
        } else {
            firma = detailsData;
        }

        if (firma.empty()) {
            json error;
            error["success"] = false;
            error["error"] = "Brak danych firmy w odpowiedzi";
            std::cout << error.dump() << std::endl;
            return 1;
        }

        // Przygotowanie danych do zwrócenia
        json result;
        result["success"] = true;
        result["nip"] = nip;

        // Dane podstawowe
        result["name"] = firma.value("nazwa", "");
        result["status"] = firma.value("status", "");
        result["dataRozpoczecia"] = firma.value("dataRozpoczecia", "");
        
        // Właściciel
        if (firma.contains("wlasciciel") && firma["wlasciciel"].is_object()) {
            std::string imie = firma["wlasciciel"].value("imie", "");
            std::string nazwisko = firma["wlasciciel"].value("nazwisko", "");
            std::string owner = "";
            if (!imie.empty() && !nazwisko.empty()) {
                owner = imie + " " + nazwisko;
            } else if (!imie.empty()) {
                owner = imie;
            } else if (!nazwisko.empty()) {
                owner = nazwisko;
            }
            result["owner"] = owner;
        } else {
            result["owner"] = "";
        }

        // Adres
        if (firma.contains("adresDzialalnosci") && firma["adresDzialalnosci"].is_object()) {
            json adr = firma["adresDzialalnosci"];
            
            std::string ulica = adr.value("ulica", "");
            std::string budynek = adr.value("budynek", "");
            std::string lokal = adr.value("lokal", "");
            
            std::vector<std::string> streetParts;
            if (!ulica.empty()) streetParts.push_back(ulica);
            if (!budynek.empty()) streetParts.push_back(budynek);
            if (!lokal.empty()) streetParts.push_back("/" + lokal);
            
            std::string street = "";
            for (size_t i = 0; i < streetParts.size(); i++) {
                if (i > 0) street += " ";
                street += streetParts[i];
            }
            
            result["street"] = street;
            result["number"] = budynek;
            result["postalCode"] = adr.value("kod", "");
            result["city"] = adr.value("miasto", "");
            result["gmina"] = adr.value("gmina", "");
            result["powiat"] = adr.value("powiat", "");
            result["wojewodztwo"] = adr.value("wojewodztwo", "");
            
            // Pełny adres
            std::vector<std::string> addressParts;
            if (!street.empty()) addressParts.push_back(street);
            if (!result["postalCode"].get<std::string>().empty()) {
                addressParts.push_back(result["postalCode"]);
            }
            if (!result["city"].get<std::string>().empty()) {
                addressParts.push_back(result["city"]);
            }
            
            std::string address = "";
            for (size_t i = 0; i < addressParts.size(); i++) {
                if (i > 0) address += ", ";
                address += addressParts[i];
            }
            result["address"] = address;
        } else {
            result["street"] = "";
            result["number"] = "";
            result["postalCode"] = "";
            result["city"] = "";
            result["address"] = "";
        }

        // Kontakt
        result["telefon"] = firma.value("telefon", "");
        result["email"] = firma.value("email", "");
        result["www"] = firma.value("www", "");

        // PKD - spróbuj różnych możliwych nazw pól
        json pkdGlownyObj = json::object();
        if (firma.contains("pkdGlowny") && firma["pkdGlowny"].is_object() && !firma["pkdGlowny"].empty()) {
            pkdGlownyObj["kod"] = firma["pkdGlowny"].value("kod", "");
            pkdGlownyObj["nazwa"] = firma["pkdGlowny"].value("nazwa", "");
            if (!pkdGlownyObj["kod"].get<std::string>().empty() || !pkdGlownyObj["nazwa"].get<std::string>().empty()) {
                result["pkdGlowny"] = pkdGlownyObj;
            } else {
                result["pkdGlowny"] = json::object();
            }
        } else {
            result["pkdGlowny"] = json::object();
        }

        json pkdArray = json::array();
        // Spróbuj "pkd", "pkdDodatkowe", "pkdList"
        if (firma.contains("pkd") && firma["pkd"].is_array()) {
            for (const auto& pkd : firma["pkd"]) {
                if (pkd.is_object()) {
                    json pkdObj;
                    pkdObj["kod"] = pkd.value("kod", "");
                    pkdObj["nazwa"] = pkd.value("nazwa", "");
                    if (!pkdObj["kod"].get<std::string>().empty() || !pkdObj["nazwa"].get<std::string>().empty()) {
                        pkdArray.push_back(pkdObj);
                    }
                }
            }
        }
        result["pkd"] = pkdArray;

        // Uprawnienia - spróbuj różnych możliwych nazw pól
        json uprawnieniaArray = json::array();
        // Spróbuj "uprawnienia", "koncesje", "zezwolenia"
        if (firma.contains("uprawnienia") && firma["uprawnienia"].is_array() && !firma["uprawnienia"].empty()) {
            for (const auto& upr : firma["uprawnienia"]) {
                if (upr.is_object()) {
                    json uprObj;
                    uprObj["nazwa"] = upr.value("nazwa", upr.value("rodzaj", upr.value("typ", "")));
                    uprObj["opis"] = upr.value("opis", upr.value("szczegoly", upr.value("szczegolyOpis", "")));
                    uprObj["organ"] = upr.value("wprowadzonePrzez", upr.value("organWydajacy", upr.value("organ", "")));
                    uprObj["dataOd"] = upr.value("dataOd", "");
                    uprObj["dataDo"] = upr.value("dataDo", "Bezterminowo");
                    uprObj["status"] = upr.value("status", "");
                    uprawnieniaArray.push_back(uprObj);
                }
            }
        }
        result["uprawnienia"] = uprawnieniaArray;

        // Upewnij się że pkd i uprawnienia są zawsze tablicami, nie null
        if (!result["pkd"].is_array()) {
            result["pkd"] = json::array();
        }
        if (!result["uprawnienia"].is_array()) {
            result["uprawnienia"] = json::array();
        }
        if (!result["pkdGlowny"].is_object() || result["pkdGlowny"].empty()) {
            result["pkdGlowny"] = json::object();
        }

        // Wypisz wynik JSON
        std::cout << result.dump() << std::endl;
        return 0;

    } catch (const json::parse_error& e) {
        json error;
        error["success"] = false;
        error["error"] = "Błąd parsowania JSON: " + std::string(e.what());
        std::cout << error.dump() << std::endl;
        return 1;
    } catch (const std::exception& e) {
        json error;
        error["success"] = false;
        error["error"] = "Błąd: " + std::string(e.what());
        std::cout << error.dump() << std::endl;
        return 1;
    }
}






