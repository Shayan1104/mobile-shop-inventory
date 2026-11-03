# Mobile Shop Inventory Database Documentation

## Overview

This database module provides a comprehensive inventory management system for mobile phone shops, supporting barcodes, IMEIs, sales transactions, and inventory tracking.

## Database Schema

### Tables

#### 1. `products`
Stores product information with support for mobile phones and accessories.

```sql
CREATE TABLE products (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    brand TEXT,
    model TEXT,
    category TEXT,
    cost_price REAL NOT NULL,
    selling_price REAL NOT NULL,
    stock INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
```

#### 2. `barcodes`
Stores multiple barcodes per product with type classification.

```sql
CREATE TABLE barcodes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    product_id INTEGER NOT NULL,
    barcode TEXT NOT NULL UNIQUE,
    type TEXT NOT NULL CHECK(type IN ('EAN', 'UPC', 'IMEI', 'OTHER')),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (product_id) REFERENCES products (id) ON DELETE CASCADE
);
```

#### 3. `imei_numbers`
Stores IMEI numbers for mobile phones with sold status tracking.

```sql
CREATE TABLE imei_numbers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    product_id INTEGER NOT NULL,
    imei TEXT NOT NULL UNIQUE,
    is_sold BOOLEAN DEFAULT 0,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (product_id) REFERENCES products (id) ON DELETE CASCADE
);
```

#### 4. `sales`
Represents complete sales transactions with customer information.

```sql
CREATE TABLE sales (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    total_amount REAL NOT NULL,
    sale_date TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    customer_name TEXT,
    customer_phone TEXT,
    customer_email TEXT,
    payment_method TEXT,
    notes TEXT
);
```

#### 5. `sale_items`
Links sales to individual products with quantities, prices, and optional IMEI tracking.

```sql
CREATE TABLE sale_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    sale_id INTEGER NOT NULL,
    product_id INTEGER NOT NULL,
    quantity INTEGER NOT NULL,
    unit_price REAL NOT NULL,
    total_price REAL NOT NULL,
    imei TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (sale_id) REFERENCES sales (id) ON DELETE CASCADE,
    FOREIGN KEY (product_id) REFERENCES products (id) ON DELETE CASCADE
);
```

## Key Features

- **Foreign Key Constraints**: All relationships use `ON DELETE CASCADE` for data integrity
- **Barcode Support**: Multiple barcode types per product (EAN, UPC, IMEI, OTHER)
- **IMEI Tracking**: Individual IMEI tracking for mobile phones with sold status
- **Transaction-based Sales**: Complete sales records with multiple items
- **Inventory Management**: Automatic stock updates and IMEI status tracking
- **Search Functionality**: Search across products, barcodes, and IMEIs
- **Performance Indexes**: Optimized queries with strategic indexing

## API Methods

### Product Management

#### `addProduct(product, barcodes, imeis)`
Adds a new product with optional barcodes and IMEIs.

```javascript
const product = {
    name: 'iPhone 15 Pro',
    brand: 'Apple',
    model: 'A3102',
    category: 'Mobile Phones',
    cost_price: 899.99,
    selling_price: 1099.99,
    stock: 5
};

const barcodes = [
    { code: '1234567890123', type: 'EAN' },
    { code: '1234567890124', type: 'UPC' }
];

const imeis = ['123456789012345', '123456789012346'];

const result = await db.addProduct(product, barcodes, imeis);
// Returns: { product_id: 1, barcode_ids: [1, 2], imei_ids: [1, 2] }
```

#### `getAllProducts()`
Retrieves all products ordered by creation date.

#### `getProductById(id)`
Gets a specific product by ID.

#### `updateProduct(product)`
Updates an existing product.

#### `deleteProduct(id)`
Deletes a product and all related barcodes/IMEIs (cascade).

### Barcode Management

#### `addBarcode(productId, barcode, type)`
Adds a new barcode to an existing product.

```javascript
const result = await db.addBarcode(1, '5556667778889', 'OTHER');
```

#### `getProductByBarcode(barcode)`
Looks up a product by scanning a barcode.

```javascript
const product = await db.getProductByBarcode('1234567890123');
// Returns product with barcode information
```

#### `getBarcodesByProduct(productId)`
Gets all barcodes for a specific product.

### IMEI Management

#### `addImei(productId, imei)`
Adds a new IMEI to an existing product.

#### `getImeisByProduct(productId)`
Gets all IMEIs for a specific product.

#### `getAvailableImeis(productId)`
Gets only unsold IMEIs for a product.

