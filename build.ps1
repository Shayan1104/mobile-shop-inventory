# Mobile Shop Inventory - Build Script (PowerShell)
# Run this script as Administrator if you encounter permission issues

param(
    [switch]$SkipDependencies,
    [switch]$SkipBuild,
    [switch]$Help
)

if ($Help) {
    Write-Host "Mobile Shop Inventory - Build Script" -ForegroundColor Cyan
    Write-Host ""
    Write-Host "Usage:" -ForegroundColor Yellow
    Write-Host "  .\build.ps1                    # Full build process"
    Write-Host "  .\build.ps1 -SkipDependencies  # Skip dependency installation"
    Write-Host "  .\build.ps1 -SkipBuild         # Skip building, only install dependencies"
    Write-Host "  .\build.ps1 -Help              # Show this help message"
    Write-Host ""
    exit 0
}

Write-Host "========================================" -ForegroundColor Cyan
Write-Host "Mobile Shop Inventory - Build Script" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan
Write-Host ""

# Check if running as Administrator
$isAdmin = ([Security.Principal.WindowsPrincipal] [Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole] "Administrator")
if (-not $isAdmin) {
    Write-Host "Warning: Not running as Administrator. Some operations may fail." -ForegroundColor Yellow
    Write-Host "If you encounter permission issues, right-click PowerShell and select 'Run as Administrator'" -ForegroundColor Yellow
    Write-Host ""
}

# Check Node.js installation
Write-Host "Checking Node.js installation..." -ForegroundColor Green
try {
    $nodeVersion = node --version 2>$null
    if ($LASTEXITCODE -eq 0) {
        Write-Host "Node.js version: $nodeVersion" -ForegroundColor Green
    } else {
        throw "Node.js not found"
    }
} catch {
    Write-Host "ERROR: Node.js is not installed or not in PATH" -ForegroundColor Red
    Write-Host "Please install Node.js from https://nodejs.org/" -ForegroundColor Red
    Read-Host "Press Enter to exit"
    exit 1
}

# Check npm installation
Write-Host "Checking npm installation..." -ForegroundColor Green
try {
    $npmVersion = npm --version 2>$null
    if ($LASTEXITCODE -eq 0) {
        Write-Host "npm version: $npmVersion" -ForegroundColor Green
    } else {
        throw "npm not found"
    }
} catch {
    Write-Host "ERROR: npm is not installed or not in PATH" -ForegroundColor Red
    Read-Host "Press Enter to exit"
    exit 1
}

Write-Host ""

if (-not $SkipDependencies) {
    # Install dependencies
    Write-Host "Installing dependencies..." -ForegroundColor Green
    npm install
    if ($LASTEXITCODE -ne 0) {
        Write-Host "ERROR: Failed to install dependencies" -ForegroundColor Red
        Read-Host "Press Enter to exit"
        exit 1
    }

    # Install electron-builder
    Write-Host "Installing electron-builder..." -ForegroundColor Green
    npm install --save-dev electron-builder
    if ($LASTEXITCODE -ne 0) {
        Write-Host "ERROR: Failed to install electron-builder" -ForegroundColor Red
        Read-Host "Press Enter to exit"
        exit 1
    }
}

if (-not $SkipBuild) {
    Write-Host ""
    Write-Host "Building Windows executable..." -ForegroundColor Green
    
    # Check if package.json has build scripts
    if (Test-Path "package.json") {
        $packageJson = Get-Content "package.json" | ConvertFrom-Json
        if ($packageJson.scripts -and $packageJson.scripts.build) {
            Write-Host "Using build script from package.json..." -ForegroundColor Yellow
            npm run build:win
        } else {
            Write-Host "No build script found in package.json, using electron-builder directly..." -ForegroundColor Yellow
            npx electron-builder --win
        }
    } else {
        Write-Host "No package.json found, using electron-builder directly..." -ForegroundColor Yellow
        npx electron-builder --win
    }
    
    if ($LASTEXITCODE -ne 0) {
        Write-Host "ERROR: Build failed" -ForegroundColor Red
        Read-Host "Press Enter to exit"
        exit 1
    }
}

Write-Host ""
Write-Host "========================================" -ForegroundColor Cyan
Write-Host "Build completed successfully!" -ForegroundColor Green
Write-Host "========================================" -ForegroundColor Cyan
Write-Host ""
Write-Host "Your executable files are located in the 'dist' folder:" -ForegroundColor Yellow
Write-Host "- Installer: dist\Mobile Shop Inventory Setup.exe" -ForegroundColor White
Write-Host "- Portable: dist\win-unpacked\Mobile Shop Inventory.exe" -ForegroundColor White
Write-Host ""
Write-Host "You can now distribute these files to your clients." -ForegroundColor Green
Write-Host ""

# Check if dist folder exists and show contents
if (Test-Path "dist") {
    Write-Host "Contents of dist folder:" -ForegroundColor Cyan
    Get-ChildItem "dist" -Recurse | ForEach-Object {
        $relativePath = $_.FullName.Replace((Get-Location).Path + "\", "")
        if ($_.PSIsContainer) {
            Write-Host "📁 $relativePath" -ForegroundColor Blue
        } else {
            Write-Host "📄 $relativePath" -ForegroundColor White
        }
    }
} else {
    Write-Host "Warning: dist folder not found. Build may have failed." -ForegroundColor Yellow
}

Write-Host ""
Read-Host "Press Enter to exit"

