@echo off
echo ========================================
echo Mobile Shop Inventory - Installer
echo ========================================
echo.

echo Checking system requirements...
echo.

REM Check Windows version
for /f "tokens=4-5 delims=. " %%i in ('ver') do set VERSION=%%i.%%j
echo Windows Version: %VERSION%

REM Check available memory
for /f "tokens=2 delims==" %%a in ('wmic computersystem get TotalPhysicalMemory /value') do set TOTAL_MEMORY=%%a
set /a MEMORY_GB=%TOTAL_MEMORY:~0,-1%/1024/1024/1024
echo Available Memory: %MEMORY_GB% GB

REM Check available disk space
for /f "tokens=3 delims= " %%a in ('dir /-c 2^>nul ^| find "bytes free"') do set FREE_SPACE=%%a
set /a FREE_GB=%FREE_SPACE:~0,-1%/1024/1024/1024
echo Available Disk Space: %FREE_GB% GB

echo.
echo System requirements check completed.
echo.

REM Resolve executable path (supports spaces)
set "APP_EXE=%~dp0Mobile Shop Inventory.exe"

REM Check if application files exist
if not exist "%APP_EXE%" (
    echo ERROR: Application executable not found!
    echo Please ensure all files are in the same directory as this installer.
    pause
    exit /b 1
)

echo Application files found successfully.
echo.

echo Creating desktop shortcuts...
REM Prepare shortcut names and locations
set "SHORTCUT_NAME=Mobile Shop Inventory.lnk"
set "PUBLIC_SHORTCUT=%Public%\Desktop\%SHORTCUT_NAME%"
set "LOCAL_SHORTCUT=%USERPROFILE%\Desktop\%SHORTCUT_NAME%"

REM Create VBS to create shortcut at a given path
echo Set oWS = WScript.CreateObject("WScript.Shell") > CreateShortcut.vbs
echo Set args = WScript.Arguments >> CreateShortcut.vbs
echo sLinkFile = args.Item(0) >> CreateShortcut.vbs
echo Set oLink = oWS.CreateShortcut(sLinkFile) >> CreateShortcut.vbs
echo oLink.TargetPath = "%APP_EXE%" >> CreateShortcut.vbs
echo oLink.WorkingDirectory = "%~dp0" >> CreateShortcut.vbs
echo oLink.IconLocation = "%APP_EXE%" >> CreateShortcut.vbs
echo oLink.Description = "Mobile Shop Inventory Management System" >> CreateShortcut.vbs
echo oLink.Save >> CreateShortcut.vbs

REM Create on Public Desktop (visible to all users)
cscript //nologo CreateShortcut.vbs "%PUBLIC_SHORTCUT%"

REM Create on current user's Desktop as well
cscript //nologo CreateShortcut.vbs "%LOCAL_SHORTCUT%"

del CreateShortcut.vbs

set CREATED=
if exist "%PUBLIC_SHORTCUT%" set CREATED=1
if exist "%LOCAL_SHORTCUT%" set CREATED=1

if defined CREATED (
    echo Desktop shortcut(s) created successfully as "%SHORTCUT_NAME%".
) else (
    echo Warning: Could not create desktop shortcut. You can manually create a shortcut to:
    echo   "%APP_EXE%"
)

echo.
echo ========================================
echo Installation Complete!
echo ========================================
echo.
echo Your Mobile Shop Inventory application is now ready to use.
echo.
echo You can start the application by:
echo 1. Double-clicking the desktop shortcut, or
echo 2. Running "Mobile Shop Inventory.exe" directly from this folder
echo.
echo The application will create its database automatically on first run.
echo.
echo For help and support, please refer to CLIENT_INSTALLATION_GUIDE.md
echo.
pause