#### `markImeiSold(imei)`
Marks an IMEI as sold (used during sales).

### Sales Management

#### `recordSale(saleData, saleItems)`
Records a complete sale transaction with multiple items.

```javascript
const saleData = {
    total_amount: 1129.98,
    customer_name: 'John Doe',
    customer_phone: '+1234567890',
    customer_email: 'john@example.com',
    payment_method: 'Credit Card',
    notes: 'Customer requested invoice'
};

const saleItems = [
    {
        product_id: 1,
        quantity: 1,
        unit_price: 1099.99,
        total_price: 1099.99,
        imei: '123456789012345' // Optional: track specific IMEI
    },
    {
        product_id: 2,
        quantity: 1,
        unit_price: 29.99,
        total_price: 29.99
    }
];

const result = await db.recordSale(saleData, saleItems);
// Returns: { sale_id: 1, item_ids: [1, 2] }
```

**What happens during a sale:**
1. Creates sale record
2. Creates sale item records
3. Updates product stock
4. Marks IMEI as sold (if provided)
5. All operations are wrapped in a transaction

#### `getSaleById(saleId)`
Gets complete sale details including all items.

#### `getAllSales()`
Gets all sales with item counts.

#### `getSalesStats()`
Gets sales statistics (total sales, revenue, items sold).

### Utility Functions

#### `searchProducts(query)`
Searches products across name, brand, model, barcodes, and IMEIs.

#### `getInventorySummary()`
Gets inventory summary by category with counts and values.

#### `closeDatabase()`
Gracefully closes the database connection.

## Usage Examples

### Adding a Mobile Phone with IMEIs

```javascript
const phone = {
    name: 'Samsung Galaxy S24',
    brand: 'Samsung',
    model: 'SM-S921B',
    category: 'Mobile Phones',
    cost_price: 799.99,
    selling_price: 999.99,
    stock: 3
};

const barcodes = [
    { code: '8806092221234', type: 'EAN' }
];

const imeis = [
    '356789123456789',
    '356789123456790',
    '356789123456791'
];

const result = await db.addProduct(phone, barcodes, imeis);
```

### Processing a Sale with IMEI Tracking

```javascript
// Scan barcode to get product
const product = await db.getProductByBarcode('8806092221234');

// Get available IMEI
const availableImeis = await db.getAvailableImeis(product.id);
const selectedImei = availableImeis[0].imei;

// Record sale
const saleData = {
    total_amount: 999.99,
    customer_name: 'Jane Smith',
    payment_method: 'Cash'
};

const saleItems = [{
    product_id: product.id,
    quantity: 1,
    unit_price: 999.99,
    total_price: 999.99,
    imei: selectedImei
}];

await db.recordSale(saleData, saleItems);
```

### Barcode Scanning Workflow

```javascript
// 1. Scan barcode
const barcode = '8806092221234';

// 2. Look up product
const product = await db.getProductByBarcode(barcode);

if (product) {
    // 3. Add to cart
    console.log(`Product found: ${product.name} - $${product.selling_price}`);
    
    // 4. Check if mobile phone and get available IMEI
    if (product.category === 'Mobile Phones') {
        const availableImeis = await db.getAvailableImeis(product.id);
        if (availableImeis.length > 0) {
            console.log(`Available IMEI: ${availableImeis[0].imei}`);
        } else {
            console.log('No IMEIs available for this product');
        }
    }
} else {
    console.log('Product not found');
}
```

## Database Connection Management

- **Connection**: Database connection is opened when the module is imported
- **Session**: Connection remains open for the entire app session
- **Graceful Shutdown**: Automatically closes on SIGINT (Ctrl+C)
- **Manual Close**: Use `closeDatabase()` to close manually

## Error Handling

All database methods return Promises and should be used with try-catch:

```javascript
try {
    const result = await db.addProduct(product, barcodes, imeis);
    console.log('Product added:', result);
} catch (error) {
    console.error('Failed to add product:', error);
}
```

## Performance Considerations

- **Indexes**: Automatic creation of performance indexes
- **Foreign Keys**: Enabled for data integrity
- **Transactions**: Sales operations use database transactions
- **Prepared Statements**: All queries use parameterized statements

## Migration from Old Schema

The new schema is backward compatible. Existing data will be preserved, and new tables will be created alongside existing ones. The old sales table structure is replaced with the new transaction-based approach.

## Testing

Run the example file to test all functionality:

```bash
node docs/examples/database-examples.js
```

This will demonstrate all database features and create sample data.
