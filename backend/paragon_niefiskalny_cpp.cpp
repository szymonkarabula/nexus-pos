#include <windows.h>
#include <winspool.h>
#include <gdiplus.h>
#pragma comment(lib, "gdiplus.lib")

#include <algorithm>
#include <chrono>
#include <cctype>
#include <cstdint>
#include <cstring>
#include <filesystem>
#include <fstream>
#include <iomanip>
#include <iostream>
#include <map>
#include <random>
#include <sstream>
#include <string>
#include <vector>

#include "json.hpp"

using namespace Gdiplus;

namespace
{
using json = nlohmann::json;
namespace fs = std::filesystem;

constexpr UINT kCodePage = 852;

void log(const std::string& msg)
{
    std::cerr << "[C++ ESC/POS] " << msg << std::endl;
}

std::wstring toWide(const std::string& utf8)
{
    if (utf8.empty())
        return {};

    int len = MultiByteToWideChar(CP_UTF8, 0, utf8.c_str(), static_cast<int>(utf8.size()), nullptr, 0);
    if (len <= 0)
        return {};

    std::wstring wide(len, L'\0');
    MultiByteToWideChar(CP_UTF8, 0, utf8.c_str(), static_cast<int>(utf8.size()), wide.empty() ? nullptr : &wide[0], len);
    return wide;
}

std::string toCp852(const std::wstring& wide)
{
    if (wide.empty())
        return {};

    int len = WideCharToMultiByte(kCodePage, 0, wide.c_str(), static_cast<int>(wide.size()), nullptr, 0, nullptr, nullptr);
    if (len <= 0)
        return {};

    std::string result(len, '\0');
    WideCharToMultiByte(kCodePage, 0, wide.c_str(), static_cast<int>(wide.size()), result.empty() ? nullptr : &result[0], len, nullptr, nullptr);
    return result;
}

std::string utf8ToCp852(const std::string& text)
{
    return toCp852(toWide(text));
}

std::wstring resolvePrinterName(const std::string& requestedName)
{
    log("resolvePrinterName: Szukam drukarki: " + requestedName);
    if (requestedName.empty())
    {
        log("resolvePrinterName: Pusta nazwa, zwracam pusty string");
        return {};
    }

    std::wstring requestedWide = toWide(requestedName);
    std::wstring requestedLower = requestedWide;
    std::transform(requestedLower.begin(), requestedLower.end(), requestedLower.begin(), ::towlower);

    DWORD flags = PRINTER_ENUM_LOCAL | PRINTER_ENUM_CONNECTIONS;
    DWORD needed = 0;
    DWORD returned = 0;
    EnumPrintersW(flags, nullptr, 2, nullptr, 0, &needed, &returned);
    log("resolvePrinterName: EnumPrinters potrzebuje " + std::to_string(needed) + " bajtów, znaleziono " + std::to_string(returned) + " drukarek");

    if (needed == 0)
    {
        log("resolvePrinterName: Brak drukarek, zwracam oryginalną nazwę");
        return requestedWide;
    }

    std::vector<BYTE> buffer(needed);
    if (!EnumPrintersW(flags, nullptr, 2, buffer.data(), needed, &needed, &returned))
    {
        DWORD err = GetLastError();
        log("resolvePrinterName: EnumPrinters failed. WinErr=" + std::to_string(err) + ", zwracam oryginalną nazwę");
        return requestedWide;
    }

    PRINTER_INFO_2W* info = reinterpret_cast<PRINTER_INFO_2W*>(buffer.data());
    log("resolvePrinterName: Przeszukuję " + std::to_string(returned) + " drukarek...");
    for (DWORD i = 0; i < returned; ++i)
    {
        if (!info[i].pPrinterName)
            continue;
        std::wstring name = info[i].pPrinterName;
        std::string nameUtf8(name.begin(), name.end());
        std::wstring lower = name;
        std::transform(lower.begin(), lower.end(), lower.begin(), ::towlower);
        log("resolvePrinterName: Sprawdzam drukarkę #" + std::to_string(i) + ": " + nameUtf8);
        if (lower.find(requestedLower) != std::wstring::npos)
        {
            log("resolvePrinterName: ZNALEZIONO dopasowanie: " + nameUtf8);
            return name;
        }
    }
    log("resolvePrinterName: Brak dopasowania, zwracam oryginalną nazwę: " + requestedName);
    return requestedWide;
}

enum class Align { Left, Center, Right };
enum class Size { Normal, Large, Tall };

struct ReceiptBuilder
{
    explicit ReceiptBuilder(int width)
        : width_(width)
    {
        append({0x1b, '@'});
        append({0x1c, 0x2e});
        append({0x1b, 0x74, 0x12});
        append({0x1b, '2'});
    }

    void addText(const std::string& utf8, Align align = Align::Left, bool bold = false)
    {
        setAlign(align);
        setBold(bold);
        setSize(Size::Normal);
        auto encoded = utf8ToCp852(utf8);
        buffer_.insert(buffer_.end(), encoded.begin(), encoded.end());
        newline();
        resetInline();
    }

    void addLine(const std::string& leftUtf8, const std::string& rightUtf8, bool bold = false)
    {
        setAlign(Align::Left);
        setBold(bold);
        setSize(Size::Normal);

        // Konwertuj obie strony do CP852, aby poprawnie obliczyć szerokość
        std::string leftEncoded = utf8ToCp852(leftUtf8);
        std::string rightEncoded = utf8ToCp852(rightUtf8);
        
        // Oblicz spacje potrzebne do wyrównania prawej strony do prawej krawędzi
        int spaceCount = width_ - static_cast<int>(leftEncoded.size() + rightEncoded.size());
        if (spaceCount < 0) spaceCount = 0;
        
        std::string line = leftEncoded + std::string(spaceCount, ' ') + rightEncoded;

        buffer_.insert(buffer_.end(), line.begin(), line.end());
        newline();
        resetInline();
    }

    void addTotalLine(const std::string& leftUtf8, const std::string& rightUtf8)
    {
        setAlign(Align::Left);
        setBold(true);
        setSize(Size::Large);

        int effectiveWidth = width_ / 2;
        std::string left = leftUtf8;
        std::string right = rightUtf8;
        int spaceCount = effectiveWidth - static_cast<int>(left.size() + right.size());
        if (spaceCount < 0) spaceCount = 0;
        std::string line = left + std::string(spaceCount, ' ') + right;

        auto encoded = utf8ToCp852(line);
        buffer_.insert(buffer_.end(), encoded.begin(), encoded.end());
        newline();
        resetInline();
    }

