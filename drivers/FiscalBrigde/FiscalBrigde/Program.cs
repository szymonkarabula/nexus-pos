// Plik: Program.cs - OSTATECZNA WERSJA FINALNA "KALKULATOR"
using System;
using System.Text;
using System.Threading.Tasks;
using Newtonsoft.Json;
using Newtonsoft.Json.Linq;
using System.Collections.Generic;
using System.Globalization;

public static class FiscalBridge
{
    public static async Task Main()
    {
        Encoding.RegisterProvider(CodePagesEncodingProvider.Instance);
        Console.OutputEncoding = Encoding.UTF8;

        var line = await Console.In.ReadLineAsync();
        if (string.IsNullOrEmpty(line)) return;

        string requestId = "unknown";
        try
        {
            var request = JsonConvert.DeserializeObject<JsonRequest>(line);
            requestId = request?.requestId;

            if (request?.action == "buildReceiptPayload")
            {
                var response = BuildReceiptPayload(request.data, requestId);
                Console.WriteLine(JsonConvert.SerializeObject(response));
            }
            else
            {
                Console.WriteLine(JsonConvert.SerializeObject(new { requestId = requestId, success = false, error = "Unknown action." }));
            }
        }
        catch (Exception ex)
        {
            Console.WriteLine(JsonConvert.SerializeObject(new { requestId = requestId, success = false, error = $"Bridge FATAL ERROR: {ex.Message}" }));
        }
    }

    private static JsonResponse BuildReceiptPayload(JObject data, string? requestId)
    {
        try
        {
            var encoding = Encoding.GetEncoding("cp852");
            var stringBuilder = new StringBuilder();

            stringBuilder.Append(BuildFullCommand("P0", ";0;0;1;0$h\r", "8f", encoding));

            // === POPRAWKA: Oblicz sumy przed wysłaniem ===
            double mainProductsTotal = 0;
            double totalAddedDepositAmount = 0;
            double totalReturnedAmount = 0;

            foreach (var item in data["transaction"]!["items"]!)
            {
                double price = item["product"]!["Cena_Brutto_Calculated"]!.Value<double>();
                double quantity = item["quantity"]!.Value<double>();
                double itemTotal = price * quantity;
                
                bool isDepositItem = item["product"]?["is_deposit_item"]?.Value<bool>() == true;
                bool isReturnItem = item["is_return_item"]?.Value<bool>() == true;

                // Oblicz sumy dla każdej kategorii
                if (isReturnItem)
                {
                    totalReturnedAmount += Math.Abs(itemTotal);
                }
                else if (isDepositItem)
                {
                    totalAddedDepositAmount += itemTotal;
                }
                else
                {
                    mainProductsTotal += itemTotal;
                }

                // Drukuj tylko zwykłe produkty (pomijamy kaucje i zwroty)
                if (isDepositItem || isReturnItem) continue;

                string name = item["product"]!["Nazwa"]!.Value<string>() ?? "Brak Nazwy";
                string ptu = MapVatToPtu(item["product"]!["Stawka_VAT"]!.Value<string>()!);

                string finalName = name.ToUpper();
                if (finalName.Length > 20) finalName = finalName.Substring(0, 20);

                string itemPayload = $";0;0;1$l{finalName}\r{FormatNumber(quantity)}\r{ptu}/{FormatNumber(price)}/{FormatNumber(itemTotal)}/\r";
                stringBuilder.Append(BuildCommand("P1", itemPayload, encoding));
            }

            // === POPRAWKA: Oblicz finalną kwotę do zapłaty Z KAUCJAMI ===
            double finalPaymentAmount = mainProductsTotal + totalAddedDepositAmount - totalReturnedAmount;
            
            string paymentType = data["transaction"]!["paymentDetails"]!["paymentType"]!.Value<string>() == "card" ? "2" : "1";
            string paymentPayload = $";0;{paymentType};0;1;0;0;0;0;0;0;0$x\r\r\r\r\r\r\r\r\r{FormatNumber(finalPaymentAmount)}/0/{FormatNumber(finalPaymentAmount)}/0/0/0/0/0/0/";
            stringBuilder.Append(BuildCommand("P5", paymentPayload, encoding));

            stringBuilder.Append('\x10');

            byte[] buffer = encoding.GetBytes(stringBuilder.ToString());

            return new JsonResponse
            {
                requestId = requestId,
                success = true,
                dataBase64 = Convert.ToBase64String(buffer), // ZMIANA NAZWY POLA
                fiscalReceiptNumber = data["transaction"]!["id"]!.Value<string>()
            };
        }
        catch (Exception ex)
        {
            return new JsonResponse { requestId = requestId, success = false, error = $"BuildPrintCommand Error: {ex.ToString()}" };
        }
    }

    // FUNKCJE POMOCNICZE
    private static string BuildCommand(string c, string p, Encoding e) { string cp = $"{c}{p}"; var b = e.GetBytes(cp); byte cs = 255; foreach (var x in b) cs ^= x; return $"\u001bP{cp}{cs:X2}\u001b\\"; }
    private static string BuildFullCommand(string c, string p, string sc, Encoding e) { return $"\u001bP{c}{p}{sc}\u001b\\"; }
    private static string MapVatToPtu(string v) { double r = double.Parse(v, CultureInfo.InvariantCulture); if (Math.Abs(r - 23) < 0.1) return "A"; if (Math.Abs(r - 8) < 0.1) return "B"; if (Math.Abs(r - 5) < 0.1) return "C"; if (Math.Abs(r - 0) < 0.1) return "D"; return "G"; }
    private static string FormatNumber(double n) { return (n % 1 == 0) ? ((int)n).ToString() : n.ToString("0.00", CultureInfo.InvariantCulture); }
}
// Klasy DTO
public class JsonRequest { public string? requestId { get; set; } public string? action { get; set; } public JObject? data { get; set; } }
public class JsonResponse { public string? requestId { get; set; } public bool success { get; set; } public string? error { get; set; } public string? fiscalReceiptNumber { get; set; } public string? dataBase64 { get; set; } } // ZMIANA NAZWY POLA