const sqlite3 = require('sqlite3').verbose();
const path = require('path');
const os = require('os');
const fs = require('fs');

// Create app data directory
const appDataPath = path.join(os.homedir(), '.mobile-shop-inventory');
if (!fs.existsSync(appDataPath)) {
    fs.mkdirSync(appDataPath, { recursive: true });
}

const dbPath = path.join(appDataPath, 'inventory.db');

// Open the SQLite database
const db = new sqlite3.Database(dbPath, (err) => {
    if (err) {
        console.error('❌ Failed to open database:', err.message);
    } else {
        console.log('✅ Connected to the shop database.');
    }
});

// Initialize Tables with proper foreign key constraints
db.serialize(() => {
    // Enable foreign key constraints
    db.run('PRAGMA foreign_keys = ON');
    
    // Products table (expanded)
    db.run(`
        CREATE TABLE IF NOT EXISTS products (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL,
            brand TEXT NOT NULL,
            model TEXT NOT NULL,
            category TEXT NOT NULL,
            purchase_price REAL NOT NULL,
            selling_price REAL NOT NULL,
            stock_quantity INTEGER NOT NULL,
            description TEXT,
            warranty TEXT,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        )
    `);

    // Barcodes table - stores multiple barcodes per product
    db.run(`
        CREATE TABLE IF NOT EXISTS barcodes (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            product_id INTEGER NOT NULL,
            barcode TEXT NOT NULL UNIQUE,
            barcode_type TEXT DEFAULT 'UPC',
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (product_id) REFERENCES products (id) ON DELETE CASCADE
        )
    `);

    // IMEI numbers table - stores IMEIs for mobile phones
    db.run(`
        CREATE TABLE IF NOT EXISTS imei_numbers (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            product_id INTEGER NOT NULL,
            imei TEXT NOT NULL UNIQUE,
            is_sold BOOLEAN DEFAULT 0,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (product_id) REFERENCES products (id) ON DELETE CASCADE
        )
    `);

    // Sales table - represents one full transaction
    db.run(`
        CREATE TABLE IF NOT EXISTS sales (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            customer_name TEXT,
            customer_phone TEXT,
            customer_cnic TEXT,
            total_amount REAL NOT NULL,
            payment_method TEXT NOT NULL,
            sale_date DATETIME DEFAULT CURRENT_TIMESTAMP,
            invoice_number TEXT UNIQUE NOT NULL,
            customer_id INTEGER,
            is_khata INTEGER DEFAULT 0
        )
    `);

    // Sale items table - links sale to multiple products
    db.run(`
        CREATE TABLE IF NOT EXISTS sale_items (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            sale_id INTEGER,
            product_id INTEGER,
            product_name TEXT,
            product_model TEXT,
            quantity INTEGER NOT NULL,
            unit_price REAL NOT NULL,
            total_price REAL NOT NULL,
            imei TEXT,
            FOREIGN KEY (sale_id) REFERENCES sales (id),
            FOREIGN KEY (product_id) REFERENCES products (id)
        )
    `);

    // Customers table for Khata feature
    db.run(`
        CREATE TABLE IF NOT EXISTS customers (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL,
            phone TEXT,
            address TEXT,
            balance REAL NOT NULL DEFAULT 0,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        )
    `);

    // Khata ledger table
    db.run(`
        CREATE TABLE IF NOT EXISTS khata_ledger (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            customer_id INTEGER NOT NULL,
            sale_id INTEGER,
            type TEXT NOT NULL CHECK(type IN ('sale','payment')),
            amount REAL NOT NULL,
            note TEXT,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (customer_id) REFERENCES customers(id) ON DELETE CASCADE,
            FOREIGN KEY (sale_id) REFERENCES sales(id) ON DELETE SET NULL
        )
    `);

    // Create indexes for better performance
    db.run('CREATE INDEX IF NOT EXISTS idx_barcodes_barcode ON barcodes(barcode)');
    db.run('CREATE INDEX IF NOT EXISTS idx_imei_numbers_imei ON imei_numbers(imei)');
    db.run('CREATE INDEX IF NOT EXISTS idx_sale_items_sale_id ON sale_items(sale_id)');
    db.run('CREATE INDEX IF NOT EXISTS idx_sales_date ON sales(sale_date)');
});

// =======================
// PRODUCT QUERIES
// =======================

function getAllProducts() {
    return new Promise((resolve, reject) => {
        db.all('SELECT * FROM products ORDER BY created_at DESC', [], (err, rows) => {
            if (err) reject(err);
            else resolve(rows);
        });
    });
}