    void addProductLine(const std::string& name,
                        double qty,
                        double price,
                        const std::string& vatLetter)
    {
        setAlign(Align::Left);
        setBold(false);
        setSize(Size::Normal);

        // Stałe szerokości kolumn (zgodne z Twoim kodem Python)
        const int QTY_PRICE_WIDTH = 12;
        const int TOTAL_WIDTH = 10;
        // Obliczamy szerokość dla nazwy: 48 - 12 - 10 - 2 (na odstępy) = 24
        const int NAME_MAX_WIDTH = width_ - QTY_PRICE_WIDTH - TOTAL_WIDTH - 2;

        // 1. PRZETWARZANIE NAZWY
        // Używamy std::wstring do operacji na długości, aby ucinać znaki, a nie bajty w połowie
        std::wstring nameWide = toWide(name);
        
        // Przycinanie nazwy jeśli za długa
        if (static_cast<int>(nameWide.size()) > NAME_MAX_WIDTH)
        {
            // Ucinamy o 1 znak więcej żeby zmieścić kropkę, tak jak w Pythonie
            nameWide = nameWide.substr(0, NAME_MAX_WIDTH - 1) + L".";
        }

        // Konwertujemy bezpośrednio z Wide do CP852 (to naprawia błąd podwójnego kodowania)
        std::string nameEncoded = toCp852(nameWide);
        
        // Uzupełnienie spacjami do prawej (odpowiednik Pythonowego ljust)
        // W CP852 każdy znak (nawet polski) to 1 bajt, więc size() jest miarodajne
        while (static_cast<int>(nameEncoded.size()) < NAME_MAX_WIDTH)
        {
            nameEncoded += ' '; 
        }

        // 2. PRZETWARZANIE ILOŚĆ * CENA
        // Ceny zawsze z dwoma miejscami po przecinku (np. 4*5,00, 2*1,00)
        std::ostringstream qtyStream;
        qtyStream << std::fixed << std::setprecision(2) << qty;
        
        std::ostringstream priceStream;
        priceStream << std::fixed << std::setprecision(2) << price;
        
        std::string qtyStr = qtyStream.str();
        std::string priceStr = priceStream.str();
        std::replace(qtyStr.begin(), qtyStr.end(), '.', ',');
        std::replace(priceStr.begin(), priceStr.end(), '.', ',');
        
        std::string qtyPriceStr = qtyStr + "*" + priceStr;

        std::string qtyPriceEncoded = utf8ToCp852(qtyPriceStr);
        
        // Uzupełnienie spacjami do prawej (odpowiednik Pythonowego ljust)
        // Dzięki temu kolumna zaczyna się w stałym miejscu, a tekst jest wyrównany do lewej wewnątrz kolumny
        while (static_cast<int>(qtyPriceEncoded.size()) < QTY_PRICE_WIDTH)
        {
            qtyPriceEncoded += ' ';
        }

        // 3. PRZETWARZANIE SUMY Z LITERKĄ VAT
        std::ostringstream totalStream;
        totalStream << std::fixed << std::setprecision(2) << (qty * price) << vatLetter;
        std::string totalStr = totalStream.str();
        std::replace(totalStr.begin(), totalStr.end(), '.', ',');
        
        std::string totalEncoded = utf8ToCp852(totalStr);

        // 4. SKŁADANIE LINII
        // Struktura: [Nazwa (24)] [Spacja] [Ilość*Cena (12)] [Spacje wypełniające] [Suma]
        
        std::string spaceEncoded = " "; // Spacja w CP852 to po prostu 0x20
        
        // Lewy blok: Nazwa + Spacja + Ilość*Cena
        std::string leftBlock = nameEncoded + spaceEncoded + qtyPriceEncoded;

        // Obliczamy ile spacji brakuje do końca linii minus szerokość sumy
        int spacesNeeded = width_ - static_cast<int>(leftBlock.size()) - static_cast<int>(totalEncoded.size());
        if (spacesNeeded < 0) spacesNeeded = 0;

        std::string fillerSpaces(spacesNeeded, ' ');

        // Finalne sklejenie
        std::string finalLine = leftBlock + fillerSpaces + totalEncoded;

        buffer_.insert(buffer_.end(), finalLine.begin(), finalLine.end());
        newline();
        resetInline();
    }

    void addSeparator()
    {
        append({0x1b, '3', 0x14});
        auto line = utf8ToCp852(std::string(width_, '-'));
        buffer_.insert(buffer_.end(), line.begin(), line.end());
        newline();
        append({0x1b, '2'});
    }

    void feed(int lines = 1)
    {
        for (int i = 0; i < lines; ++i) newline();
    }

    void cut()
    {
        feed(6);
        append({0x1d, 'V', 0x00});
    }

    // Komenda otwarcia szuflady ESC/POS: ESC p 0 25 250
    void openDrawer()
    {
        append({0x1b, 0x70, 0x00, 0x19, 0xFA});
    }

