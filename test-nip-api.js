/**
 * Skrypt testowy do pobierania danych firmy z różnych API
 * Testuje różne metody pobierania danych dla NIP: 5130257527
 */

const axios = require('axios');
const fs = require('fs');
const path = require('path');

// Konfiguracja
const TEST_NIP = '5130257527';
const CEIDG_AUTH_TOKEN = 'eyJraWQiOiJjZWlkZyIsImFsZyI6IkhTNTEyIn0.eyJnaXZlbl9uYW1lIjoiU1pZTU9OIiwicGVzZWwiOiI5NTAxMTYxMDI1NCIsImlhdCI6MTc2NjMxOTUzNywiZmFtaWx5X25hbWUiOiJLQVJBQlXFgUEiLCJjbGllbnRfaWQiOiJVU0VSLTk1MDExNjEwMjU0LVNaWU1PTi1LQVJBQlXFgUEifQ.oKbuTB81Q1WB-dMN6dkJvCeUrFC4lqGniFJC12YV8attaotCDQSPw6yIDAmJQl7bbyOJMUWHM9oRgdwXZkplGQ';

// Funkcja pomocnicza do escape XML
function escapeXml(unsafe) {
    if (!unsafe) return '';
    return String(unsafe).replace(/[<>&'"]/g, function (c) {
        switch (c) {
            case '<': return '&lt;';
            case '>': return '&gt;';
            case '&': return '&amp;';
            case '\'': return '&apos;';
            case '"': return '&quot;';
            default: return c;
        }
    });
}

// Funkcja pomocnicza do wyciągania wartości z XML
function extractXmlValue(xml, tagName) {
    const regex = new RegExp(`<${tagName}[^>]*>(.*?)</${tagName}>`, 's');
    const match = xml.match(regex);
    return match ? match[1].trim() : '';
}

// Funkcja pomocnicza do formatowania wyników
function formatResult(method, success, data, error) {
    console.log('\n' + '='.repeat(80));
    console.log(`METODA: ${method}`);
    console.log('='.repeat(80));
    if (success) {
        console.log('✓ SUKCES');
        console.log('\nDane:');
        console.log(JSON.stringify(data, null, 2));
    } else {
        console.log('✗ BŁĄD');
        console.log(`\nKomunikat błędu: ${error}`);
    }
    console.log('\n');
}

// ============================================================================
// METODA 1: GUS API - mojepanstwo.pl (REST)
// ============================================================================
async function testGusApi(nip) {
    const method = 'GUS API (mojepanstwo.pl) - REST';
    console.log(`\n[${method}] Rozpoczynam test...`);
    
    try {
        const cleanNip = nip.replace(/-/g, '').replace(/\s/g, '');
        const apiUrl = `https://api-v3.mojepanstwo.pl/dane/krs_podmioty.json?conditions[krs_podmioty.nip]=${cleanNip}`;
        
        console.log(`[${method}] URL: ${apiUrl}`);
        
        const response = await axios.get(apiUrl, {
            timeout: 15000,
            headers: {
                'Accept': 'application/json',
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
            }
        });
        
        console.log(`[${method}] Status HTTP: ${response.status}`);
        
        if (response.data && response.data.Dataobject && response.data.Dataobject.length > 0) {
            const companyData = response.data.Dataobject[0].data;
            const result = {
                name: companyData['krs_podmioty.nazwa'] || '',
                street: companyData['krs_podmioty.ulica'] || '',
                number: companyData['krs_podmioty.nr'] || '',
                postalCode: companyData['krs_podmioty.kod_pocztowy'] || '',
                city: companyData['krs_podmioty.miejscowosc'] || '',
                nip: cleanNip,
                regon: companyData['krs_podmioty.regon'] || ''
            };
            
            formatResult(method, true, result, null);
            return { success: true, data: result, method };
        } else {
            formatResult(method, false, null, 'Nie znaleziono firmy o podanym NIP');
            return { success: false, data: null, method, error: 'Nie znaleziono firmy o podanym NIP' };
        }
    } catch (error) {
        const errorMsg = error.response 
            ? `HTTP ${error.response.status}: ${error.response.statusText}` 
            : error.message;
        formatResult(method, false, null, errorMsg);
        return { success: false, data: null, method, error: errorMsg };
    }
}