function getProductById(id) {
    return new Promise((resolve, reject) => {
        db.get('SELECT * FROM products WHERE id = ?', [id], (err, row) => {
            if (err) reject(err);
            else resolve(row);
        });
    });
}

function addProduct(product, barcodes = [], imeis = []) {
    return new Promise((resolve, reject) => {
        db.serialize(() => {
            // Insert product
            const productQuery = `
            INSERT INTO products (name, brand, model, category, purchase_price, selling_price, stock_quantity, description, warranty)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        `;
            const productValues = [
                product.name, 
                product.brand, 
                product.model, 
                product.category, 
                product.purchase_price, 
                product.selling_price, 
                product.stock_quantity,
                product.description || null,
                product.warranty || null
            ];

            db.run(productQuery, productValues, function (err) {
                if (err) return reject(err);
                
                const productId = this.lastID;
                const results = { product_id: productId, barcode_ids: [], imei_ids: [] };

                // Insert barcodes if provided
                if (barcodes.length > 0) {
                    let barcodeCount = 0;
                    barcodes.forEach((barcode, index) => {
                        const barcodeQuery = `
                            INSERT INTO barcodes (product_id, barcode, barcode_type)
                            VALUES (?, ?, ?)
                        `;
                        db.run(barcodeQuery, [productId, barcode.code, barcode.type], function (err) {
                            if (err) return reject(err);
                            results.barcode_ids.push(this.lastID);
                            barcodeCount++;
                            if (barcodeCount === barcodes.length) {
                                // All barcodes inserted, now handle IMEIs
                                insertImeis();
                            }
                        });
                    });
                } else {
                    insertImeis();
                }

                function insertImeis() {
                    // Insert IMEIs if provided
                    if (imeis.length > 0) {
                        let imeiCount = 0;
                        imeis.forEach((imei) => {
                            const imeiQuery = `
                                INSERT OR IGNORE INTO imei_numbers (product_id, imei)
                                VALUES (?, ?)
                            `;
                            db.run(imeiQuery, [productId, imei], function (err) {
                                if (err) return reject(err);
                                results.imei_ids.push(this.lastID);
                                imeiCount++;
                                if (imeiCount === imeis.length) {
                                    resolve(results);
                                }
                            });
                        });
                    } else {
                        resolve(results);
                    }
                }
            });
        });
    });
}

function updateProduct(product) {
    return new Promise((resolve, reject) => {
        const query = `
            UPDATE products
            SET name = ?, brand = ?, model = ?, category = ?, purchase_price = ?, selling_price = ?, stock_quantity = ?, description = ?, warranty = ?
            WHERE id = ?
        `;
        const values = [
            product.name,
            product.brand,
            product.model,
            product.category,
            product.purchase_price,
            product.selling_price,
            product.stock_quantity,
            product.description || null,
            product.warranty || null,
            product.id,
        ];

        db.run(query, values, function (err) {
            if (err) reject(err);
            else resolve();
        });
    });
}

function deleteProduct(id) {
    return new Promise((resolve, reject) => {
        db.run('DELETE FROM products WHERE id = ?', [id], function (err) {
            if (err) reject(err);
            else resolve();
        });
    });
}

// =======================
// BARCODE QUERIES
// =======================

function addBarcode(productId, barcode, type) {
    return new Promise((resolve, reject) => {
        const query = `
            INSERT OR IGNORE INTO barcodes (product_id, barcode, barcode_type)
            VALUES (?, ?, ?)
        `;
        db.run(query, [productId, barcode, type], function (err) {
            if (err) reject(err);
            else resolve({ id: this.lastID, product_id: productId, barcode, type });
        });
    });
}

function getProductByBarcode(barcode) {
    return new Promise((resolve, reject) => {
        const query = `
            SELECT p.*, b.barcode, b.barcode_type
            FROM products p
            JOIN barcodes b ON p.id = b.product_id
            WHERE b.barcode = ?
        `;
        db.get(query, [barcode], (err, row) => {
            if (err) reject(err);
            else {
                // Map database fields to expected frontend fields
                if (row) {
                    row.selling_price = row.selling_price || row.price;
                    row.stock_quantity = row.stock_quantity || row.stock;
                    row.purchase_price = row.purchase_price || row.cost_price;
                }
                resolve(row);
            }
        });
    });
}

function getBarcodesByProduct(productId) {
    return new Promise((resolve, reject) => {
        db.all('SELECT * FROM barcodes WHERE product_id = ?', [productId], (err, rows) => {
            if (err) reject(err);
            else resolve(rows);
        });
    });
}

