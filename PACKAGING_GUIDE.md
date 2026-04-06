# Mobile Shop Inventory - Packaging Guide

## How to Create an .exe File for Client Delivery

This guide explains how to package the Mobile Shop Inventory application into a Windows executable (.exe) file that can be delivered to clients for testing and deployment.

### Prerequisites

1. **Node.js and npm** - Make sure you have Node.js installed (version 16 or higher recommended)
2. **Git** - For version control (optional but recommended)
3. **Windows Development Environment** - The packaging should be done on a Windows machine for best compatibility

### Step 1: Install Dependencies

First, ensure all project dependencies are installed:

```bash
npm install
```

### Step 2: Install Electron Builder

Install the electron-builder package globally:

```bash
npm install -g electron-builder
```

Or add it as a dev dependency to your project:

```bash
npm install --save-dev electron-builder
```

### Step 3: Configure Package.json

Add the following configuration to your `package.json` file:

```json
{
  "name": "mobile-shop-inventory",
  "version": "1.0.0",
  "description": "Mobile Shop Inventory Management System",
  "main": "main.js",
  "scripts": {
    "start": "electron .",
    "build": "electron-builder",
    "build:win": "electron-builder --win",
    "pack": "electron-builder --dir",
    "dist": "electron-builder"
  },
  "build": {
    "appId": "com.mobileshop.inventory",
    "productName": "Mobile Shop Inventory",
    "directories": {
      "output": "dist"
    },
    "files": [
      "**/*",
      "!**/node_modules/*/{CHANGELOG.md,README.md,README,readme.md,readme}",
      "!**/node_modules/*/{test,__tests__,tests,powered-test,example,examples}",
      "!**/node_modules/*.d.ts",
      "!**/node_modules/.bin",
      "!**/*.{iml,o,hprof,orig,pyc,pyo,rbc,swp,csproj,sln,xproj}",
      "!.editorconfig",
      "!**/._*",
      "!**/{.DS_Store,.git,.hg,.svn,CVS,RCS,SCCS,.gitignore,.gitattributes}",
      "!**/{__pycache__,thumbs.db,.flowconfig,.idea,.vs,.nyc_output}",
      "!**/{appveyor.yml,.travis.yml,circle.yml}",
      "!**/{npm-debug.log,yarn.lock,.yarn-integrity,.yarn-metadata.json}"
    ],
    "win": {
      "target": [
        {
          "target": "nsis",
          "arch": ["x64"]
        }
      ],
      "icon": "assets/icon.ico",
      "requestedExecutionLevel": "asInvoker"
    },
    "nsis": {
      "oneClick": false,
      "allowToChangeInstallationDirectory": true,
      "createDesktopShortcut": true,
      "createStartMenuShortcut": true,
      "shortcutName": "Mobile Shop Inventory",
      "installerIcon": "assets/icon.ico",
      "uninstallerIcon": "assets/icon.ico",
      "installerHeaderIcon": "assets/icon.ico"
    }
  },
  "devDependencies": {
    "electron": "^latest",
    "electron-builder": "^latest"
  }
}
```

### Step 4: Create Application Icon

Create an `assets` folder in your project root and add an `icon.ico` file. This should be a high-quality icon (256x256 pixels recommended) in ICO format.

### Step 5: Build the Application

Run the build command:

```bash
npm run build:win
```

Or if you want to build for all platforms:

```bash
npm run build
```

### Step 6: Locate the Executable

After successful build, you'll find the executable in the `dist` folder:

- **Installer**: `dist/Mobile Shop Inventory Setup.exe`
- **Portable**: `dist/win-unpacked/Mobile Shop Inventory.exe`

### Alternative: Using electron-packager

If you prefer electron-packager, you can use this alternative approach:

```bash
npm install --save-dev electron-packager
```

Add to package.json scripts:

```json
{
  "scripts": {
    "package": "electron-packager . 'Mobile Shop Inventory' --platform=win32 --arch=x64 --out=dist --overwrite"
  }
}
```

Run:

```bash
npm run package
```

### Step 7: Testing the Executable

1. **Test on the same machine** - Run the executable to ensure it works
2. **Test on a clean machine** - Install on a machine without Node.js/development tools
3. **Test all features** - Ensure the khata system, inventory, POS, and reports work correctly

### Step 8: Distribution

#### For Client Testing:
- Send the installer file (`Mobile Shop Inventory Setup.exe`)
- Include installation instructions
- Provide a test database or setup guide

#### For Production Deployment:
- Use the portable version for single-user installations
- Use the installer for multi-user environments
- Consider using a deployment tool like Chocolatey or SCCM

### Troubleshooting Common Issues

#### 1. Application Won't Start
- Check if all required files are included in the build
- Verify the main.js path is correct
- Check for missing dependencies

#### 2. Database Connection Issues
- Ensure SQLite3 is properly bundled
- Check database file paths are relative
- Verify file permissions on the target machine

#### 3. Missing Assets
- Check the `files` array in build configuration
- Ensure all required assets are in the project directory
- Verify icon paths are correct

### Advanced Configuration

#### Custom Installer Options

You can customize the NSIS installer behavior:

```json
"nsis": {
  "oneClick": false,
  "allowToChangeInstallationDirectory": true,
  "createDesktopShortcut": true,
  "createStartMenuShortcut": true,
  "shortcutName": "Mobile Shop Inventory",
  "installerIcon": "assets/icon.ico",
  "uninstallerIcon": "assets/icon.ico",
  "installerHeaderIcon": "assets/icon.ico",
  "include": "installer.nsh"
}
```

#### Code Signing (Recommended for Production)

For production releases, consider code signing:

```json
"win": {
  "certificateFile": "path/to/certificate.p12",
  "certificatePassword": "password",
  "signingHashAlgorithms": ["sha256"]
}
```

### Security Considerations

1. **Code Signing** - Sign your executable to avoid Windows SmartScreen warnings
2. **Virus Scanning** - Scan the executable before distribution
3. **Digital Signatures** - Consider obtaining a code signing certificate
4. **Updates** - Plan for application updates and distribution

### Performance Optimization

1. **Minimize Bundle Size** - Exclude unnecessary files and dependencies
2. **Optimize Images** - Compress icons and images
3. **Tree Shaking** - Remove unused code from dependencies
4. **Lazy Loading** - Load features on demand

### Support and Maintenance

1. **Documentation** - Provide user manuals and troubleshooting guides
2. **Update Mechanism** - Implement auto-update functionality
3. **Error Reporting** - Add crash reporting and logging
4. **Backup Strategy** - Ensure client data is properly backed up

### Conclusion

Following this guide will help you create a professional, distributable Windows executable for your Mobile Shop Inventory application. The key is thorough testing and ensuring all dependencies are properly bundled.

Remember to:
- Test thoroughly before distribution
- Provide clear installation instructions
- Include necessary documentation
- Plan for updates and maintenance
- Consider code signing for production use

For additional help, refer to the [electron-builder documentation](https://www.electron.build/) or [electron-packager documentation](https://github.com/electron/electron-packager).