// ============================================================================
// METODA 2: CEIDG API - SOAP (GetMigrationDataExtendedAddressInfo)
// ============================================================================
async function testCeidgApi(nip) {
    const method = 'CEIDG API (SOAP) - GetMigrationDataExtendedAddressInfo';
    console.log(`\n[${method}] Rozpoczynam test...`);
    
    try {
        const cleanNip = nip.replace(/-/g, '').replace(/\s/g, '');
        
        // Próba 1: Produkcyjne API
        let apiUrl = 'https://datastore.ceidg.gov.pl/CEIDG.DataStore/Services/NewDataStoreProvider.svc';
        console.log(`[${method}] Próba 1 - Produkcyjne API: ${apiUrl}`);
        console.log(`[${method}] NIP: ${cleanNip}`);
        
        // Buduj SOAP envelope
        const soapEnvelope = `<?xml version="1.0" encoding="utf-8"?>
<soapenv:Envelope xmlns:soapenv="http://schemas.xmlsoap.org/soap/envelope/" xmlns:tem="http://tempuri.org/" xmlns:arr="http://schemas.microsoft.com/2003/10/Serialization/Arrays">
    <soapenv:Header/>
    <soapenv:Body>
        <tem:GetMigrationDataExtendedAddressInfo>
            <tem:AuthToken>${escapeXml(CEIDG_AUTH_TOKEN)}</tem:AuthToken>
            <tem:NIP>
                <arr:string>${cleanNip}</arr:string>
            </tem:NIP>
        </tem:GetMigrationDataExtendedAddressInfo>
    </soapenv:Body>
</soapenv:Envelope>`;
        
        console.log(`[${method}] Wysyłanie żądania SOAP...`);
        
        let response;
        try {
            response = await axios.post(apiUrl, soapEnvelope, {
                timeout: 60000, // Zwiększony timeout do 60 sekund
                headers: {
                    'Content-Type': 'text/xml; charset=utf-8',
                    'SOAPAction': 'http://tempuri.org/INewDataStoreProvider/GetMigrationDataExtendedAddressInfo',
                    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
                }
            });
        } catch (timeoutError) {
            // Jeśli timeout, spróbuj środowiska testowego
            if (timeoutError.code === 'ETIMEDOUT' || timeoutError.message.includes('timeout')) {
                console.log(`[${method}] Produkcyjne API nie odpowiada, próbuję środowiska testowego...`);
                apiUrl = 'https://datastoretest.ceidg.gov.pl/CEIDG.DataStore/Services/NewDataStoreProvider.svc';
                console.log(`[${method}] Próba 2 - Testowe API: ${apiUrl}`);
                
                response = await axios.post(apiUrl, soapEnvelope, {
                    timeout: 60000,
                    headers: {
                        'Content-Type': 'text/xml; charset=utf-8',
                        'SOAPAction': 'http://tempuri.org/INewDataStoreProvider/GetMigrationDataExtendedAddressInfo',
                        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
                    }
                });
            } else {
                throw timeoutError;
            }
        }
        
        console.log(`[${method}] Status HTTP: ${response.status}`);
        console.log(`[${method}] Rozmiar odpowiedzi: ${response.data?.length || 0} znaków`);
        
        const xmlResponse = response.data;
        if (!xmlResponse || typeof xmlResponse !== 'string') {
            formatResult(method, false, null, 'Nieprawidłowa odpowiedź z API CEIDG');
            return { success: false, data: null, method, error: 'Nieprawidłowa odpowiedź z API CEIDG' };
        }
        
        // Sprawdź czy są dane
        if (!xmlResponse.includes('<InformacjaOWpisie>')) {
            formatResult(method, false, null, 'Nie znaleziono firmy o podanym NIP w CEIDG');
            return { success: false, data: null, method, error: 'Nie znaleziono firmy o podanym NIP w CEIDG' };
        }
        
        // Wyciągnij pierwszy wpis
        const wpisMatch = xmlResponse.match(/<InformacjaOWpisie>(.*?)<\/InformacjaOWpisie>/s);
        if (!wpisMatch) {
            formatResult(method, false, null, 'Nie znaleziono sekcji InformacjaOWpisie');
            return { success: false, data: null, method, error: 'Nie znaleziono sekcji InformacjaOWpisie' };
        }
        
        const wpisXml = wpisMatch[1];
        
        // Wyciągnij dane podstawowe
        const danePodstawoweMatch = wpisXml.match(/<DanePodstawowe>(.*?)<\/DanePodstawowe>/s);
        let imie = '';
        let nazwisko = '';
        let firma = '';
        let nipResponse = '';
        let regon = '';
        
        if (danePodstawoweMatch) {
            imie = extractXmlValue(danePodstawoweMatch[1], 'Imie');
            nazwisko = extractXmlValue(danePodstawoweMatch[1], 'Nazwisko');
            firma = extractXmlValue(danePodstawoweMatch[1], 'Firma');
            nipResponse = extractXmlValue(danePodstawoweMatch[1], 'NIP');
            regon = extractXmlValue(danePodstawoweMatch[1], 'REGON');
        }
        
        // Wyciągnij adres
        const adresSection = wpisXml.match(/<AdresGlownegoMiejscaWykonywaniaDzialalnosci>(.*?)<\/AdresGlownegoMiejscaWykonywaniaDzialalnosci>/s);
        let miejscowosc = '';
        let kodPocztowy = '';
        let ulica = '';
        let budynek = '';
        
        if (adresSection) {
            miejscowosc = extractXmlValue(adresSection[1], 'Miejscowosc');
            kodPocztowy = extractXmlValue(adresSection[1], 'KodPocztowy');
            budynek = extractXmlValue(adresSection[1], 'Budynek');
            const opisNietypowego = extractXmlValue(adresSection[1], 'OpisNietypowegoMiejscaLokalizacji');
            
            if (opisNietypowego && opisNietypowego.trim() && !ulica) {
                ulica = opisNietypowego.trim();
            }
        }
        
        const result = {
            name: firma || '',
            street: ulica || '',
            number: budynek || '',
            postalCode: kodPocztowy || '',
            city: miejscowosc || '',
            nip: nipResponse || cleanNip,
            regon: regon || '',
            owner: (imie && nazwisko) ? `${imie} ${nazwisko}` : (imie || nazwisko || '')
        };
        
        formatResult(method, true, result, null);
        return { success: true, data: result, method };
        
    } catch (error) {
        let errorMsg = '';
        if (error.response) {
            errorMsg = `HTTP ${error.response.status}: ${error.response.statusText}`;
            if (error.response.data && typeof error.response.data === 'string') {
                const faultReason = error.response.data.match(/<faultstring[^>]*>(.*?)<\/faultstring>/i);
                if (faultReason) {
                    errorMsg += ` - ${faultReason[1]}`;
                }
            }
        } else {
            errorMsg = error.message;
        }
        formatResult(method, false, null, errorMsg);
        return { success: false, data: null, method, error: errorMsg };
    }
}

