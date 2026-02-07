' Nexus Agent - Uruchamianie ukryte (bez okna konsoli)
' Ten skrypt uruchamia agenta Node.js całkowicie w tle

Set WshShell = CreateObject("WScript.Shell")
Set fso = CreateObject("Scripting.FileSystemObject")

' Ścieżki - katalog gdzie jest skrypt VBS
agentDir = fso.GetParentFolderName(WScript.ScriptFullName)
lockFile = WshShell.ExpandEnvironmentStrings("%APPDATA%") & "\nexus-pos\agent.lock"

' Znajdź ścieżkę do nexus-agent.js
agentScript = agentDir & "\nexus-agent.js"
If Not fso.FileExists(agentScript) Then
    ' Może agent jest w katalogu resources/agent/ (produkcja)
    agentScript = fso.GetParentFolderName(agentDir) & "\resources\agent\nexus-agent.js"
    If fso.FileExists(agentScript) Then
        agentDir = fso.GetParentFolderName(agentScript)
    End If
End If

' Sprawdź czy agent już działa
If fso.FileExists(lockFile) Then
    On Error Resume Next
    Set lockFileObj = fso.OpenTextFile(lockFile, 1)
    If Err.Number = 0 Then
        pid = lockFileObj.ReadLine()
        lockFileObj.Close
        
        ' Sprawdź czy proces istnieje
        Set objWMIService = GetObject("winmgmts:\\.\root\cimv2")
        Set colProcesses = objWMIService.ExecQuery("Select * from Win32_Process Where ProcessId = " & pid)
        
        If colProcesses.Count > 0 Then
            ' Agent już działa - wyjdź
            WScript.Quit
        Else
            ' Stary lock file - usuń
            fso.DeleteFile lockFile
        End If
    Else
        ' Nie można otworzyć pliku lock - usuń
        On Error Resume Next
        fso.DeleteFile lockFile
        On Error Goto 0
    End If
    On Error Goto 0
End If

' Uruchom agenta (0 = ukryte okno)
WshShell.CurrentDirectory = agentDir
WshShell.Run "node nexus-agent.js", 0, False
