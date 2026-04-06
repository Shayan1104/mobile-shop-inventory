@echo off
echo ========================================
echo Mobile Shop Inventory - Build Script
echo ========================================
echo.

echo Checking Node.js installation...
node --version >nul 2>&1
if %errorlevel% neq 0 (
    echo ERROR: Node.js is not installed or not in PATH
    echo Please install Node.js from https://nodejs.org/
    pause
    exit /b 1
)

echo Node.js version:
node --version
echo.

echo Checking npm installation...
npm --version >nul 2>&1
if %errorlevel% neq 0 (
    echo ERROR: npm is not installed or not in PATH
    pause
    exit /b 1
)

echo npm version:
npm --version
echo.

echo Installing dependencies...
npm install
if %errorlevel% neq 0 (
    echo ERROR: Failed to install dependencies
    pause
    exit /b 1
)

echo.
echo Installing electron-builder...
npm install --save-dev electron-builder
if %errorlevel% neq 0 (
    echo ERROR: Failed to install electron-builder
    pause
    exit /b 1
)

echo.
echo Building Windows executable...
npm run build:win
if %errorlevel% neq 0 (
    echo ERROR: Build failed
    pause
    exit /b 1
)

echo.
echo ========================================
echo Build completed successfully!
echo ========================================
echo.
echo Your executable files are located in the 'dist' folder:
echo - Installer: dist\Mobile Shop Inventory Setup.exe
echo - Portable: dist\win-unpacked\Mobile Shop Inventory.exe
echo.
echo You can now distribute these files to your clients.
echo.
pause
