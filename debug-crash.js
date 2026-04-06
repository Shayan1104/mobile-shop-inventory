const { app, BrowserWindow, ipcMain } = require('electron');
const path = require('path');

console.log('Starting crash debug...');

let mainWindow;

function createWindow() {
    console.log('Creating window...');
    try {
        mainWindow = new BrowserWindow({
            width: 1200,
            height: 800,
            webPreferences: {
                nodeIntegration: false,
                contextIsolation: true,
                webSecurity: false,
                preload: path.join(__dirname, 'preload.js')
            }
        });

        console.log('Window created, loading file...');
        mainWindow.loadFile('src/index.html');
        console.log('File loaded');
        
        // Open DevTools
        mainWindow.webContents.openDevTools();
        
        // Log when window is ready
        mainWindow.once('ready-to-show', () => {
            console.log('Window is ready to show');
        });
        
        // Log when window is closed
        mainWindow.on('closed', () => {
            console.log('Window was closed');
            mainWindow = null;
        });
        
        // Log any errors
        mainWindow.webContents.on('did-fail-load', (event, errorCode, errorDescription) => {
            console.error('Failed to load:', errorCode, errorDescription);
        });
        
    } catch (error) {
        console.error('Error creating window:', error);
    }
}

// Simple IPC handler for testing
ipcMain.handle('test-connection', () => {
    console.log('IPC test received');
    return { success: true, message: 'IPC is working' };
});

app.whenReady().then(() => {
    console.log('App is ready');
    createWindow();
    
    app.on('activate', function () {
        if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
});

app.on('window-all-closed', function () {
    console.log('All windows closed');
    if (process.platform !== 'darwin') {
        app.quit();
    }
});

// Log any uncaught exceptions
process.on('uncaughtException', (error) => {
    console.error('Uncaught Exception:', error);
});

process.on('unhandledRejection', (reason, promise) => {
    console.error('Unhandled Rejection at:', promise, 'reason:', reason);
});

// Keep app running
setInterval(() => {
    console.log('App still running...');
}, 5000);