// =======================
// IMEI QUERIES
// =======================

function addImei(productId, imei) {
    return new Promise((resolve, reject) => {
        const query = `
            INSERT OR IGNORE INTO imei_numbers (product_id, imei)
            VALUES (?, ?)
        `;
        db.run(query, [productId, imei], function (err) {
            if (err) reject(err);
            else resolve({ id: this.lastID, product_id: productId, imei });
        });
    });
}

function getImeisByProduct(productId) {
    return new Promise((resolve, reject) => {
        db.all('SELECT * FROM imei_numbers WHERE product_id = ?', [productId], (err, rows) => {
            if (err) reject(err);
            else resolve(rows);
        });
    });
}

function markImeiSold(imei) {
    return new Promise((resolve, reject) => {
        const query = `
            UPDATE imei_numbers 
            SET is_sold = 1 
            WHERE imei = ?
        `;
        db.run(query, [imei], function (err) {
            if (err) reject(err);
            else resolve({ imei, is_sold: true });
        });
    });
}

function getAvailableImeis(productId) {
    return new Promise((resolve, reject) => {
        db.all('SELECT * FROM imei_numbers WHERE product_id = ? AND is_sold = 0', [productId], (err, rows) => {
            if (err) reject(err);
            else resolve(rows);
        });
    });
}

// =======================
// SALES QUERIES
// =======================

function recordSale(saleData, saleItems) {
    return new Promise((resolve, reject) => {
        db.serialize(() => {
            // Generate invoice number
            const invoiceNumber = `INV-${Date.now()}`;
            
            // Insert sale record
            const saleQuery = `
                INSERT INTO sales (customer_name, customer_phone, customer_cnic, total_amount, payment_method, invoice_number, customer_id, is_khata)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            `;
            const saleValues = [
                saleData.customer_name || 'Walk-in Customer',
                saleData.customer_phone || null,
                saleData.customer_cnic || null,
                saleData.total_amount,
                saleData.payment_method || 'Cash',
                invoiceNumber,
                saleData.customer_id || null,
                (String(saleData.payment_method || '').toLowerCase() === 'khata') ? 1 : 0
            ];

            db.run(saleQuery, saleValues, function (err) {
                if (err) return reject(err);
                
                const saleId = this.lastID;
                let itemCount = 0;
                const results = { sale_id: saleId, item_ids: [] };

                // Insert sale items
                saleItems.forEach((item) => {
                    const itemQuery = `
                        INSERT INTO sale_items (sale_id, product_id, product_name, product_model, quantity, unit_price, total_price, imei)
                        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                    `;
                    const itemValues = [
                        saleId,
                        item.product_id,
                        item.product_name || item.name,
                        item.product_model || null,
                        item.quantity,
                        item.unit_price,
                        item.total_price,
                        item.imei || null
                    ];

                    db.run(itemQuery, itemValues, function (err) {
            if (err) return reject(err);
                        
                        results.item_ids.push(this.lastID);
                        itemCount++;

            // Update product stock
                        const stockQuery = `
                            UPDATE products 
                            SET stock_quantity = stock_quantity - ? 
                            WHERE id = ?
                        `;
                        db.run(stockQuery, [item.quantity, item.product_id], function (err2) {
                            if (err2) return reject(err2);
                            
                            // Mark IMEI as sold if provided
                            if (item.imei) {
                                markImeiSold(item.imei).catch(reject);
                            }

                            if (itemCount === saleItems.length) {
                                resolve(results);
                            }
                        });
                    });
                });
            });
        });
    });
}

function getSaleById(saleId) {
    return new Promise((resolve, reject) => {
        const saleQuery = 'SELECT * FROM sales WHERE id = ?';
        const itemsQuery = `
            SELECT si.*, p.name as product_name, p.brand, p.model
            FROM sale_items si
            JOIN products p ON si.product_id = p.id
            WHERE si.sale_id = ?
        `;

        db.get(saleQuery, [saleId], (err, sale) => {
            if (err) return reject(err);
            
            db.all(itemsQuery, [saleId], (err2, items) => {
                    if (err2) return reject(err2);
                
                resolve({ ...sale, items });
            });
        });
    });
}

function getAllSales() {
    return new Promise((resolve, reject) => {
        const query = `
            SELECT s.*, COUNT(si.id) as item_count
            FROM sales s
            LEFT JOIN sale_items si ON s.id = si.sale_id
            GROUP BY s.id
            ORDER BY s.sale_date DESC
        `;
        db.all(query, [], (err, rows) => {
            if (err) reject(err);
            else resolve(rows);
        });
    });
}

