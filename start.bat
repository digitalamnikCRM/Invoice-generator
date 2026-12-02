@echo off
title Digital Amnik - Invoice & Payment Manager
cd /d "%~dp0"

set "NODE_EXE=node"
where node >nul 2>&1
if errorlevel 1 (
  if exist "%APPDATA%\fnm\node-versions\v26.13.1\installation\node.exe" (
    set "NODE_EXE=%APPDATA%\fnm\node-versions\v26.13.1\installation\node.exe"
  )
)

echo Starting Digital Amnik Invoice Manager on http://localhost:5000 ...
start "" http://localhost:5000
"%NODE_EXE%" server/index.js
pause
