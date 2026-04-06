const { contextBridge, ipcRenderer } = require('electron');
const path = require('path');

// Preload visibility + ready flag
try {
    console.log('preload loaded');
    contextBridge.exposeInMainWorld('preloadOK', true);
} catch (_) {}

// Expose protected methods that allow the renderer process to use
// the ipcRenderer without exposing the entire object
// Expose IPC API first to avoid blocking on heavy requires
contextBridge.exposeInMainWorld('electronAPI', {
    // Barcode scanning
    invoke: (channel, data) => {
        // whitelist channels
        const validChannels = [
            'set-scan-mode',
            'clear-scan-mode',
            'find-product-by-barcode',
            'create-sale',
            'get-daily-sales',
                 'get-sales-summary',
                 'get-monthly-sales',
            'get-products',
            'get-product-with-barcodes',
            'delete-product',
                 'update-product',
                 'add-product',
                 // Khata
                 'add-customer',
                 'get-customers',
                 'get-customer-ledger',
                 'add-khata-payment',
                 'get-customer-by-id',
                 'update-customer',
                 'delete-customer',
                 'update-ledger-entry',
                 'delete-ledger-entry',
                 'get-customer-balance',
                 'get-sale-by-id',
                 'get-khata-payment-receipt'
        ];
        if (validChannels.includes(channel)) {
            return ipcRenderer.invoke(channel, data);
        }
    },
    on: (channel, func) => {
        // whitelist channels
        const validChannels = ['barcode-scanned'];
        if (validChannels.includes(channel)) {
            ipcRenderer.on(channel, (event, ...args) => func(...args));
        }
    },
    removeAllListeners: (channel) => {
        const validChannels = ['barcode-scanned'];
        if (validChannels.includes(channel)) {
            ipcRenderer.removeAllListeners(channel);
        }
    }
});

// Lazily expose database.js helpers (optional)
setTimeout(() => {
    try {
        const dbModule = require(path.join(__dirname, 'database'));
        contextBridge.exposeInMainWorld('db', {
            getProductByBarcode: (barcode) => Promise.resolve().then(() => dbModule.getProductByBarcode(barcode)),
            getAvailableImeis: (productId) => Promise.resolve().then(() => dbModule.getAvailableImeis(productId)),
            markImeiSold: (imei) => Promise.resolve().then(() => dbModule.markImeiSold(imei)),
            recordSale: (saleData, saleItems) => Promise.resolve().then(() => dbModule.recordSale(saleData, saleItems)),
            addProduct: (product, barcodes, imeis) => Promise.resolve().then(() => dbModule.addProduct(product, barcodes, imeis))
        });
        console.log('database.js helpers exposed');
    } catch (e) {
        console.warn('Optional database.js not loaded in preload:', e && e.message ? e.message : e);
    }
}, 0);