    void addBgoImageRow(const std::string& logoPath, const std::string& bgoText)
    {
        setAlign(Align::Center);
        
        // Parametry jak w Pythonie
        const int lineHeight = 21;
        const int fontSize = 18;
        const double textScaleX = 0.87;
        const int canvasWidth = 500;
        const int spacing = 8;
        
        try
        {
            // Wczytanie logo
            std::wstring logoPathW = fs::path(logoPath).wstring();
            Image* logo = new Bitmap(logoPathW.c_str());
            if (!logo || logo->GetLastStatus() != Ok)
            {
                delete logo;
                addText(bgoText, Align::Center);
                return;
            }
            
            // Skalowanie logo do wysokości linii
            double aspectRatio = static_cast<double>(logo->GetWidth()) / logo->GetHeight();
            int targetLogoWidth = static_cast<int>(lineHeight * aspectRatio);
            int targetLogoHeight = lineHeight;
            
            Bitmap* scaledLogo = new Bitmap(targetLogoWidth, targetLogoHeight, PixelFormat32bppARGB);
            Graphics* gLogo = Graphics::FromImage(scaledLogo);
            gLogo->SetInterpolationMode(InterpolationModeHighQualityBicubic);
            gLogo->DrawImage(logo, 0, 0, targetLogoWidth, targetLogoHeight);
            delete gLogo;
            delete logo;
            
            // Tworzenie obrazka z tekstem
            FontFamily fontFamily(L"Arial");
            Font font(&fontFamily, fontSize, FontStyleRegular, UnitPoint);
            StringFormat stringFormat;
            stringFormat.SetAlignment(StringAlignmentNear);
            stringFormat.SetLineAlignment(StringAlignmentNear);
            
            std::wstring bgoTextW(bgoText.begin(), bgoText.end());
            RectF textRect(0, 0, 1000, 1000);
            RectF boundingBox;
            Graphics* measureG = Graphics::FromImage(scaledLogo);
            measureG->MeasureString(bgoTextW.c_str(), -1, &font, textRect, &stringFormat, &boundingBox);
            delete measureG;
            
            int originalTextWidth = static_cast<int>(boundingBox.Width);
            int textHeight = static_cast<int>(boundingBox.Height);
            int newTextWidth = static_cast<int>(originalTextWidth * textScaleX);
            if (newTextWidth < 1) newTextWidth = 1;
            
            // Obrazek z tekstem
            Bitmap* textImg = new Bitmap(originalTextWidth, textHeight + 10, PixelFormat32bppARGB);
            Graphics* gText = Graphics::FromImage(textImg);
            gText->SetTextRenderingHint(TextRenderingHintAntiAlias);
            SolidBrush brush(Color(255, 0, 0, 0));
            gText->DrawString(bgoTextW.c_str(), -1, &font, PointF(0, 0), &brush);
            delete gText;
            
            // Zwężenie tekstu
            Bitmap* compressedText = new Bitmap(newTextWidth, textImg->GetHeight(), PixelFormat32bppARGB);
            Graphics* gCompress = Graphics::FromImage(compressedText);
            gCompress->SetInterpolationMode(InterpolationModeHighQualityBicubic);
            gCompress->DrawImage(textImg, 0, 0, newTextWidth, textImg->GetHeight());
            delete gCompress;
            delete textImg;
            
            // Główne płótno z logo i tekstem
            int totalContentWidth = targetLogoWidth + spacing + newTextWidth;
            int startX = (canvasWidth - totalContentWidth) / 2;
            
            Bitmap* canvas = new Bitmap(canvasWidth, lineHeight, PixelFormat24bppRGB);
            Graphics* gCanvas = Graphics::FromImage(canvas);
            gCanvas->Clear(Color(255, 255, 255, 255)); // Białe tło
            
            // Wklejenie logo
            gCanvas->DrawImage(scaledLogo, startX, 0);
            delete scaledLogo;
            
            // Wklejenie tekstu - obniżony, aby nie był ucięty od góry
            int textY = (lineHeight - textHeight) / 2;
            gCanvas->DrawImage(compressedText, startX + targetLogoWidth + spacing, textY);
            delete compressedText;
            delete gCanvas;
            
            // Konwersja do 1-bitowej i ESC/POS raster
            Bitmap* mono = new Bitmap(canvasWidth, lineHeight, PixelFormat1bppIndexed);
            Graphics* gMono = Graphics::FromImage(mono);
            gMono->DrawImage(canvas, 0, 0);
            delete gMono;
            delete canvas;
            
            // ESC/POS raster
            BitmapData bmpData;
            Rect rect(0, 0, canvasWidth, lineHeight);
            if (mono->LockBits(&rect, ImageLockModeRead, PixelFormat1bppIndexed, &bmpData) == Ok)
            {
                int xBytes = (canvasWidth + 7) / 8;
                int height = lineHeight;
                
                append({0x1d, 0x76, 0x30, 0x00});
                append({static_cast<uint8_t>(xBytes % 256), static_cast<uint8_t>(xBytes / 256)});
                append({static_cast<uint8_t>(height % 256), static_cast<uint8_t>(height / 256)});
                
                uint8_t* pixels = static_cast<uint8_t*>(bmpData.Scan0);
                int stride = bmpData.Stride;
                for (int y = 0; y < height; ++y)
                {
                    for (int x = 0; x < xBytes; ++x)
                    {
                        uint8_t byte = 0;
                        for (int bit = 0; bit < 8; ++bit)
                        {
                            int px = x * 8 + bit;
                            if (px < canvasWidth)
                            {
                                int byteIdx = px / 8;
                                int bitIdx = 7 - (px % 8);
                                uint8_t pixelByte = pixels[y * stride + byteIdx];
                                if (!(pixelByte & (1 << bitIdx)))
                                    byte |= (1 << (7 - bit));
                            }
                        }
                        append({byte});
                    }
                }
                mono->UnlockBits(&bmpData);
            }
            delete mono;
        }
        catch (...)
        {
            addText(bgoText, Align::Center);
        }
    }

    const std::vector<uint8_t>& data() const { return buffer_; }

private:
    int width_;
    std::vector<uint8_t> buffer_;

    void append(const std::initializer_list<uint8_t>& bytes)
    {
        buffer_.insert(buffer_.end(), bytes.begin(), bytes.end());
    }

    void setAlign(Align align)
    {
        switch (align)
        {
        case Align::Left: append({0x1b, 'a', 0x00}); break;
        case Align::Center: append({0x1b, 'a', 0x01}); break;
        case Align::Right: append({0x1b, 'a', 0x02}); break;
        }
    }

    void setBold(bool enable)
    {
        append({0x1b, 'E', static_cast<uint8_t>(enable ? 1 : 0)});
    }

    void setSize(Size size)
    {
        switch (size)
        {
        case Size::Normal: append({0x1d, '!', 0x00}); break;
        case Size::Large: append({0x1d, '!', 0x11}); break;
        case Size::Tall: append({0x1d, '!', 0x01}); break;
        }
    }

    void resetInline()
    {
        setSize(Size::Normal);
        setBold(false);
        setAlign(Align::Left);
    }

