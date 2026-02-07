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
    std::cerr << "[C++ REPORTS] " << msg << std::endl;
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

    if (needed == 0)
    {
        log("resolvePrinterName: Brak drukarek, zwracam oryginalną nazwę");
        return requestedWide;
    }

    std::vector<BYTE> buffer(needed);
    if (!EnumPrintersW(flags, nullptr, 2, buffer.data(), needed, &needed, &returned))
    {
        return requestedWide;
    }

    PRINTER_INFO_2W* info = reinterpret_cast<PRINTER_INFO_2W*>(buffer.data());
    for (DWORD i = 0; i < returned; ++i)
    {
        if (!info[i].pPrinterName)
            continue;
        std::wstring name = info[i].pPrinterName;
        std::wstring lower = name;
        std::transform(lower.begin(), lower.end(), lower.begin(), ::towlower);
        if (lower.find(requestedLower) != std::wstring::npos)
        {
            return name;
        }
    }
    return requestedWide;
}

enum class Align { Left, Center, Right };
enum class Size { Normal, Large, Tall };

struct ReportBuilder
{
    explicit ReportBuilder(int width)
        : width_(width)
    {
        append({0x1b, '@'});           // Initialize printer
        append({0x1c, 0x2e});          // Cancel Chinese mode
        append({0x1b, 0x74, 0x12});    // Select CP852
        append({0x1b, '2'});           // Default line spacing
    }

    void addText(const std::string& utf8, Align align = Align::Left, bool bold = false, Size size = Size::Normal)
    {
        setAlign(align);
        setBold(bold);
        setSize(size);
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

        std::string leftEncoded = utf8ToCp852(leftUtf8);
        std::string rightEncoded = utf8ToCp852(rightUtf8);
        
        int spaceCount = width_ - static_cast<int>(leftEncoded.size() + rightEncoded.size());
        if (spaceCount < 0) spaceCount = 0;
        
        std::string line = leftEncoded + std::string(spaceCount, ' ') + rightEncoded;

        buffer_.insert(buffer_.end(), line.begin(), line.end());
        newline();
        resetInline();
    }

    void addLargeLine(const std::string& leftUtf8, const std::string& rightUtf8)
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