function getSalesStats() {
    return new Promise((resolve, reject) => {
        const stats = {
            total_sales: 0,
            total_revenue: 0,
            total_items_sold: 0,
        };

        db.get(
            `SELECT COUNT(*) as total_sales, SUM(total_amount) as total_revenue FROM sales`,
            [],
            (err, row) => {
                if (err) return reject(err);
                
                db.get(
                    `SELECT SUM(quantity) as total_items_sold FROM sale_items`,
                    [],
                    (err2, row2) => {
                        if (err2) return reject(err2);
                        
                    stats.total_sales = row.total_sales || 0;
                    stats.total_revenue = row.total_revenue || 0;
                        stats.total_items_sold = row2.total_items_sold || 0;
                    resolve(stats);
                }
                );
            }
        );
    });
}

// =======================
// UTILITY FUNCTIONS
// =======================

function searchProducts(query) {
    return new Promise((resolve, reject) => {
        const searchQuery = `
            SELECT DISTINCT p.*
            FROM products p
            LEFT JOIN barcodes b ON p.id = b.product_id
            LEFT JOIN imei_numbers i ON p.id = i.product_id
            WHERE p.name LIKE ? OR p.brand LIKE ? OR p.model LIKE ? 
               OR b.barcode LIKE ? OR i.imei LIKE ?
            ORDER BY p.created_at DESC
        `;
        const searchTerm = `%${query}%`;
        const values = [searchTerm, searchTerm, searchTerm, searchTerm, searchTerm];
        
        db.all(searchQuery, values, (err, rows) => {
            if (err) reject(err);
            else resolve(rows);
        });
    });
}

function getInventorySummary() {
    return new Promise((resolve, reject) => {
        const query = `
            SELECT 
                p.category,
                COUNT(p.id) as product_count,
                SUM(p.stock_quantity) as total_stock,
                SUM(p.stock_quantity * p.purchase_price) as inventory_value
            FROM products p
            GROUP BY p.category
            ORDER BY inventory_value DESC
        `;
        
        db.all(query, [], (err, rows) => {
            if (err) reject(err);
            else resolve(rows);
        });
    });
}

// =======================
// KHATA (CUSTOMER CREDIT) QUERIES
// =======================

function addCustomer(customer) {
    return new Promise((resolve, reject) => {
        const query = `
            INSERT INTO customers (name, phone, address, balance)
            VALUES (?, ?, ?, ?)
        `;
        
        db.run(query, [
            customer.name, 
            customer.phone || null, 
            customer.address || null, 
            customer.balance || 0
        ], function (err) {
            if (err) reject(err);
            else resolve({ id: this.lastID, ...customer });
        });
    });
}

function getCustomers() {
    return new Promise((resolve, reject) => {
        db.all('SELECT * FROM customers ORDER BY name ASC', [], (err, rows) => {
            if (err) reject(err);
            else resolve(rows);
        });
    });
}

function getCustomerById(id) {
    return new Promise((resolve, reject) => {
        db.get('SELECT * FROM customers WHERE id = ?', [id], (err, row) => {
            if (err) reject(err);
            else resolve(row);
        });
    });
}

function updateCustomer(id, customer) {
    return new Promise((resolve, reject) => {
        const query = `
            UPDATE customers 
            SET name = ?, phone = ?, address = ?, balance = ?
            WHERE id = ?
        `;
        
        db.run(query, [
            customer.name, 
            customer.phone || null, 
            customer.address || null, 
            customer.balance || 0,
            id
        ], function (err) {
            if (err) reject(err);
            else resolve({ id, ...customer });
        });
    });
}

function deleteCustomer(id) {
    return new Promise((resolve, reject) => {
        db.serialize(() => {
            // Ensure customer exists and has zero balance
            db.get('SELECT id, balance FROM customers WHERE id = ?', [id], (err, customer) => {
                if (err) return reject(err);
                if (!customer) return reject(new Error('Customer not found'));
                if (Math.abs(customer.balance || 0) > 0) {
                    return reject(new Error('Cannot delete customer with non-zero balance'));
                }

                // Safe to delete: nullify references in sales, rely on CASCADE to remove ledger, then delete customer
                db.run('BEGIN TRANSACTION');
                db.run('UPDATE sales SET customer_id = NULL WHERE customer_id = ?', [id], (err1) => {
                    if (err1) { db.run('ROLLBACK'); return reject(err1); }
                    db.run('DELETE FROM customers WHERE id = ?', [id], (err2) => {
                        if (err2) { db.run('ROLLBACK'); return reject(err2); }
                        db.run('COMMIT', (err3) => {
                            if (err3) return reject(err3);
                            resolve({ id, deleted: true });
                        });
                    });
                });
            });
        });
    });
}