    void newline() { append({0x0a}); }
};

struct VatSummary
{
    double gross = 0.0;
    double vat = 0.0;
    std::string letter = "E";
    double rate = 0.0;
};

struct ReceiptContext
{
    json transaction;
    json settings;
    json counters;
};

ReceiptContext loadContext(const std::string& raw)
{
    json root = json::parse(raw);
    ReceiptContext ctx;
    ctx.transaction = root.at("printData").at("transaction");
    ctx.settings = root.at("printData").at("settings");
    if (root.contains("counters"))
        ctx.counters = root["counters"];
    return ctx;
}

std::string formatDouble(double value, int precision = 2)
{
    std::ostringstream ss;
    ss << std::fixed << std::setprecision(precision) << value;
    return ss.str();
}

// Bezpieczna konwersja JSON value na double (obsługuje zarówno liczby jak i stringi)
double jsonToDouble(const json& j, double defaultValue = 0.0)
{
    if (j.is_number())
        return j.get<double>();
    if (j.is_string())
    {
        try
        {
            return std::stod(j.get<std::string>());
        }
        catch (...)
        {
            return defaultValue;
        }
    }
    return defaultValue;
}

std::string uppercase(const std::string& input)
{
    std::string out = input;
    std::transform(out.begin(), out.end(), out.begin(), ::toupper);
    return out;
}

std::string sanitizeUtf8(const std::string& input)
{
    std::string out = input;
    std::replace(out.begin(), out.end(), '\n', ' ');
    return out;
}

fs::path getExecutableDirectory()
{
    wchar_t buffer[MAX_PATH];
    DWORD length = GetModuleFileNameW(nullptr, buffer, MAX_PATH);
    if (length == 0)
        return fs::current_path();

    fs::path exePath(buffer);
    return exePath.parent_path();
}

std::string buildRandomHash()
{
    static constexpr char kAlphabet[] = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
    std::mt19937 rng{std::random_device{}()};
    std::uniform_int_distribution<size_t> dist(0, sizeof(kAlphabet) - 2);

    std::string hash;
    hash.reserve(32);
    for (int i = 0; i < 32; ++i)
        hash.push_back(kAlphabet[dist(rng)]);
    return hash;
}

std::tm parseTimestamp(const std::string& iso)
{
    std::tm tm{};
    std::istringstream ss(iso);
    ss >> std::get_time(&tm, "%Y-%m-%dT%H:%M:%S");
    if (ss.fail())
    {
        ss.clear();
        ss.str(iso.substr(0, 19));
        ss >> std::get_time(&tm, "%Y-%m-%dT%H:%M:%S");
    }
    return tm;
}

std::string formatNumber(double value, int precision = 2, bool comma = false)
{
    std::ostringstream ss;
    ss << std::fixed << std::setprecision(precision) << value;
    std::string result = ss.str();
    if (comma)
        std::replace(result.begin(), result.end(), '.', ',');
    return result;
}

std::string padNumber(int value, int width)
{
    std::ostringstream ss;
    ss << std::setw(width) << std::setfill('0') << value;
    return ss.str();
}

void buildReceiptBody(ReceiptBuilder& builder, const ReceiptContext& ctx, bool isFiscal)
{
    const auto& transaction = ctx.transaction;
    const auto& settings = ctx.settings;
    const auto& fiscal = settings.value("fiscal", json::object());
    const auto& company = fiscal.value("companyData", json::object());

    std::string companyName = company.value("name", "DOMYŚLNA FIRMA");
    std::string owner = company.value("owner", "");
    std::string address = company.value("address", "");
    std::string nip = company.value("nip", "");
    std::string bgo = company.value("bgoNumber", "");

    builder.addText(companyName, Align::Center, true);
    if (!owner.empty()) builder.addText(owner, Align::Center);
    if (!address.empty()) builder.addText(address, Align::Center);

    // Numer wydruku ogólnego (receiptCounter) - format W0 + 3 cyfry (np. W0123)
    int receiptCounter = 0;
    if (!ctx.counters.is_null())
        receiptCounter = static_cast<int>(jsonToDouble(ctx.counters.value("receiptCounter", json()), 0));
    std::string receiptNumberStr = "W0" + padNumber(receiptCounter, 3);
    
    builder.addLine("NIP: " + nip, receiptNumberStr);

    std::tm tm = parseTimestamp(transaction.value("timestamp", ""));
    std::ostringstream dateStream;
    dateStream << std::put_time(&tm, "%Y-%m-%d %H:%M");

    int nonFiscalNumber = transaction.value("nonFiscalReceiptNumber", 0);
    if (nonFiscalNumber <= 0)
        nonFiscalNumber = static_cast<int>(jsonToDouble(settings.value("nonFiscalReceiptCounter", json()), 0));
    
    // Dla paragonów niefiskalnych: F + 4 cyfry (np. F0087)
    // Dla paragonów fiskalnych: F + 5 cyfr
    std::string receiptNumber;
    if (isFiscal)
    {
        int fiscalCounter = 0;
        if (!ctx.counters.is_null())
            fiscalCounter = static_cast<int>(jsonToDouble(ctx.counters.value("fiscalReceiptCounter", json()), 0));
        if (transaction.contains("fiscalReceiptNumber") && !transaction["fiscalReceiptNumber"].is_null())
            fiscalCounter = transaction["fiscalReceiptNumber"].get<int>();
        receiptNumber = "F" + padNumber(fiscalCounter == 0 ? 1 : fiscalCounter, 5);
    }
    else
    {
        receiptNumber = "F" + padNumber(nonFiscalNumber, 4);
    }

    builder.addSeparator();

    std::string title = "PARAGON FISKALNY";
    builder.addText(title, Align::Center, true);
    builder.addSeparator();

    std::map<std::string, VatSummary> vatSummary;
    std::map<std::string, std::string> vatLetters = {
        {"23.00", "A"},
        {"8.00", "B"},
        {"5.00", "C"},
        {"0.00", "D"}
    };
    double totalDiscountValue = 0.0;
    double totalSurchargeValue = 0.0;
    double depositsIssued = 0.0;
    double depositsReturned = 0.0;
    std::vector<std::pair<std::string, double>> returnedDeposits; // Nazwa i kwota zwróconych opakowań
    std::vector<std::pair<std::string, double>> issuedDeposits; // Nazwa i kwota wydanych opakowań

    // Sprawdź czy jest rabat/narzut na cały paragon
    // Rabaty na cały paragon są zapisywane w cart_modification, ale mogą też być w globalDiscount
    bool hasGlobalDiscount = false;
    bool hasGlobalSurcharge = false;
    double globalDiscountPercent = 0.0;
    double globalSurchargePercent = 0.0;
    
    // Sprawdź cart_modification w transakcji (jeśli jest zapisane)
    if (transaction.contains("cart_modification") && !transaction["cart_modification"].is_null())
    {
        auto cartMod = transaction["cart_modification"];
        std::string modType = cartMod.value("type", "");
        bool isPercent = cartMod.value("is_percent", false);
        
        if (isPercent && cartMod.contains("value"))
        {
            std::string valueStr = cartMod["value"].get<std::string>();
            // Usuń znak % i konwertuj
            if (!valueStr.empty() && valueStr.back() == '%')
                valueStr.pop_back();
            try {
                double value = std::stod(valueStr);
                
                if (modType == "discount" && value > 0.001)
                {
                    hasGlobalDiscount = true;
                    globalDiscountPercent = value;
                }
                else if (modType == "surcharge" && value > 0.001)
                {
                    hasGlobalSurcharge = true;
                    globalSurchargePercent = value;
                }
            } catch (...) {
                // Ignoruj błędy parsowania
            }
        }
    }

    const auto& items = transaction.at("items");
    for (const auto& item : items)
    {
        const auto& product = item["product"];
        double quantity = jsonToDouble(item.value("quantity", 1.0), 1.0);
        double priceGross = jsonToDouble(product.value("Cena_Brutto_Calculated", json()), 
                                         jsonToDouble(product.value("Cena_Detaliczna", json()), 0.0));
        double itemTotalGross = quantity * priceGross;
        
        // Sprawdź czy to zwrot kaucji - przez flagę lub nazwę produktu
        std::string productName = product.value("Nazwa", "");
        bool isReturnItem = item.value("is_return_item", false);
        bool isDepositItem = product.value("is_deposit_item", false);
        
        // Sprawdź czy nazwa zawiera "ZWROT KAUCJI" (case-insensitive)
        std::string productNameUpper = productName;
        std::transform(productNameUpper.begin(), productNameUpper.end(), productNameUpper.begin(), ::toupper);
        bool nameContainsReturn = productNameUpper.find("ZWROT KAUCJI") != std::string::npos;
        
        bool isSpecial = isDepositItem || isReturnItem || nameContainsReturn;

        if (!isSpecial)
        {
            double vatRate = jsonToDouble(product.value("Stawka_VAT", json()), 23.0);
            std::string vatKey = formatNumber(vatRate, 2);
            std::string vatLetter = vatLetters.count(vatKey) ? vatLetters[vatKey] : "E";

            bool hasModification = item.contains("original_brutto_price") && !item["original_brutto_price"].is_null();
            if (hasModification)
            {
                double originalPrice = jsonToDouble(item["original_brutto_price"], priceGross);
                double originalTotal = originalPrice * quantity;
                builder.addProductLine(product.value("Nazwa", ""), quantity, originalPrice, vatLetter);

                double modificationAmount = itemTotalGross - originalTotal;
                std::string modType = item.value("modification_type", "discount") == "discount" ? "RABAT" : "NARZUT";
                std::string modValue = item.value("modification_value", "");
                
                // Formatowanie kwoty modyfikacji (jak w Pythonie)
                // Dla rabatów: diff jest ujemne, więc pokazuj wartość bezwzględną z minusem
                // Dla narzutów: diff jest dodatnie, więc pokazuj normalnie
                std::ostringstream modAmountStream;
                modAmountStream << std::fixed << std::setprecision(2);
                if (modType == "RABAT")
                    modAmountStream << "-" << std::abs(modificationAmount);
                else
                    modAmountStream << modificationAmount;
                std::string modAmountStr = modAmountStream.str();
                std::replace(modAmountStr.begin(), modAmountStr.end(), '.', ',');
                
                // Formatowanie lewej strony: "  RABAT (10%) -5.00" lub "  NARZUT (5.00) 2.50"
                std::string modLeft = "  " + modType + " (" + modValue + ") " + modAmountStr;
                
                // Prawa strona: kwota po modyfikacji
                std::ostringstream rightStream;
                rightStream << std::fixed << std::setprecision(2) << itemTotalGross;
                std::string rightStr = rightStream.str();
                std::replace(rightStr.begin(), rightStr.end(), '.', ',');
                
                builder.addLine(modLeft, rightStr);

                // Zbieranie wartości rabatów/narzutów - zawsze używamy wartości bezwzględnej
                if (modType == "RABAT")
                    totalDiscountValue += std::abs(modificationAmount);
                else if (modType == "NARZUT")
                    totalSurchargeValue += std::abs(modificationAmount);
            }
            else
            {
                builder.addProductLine(product.value("Nazwa", ""), quantity, priceGross, vatLetter);
                
                // Jeśli jest rabat/narzut na cały paragon, wyświetl go pod produktem
                if (hasGlobalDiscount || hasGlobalSurcharge)
                {
                    double originalItemTotal = quantity * priceGross;
                    double discountAmount = 0.0;
                    std::string discountLabel = "";
                    std::string discountPercentStr = "";
                    
                    if (hasGlobalDiscount)
                    {
                        discountAmount = originalItemTotal * (globalDiscountPercent / 100.0);
                        discountLabel = "UPUST";
                        std::ostringstream percentStream;
                        percentStream << std::fixed << std::setprecision(0) << globalDiscountPercent;
                        discountPercentStr = percentStream.str() + "%";
                    }
                    else if (hasGlobalSurcharge)
                    {
                        discountAmount = originalItemTotal * (globalSurchargePercent / 100.0);
                        discountLabel = "NARZUT";
                        std::ostringstream percentStream;
                        percentStream << std::fixed << std::setprecision(0) << globalSurchargePercent;
                        discountPercentStr = percentStream.str() + "%";
                    }
                    
                    if (discountAmount > 0.001)
                    {
                        std::ostringstream discountStream;
                        discountStream << std::fixed << std::setprecision(2);
                        if (hasGlobalDiscount)
                            discountStream << "-" << discountAmount;
                        else
                            discountStream << discountAmount;
                        std::string discountStr = discountStream.str();
                        std::replace(discountStr.begin(), discountStr.end(), '.', ',');
                        
                        std::string discountLeft = discountLabel + " - " + discountPercentStr;
                        builder.addLine(discountLeft, discountStr);
                        
                        // Zbieranie wartości rabatów/narzutów
                        if (hasGlobalDiscount)
                            totalDiscountValue += discountAmount;
                        else
                            totalSurchargeValue += discountAmount;
                    }
                }
            }

            double netPrice = jsonToDouble(product.value("Cena_Detaliczna", json()), priceGross);
            double totalItemNet = netPrice * quantity;
            double vatAmount = totalItemNet * (vatRate / 100.0);

            auto& summary = vatSummary[vatKey];
            summary.letter = vatLetter;
            summary.rate = vatRate;
            summary.gross += itemTotalGross;
            summary.vat += vatAmount;
        }
        else
        {
            // Kaucje - nie wliczają się do podatku
            // Zwrot kaucji (przez flagę lub nazwę) - tylko zliczaj, nie wyświetlaj w pozycjach produktów
            if (isReturnItem || nameContainsReturn)
            {
                depositsReturned += std::abs(itemTotalGross);
                // Usuń "ZWROT KAUCJI: " z nazwy przed zapisaniem
                std::string cleanName = productName;
                std::string cleanNameUpper = cleanName;
                std::transform(cleanNameUpper.begin(), cleanNameUpper.end(), cleanNameUpper.begin(), ::toupper);
                size_t pos = cleanNameUpper.find("ZWROT KAUCJI");
                if (pos != std::string::npos)
                {
                    // Znajdź koniec "ZWROT KAUCJI" i usuń wszystko do dwukropka (jeśli jest)
                    size_t colonPos = cleanName.find(':', pos);
                    if (colonPos != std::string::npos && colonPos + 1 < cleanName.size())
                    {
                        cleanName = cleanName.substr(colonPos + 1);
                        // Usuń spacje na początku
                        while (!cleanName.empty() && cleanName[0] == ' ')
                            cleanName = cleanName.substr(1);
                    }
                    else
                    {
                        // Jeśli nie ma dwukropka, usuń "ZWROT KAUCJI" i spacje
                        cleanName = cleanName.substr(pos + 11); // 11 = długość "ZWROT KAUCJI"
                        while (!cleanName.empty() && cleanName[0] == ' ')
                            cleanName = cleanName.substr(1);
                    }
                }
                // Zapisz szczegóły zwrotu do wyświetlenia w rozliczeniu opakowań
                returnedDeposits.emplace_back(cleanName.empty() ? productName : cleanName, std::abs(itemTotalGross));
            }
            else
            {
                // Wydana kaucja - tylko zliczaj, nie wyświetlaj w pozycjach produktów
                depositsIssued += itemTotalGross;
                // Zapisz szczegóły wydania do wyświetlenia w rozliczeniu opakowań
                issuedDeposits.emplace_back(productName, itemTotalGross);
            }
        }
    }

    builder.addSeparator();

    double totalAmount = jsonToDouble(transaction.value("totalAmount", json()), 0.0);
    std::string totalComma = formatNumber(totalAmount, 2, true);
    builder.addLine("RAZEM", "PLN " + totalComma, true);
    // Wyświetlaj rabaty/narzuty jeśli są większe od zera (z małym marginesem dla porównań float)
    if (totalDiscountValue > 0.001)
        builder.addLine("W TYM RABATY", "-" + formatNumber(totalDiscountValue, 2, true));
    if (totalSurchargeValue > 0.001)
        builder.addLine("W TYM NARZUTY", "+" + formatNumber(totalSurchargeValue, 2, true));
    builder.addSeparator();

    double totalVatAll = 0.0;
    std::vector<VatSummary> vatList;
    for (const auto& kv : vatSummary)
        vatList.push_back(kv.second);
    std::sort(vatList.begin(), vatList.end(), [](const VatSummary& a, const VatSummary& b) {
        return a.letter < b.letter;
    });
    for (const auto& summary : vatList)
    {
        std::string left = "SP.OP. " + summary.letter;
        while (static_cast<int>(left.size()) < 13) left += ' ';
        left += formatNumber(summary.gross, 2, false) + " PTU " + formatNumber(summary.rate, 0, false) + "%";
        builder.addLine(left, formatNumber(summary.vat, 2));
        totalVatAll += summary.vat;
    }
    builder.addLine("SUMA PTU", formatNumber(totalVatAll, 2));
    builder.addSeparator();

    builder.addTotalLine("SUMA PLN", totalComma);
    bool hasBuyerNip = transaction.contains("nip") && !transaction["nip"].is_null() && !transaction["nip"].get<std::string>().empty();
    if (hasBuyerNip)
    {
        builder.addSeparator();
        std::string buyerNip = transaction["nip"].get<std::string>();
        builder.addText("NIP NABYWCY:", Align::Center, true);
        builder.addText(buyerNip, Align::Center, true);
    }
    builder.addSeparator();

    auto payment = transaction.at("paymentDetails");
    auto paymentType = payment.value("paymentType", "cash");
    auto makeLabel = [](const std::string& type) {
        if (type == "cash") return std::string("Gotówka:");
        if (type == "card") return std::string("Karta:");
        if (type == "eur") return std::string("EURO:");
        if (type == "usd") return std::string("USD:");
        return std::string("Inne:");
    };

    std::vector<std::pair<std::string, double>> paymentLines;
    bool hasCashComponent = false;
    if (paymentType == "mix")
    {
        for (const auto& method : payment["methods"])
        {
            std::string type = method.value("type", "");
            double methodAmount = jsonToDouble(method.value("amount", json()), 0.0);
            if (type == "cash" && methodAmount > 0.0)
                hasCashComponent = true;
            paymentLines.emplace_back(makeLabel(type), methodAmount);
        }
    }
    else
    {
        double amountReceived = jsonToDouble(payment.value("amountReceived", json()), totalAmount);
        if (paymentType == "cash" && amountReceived > 0.0)
            hasCashComponent = true;
        paymentLines.emplace_back(makeLabel(paymentType), amountReceived);
    }

    double changeGiven = jsonToDouble(payment.value("changeGiven", json()), 0.0);

    std::string cashierFull = transaction.value("cashierName", "Kasjer");
    std::string cashierShort = cashierFull.empty() ? "Kasjer" : cashierFull.substr(0, cashierFull.find(' '));
    builder.addLine(receiptNumber + " #" + cashierShort, dateStream.str());

    builder.addText("ROZLICZENIE PŁATNOŚCI:", Align::Center);
    for (const auto& paymentLine : paymentLines)
        builder.addLine(paymentLine.first, formatNumber(paymentLine.second, 2, true));
    if (hasCashComponent && changeGiven > 0.005)
        builder.addLine("Reszta:", formatNumber(changeGiven, 2, true));
    // Rozliczenie opakowań - zawsze wyświetlaj "Wydane" i "Przyjęte" jeśli są jakiekolwiek opakowania
    if (depositsIssued > 0.005 || depositsReturned > 0.005)
    {
        builder.addText("ROZLICZENIE OPAKOWAŃ", Align::Center, true);
        
        // Wyświetl szczegóły wydanych opakowań
        if (!issuedDeposits.empty())
        {
            builder.addLine("Wydane:", "");
            for (const auto& deposit : issuedDeposits)
            {
                std::ostringstream depositStream;
                depositStream << std::fixed << std::setprecision(2) << deposit.second;
                std::string depositStr = depositStream.str();
                std::replace(depositStr.begin(), depositStr.end(), '.', ',');
                builder.addLine("  " + deposit.first, depositStr);
            }
            builder.addLine("RAZEM WYDANE:", formatNumber(depositsIssued, 2, true));
        }
        else
        {
            builder.addLine("Wydane:", formatNumber(depositsIssued, 2, true));
        }
        
        // Wyświetl szczegóły zwróconych opakowań
        if (!returnedDeposits.empty())
        {
            builder.addLine("Przyjęte:", "");
            for (const auto& deposit : returnedDeposits)
            {
                std::ostringstream depositStream;
                depositStream << std::fixed << std::setprecision(2) << deposit.second;
                std::string depositStr = depositStream.str();
                std::replace(depositStr.begin(), depositStr.end(), '.', ',');
                builder.addLine("  " + deposit.first, depositStr);
            }
            builder.addLine("RAZEM PRZYJĘTE:", formatNumber(depositsReturned, 2, true));
        }
        else
        {
            builder.addLine("Przyjęte:", formatNumber(depositsReturned, 2, true));
        }
    }
    builder.addSeparator();

    builder.addText(buildRandomHash(), Align::Center);
    
    // BGO z logo
    if (!bgo.empty())
    {
        std::string bgoText = bgo;
        fs::path logoPath = getExecutableDirectory() / "logo_eah.png";
        builder.addBgoImageRow(logoPath.string(), bgoText);
    }
    
    builder.addSeparator();
    builder.addText("dziękujemy i zapraszamy ponownie", Align::Center);
    builder.cut();
    
    // Automatyczne otwarcie szuflady kasowej po wydruku paragonu
    builder.openDrawer();
}

bool sendRaw(const std::wstring& printerName, const std::vector<uint8_t>& payload, std::string& error)
{
    std::string printerNameUtf8(printerName.begin(), printerName.end());
    log("Próba otwarcia drukarki: " + printerNameUtf8);
    log("Rozmiar payload: " + std::to_string(payload.size()) + " bajtów");
    
    HANDLE hPrinter = nullptr;
    DWORD lastError = 0;
    if (!OpenPrinterW(const_cast<LPWSTR>(printerName.c_str()), &hPrinter, nullptr))
    {
        lastError = GetLastError();
        error = "OpenPrinter failed. WinErr=" + std::to_string(lastError);
        log("BŁĄD: " + error);
        return false;
    }
    log("SUKCES: Drukarka otwarta (handle=" + std::to_string(reinterpret_cast<uintptr_t>(hPrinter)) + ")");

    DOC_INFO_1W docInfo{};
    docInfo.pDocName = const_cast<LPWSTR>(L"NEXUS ESC/POS");
    docInfo.pDatatype = const_cast<LPWSTR>(L"RAW");
    log("Rozpoczynam dokument (typ: RAW)");

    DWORD jobId = StartDocPrinterW(hPrinter, 1, reinterpret_cast<LPBYTE>(&docInfo));
    if (jobId == 0)
    {
        lastError = GetLastError();
        error = "StartDocPrinter failed. WinErr=" + std::to_string(lastError);
        log("BŁĄD: " + error);
        ClosePrinter(hPrinter);
        return false;
    }
    log("SUKCES: Dokument rozpoczęty (JobID=" + std::to_string(jobId) + ")");

    if (!StartPagePrinter(hPrinter))
    {
        lastError = GetLastError();
        error = "StartPagePrinter failed. WinErr=" + std::to_string(lastError);
        log("BŁĄD: " + error);
        EndDocPrinter(hPrinter);
        ClosePrinter(hPrinter);
        return false;
    }
    log("SUKCES: Strona rozpoczęta");

    DWORD written = 0;
    log("Wysyłanie " + std::to_string(payload.size()) + " bajtów do drukarki...");
    if (!WritePrinter(hPrinter, const_cast<uint8_t*>(payload.data()), static_cast<DWORD>(payload.size()), &written))
    {
        lastError = GetLastError();
        error = "WritePrinter failed. WinErr=" + std::to_string(lastError);
        log("BŁĄD: " + error);
        EndPagePrinter(hPrinter);
        EndDocPrinter(hPrinter);
        ClosePrinter(hPrinter);
        return false;
    }
    log("SUKCES: Wysłano " + std::to_string(written) + " bajtów (oczekiwano " + std::to_string(payload.size()) + ")");

    if (!EndPagePrinter(hPrinter))
    {
        lastError = GetLastError();
        log("OSTRZEŻENIE: EndPagePrinter zwrócił błąd. WinErr=" + std::to_string(lastError));
    }
    else
    {
        log("SUKCES: Strona zakończona");
    }

    if (!EndDocPrinter(hPrinter))
    {
        lastError = GetLastError();
        log("OSTRZEŻENIE: EndDocPrinter zwrócił błąd. WinErr=" + std::to_string(lastError));
    }
    else
    {
        log("SUKCES: Dokument zakończony");
    }

    if (!ClosePrinter(hPrinter))
    {
        lastError = GetLastError();
        log("OSTRZEŻENIE: ClosePrinter zwrócił błąd. WinErr=" + std::to_string(lastError));
    }
    else
    {
        log("SUKCES: Drukarka zamknięta");
    }

    log("Wysłano " + std::to_string(written) + " bajtów.");
    return true;
}

std::string readInputPayload(int argc, wchar_t* argv[])
{
    if (argc >= 2)
    {
        std::wstring pathWide = argv[1];
        std::ifstream file(pathWide);
        if (!file)
            throw std::runtime_error("Nie można otworzyć pliku: " + std::string(pathWide.begin(), pathWide.end()));
        std::stringstream buffer;
        buffer << file.rdbuf();
        return buffer.str();
    }

    return std::string((std::istreambuf_iterator<char>(std::cin)),
                       std::istreambuf_iterator<char>());
}
} // namespace

