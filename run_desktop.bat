@echo off
setlocal
cd /d "%~dp0"

echo ==================================================
echo  Estarian - Foundry-Style 5e Character Sheet
echo ==================================================

where python >nul 2>&1
if errorlevel 1 (
    echo [ERROR] Python 3 is required to run the local Foundry desktop server.
    echo Download Python from https://www.python.org/downloads/ and check "Add Python to PATH".
    pause
    exit /b 1
)

if not exist "dist\index.html" (
    echo [Setup] Building frontend bundle for first run...
    where npm >nul 2>&1
    if errorlevel 1 (
        echo [ERROR] Node.js / npm is required for the first build.
        echo Download Node.js LTS from https://nodejs.org/
        pause
        exit /b 1
    )
    if not exist "node_modules" (
        call npm install
        if errorlevel 1 (
            pause
            exit /b 1
        )
    )
    call npm run build:html
    if errorlevel 1 (
        pause
        exit /b 1
    )
)

echo [Launch] Starting local hardened Foundry backend & character sheet window...
python desktop/app.py
if errorlevel 1 (
    pause
)
