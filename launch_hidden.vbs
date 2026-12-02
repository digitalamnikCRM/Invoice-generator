Set WshShell = CreateObject("WScript.Shell")
WshShell.CurrentDirectory = "c:\Users\Asus\Documents\Invoice Generator"
WshShell.Run """C:\Users\Asus\AppData\Roaming\fnm\node-versions\v26.13.1\installation\node.exe"" ""c:\Users\Asus\Documents\Invoice Generator\server\index.js""", 0, False