// ============================================================================
// GŁÓWNA FUNKCJA
// ============================================================================
async function main() {
    console.log('╔══════════════════════════════════════════════════════════════════════════════╗');
    console.log('║                    TEST API DLA NIP: ' + TEST_NIP.padEnd(47) + '║');
    console.log('╚══════════════════════════════════════════════════════════════════════════════╝');
    
    const results = [];
    
    // Test 1: GUS API
    console.log('\n[INFO] Rozpoczynam test GUS API...');
    const gusResult = await testGusApi(TEST_NIP);
    results.push(gusResult);
    
    // Małe opóźnienie między requestami
    console.log('\n[INFO] Oczekiwanie 2 sekundy przed następnym testem...');
    await new Promise(resolve => setTimeout(resolve, 2000));
    
    // Test 2: CEIDG API
    console.log('\n[INFO] Rozpoczynam test CEIDG API (może zająć do 60 sekund)...');
    const ceidgResult = await testCeidgApi(TEST_NIP);
    results.push(ceidgResult);
    
    // Podsumowanie
    console.log('\n' + '='.repeat(80));
    console.log('PODSUMOWANIE');
    console.log('='.repeat(80));
    
    const successful = results.filter(r => r.success);
    const failed = results.filter(r => !r.success);
    
    console.log(`\n✓ Sukces: ${successful.length}/${results.length}`);
    successful.forEach(r => {
        console.log(`  - ${r.method}`);
    });
    
    console.log(`\n✗ Błędy: ${failed.length}/${results.length}`);
    failed.forEach(r => {
        console.log(`  - ${r.method}: ${r.error}`);
    });
    
    // Zapisz wyniki do pliku
    const outputPath = path.join(__dirname, 'test-nip-results.json');
    fs.writeFileSync(outputPath, JSON.stringify({
        nip: TEST_NIP,
        timestamp: new Date().toISOString(),
        results: results
    }, null, 2));
    
    console.log(`\n✓ Wyniki zapisane do: ${outputPath}`);
    console.log('\n');
}

// Uruchom testy
main().catch(error => {
    console.error('\n[BŁĄD KRYTYCZNY]', error);
    process.exit(1);
});







