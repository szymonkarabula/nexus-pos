$bytes = [System.IO.File]::ReadAllBytes('serial.enc')
Write-Host "Rozmiar pliku: $($bytes.Length) bajtów"
Write-Host ""
Write-Host "Pierwsze 50 bajtów (hex):"
for ($i = 0; $i -lt 50 -and $i -lt $bytes.Length; $i++) {
    Write-Host -NoNewline ("{0:X2} " -f $bytes[$i])
}
Write-Host ""
Write-Host ""
Write-Host "Próba odczytu jako tekst (UTF-8):"
try {
    $text = [System.Text.Encoding]::UTF8.GetString($bytes[0..49])
    Write-Host $text
} catch {
    Write-Host "Nie można odczytać jako UTF-8"
}
Write-Host ""
Write-Host "Próba odczytu jako tekst (ASCII):"
try {
    $text = [System.Text.Encoding]::ASCII.GetString($bytes[0..49])
    Write-Host $text
} catch {
    Write-Host "Nie można odczytać jako ASCII"
}
Write-Host ""
Write-Host "Sprawdzanie magic bytes (typ pliku):"
$magic = ($bytes[0..3] | ForEach-Object { "{0:X2}" -f $_ }) -join ""
Write-Host "Magic bytes: $magic"