function getCustomerLedger(customerId) {
    return new Promise((resolve, reject) => {
        const query = `
            SELECT kl.*, s.invoice_number, s.sale_date
            FROM khata_ledger kl
            LEFT JOIN sales s ON kl.sale_id = s.id
            WHERE kl.customer_id = ?
            ORDER BY kl.created_at DESC
        `;
        
        db.all(query, [customerId], (err, rows) => {
            if (err) reject(err);
            else resolve(rows);
        });
    });
}

function addKhataPayment(customerId, amount, note) {
    return new Promise((resolve, reject) => {
        db.serialize(() => {
            // Add payment to ledger
            const ledgerQuery = `
                INSERT INTO khata_ledger (customer_id, type, amount, note)
                VALUES (?, 'payment', ?, ?)
            `;
            
            db.run(ledgerQuery, [customerId, amount, note || 'Payment'], function (err) {
                if (err) return reject(err);
                
                // Update customer balance
                const balanceQuery = `
                    UPDATE customers 
                    SET balance = balance - ? 
                    WHERE id = ?
                `;
                
                db.run(balanceQuery, [amount, customerId], function (err2) {
                    if (err2) return reject(err2);
                    resolve({ id: this.lastID, customer_id: customerId, amount, note });
                });
            });
        });
    });
}

function updateLedgerEntry(id, updates) {
    return new Promise((resolve, reject) => {
        const query = `
            UPDATE khata_ledger 
            SET amount = ?, note = ?
            WHERE id = ?
        `;
        
        db.run(query, [updates.amount, updates.note || null, id], function (err) {
            if (err) reject(err);
            else resolve({ id, ...updates });
        });
    });
}

function deleteLedgerEntry(id) {
    return new Promise((resolve, reject) => {
        // Get the entry details first
        db.get('SELECT * FROM khata_ledger WHERE id = ?', [id], (err, entry) => {
            if (err) return reject(err);
            if (!entry) return reject(new Error('Ledger entry not found'));
            
            db.serialize(() => {
                // Delete the ledger entry
                db.run('DELETE FROM khata_ledger WHERE id = ?', [id], function (err2) {
                    if (err2) return reject(err2);
                    
                    // If it was a payment, add the amount back to customer balance
                    if (entry.type === 'payment') {
                        const balanceQuery = `
                            UPDATE customers 
                            SET balance = balance + ? 
                            WHERE id = ?
                        `;
                        
                        db.run(balanceQuery, [entry.amount, entry.customer_id], function (err3) {
                            if (err3) return reject(err3);
                            resolve({ id, deleted: true, entry });
                        });
                    } else {
                        resolve({ id, deleted: true, entry });
                    }
                });
            });
        });
    });
}

function getCustomerBalance(customerId) {
    return new Promise((resolve, reject) => {
        db.get('SELECT balance FROM customers WHERE id = ?', [customerId], (err, row) => {
            if (err) reject(err);
            else resolve(row ? row.balance : 0);
        });
    });
}

// =======================
// DATABASE MANAGEMENT
// =======================

function closeDatabase() {
    return new Promise((resolve) => {
        db.close((err) => {
            if (err) {
                console.error('❌ Error closing database:', err.message);
            } else {
                console.log('✅ Database connection closed.');
            }
            resolve();
        });
    });
}

// Graceful shutdown
process.on('SIGINT', () => {
    console.log('\n🔄 Shutting down gracefully...');
    closeDatabase().then(() => {
        process.exit(0);
    });
});

// =======================
// EXPORT METHODS
// =======================

module.exports = {
    // Product methods
    getAllProducts,
    getProductById,
    addProduct,
    updateProduct,
    deleteProduct,
    searchProducts,
    
    // Barcode methods
    addBarcode,
    getProductByBarcode,
    getBarcodesByProduct,
    
    // IMEI methods
    addImei,
    getImeisByProduct,
    markImeiSold,
    getAvailableImeis,
    
    // Sales methods
    recordSale,
    getSaleById,
    getAllSales,
    getSalesStats,
    
    // Khata methods
    addCustomer,
    getCustomers,
    getCustomerById,
    updateCustomer,
    deleteCustomer,
    getCustomerLedger,
    addKhataPayment,
    updateLedgerEntry,
    deleteLedgerEntry,
    getCustomerBalance,
    
    // Utility methods
    getInventorySummary,
    closeDatabase
};
