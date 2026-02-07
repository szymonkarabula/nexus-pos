/**
 * Skrypt do dodania Nexus Agent do autostartu Windows
 * Tworzy skrót w folderze Startup
 * 
 * WAŻNE: Uruchamia agenta BEZPOŚREDNIO przez wscript + VBScript
 * aby zapewnić niezależność od konsoli i innych procesów
 */

const fs = require('fs');
const path = require('path');
const os = require('os');
const { execSync } = require('child_process');

// Ścieżki do plików agenta
const agentJsPath = path.join(__dirname, '..', 'nexus-agent.js');
const agentDir = path.dirname(agentJsPath);
const startupFolder = path.join(os.homedir(), 'AppData', 'Roaming', 'Microsoft', 'Windows', 'Start Menu', 'Programs', 'Startup');
const shortcutName = 'Nexus Agent.lnk';
const shortcutPath = path.join(startupFolder, shortcutName);

// Ścieżka do VBScript który uruchomi agenta (stworzymy go w AppData)
const appDataDir = path.join(os.homedir(), 'AppData', 'Roaming', 'nexus-pos');
const launcherVbsPath = path.join(appDataDir, 'start-agent.vbs');

console.log('=== Dodawanie Nexus Agent do autostartu Windows ===\n');
console.log('Plik agenta JS:', agentJsPath);
console.log('Katalog agenta:', agentDir);
console.log('Folder Startup:', startupFolder);
console.log('Skrót:', shortcutPath);

// Sprawdź czy plik agenta istnieje
if (!fs.existsSync(agentJsPath)) {
    console.error('\n❌ Błąd: Plik nexus-agent.js nie istnieje!');
    console.error('Ścieżka:', agentJsPath);
    process.exit(1);
}

// Sprawdź czy folder Startup istnieje, jeśli nie - utwórz
if (!fs.existsSync(startupFolder)) {
    try {
        fs.mkdirSync(startupFolder, { recursive: true });
        console.log('✅ Utworzono folder Startup');
    } catch (e) {
        console.error('\n❌ Błąd tworzenia folderu Startup:', e.message);
        process.exit(1);
    }
}

// Sprawdź czy folder AppData dla nexus-pos istnieje
if (!fs.existsSync(appDataDir)) {
    try {
        fs.mkdirSync(appDataDir, { recursive: true });
        console.log('✅ Utworzono folder AppData');
    } catch (e) {
        console.error('\n❌ Błąd tworzenia folderu AppData:', e.message);
        process.exit(1);
    }
}

// Usuń istniejący skrót jeśli istnieje
if (fs.existsSync(shortcutPath)) {
    try {
        fs.unlinkSync(shortcutPath);
        console.log('✅ Usunięto istniejący skrót');
    } catch (e) {
        console.error('⚠️ Nie udało się usunąć istniejącego skrótu:', e.message);
    }
}

// KROK 1: Utwórz VBScript który uruchomi agenta BEZPOŚREDNIO (nie przez cmd)
// Ten skrypt będzie w AppData i uruchomi node.exe z nexus-agent.js
const launcherVbsContent = `' Nexus Agent Launcher
' Uruchamia agenta jako niezależny proces w tle (bez konsoli)
On Error Resume Next

Set WshShell = CreateObject("WScript.Shell")
Set fso = CreateObject("Scripting.FileSystemObject")

' Ścieżka do nexus-agent.js
agentDir = "${agentDir.replace(/\\/g, '\\\\')}"
agentJs = agentDir & "\\\\nexus-agent.js"

' Sprawdź czy agent już działa (sprawdź lock file)
lockFile = WshShell.ExpandEnvironmentStrings("%APPDATA%") & "\\\\nexus-pos\\\\agent.lock"
If fso.FileExists(lockFile) Then
    ' Sprawdź czy proces o tym PID istnieje
    Set lockFileObj = fso.OpenTextFile(lockFile, 1)
    lockPid = Trim(lockFileObj.ReadLine())
    lockFileObj.Close
    
    ' Użyj WMI do sprawdzenia czy proces istnieje
    Set wmi = GetObject("winmgmts:")
    Set processes = wmi.ExecQuery("SELECT * FROM Win32_Process WHERE ProcessId = " & lockPid)
    If processes.Count > 0 Then
        ' Agent już działa, wyjdź
        WScript.Quit 0
    End If
End If

' Sprawdź czy plik nexus-agent.js istnieje
If Not fso.FileExists(agentJs) Then
    WScript.Quit 1
End If

' Uruchom node.exe z nexus-agent.js
' 0 = ukryte okno, False = nie czekaj na zakończenie
WshShell.CurrentDirectory = agentDir
WshShell.Run "node.exe """ & agentJs & """", 0, False

Set WshShell = Nothing
Set fso = Nothing
WScript.Quit 0
`;

