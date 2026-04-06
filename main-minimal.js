const { app, BrowserWindow } = require('electron');
const path = require('path');

console.log('Starting minimal main.js...');

let mainWindow;

function createWindow() {
    console.log('Creating window...');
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

    console.log('Loading HTML file...');
    mainWindow.loadFile('src/index.html');
    console.log('HTML file loaded');
    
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
}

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

// Keep app running
setInterval(() => {
    console.log('App still running...');
}, 10000);
