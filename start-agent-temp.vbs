Set WshShell = CreateObject("WScript.Shell")
WshShell.Run "cmd /c ""C:\Program Files\nodejs\node.exe"" ""C:\Users\szymo\Desktop\nexus_pos\nexus-agent.js"" > ""C:\Users\szymo\Desktop\nexus_pos\agent_console.log"" 2>&1", 0, False
Set WshShell = Nothing