console.log('\n📝 Tworzenie VBScript launcher...');
try {
    fs.writeFileSync(launcherVbsPath, launcherVbsContent);
    console.log('✅ Utworzono:', launcherVbsPath);
} catch (e) {
    console.error('❌ Błąd tworzenia VBScript:', e.message);
    process.exit(1);
}

// KROK 2: Utwórz skrót do wscript.exe z VBScriptem
// Skrót uruchomi wscript.exe //nologo <ścieżka do VBS>
const vbsContent = `
Set oWS = WScript.CreateObject("WScript.Shell")
sLinkFile = "${shortcutPath.replace(/\\/g, '\\\\')}"
Set oLink = oWS.CreateShortcut(sLinkFile)
oLink.TargetPath = "wscript.exe"
oLink.Arguments = "//nologo ""${launcherVbsPath.replace(/\\/g, '\\\\')}"""
oLink.WorkingDirectory = "${agentDir.replace(/\\/g, '\\\\')}"
oLink.WindowStyle = 7
oLink.Description = "Nexus Agent - Automatyczne uruchamianie przy starcie Windows"
oLink.Save
`;

const vbsPath = path.join(os.tmpdir(), 'create_agent_shortcut.vbs');

try {
    // Zapisz VBScript do tworzenia skrótu
    fs.writeFileSync(vbsPath, vbsContent);
    
    // Uruchom VBScript
    execSync(`cscript //nologo "${vbsPath}"`, { stdio: 'inherit' });
    
    // Usuń tymczasowy VBScript
    fs.unlinkSync(vbsPath);
    
    // Sprawdź czy skrót został utworzony
    if (fs.existsSync(shortcutPath)) {
        console.log('\n✅ SUKCES! Nexus Agent został dodany do autostartu Windows');
        console.log('📁 Skrót:', shortcutPath);
        console.log('📁 Launcher VBS:', launcherVbsPath);
        console.log('\n💡 Agent będzie uruchamiany automatycznie przy każdym starcie Windows');
        console.log('💡 Agent działa NIEZALEŻNIE od Nexusa (nie zamknie się gdy zamkniesz Nexusa)');
        console.log('💡 Aby usunąć z autostartu, usuń plik:', shortcutPath);
    } else {
        console.error('\n❌ Błąd: Skrót nie został utworzony');
        process.exit(1);
    }
} catch (e) {
    console.error('\n❌ Błąd tworzenia skrótu:', e.message);
    console.error('Stack:', e.stack);
    
    // Spróbuj alternatywnej metody - skopiuj plik VBS do Startup
    console.log('\n⚠️ Próbuję alternatywnej metody (kopiowanie VBS do Startup)...');
    try {
        const vbsCopyPath = path.join(startupFolder, 'Nexus Agent.vbs');
        fs.copyFileSync(launcherVbsPath, vbsCopyPath);
        console.log('✅ Skopiowano VBS do folderu Startup');
        console.log('📁 Plik:', vbsCopyPath);
    } catch (e2) {
        console.error('❌ Błąd alternatywnej metody:', e2.message);
        process.exit(1);
    }
}