    void addBgoImageRow(const std::string& logoPath, const std::string& bgoText)
    {
        setAlign(Align::Center);
        
        const int lineHeight = 21;
        const int fontSize = 18;
        const double textScaleX = 0.87;
        const int canvasWidth = 500;
        const int spacing = 8;
        
        try
        {
            std::wstring logoPathW = fs::path(logoPath).wstring();
            Image* logo = new Bitmap(logoPathW.c_str());
            if (!logo || logo->GetLastStatus() != Ok)
            {
                delete logo;
                addText(bgoText, Align::Center);
                return;
            }
            
            double aspectRatio = static_cast<double>(logo->GetWidth()) / logo->GetHeight();
            int targetLogoWidth = static_cast<int>(lineHeight * aspectRatio);
            int targetLogoHeight = lineHeight;
            
            Bitmap* scaledLogo = new Bitmap(targetLogoWidth, targetLogoHeight, PixelFormat32bppARGB);
            Graphics* gLogo = Graphics::FromImage(scaledLogo);
            gLogo->SetInterpolationMode(InterpolationModeHighQualityBicubic);
            gLogo->DrawImage(logo, 0, 0, targetLogoWidth, targetLogoHeight);
            delete gLogo;
            delete logo;
            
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
            
            Bitmap* textImg = new Bitmap(originalTextWidth, textHeight + 10, PixelFormat32bppARGB);
            Graphics* gText = Graphics::FromImage(textImg);
            gText->SetTextRenderingHint(TextRenderingHintAntiAlias);
            SolidBrush brush(Color(255, 0, 0, 0));
            gText->DrawString(bgoTextW.c_str(), -1, &font, PointF(0, 0), &brush);
            delete gText;
            
            Bitmap* compressedText = new Bitmap(newTextWidth, textImg->GetHeight(), PixelFormat32bppARGB);
            Graphics* gCompress = Graphics::FromImage(compressedText);
            gCompress->SetInterpolationMode(InterpolationModeHighQualityBicubic);
            gCompress->DrawImage(textImg, 0, 0, newTextWidth, textImg->GetHeight());
            delete gCompress;
            delete textImg;
            
            int totalContentWidth = targetLogoWidth + spacing + newTextWidth;
            int startX = (canvasWidth - totalContentWidth) / 2;
            
            Bitmap* canvas = new Bitmap(canvasWidth, lineHeight, PixelFormat24bppRGB);
            Graphics* gCanvas = Graphics::FromImage(canvas);
            gCanvas->Clear(Color(255, 255, 255, 255));
            
            gCanvas->DrawImage(scaledLogo, startX, 0);
            delete scaledLogo;
            
            int textY = (lineHeight - textHeight) / 2;
            gCanvas->DrawImage(compressedText, startX + targetLogoWidth + spacing, textY);
            delete compressedText;
            delete gCanvas;
            
            Bitmap* mono = new Bitmap(canvasWidth, lineHeight, PixelFormat1bppIndexed);
            Graphics* gMono = Graphics::FromImage(mono);
            gMono->DrawImage(canvas, 0, 0);
            delete gMono;
            delete canvas;
            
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

struct ReportContext
{
    json reportData;
    json settings;
    std::string type;
    int receiptCounter = 0;
};

ReportContext loadContext(const std::string& raw)
{
    json root = json::parse(raw);
    ReportContext ctx;
    ctx.reportData = root.at("reportData");
    ctx.settings = root.at("settings");
    ctx.type = root.value("type", "");
    ctx.receiptCounter = root.value("receiptCounter", 0);
    return ctx;
}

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

std::string formatPrice(double value)
{
    std::ostringstream ss;
    ss << std::fixed << std::setprecision(2) << value;
    std::string result = ss.str();
    std::replace(result.begin(), result.end(), '.', ',');
    return result + " zł";
}

std::string formatPriceZ(double value)
{
    std::ostringstream ss;
    ss << std::fixed << std::setprecision(2) << value;
    return ss.str();
}

std::string padNumber(int value, int width)
{
    std::ostringstream ss;
    ss << std::setw(width) << std::setfill('0') << value;
    return ss.str();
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

std::string formatDate(const std::string& timestamp)
{
    std::tm tm = parseTimestamp(timestamp);
    std::ostringstream ss;
    ss << std::put_time(&tm, "%Y-%m-%d");
    return ss.str();
}

std::string formatTime(const std::string& timestamp)
{
    std::tm tm = parseTimestamp(timestamp);
    std::ostringstream ss;
    ss << std::put_time(&tm, "%H:%M");
    return ss.str();
}

std::string formatDateTime(const std::string& timestamp)
{
    std::tm tm = parseTimestamp(timestamp);
    std::ostringstream ss;
    ss << std::put_time(&tm, "%d.%m.%Y %H:%M");
    return ss.str();
}

std::string getCurrentDate()
{
    auto now = std::chrono::system_clock::now();
    std::time_t t = std::chrono::system_clock::to_time_t(now);
    std::tm tm;
    localtime_s(&tm, &t);
    std::ostringstream ss;
    ss << std::put_time(&tm, "%Y-%m-%d");
    return ss.str();
}

std::string getCurrentTime()
{
    auto now = std::chrono::system_clock::now();
    std::time_t t = std::chrono::system_clock::to_time_t(now);
    std::tm tm;
    localtime_s(&tm, &t);
    std::ostringstream ss;
    ss << std::put_time(&tm, "%H:%M");
    return ss.str();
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

// ===================== NAGŁÓWEK RAPORTU =====================
void buildReportHeader(ReportBuilder& builder, const ReportContext& ctx, const std::string& reportTitle, const std::string& headerRight)
{
    const auto& fiscal = ctx.settings.value("fiscal", json::object());
    const auto& company = fiscal.value("companyData", json::object());

    std::string companyName = company.value("name", "DOMYŚLNA FIRMA");
    std::string owner = company.value("owner", "");
    std::string address = company.value("address", "");
    std::string nip = company.value("nip", "");
    std::string bdo = company.value("bdo", "");

    builder.addText(companyName, Align::Center, true);
    if (!owner.empty()) builder.addText(owner, Align::Center);
    if (!address.empty()) builder.addText(address, Align::Center);
    if (!bdo.empty()) builder.addText("Nr. BDO: " + bdo, Align::Center);

    std::string receiptNumberStr = "W" + padNumber(ctx.receiptCounter, 3);
    builder.addLine("NIP: " + nip, receiptNumberStr);

    builder.addLine(getCurrentDate(), headerRight);
    builder.addSeparator();
    builder.addText(reportTitle, Align::Center, true, Size::Large);
    builder.addSeparator();
}

// ===================== STOPKA RAPORTU =====================
void buildReportFooter(ReportBuilder& builder, const ReportContext& ctx)
{
    const auto& fiscal = ctx.settings.value("fiscal", json::object());
    const auto& company = fiscal.value("companyData", json::object());
    std::string bgo = company.value("bgoNumber", "");

    builder.addSeparator();
    builder.addText(buildRandomHash(), Align::Center);
    
    if (!bgo.empty())
    {
        fs::path logoPath = getExecutableDirectory() / "logo_eah.png";
        builder.addBgoImageRow(logoPath.string(), bgo);
    }
    
    builder.cut();
}

// ===================== RAPORT ZMIANY (X) =====================
void buildShiftReport(ReportBuilder& builder, const ReportContext& ctx)
{
    const auto& shift = ctx.reportData.value("shift", json::object());
    const auto& till = ctx.reportData.value("till", json::object());

    std::string cashierName = shift.value("cashierName", "N/A");
    std::string cashierShort = cashierName.empty() ? "Kasjer" : cashierName.substr(0, cashierName.find(' '));
    
    buildReportHeader(builder, ctx, "RAPORT ZMIANY KASJERA", "#" + cashierShort);

    // Dane zmiany
    builder.addLine("Kasjer:", cashierName);
    
    std::string startTime = shift.value("startTime", "");
    std::string endTime = shift.value("endTime", "");
    bool isOpen = shift.value("isOpen", false);
    
    builder.addLine("Początek zmiany:", startTime.empty() ? "N/A" : formatDateTime(startTime));
    builder.addLine("Koniec zmiany:", isOpen ? "Zmiana otwarta" : (endTime.empty() ? "N/A" : formatDateTime(endTime)));
    
    builder.addSeparator();
    builder.addText("PODSUMOWANIE FINANSOWE", Align::Center, true);
    builder.addSeparator();
    
    double openingBalance = jsonToDouble(shift.value("openingBalance", json()), 0.0);
    double totalCashIn = jsonToDouble(till.value("totalCashIn", json()), 0.0);
    double totalCashOut = jsonToDouble(till.value("totalCashOut", json()), 0.0);
    double totalSalesValue = jsonToDouble(shift.value("totalSalesValue", json()), 0.0);
    double cashSalesTotal = jsonToDouble(shift.value("cashSalesTotal", json()), 0.0);
    double cardSalesTotal = jsonToDouble(shift.value("cardSalesTotal", json()), 0.0);
    double eurSalesTotal = jsonToDouble(shift.value("eurSalesTotal", json()), 0.0);
    double usdSalesTotal = jsonToDouble(shift.value("usdSalesTotal", json()), 0.0);
    double currentCashInTill = jsonToDouble(till.value("currentCashInTill", json()), 0.0);
    
    builder.addLine("Saldo początkowe:", formatPrice(openingBalance));
    builder.addLine("Wpłaty:", "+ " + formatPrice(totalCashIn));
    builder.addLine("Wypłaty:", "- " + formatPrice(totalCashOut));
    builder.addLine("Sprzedaż łącznie:", formatPrice(totalSalesValue));
    builder.addLine("  (w tym) Gotówka:", formatPrice(cashSalesTotal));
    builder.addLine("  (w tym) Karta/Inne:", formatPrice(cardSalesTotal));
    
    if (eurSalesTotal > 0.01 || usdSalesTotal > 0.01)
    {
        builder.addText("GOTÓWKA W WALUTACH", Align::Center, true);
        if (eurSalesTotal > 0.01)
        {
            std::ostringstream ss;
            ss << std::fixed << std::setprecision(2) << eurSalesTotal << " €";
            builder.addLine("  Suma EUR:", ss.str());
        }
        if (usdSalesTotal > 0.01)
        {
            std::ostringstream ss;
            ss << std::fixed << std::setprecision(2) << usdSalesTotal << " $";
            builder.addLine("  Suma USD:", ss.str());
        }
    }
    
    builder.addSeparator();
    builder.addLine("GOTÓWKA W KASIE:", formatPrice(currentCashInTill), true);
    builder.addSeparator();
    
    // Statystyki zmiany
    builder.addText("STATYSTYKI ZMIANY", Align::Center, true);
    builder.addSeparator();
    
    int transactionsCount = static_cast<int>(jsonToDouble(shift.value("transactionsCount", json()), 0));
    int drawerOpenings = static_cast<int>(jsonToDouble(shift.value("drawerOpenings", json()), 0));
    
    auto voidedReceipts = shift.value("voidedReceipts", json::object());
    int voidedReceiptsCount = static_cast<int>(jsonToDouble(voidedReceipts.value("count", json()), 0));
    double voidedReceiptsTotal = jsonToDouble(voidedReceipts.value("totalValue", json()), 0.0);
    
    auto voidedItems = shift.value("voidedItems", json::object());
    int voidedItemsCount = static_cast<int>(jsonToDouble(voidedItems.value("count", json()), 0));
    double voidedItemsTotal = jsonToDouble(voidedItems.value("totalValue", json()), 0.0);
    
    auto clearedCarts = shift.value("clearedCarts", json::object());
    int clearedCartsCount = static_cast<int>(jsonToDouble(clearedCarts.value("count", json()), 0));
    double clearedCartsTotal = jsonToDouble(clearedCarts.value("totalValue", json()), 0.0);
    
    builder.addLine("Liczba paragonów:", std::to_string(transactionsCount));
    builder.addLine("Otwarć szuflad:", std::to_string(drawerOpenings));
    builder.addLine("Anulowane paragony:", std::to_string(voidedReceiptsCount) + " (" + formatPrice(voidedReceiptsTotal) + ")");
    builder.addLine("Stornowane pozycje:", std::to_string(voidedItemsCount) + " (" + formatPrice(voidedItemsTotal) + ")");
    builder.addLine("Wyczyszczone koszyki:", std::to_string(clearedCartsCount) + " (" + formatPrice(clearedCartsTotal) + ")");
    
    builder.addSeparator();
    builder.addText("OPAKOWANIA ZWROTNE", Align::Center, true);
    builder.addSeparator();
    
    auto deposits = shift.value("deposits", json::object());
    int depositsSold = static_cast<int>(jsonToDouble(deposits.value("sold", json()), 0));
    int depositsReturned = static_cast<int>(jsonToDouble(deposits.value("returned", json()), 0));
    
    builder.addLine("Wydane:", std::to_string(depositsSold));
    builder.addLine("Zwrócone:", std::to_string(depositsReturned));
    builder.addLine("Bilans:", std::to_string(depositsSold - depositsReturned));
    
    builder.addSeparator();
    builder.addText("MODYFIKACJE", Align::Center, true);
    builder.addSeparator();
    
    auto discounts = shift.value("discounts", json::object());
    auto surcharges = shift.value("surcharges", json::object());
    
    double discountItems = jsonToDouble(discounts.value("items", json()), 0.0);
    double discountCart = jsonToDouble(discounts.value("cart", json()), 0.0);
    double surchargeItems = jsonToDouble(surcharges.value("items", json()), 0.0);
    double surchargeCart = jsonToDouble(surcharges.value("cart", json()), 0.0);
    
    builder.addLine("Rabaty na pozycjach:", "- " + formatPrice(discountItems));
    builder.addLine("Rabaty na paragonach:", "- " + formatPrice(discountCart));
    builder.addLine("Narzuty na pozycjach:", "+ " + formatPrice(surchargeItems));
    builder.addLine("Narzuty na paragonach:", "+ " + formatPrice(surchargeCart));
    
    buildReportFooter(builder, ctx);
}

// ===================== RAPORT ZAMKNIĘCIA ZMIANY (X_CLEARING) =====================
void buildClearingReport(ReportBuilder& builder, const ReportContext& ctx)
{
    const auto& shift = ctx.reportData.value("shift", json::object());
    const auto& till = ctx.reportData.value("till", json::object());
    const auto& cashCount = ctx.reportData.value("cashCount", json::object());

    std::string cashierName = shift.value("cashierName", "N/A");
    std::string cashierShort = cashierName.empty() ? "Kasjer" : cashierName.substr(0, cashierName.find(' '));
    
    buildReportHeader(builder, ctx, "RAPORT ZAMKNIĘCIA ZMIANY", "#" + cashierShort);

    // Dane zmiany
    builder.addLine("Kasjer:", cashierName);
    
    std::string startTime = shift.value("startTime", "");
    std::string endTime = shift.value("endTime", "");
    
    builder.addLine("Początek zmiany:", startTime.empty() ? "N/A" : formatDateTime(startTime));
    builder.addLine("Koniec zmiany:", endTime.empty() ? "N/A" : formatDateTime(endTime));
    
    builder.addSeparator();
    builder.addText("PODSUMOWANIE FINANSOWE", Align::Center, true);
    builder.addSeparator();
    
    double openingBalance = jsonToDouble(shift.value("openingBalance", json()), 0.0);
    double totalCashIn = jsonToDouble(till.value("totalCashIn", json()), 0.0);
    double totalCashOut = jsonToDouble(till.value("totalCashOut", json()), 0.0);
    double totalSalesValue = jsonToDouble(shift.value("totalSalesValue", json()), 0.0);
    double cashSalesTotal = jsonToDouble(shift.value("cashSalesTotal", json()), 0.0);
    double cardSalesTotal = jsonToDouble(shift.value("cardSalesTotal", json()), 0.0);
    double eurSalesTotal = jsonToDouble(shift.value("eurSalesTotal", json()), 0.0);
    double usdSalesTotal = jsonToDouble(shift.value("usdSalesTotal", json()), 0.0);
    double currentCashInTill = jsonToDouble(till.value("currentCashInTill", json()), 0.0);
    
    builder.addLine("Saldo początkowe:", formatPrice(openingBalance));
    builder.addLine("Wpłaty:", "+ " + formatPrice(totalCashIn));
    
    // Szczegóły wpłat
    if (shift.contains("cashMovements") && shift["cashMovements"].is_array())
    {
        for (const auto& movement : shift["cashMovements"])
        {
            std::string movType = movement.value("type", "");
            std::string note = movement.value("note", "");
            double amount = jsonToDouble(movement.value("amount", json()), 0.0);
            
            if (movType == "in" && note != "Saldo początkowe")
            {
                if (note.length() > 20) note = note.substr(0, 19) + ".";
                builder.addLine("    - " + note, "+ " + formatPrice(amount));
            }
        }
    }
    
    builder.addLine("Wypłaty:", "- " + formatPrice(totalCashOut));
    
    // Szczegóły wypłat
    if (shift.contains("cashMovements") && shift["cashMovements"].is_array())
    {
        for (const auto& movement : shift["cashMovements"])
        {
            std::string movType = movement.value("type", "");
            std::string note = movement.value("note", "");
            double amount = jsonToDouble(movement.value("amount", json()), 0.0);
            
            if (movType == "out")
            {
                if (note.length() > 20) note = note.substr(0, 19) + ".";
                builder.addLine("    - " + note, "- " + formatPrice(amount));
            }
        }
    }
    
    builder.addLine("Sprzedaż łącznie:", formatPrice(totalSalesValue));
    builder.addLine("  (w tym) Gotówka:", formatPrice(cashSalesTotal));
    builder.addLine("  (w tym) Karta/Inne:", formatPrice(cardSalesTotal));
    
    if (eurSalesTotal > 0.01 || usdSalesTotal > 0.01)
    {
        builder.addText("GOTÓWKA W WALUTACH", Align::Center, true);
        if (eurSalesTotal > 0.01)
        {
            std::ostringstream ss;
            ss << std::fixed << std::setprecision(2) << eurSalesTotal << " €";
            builder.addLine("  Suma EUR:", ss.str());
        }
        if (usdSalesTotal > 0.01)
        {
            std::ostringstream ss;
            ss << std::fixed << std::setprecision(2) << usdSalesTotal << " $";
            builder.addLine("  Suma USD:", ss.str());
        }
    }
    
    builder.addSeparator();
    builder.addLine("GOTÓWKA W KASIE:", formatPrice(currentCashInTill), true);
    
    // Rozliczenie gotówki
    builder.addSeparator();
    builder.addText("ROZLICZENIE GOTÓWKI", Align::Center, true);
    builder.addSeparator();
    
    double calculated = jsonToDouble(cashCount.value("calculated", json()), 0.0);
    double entered = jsonToDouble(cashCount.value("entered", json()), 0.0);
    double difference = jsonToDouble(cashCount.value("difference", json()), 0.0);
    
    builder.addLine("Gotówka w systemie:", formatPrice(calculated));
    builder.addLine("Gotówka wprowadzona:", formatPrice(entered));
    
    std::string differenceLabel;
    if (std::abs(difference) < 0.01) differenceLabel = "Różnica (Zgodność):";
    else if (difference > 0) differenceLabel = "Różnica (Superata):";
    else differenceLabel = "Różnica (Manko):";
    builder.addLine(differenceLabel, formatPrice(difference));
    
    // Statystyki zmiany
    builder.addSeparator();
    builder.addText("STATYSTYKI ZMIANY", Align::Center, true);
    builder.addSeparator();
    
    int transactionsCount = static_cast<int>(jsonToDouble(shift.value("transactionsCount", json()), 0));
    int drawerOpenings = static_cast<int>(jsonToDouble(shift.value("drawerOpenings", json()), 0));
    
    auto voidedReceipts = shift.value("voidedReceipts", json::object());
    int voidedReceiptsCount = static_cast<int>(jsonToDouble(voidedReceipts.value("count", json()), 0));
    double voidedReceiptsTotal = jsonToDouble(voidedReceipts.value("totalValue", json()), 0.0);
    
    auto voidedItems = shift.value("voidedItems", json::object());
    int voidedItemsCount = static_cast<int>(jsonToDouble(voidedItems.value("count", json()), 0));
    double voidedItemsTotal = jsonToDouble(voidedItems.value("totalValue", json()), 0.0);
    
    builder.addLine("Liczba paragonów:", std::to_string(transactionsCount));
    builder.addLine("Otwarć szuflad:", std::to_string(drawerOpenings));
    builder.addLine("Anulowane paragony:", std::to_string(voidedReceiptsCount) + " (" + formatPrice(voidedReceiptsTotal) + ")");
    builder.addLine("Stornowane pozycje:", std::to_string(voidedItemsCount) + " (" + formatPrice(voidedItemsTotal) + ")");
    
    // Opakowania zwrotne
    builder.addSeparator();
    builder.addText("OPAKOWANIA ZWROTNE", Align::Center, true);
    builder.addSeparator();
    
    auto deposits = shift.value("deposits", json::object());
    int depositsSold = static_cast<int>(jsonToDouble(deposits.value("sold", json()), 0));
    int depositsReturned = static_cast<int>(jsonToDouble(deposits.value("returned", json()), 0));
    
    builder.addLine("Wydane:", std::to_string(depositsSold));
    builder.addLine("Zwrócone:", std::to_string(depositsReturned));
    builder.addLine("Bilans:", std::to_string(depositsSold - depositsReturned));
    
    // Modyfikacje
    builder.addSeparator();
    builder.addText("MODYFIKACJE", Align::Center, true);
    builder.addSeparator();
    
    auto discounts = shift.value("discounts", json::object());
    auto surcharges = shift.value("surcharges", json::object());
    
    double discountItems = jsonToDouble(discounts.value("items", json()), 0.0);
    double discountCart = jsonToDouble(discounts.value("cart", json()), 0.0);
    double surchargeItems = jsonToDouble(surcharges.value("items", json()), 0.0);
    double surchargeCart = jsonToDouble(surcharges.value("cart", json()), 0.0);
    
    builder.addLine("Rabaty na pozycjach:", "- " + formatPrice(discountItems));
    builder.addLine("Rabaty na paragonach:", "- " + formatPrice(discountCart));
    builder.addLine("Narzuty na pozycjach:", "+ " + formatPrice(surchargeItems));
    builder.addLine("Narzuty na paragonach:", "+ " + formatPrice(surchargeCart));
    
    buildReportFooter(builder, ctx);
}

// ===================== RAPORT DOBOWY (Z) =====================
void buildDailyReport(ReportBuilder& builder, const ReportContext& ctx)
{
    const auto& data = ctx.reportData.value("data", json::object());
    const auto& daily = data.value("daily", json::object());
    const auto& cumulative = data.value("cumulative", json::object());
    
    std::string cashierName = data.value("cashierName", "Brak kasjera");
    int reportNumber = static_cast<int>(jsonToDouble(data.value("reportNumber", json()), 0));
    
    buildReportHeader(builder, ctx, "RAPORT FISKALNY DOBOWY", cashierName);

    // Stawki VAT
    builder.addLine("PTU A", "23.00%");
    builder.addLine("PTU B", "8.00%");
    builder.addLine("PTU C", "5.00%");
    builder.addLine("PTU D", "0.00%");
    builder.addLine("PTU E", "SP.ZW");
    
    builder.addSeparator();
    builder.addLine(getCurrentDate(), "Nr raportu: " + padNumber(reportNumber, 4));
    builder.addSeparator();
    
    // Sprzedaż opodatkowana
    double grossA = jsonToDouble(daily.value("grossA", json()), 0.0);
    double grossB = jsonToDouble(daily.value("grossB", json()), 0.0);
    double grossC = jsonToDouble(daily.value("grossC", json()), 0.0);
    double grossD = jsonToDouble(daily.value("grossD", json()), 0.0);
    double dailyGrossSum = grossA + grossB + grossC + grossD;
    
    builder.addLine("SP.OP.A", formatPriceZ(grossA));
    builder.addLine("SP.OP.B", formatPriceZ(grossB));
    builder.addLine("SP.OP.C", formatPriceZ(grossC));
    builder.addLine("SP.OP.D", formatPriceZ(grossD));
    
    // VAT
    double vatA = jsonToDouble(daily.value("vatA", json()), 0.0);
    double vatB = jsonToDouble(daily.value("vatB", json()), 0.0);
    double vatC = jsonToDouble(daily.value("vatC", json()), 0.0);
    double vatSum = jsonToDouble(daily.value("vatSum", json()), 0.0);
    
    builder.addLine("Kwota PTU A", formatPriceZ(vatA));
    builder.addLine("Kwota PTU B", formatPriceZ(vatB));
    builder.addLine("Kwota PTU C", formatPriceZ(vatC));
    builder.addLine("SUMA PTU", formatPriceZ(vatSum));
    
    builder.addSeparator();
    builder.addLine("Należność:", "PLN " + formatPriceZ(dailyGrossSum));
    
    int transactionsCount = static_cast<int>(jsonToDouble(daily.value("transactionsCount", json()), 0));
    builder.addLine("Ilość paragonów:", std::to_string(transactionsCount));
    
    builder.addSeparator();
    
    // Anulacje
    auto dailyVoidedItems = daily.value("voidedItems", json::object());
    auto dailyVoidedReceipts = daily.value("voidedReceipts", json::object());
    auto dailyClearedCarts = daily.value("clearedCarts", json::object());
    
    int voidedItemsCount = static_cast<int>(jsonToDouble(dailyVoidedItems.value("count", json()), 0));
    double voidedItemsTotal = jsonToDouble(dailyVoidedItems.value("totalValue", json()), 0.0);
    int voidedReceiptsCount = static_cast<int>(jsonToDouble(dailyVoidedReceipts.value("count", json()), 0));
    double voidedReceiptsTotal = jsonToDouble(dailyVoidedReceipts.value("totalValue", json()), 0.0);
    int clearedCartsCount = static_cast<int>(jsonToDouble(dailyClearedCarts.value("count", json()), 0));
    double clearedCartsTotal = jsonToDouble(dailyClearedCarts.value("totalValue", json()), 0.0);
    
    builder.addLine("Stornowane pozycje:", std::to_string(voidedItemsCount) + " (" + formatPrice(voidedItemsTotal) + ")");
    builder.addLine("Anulowane paragony:", std::to_string(voidedReceiptsCount) + " (" + formatPrice(voidedReceiptsTotal) + ")");
    builder.addLine("Wyczyszczone koszyki:", std::to_string(clearedCartsCount) + " (" + formatPrice(clearedCartsTotal) + ")");
    
    // Narastająco
    builder.addSeparator();
    builder.addText("NARASTAJĄCO", Align::Center, true);
    builder.addSeparator();
    
    double cumVatA = jsonToDouble(cumulative.value("vatA", json()), 0.0);
    double cumVatB = jsonToDouble(cumulative.value("vatB", json()), 0.0);
    double cumVatC = jsonToDouble(cumulative.value("vatC", json()), 0.0);
    double cumVatSum = jsonToDouble(cumulative.value("vatSum", json()), 0.0);
    double cumTotalSales = jsonToDouble(cumulative.value("totalSales", json()), 0.0);
    
    builder.addLine("Kwota PTU A", formatPriceZ(cumVatA));
    builder.addLine("Kwota PTU B", formatPriceZ(cumVatB));
    builder.addLine("Kwota PTU C", formatPriceZ(cumVatC));
    builder.addLine("SUMA PTU", formatPriceZ(cumVatSum));
    builder.addLine("Należność:", "PLN " + formatPriceZ(cumTotalSales));
    
    auto cumVoidedItems = cumulative.value("voidedItems", json::object());
    auto cumVoidedReceipts = cumulative.value("voidedReceipts", json::object());
    auto cumClearedCarts = cumulative.value("clearedCarts", json::object());
    
    int cumVoidedItemsCount = static_cast<int>(jsonToDouble(cumVoidedItems.value("count", json()), 0));
    double cumVoidedItemsTotal = jsonToDouble(cumVoidedItems.value("totalValue", json()), 0.0);
    int cumVoidedReceiptsCount = static_cast<int>(jsonToDouble(cumVoidedReceipts.value("count", json()), 0));
    double cumVoidedReceiptsTotal = jsonToDouble(cumVoidedReceipts.value("totalValue", json()), 0.0);
    int cumClearedCartsCount = static_cast<int>(jsonToDouble(cumClearedCarts.value("count", json()), 0));
    double cumClearedCartsTotal = jsonToDouble(cumClearedCarts.value("totalValue", json()), 0.0);
    
    builder.addLine("Stornowane pozycje:", std::to_string(cumVoidedItemsCount) + " (" + formatPrice(cumVoidedItemsTotal) + ")");
    builder.addLine("Anulowane paragony:", std::to_string(cumVoidedReceiptsCount) + " (" + formatPrice(cumVoidedReceiptsTotal) + ")");
    builder.addLine("Wyczyszczone koszyki:", std::to_string(cumClearedCartsCount) + " (" + formatPrice(cumClearedCartsTotal) + ")");
    
    builder.addSeparator();
    builder.addText("Wykonano zmian w bazie towarów:", Align::Left);
    builder.addLine("Ilość pozycji:", "0");
    
    // Stopka specjalna dla Z-raportu
    builder.addSeparator();
    builder.addLine("#" + cashierName, getCurrentTime());
    builder.addSeparator();
    builder.addText(buildRandomHash(), Align::Center);
    
    const auto& fiscal = ctx.settings.value("fiscal", json::object());
    const auto& company = fiscal.value("companyData", json::object());
    std::string bgo = company.value("bgoNumber", "");
    
    if (!bgo.empty())
    {
        fs::path logoPath = getExecutableDirectory() / "logo_eah.png";
        builder.addBgoImageRow(logoPath.string(), bgo);
    }
    
    builder.cut();
}

// ===================== OTWARCIE ZMIANY =====================
void buildOpeningShiftReport(ReportBuilder& builder, const ReportContext& ctx)
{
    const auto& shiftInfo = ctx.reportData.value("shiftInfo", json::object());
    
    std::string cashierName = shiftInfo.value("cashierName", "Kasjer");
    std::string startTime = shiftInfo.value("startTime", "");
    double openingBalance = jsonToDouble(shiftInfo.value("openingBalance", json()), 0.0);
    
    // Jeśli startTime jest puste, użyj aktualnej daty i godziny
    if (startTime.empty())
    {
        startTime = getCurrentDate() + " " + getCurrentTime();
    }
    
    buildReportHeader(builder, ctx, "NIEFISKALNY", cashierName);
    
    // Tytuł - większy i bardziej widoczny
    builder.addText("OTWARCIE ZMIANY KASJERA", Align::Center, true, Size::Large);
    builder.addSeparator();
    builder.feed(1);
    
    // Sekcja informacji o zmianie
    builder.addText("INFORMACJE O ZMIANIE", Align::Center, true);
    builder.addSeparator();
    
    builder.addLine("Data i godzina:", formatDate(startTime) + " " + formatTime(startTime));
    builder.addLine("Kasjer:", cashierName);
    
    builder.addSeparator();
    builder.feed(2);
    
    // Sekcja salda początkowego - wyróżniona
    builder.addText("SALDO POCZĄTKOWE", Align::Center, true);
    builder.feed(1);
    
    // Duża kwota salda - główny element dokumentu
    std::ostringstream ss;
    ss << std::fixed << std::setprecision(2) << openingBalance;
    builder.addLargeLine("PLN", ss.str());
    
    builder.feed(2);
    builder.addSeparator();
    
    // Wiadomość końcowa
    builder.addText("MIŁEGO DNIA!", Align::Center, true);
    builder.feed(1);
    
    buildReportFooter(builder, ctx);
}

// ===================== WPŁATA / WYPŁATA =====================
void buildCashMovementReport(ReportBuilder& builder, const ReportContext& ctx, bool isCashIn)
{
    const auto& operationData = ctx.reportData.value("operationData", json::object());
    
    std::string titleText = isCashIn ? "POTWIERDZENIE WPŁATY" : "POTWIERDZENIE WYPŁATY";
    std::string amountLabel = isCashIn ? "Kwota wpłaty:" : "Kwota wypłaty:";
    std::string defaultNote = isCashIn ? "Wpłata ręczna" : "Wypłata ręczna";
    std::string operationType = isCashIn ? "WPŁATA" : "WYPŁATA";
    
    std::string cashierName = operationData.value("cashierName", "Kasjer");
    std::string timestamp = operationData.value("timestamp", "");
    std::string note = operationData.value("note", defaultNote);
    double amount = jsonToDouble(operationData.value("amount", json()), 0.0);
    
    buildReportHeader(builder, ctx, "DOKUMENT NIEFISKALNY", cashierName);
    
    // Tytuł operacji - większy i bardziej widoczny
    builder.addText(titleText, Align::Center, true, Size::Large);
    builder.addSeparator();
    builder.feed(1);
    
    // Sekcja informacji o operacji
    builder.addText("SZCZEGÓŁY OPERACJI", Align::Center, true);
    builder.addSeparator();
    
    builder.addLine("Data i godzina:", formatDate(timestamp) + " " + formatTime(timestamp));
    builder.addLine("Kasjer:", cashierName);
    builder.addLine("Typ operacji:", operationType);
    
    // Tytuł/notatka tylko jeśli jest niestandardowa
    if (note != defaultNote && !note.empty())
    {
        builder.addSeparator();
        builder.addLine("Tytuł:", note);
    }
    
    builder.addSeparator();
    builder.feed(2);
    
    // Sekcja kwoty - wyróżniona
    builder.addText(amountLabel, Align::Center, true);
    builder.feed(1);
    
    // Duża kwota - główny element dokumentu
    std::ostringstream ss;
    ss << std::fixed << std::setprecision(2) << amount;
    builder.addLargeLine("PLN", ss.str());
    
    builder.feed(2);
    builder.addSeparator();
    
    // Dodatkowa informacja o statusie
    builder.addText("OPERACJA ZATWIERDZONA", Align::Center);
    builder.feed(1);
    
    buildReportFooter(builder, ctx);
}

// ===================== ZALOGOWANIE KASJERA =====================
void buildCashierLoginReport(ReportBuilder& builder, const ReportContext& ctx)
{
    const auto& cashierInfo = ctx.reportData.value("cashierInfo", json::object());
    
    std::string cashierName = cashierInfo.value("name", "Kasjer");
    std::string loginTime = cashierInfo.value("loginTime", "");
    std::string role = cashierInfo.value("role", "kasjer");
    
    buildReportHeader(builder, ctx, "NIEFISKALNY", cashierName);
    
    builder.addText("ZALOGOWANIE KASJERA", Align::Center, true);
    builder.addSeparator();
    
    builder.addLine("Data i godzina:", loginTime.empty() ? (getCurrentDate() + " " + getCurrentTime()) : (formatDate(loginTime) + " " + formatTime(loginTime)));
    builder.addLine("Kasjer:", cashierName);
    builder.addLine("Stanowisko:", role == "kierownik" ? "Kierownik" : "Kasjer");
    
    builder.addSeparator();
    builder.feed(1);
    builder.addText("Zalogowano pomyślnie", Align::Center, true);
    builder.feed(1);
    builder.addSeparator();
    builder.addText("Miłego dnia pracy!", Align::Center);
    
    buildReportFooter(builder, ctx);
}

bool sendRaw(const std::wstring& printerName, const std::vector<uint8_t>& payload, std::string& error)
{
    std::string printerNameUtf8(printerName.begin(), printerName.end());
    log("Próba otwarcia drukarki: " + printerNameUtf8);
    log("Rozmiar payload: " + std::to_string(payload.size()) + " bajtów");
    
    HANDLE hPrinter = nullptr;
    if (!OpenPrinterW(const_cast<LPWSTR>(printerName.c_str()), &hPrinter, nullptr))
    {
        DWORD lastError = GetLastError();
        error = "OpenPrinter failed. WinErr=" + std::to_string(lastError);
        log("BŁĄD: " + error);
        return false;
    }
    log("SUKCES: Drukarka otwarta");

    DOC_INFO_1W docInfo{};
    docInfo.pDocName = const_cast<LPWSTR>(L"NEXUS REPORT ESC/POS");
    docInfo.pDatatype = const_cast<LPWSTR>(L"RAW");

    DWORD jobId = StartDocPrinterW(hPrinter, 1, reinterpret_cast<LPBYTE>(&docInfo));
    if (jobId == 0)
    {
        DWORD lastError = GetLastError();
        error = "StartDocPrinter failed. WinErr=" + std::to_string(lastError);
        log("BŁĄD: " + error);
        ClosePrinter(hPrinter);
        return false;
    }

    if (!StartPagePrinter(hPrinter))
    {
        DWORD lastError = GetLastError();
        error = "StartPagePrinter failed. WinErr=" + std::to_string(lastError);
        log("BŁĄD: " + error);
        EndDocPrinter(hPrinter);
        ClosePrinter(hPrinter);
        return false;
    }

    DWORD written = 0;
    if (!WritePrinter(hPrinter, const_cast<uint8_t*>(payload.data()), static_cast<DWORD>(payload.size()), &written))
    {
        DWORD lastError = GetLastError();
        error = "WritePrinter failed. WinErr=" + std::to_string(lastError);
        log("BŁĄD: " + error);
        EndPagePrinter(hPrinter);
        EndDocPrinter(hPrinter);
        ClosePrinter(hPrinter);
        return false;
    }
    log("SUKCES: Wysłano " + std::to_string(written) + " bajtów");

    EndPagePrinter(hPrinter);
    EndDocPrinter(hPrinter);
    ClosePrinter(hPrinter);
    
    log("SUKCES: Wydruk zakończony pomyślnie");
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
    // Inicjalizacja GDI+
    GdiplusStartupInput gdiplusStartupInput;
    ULONG_PTR gdiplusToken;
    GdiplusStartup(&gdiplusToken, &gdiplusStartupInput, nullptr);
    
    log("=== START C++ REPORTS PRINT ===");
    try
    {
        log("Wczytywanie danych wejściowych...");
        std::string raw = readInputPayload(argc, argv);
        log("Wczytano " + std::to_string(raw.size()) + " bajtów danych");
        if (raw.empty())
        {
            log("BŁĄD: Brak danych wejściowych");
            std::cout << R"({"success":false,"error":"Brak danych wejściowych"})";
            GdiplusShutdown(gdiplusToken);
            return 0;
        }

        log("Parsowanie JSON...");
        ReportContext ctx = loadContext(raw);
        log("Typ raportu: " + ctx.type);
        
        std::string printerUtf8 = ctx.settings.value("selectedPrinter", "");
        log("Wybrana drukarka: " + printerUtf8);
        
        if (printerUtf8.empty())
        {
            log("BŁĄD: Nie wybrano drukarki");
            std::cout << R"({"success":false,"error":"Nie wybrano drukarki"})";
            GdiplusShutdown(gdiplusToken);
            return 0;
        }

        const int builderWidth = 48;
        log("Szerokość wydruku: " + std::to_string(builderWidth) + " znaków");
        log("Budowanie raportu...");
        
        ReportBuilder builder(builderWidth);
        
        if (ctx.type == "X")
        {
            buildShiftReport(builder, ctx);
        }
        else if (ctx.type == "X_CLEARING")
        {
            buildClearingReport(builder, ctx);
        }
        else if (ctx.type == "Z")
        {
            buildDailyReport(builder, ctx);
        }
        else if (ctx.type == "OPENING_SHIFT")
        {
            buildOpeningShiftReport(builder, ctx);
        }
        else if (ctx.type == "CASH_IN")
        {
            buildCashMovementReport(builder, ctx, true);
        }
        else if (ctx.type == "CASH_OUT")
        {
            buildCashMovementReport(builder, ctx, false);
        }
        else if (ctx.type == "CASHIER_LOGIN")
        {
            buildCashierLoginReport(builder, ctx);
        }
        else
        {
            log("BŁĄD: Nieznany typ raportu: " + ctx.type);
            std::cout << R"({"success":false,"error":"Nieznany typ raportu: )" << ctx.type << R"("})";
            GdiplusShutdown(gdiplusToken);
            return 0;
        }
        
        log("Raport zbudowany, rozmiar: " + std::to_string(builder.data().size()) + " bajtów");

        log("Rozwiązywanie nazwy drukarki...");
        std::wstring printerName = resolvePrinterName(printerUtf8);
        
        std::string error;
        log("Wysyłanie do drukarki...");
        if (!sendRaw(printerName, builder.data(), error))
        {
            log("BŁĄD WYSYŁANIA: " + error);
            std::cout << R"({"success":false,"error":")" << error << R"("})";
            GdiplusShutdown(gdiplusToken);
            return 0;
        }

        json response = {
            {"success", true},
            {"newReceiptCounter", ctx.receiptCounter + 1}
        };
        std::cout << response.dump();
    }
    catch (const std::exception& ex)
    {
        log(std::string("Wyjątek: ") + ex.what());
        std::cout << R"({"success":false,"error":")" << ex.what() << R"("})";
    }
    
    GdiplusShutdown(gdiplusToken);
    return 0;
}

