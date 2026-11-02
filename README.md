# Mobile Shop Inventory System

A complete mobile shop management system for Pakistan with barcode scanning capabilities.
Electron inventory & POS system for mobile shops — barcode scanning, stock, sales and invoices in PKR
## Features

### 📱 Product Management
- Add, edit, and delete products
- Barcode scanning for quick product entry
- Stock quantity tracking
- Profit calculation
- Product categorization

### 💰 Point of Sale (POS)
- Quick product search
- Barcode scanning for instant product lookup
- Shopping cart functionality
- Multiple payment methods
- Invoice generation

### 📊 Sales & Reports
- Sales history tracking
- Daily sales summaries
- Customer information management
- Invoice printing

### 📷 Barcode Scanning
- Camera-based barcode scanning
- Support for multiple barcode formats:
  - Code 128
  - EAN-13
  - EAN-8
  - Code 39
  - UPC
  - And more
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

1. Navigate to the "Products" page
2. Click "Add New Product"
3. Fill in product details
4. Click the "📷 Scan" button next to the barcode field
5. Allow camera permissions when prompted
6. Point the camera at a barcode
7. The barcode will be automatically detected and filled in
8. Save the product

### Using Barcode Scanning at POS

1. Navigate to the "Point of Sale" page
2. Use the barcode search field at the top
3. Either:
   - Type the barcode manually and press Enter
   - Click the "📷 Scan" button to use camera scanning
4. The product will be automatically added to the cart if found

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

- Windows 10/11
- Node.js 14 or higher
- Camera access for barcode scanning

## Development

To run in development mode with logging:
```bash
npm run dev
```

## Building

To build the application for distribution:
```bash
npm run build
```

## Made in Pakistan 🇵🇰

This application is designed specifically for mobile shops in Pakistan with local currency (PKR) and payment methods. 