int wmain(int argc, wchar_t* argv[])
{
    // Debug: loguj liczbę argumentów
    log("=== ARGC: " + std::to_string(argc) + " ===");
    for (int i = 0; i < argc && i < 5; i++) {
        std::wstring argW(argv[i]);
        std::string argN(argW.begin(), argW.end());
        log("argv[" + std::to_string(i) + "]: " + argN);
    }
    
    // === TRYB RAW: Wysyłanie gotowego bufora bezpośrednio do drukarki ===
    // Użycie: program.exe --raw <plik_binarny> <nazwa_drukarki>
    // Sprawdzamy argc >= 2 bo pierwszy argument może być --raw
    if (argc >= 2)
    {
        std::wstring arg1(argv[1]);
        // Sprawdź czy pierwszy argument to --raw (może być z różnymi prefiksami)
        if (arg1 == L"--raw" || arg1 == L"-raw" || arg1.find(L"raw") != std::wstring::npos)
        {
            if (argc < 4) {
                log("BŁĄD: Tryb RAW wymaga argumentów: --raw <plik> <drukarka>");
                log("Otrzymano argc=" + std::to_string(argc));
                std::cout << R"({"success":false,"error":"RAW mode requires: --raw <file> <printer>"})";
                return 1;
            }
            
            std::wstring binFilePath(argv[2]);
            std::wstring printerName(argv[3]);
            
            log("=== TRYB RAW: Wysyłanie gotowego bufora ===");
            
            // Wczytaj plik binarny
            std::ifstream file(binFilePath, std::ios::binary | std::ios::ate);
            if (!file.is_open())
            {
                std::string pathNarrow(binFilePath.begin(), binFilePath.end());
                log("BŁĄD: Nie można otworzyć pliku: " + pathNarrow);
                std::cout << R"({"success":false,"error":"Cannot open file"})";
                return 1;
            }
            
            std::streamsize size = file.tellg();
            file.seekg(0, std::ios::beg);
            
            std::vector<uint8_t> buffer(size);
            if (!file.read(reinterpret_cast<char*>(buffer.data()), size))
            {
                log("BŁĄD: Nie można odczytać pliku");
                std::cout << R"({"success":false,"error":"Cannot read file"})";
                return 2;
            }
            file.close();
            
            log("Wczytano " + std::to_string(buffer.size()) + " bajtów z pliku");
            
            // Wyślij do drukarki
            std::string error;
            if (!sendRaw(printerName, buffer, error))
            {
                log("BŁĄD WYSYŁANIA: " + error);
                std::cout << R"({"success":false,"error":")" << error << R"("})";
                return 3;
            }
            
            log("SUKCES: Bufor RAW wysłany (" + std::to_string(buffer.size()) + " bajtów)");
            std::cout << R"({"success":true,"bytes":)" << buffer.size() << R"(})";
            return 0;
        }
    }
    
    // === STANDARDOWY TRYB: Budowanie paragonu z JSON ===
    
    // Inicjalizacja GDI+
    GdiplusStartupInput gdiplusStartupInput;
    ULONG_PTR gdiplusToken;
    GdiplusStartup(&gdiplusToken, &gdiplusStartupInput, nullptr);
    
    log("=== START C++ ESC/POS PRINT ===");
    try
    {
        log("Wczytywanie danych wejściowych...");
        std::string raw = readInputPayload(argc, argv);
        log("Wczytano " + std::to_string(raw.size()) + " bajtów danych");
        if (raw.empty())
        {
            log("BŁĄD: Brak danych wejściowych");
            std::cout << R"({"success":false,"error":"Brak danych wejściowych"})";
            return 0;
        }

        log("Parsowanie JSON...");
        ReceiptContext ctx = loadContext(raw);
        bool isFiscal = ctx.transaction.value("isFiscal", false);
        log("Typ paragonu: " + std::string(isFiscal ? "FISKALNY" : "NIEFISKALNY"));
        
        std::string printerUtf8 = isFiscal
                                    ? ctx.settings.value("fiscal", json::object()).value("fiscalPrinter", "")
                                    : ctx.settings.value("selectedPrinter", "");
        log("Wybrana drukarka (z JSON): " + printerUtf8);
        if (printerUtf8.empty())
        {
            log("BŁĄD: Nie wybrano drukarki");
            std::cout << R"({"success":false,"error":"Nie wybrano drukarki"})";
            return 0;
        }

        const int builderWidth = 48;
        log("Szerokość wydruku: " + std::to_string(builderWidth) + " znaków");
        log("Budowanie paragonu...");
        ReceiptBuilder builder(builderWidth);
        buildReceiptBody(builder, ctx, isFiscal);
        log("Paragon zbudowany, rozmiar: " + std::to_string(builder.data().size()) + " bajtów");

        log("Rozwiązywanie nazwy drukarki...");
        std::wstring printerName = resolvePrinterName(printerUtf8);
        std::string printerNameUtf8(printerName.begin(), printerName.end());
        log("Finalna nazwa drukarki: " + printerNameUtf8);
        
        std::string error;
        log("Wysyłanie do drukarki...");
        if (!sendRaw(printerName, builder.data(), error))
        {
            log("BŁĄD WYSYŁANIA: " + error);
            std::cout << R"({"success":false,"error":")" << error << R"("})";
            return 0;
        }
        log("SUKCES: Wydruk zakończony pomyślnie");

        if (!ctx.counters.is_null())
        {
            ctx.counters["receiptCounter"] = jsonToDouble(ctx.counters.value("receiptCounter", json()), 0) + 1;
            if (isFiscal)
                ctx.counters["fiscalReceiptCounter"] = jsonToDouble(ctx.counters.value("fiscalReceiptCounter", json()), 0) + 1;
        }

        json response = {
            {"success", true},
            {"newCounters", ctx.counters}
        };
        std::cout << response.dump();
    }
    catch (const std::exception& ex)
    {
        log(std::string("Wyjątek: ") + ex.what());
        std::cout << R"({"success":false,"error":")" << ex.what() << R"("})";
    }
    
    // Deinicjalizacja GDI+
    GdiplusShutdown(gdiplusToken);
    
    return 0;
}

