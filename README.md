# Mobile Shop Inventory System

A complete desktop inventory management and Point of Sale (POS) system built for mobile retail shops in Pakistan, featuring barcode scanning, IMEI tracking, and local payment integration.

> Electron inventory & POS system for mobile shops — barcode scanning, stock, sales and invoices in PKR

## Why I Built This

Local mobile phone retailers in Pakistan face distinct day-to-day challenges: tracking phone sales without serial/IMEI records creates serious regulatory and dispute risks under PTA standards; traditional paper Khatas (credit books) lead to misplaced balances; and standard cloud-based POS tools stop working during frequent internet outages.

This software was built to provide an offline-first, local desktop solution tailored specifically to Pakistani mobile shops — complete with Pakistani Rupee (PKR) pricing, dual USB/camera barcode scanning, invoice generation with recorded IMEIs, and a digital Khata customer credit ledger.

## Tech Stack

- **Runtime & Desktop Framework**: Electron (v22)
- **Frontend**: JavaScript (ES6+), HTML5, CSS3
- **Database & Storage**: SQLite3 (`inventory.db` via the `sqlite3` driver, stored in the user profile directory)
- **Barcode Engine**: QuaggaJS (camera-based scanning) & USB HID keyboard scanner listener

## Features

### 📱 Product Management
- Add, edit, and delete products (mobile phones & accessories)
- Multiple barcodes per product with quick barcode lookup
- IMEI number tracking for mobile devices
- Stock quantity tracking and low-stock visibility
- Profit calculation and category management

### 💰 Point of Sale (POS)
- Quick product search and instant barcode lookup
- Automatic IMEI prompts for mobile phones when added to cart
- Shopping cart with quantity and price adjustments
- Multiple payment methods: Cash, Card, Bank Transfer, JazzCash, EasyPaisa, and Khata
- Professional invoice generation with printed customer & IMEI details

### 📖 Khata (Customer Credit Ledger)
- Customer database with credit and debit balance tracking
- Transaction history and ledger entry management
- Khata payment receipts and summary reporting
- CSV import and export for external accounting

### 📊 Sales & Reports
- Daily and monthly sales analytics
- Revenue, profit, and payment method summaries
- Customer information and purchase history
- Invoice reprinting and receipt lookups

### 📷 Barcode Scanning
- USB HID handheld barcode gun support (instant input)
- Camera-based barcode scanning via webcam
- Support for multiple barcode formats:
  - Code 128
  - EAN-13
  - EAN-8
  - Code 39
  - Code 39 VIN
  - Codabar
  - UPC
  - UPC-E
  - Interleaved 2 of 5
- Manual barcode entry option

## Installation

1. Install dependencies:
```bash
npm install
```

2. Start the application:
```bash
npm start
```

## Usage

### Adding Products with Barcode Scanning

1. Navigate to the "Products" page.
2. Click "Add New Product".
3. Fill in product details (brand, model, purchase price, selling price, stock).
4. For mobile devices, enter or scan the IMEI number(s).
5. Click the "📷 Scan" button next to the barcode field (or scan directly with a USB barcode gun).
6. Save the product.

### Using Barcode Scanning at POS

1. Navigate to the "Point of Sale" page.
2. Use the barcode search field at the top.
3. Either:
   - Scan directly with a USB barcode scanner
   - Type the barcode manually and press Enter
   - Click the "📷 Scan" button to use camera scanning
4. The product will be automatically added to the cart if found.
5. If selling a mobile phone, verify or select the IMEI.
6. Choose payment method (Cash, JazzCash, EasyPaisa, Khata) and complete checkout.

## Supported Barcode Formats

- Code 128
- EAN-13
- EAN-8
- Code 39
- Code 39 VIN
- Codabar
- UPC
- UPC-E
- Interleaved 2 of 5

## System Requirements

- Windows 10/11 (64-bit)
- Node.js 14 or higher (for building from source)
- Camera access for camera barcode scanning (optional if using USB scanner)

## Development

To run in development mode with logging and DevTools:
```bash
npm run dev
```

## Building

To package the application into a Windows executable:
```bash
npm run package
```
or with `electron-builder`:
```bash
npm run build
```

## Documentation

Detailed user and developer documentation has been organized into the [`docs/`](docs/) directory:
- [Client Installation Guide](docs/CLIENT_INSTALLATION_GUIDE.md)
- [Packaging Guide](docs/PACKAGING_GUIDE.md)
- [IMEI Functionality Guide](docs/IMEI_FUNCTIONALITY_GUIDE.md)
- [Database Schema & Architecture](docs/DATABASE_README.md)
- [Delivery Summary](docs/DELIVERY_SUMMARY.md)
- [Final Delivery Checklist](docs/FINAL_DELIVERY_CHECKLIST.md)

## Made in Pakistan 🇵🇰

This application is designed specifically for mobile shops in Pakistan with local currency (PKR) and payment methods.
