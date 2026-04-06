const { app, BrowserWindow, ipcMain, globalShortcut } = require('electron');
const path = require('path');
const sqlite3 = require('sqlite3').verbose();
const fs = require('fs');
const os = require('os');

// Optional: reduce GPU warnings in terminal; doesn't affect functionality
app.disableHardwareAcceleration();
app.commandLine.appendSwitch('disable-gpu');

let mainWindow;
let db;
let dbReadyResolve;
const dbReady = new Promise((resolve) => { dbReadyResolve = resolve; });
let isDbClosed = false;
let barcodeBuffer = '';
let barcodeTimeout = null;
let currentScanMode = null; // 'product' or 'pos'

// Create app data directory
const appDataPath = path.join(os.homedir(), '.mobile-shop-inventory');
if (!fs.existsSync(appDataPath)) {
	fs.mkdirSync(appDataPath, { recursive: true });
}

const dbPath = path.join(appDataPath, 'inventory.db');

// Safe database close function
function safeCloseDatabase() {
	if (db && !isDbClosed) {
		try {
			db.close();
			isDbClosed = true;
			console.log('Database closed successfully');
		} catch (error) {
			console.log('Database already closed or error during close:', error.message);
		}
	}
}

// Don't close database on app quit - let it stay open
app.on('before-quit', () => {
	console.log('App quitting, but keeping database open for now');
	// safeCloseDatabase(); // Commented out to prevent premature closing
});

function createWindow() {
	console.log('Creating main window...');
	mainWindow = new BrowserWindow({
		width: 1200,
		height: 800,
		webPreferences: {
			nodeIntegration: false,
			contextIsolation: true,
			sandbox: false,
			webSecurity: true,
			preload: path.join(__dirname, 'preload.js')
		}
	});

	console.log('Loading HTML file...');
	mainWindow.loadFile('src/index.html');
	console.log('HTML file loaded');

	// DevTools triggers extra HTTPS traffic; on strict/firewalled networks that spams
	// ssl_client_socket_impl "handshake failed" / net_error -101 in the terminal.
	if (process.env.ELECTRON_DEVTOOLS === '1' || process.argv.includes('--devtools')) {
		mainWindow.webContents.openDevTools();
	}
	
	// Setup USB HID barcode scanner after window is ready
	mainWindow.once('ready-to-show', () => {
		console.log('Window is ready to show');
	setupBarcodeScanner();
	});
	
	// Log when window is closed
	mainWindow.on('closed', () => {
		console.log('Main window was closed');
		mainWindow = null;
	});
}

// Setup USB HID barcode scanner functionality
function setupBarcodeScanner() {
	// Listen for keyboard events (USB HID barcode scanners work as keyboards)
	mainWindow.webContents.on('before-input-event', (event, input) => {
		// Only process if we're in a scanning context
		if (currentScanMode) {
			handleBarcodeInput(input);
		}
	});
}

// Handle barcode input from USB HID scanner
function handleBarcodeInput(input) {
	if (input.type === 'keyDown') {
		const key = input.key;
		
		// Reset buffer if Enter is pressed (barcode scanner typically sends Enter at the end)
		if (key === 'Enter') {
			if (barcodeBuffer.length > 0) {
				processBarcode(barcodeBuffer);
				barcodeBuffer = '';
			}
			if (barcodeTimeout) {
				clearTimeout(barcodeTimeout);
				barcodeTimeout = null;
			}
			return;
		}
		
		// Add character to buffer
		barcodeBuffer += key;
		
		// Set timeout to clear buffer if no more input (handles partial scans)
		if (barcodeTimeout) {
			clearTimeout(barcodeTimeout);
		}
		barcodeTimeout = setTimeout(() => {
			barcodeBuffer = '';
		}, 100); // 100ms timeout for barcode scanner input
	}
}

// Process completed barcode
function processBarcode(barcode) {
	console.log('Barcode scanned:', barcode);
	
	// Send barcode to renderer process based on current mode
	if (currentScanMode) {
		mainWindow.webContents.send('barcode-scanned', {
			barcode: barcode,
			mode: currentScanMode
		});
	}
}

// Set scan mode for barcode scanner
function setScanMode(mode) {
	currentScanMode = mode;
	console.log('Barcode scanner mode set to:', mode);
}

function initializeDatabase() {
	db = new sqlite3.Database(dbPath, (err) => {
		if (err) {
			console.error('Error opening database:', err);
		} else {
			console.log('Connected to SQLite database');
			// Ensure foreign keys are enforced
			db.run('PRAGMA foreign_keys = ON');
			createTables();
		}
	});
}

function createTables() {
	console.log('Creating tables...');
	
	// Helper to conditionally add missing columns
	function addColumnIfMissing(tableName, columnName, columnType) {
		db.all(`PRAGMA table_info(${tableName})`, (err, rows) => {
			if (err) return;
			const exists = rows && rows.some(r => r.name === columnName);
			if (!exists) {
				db.run(`ALTER TABLE ${tableName} ADD COLUMN ${columnName} ${columnType}`);
			}
		});
	}

	// Create tables one by one to avoid complex serialization issues
	db.run(`CREATE TABLE IF NOT EXISTS products (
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
	)`, (err) => {
		if (err) console.error('Error creating products table:', err);
		else console.log('Products table ready');

	db.run(`CREATE TABLE IF NOT EXISTS barcodes (
		id INTEGER PRIMARY KEY AUTOINCREMENT,
		product_id INTEGER NOT NULL,
		barcode TEXT NOT NULL UNIQUE,
		barcode_type TEXT DEFAULT 'UPC',
		created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
		FOREIGN KEY (product_id) REFERENCES products (id) ON DELETE CASCADE
		)`, (err) => {
			if (err) console.error('Error creating barcodes table:', err);
			else console.log('Barcodes table ready');

	db.run(`CREATE TABLE IF NOT EXISTS sales (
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
			)`, (err) => {
				if (err) console.error('Error creating sales table:', err);
				else console.log('Sales table ready');
				
	db.run(`CREATE TABLE IF NOT EXISTS sale_items (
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
				)`, (err) => {
					if (err) console.error('Error creating sale_items table:', err);
					else console.log('Sale items table ready');
					
					db.run(`CREATE TABLE IF NOT EXISTS customers (
						id INTEGER PRIMARY KEY AUTOINCREMENT,
						name TEXT NOT NULL,
						phone TEXT,
						address TEXT,
						balance REAL NOT NULL DEFAULT 0,
						created_at DATETIME DEFAULT CURRENT_TIMESTAMP
					)`, (err) => {
						if (err) console.error('Error creating customers table:', err);
						else console.log('Customers table ready');
						
						// Ensure new columns for backward compatibility
						addColumnIfMissing('customers', 'cnic', 'TEXT');
						
						db.run(`CREATE TABLE IF NOT EXISTS khata_ledger (
							id INTEGER PRIMARY KEY AUTOINCREMENT,
							customer_id INTEGER NOT NULL,
							sale_id INTEGER,
							type TEXT NOT NULL CHECK(type IN ('sale','payment')),
							amount REAL NOT NULL,
							note TEXT,
							created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
							FOREIGN KEY (customer_id) REFERENCES customers(id) ON DELETE CASCADE,
							FOREIGN KEY (sale_id) REFERENCES sales(id) ON DELETE SET NULL
						)`, (err) => {
							if (err) console.error('Error creating khata_ledger table:', err);
							else {
								console.log('Khata ledger table ready');
								console.log('All tables created successfully');
								
								// Add missing columns if needed
								addColumnIfMissing('sales', 'customer_id', 'INTEGER');
								addColumnIfMissing('sales', 'is_khata', 'INTEGER DEFAULT 0');
								addColumnIfMissing('sales', 'customer_phone', 'TEXT');
								addColumnIfMissing('sales', 'customer_cnic', 'TEXT');
								addColumnIfMissing('sales', 'invoice_number', 'TEXT');
								addColumnIfMissing('sale_items', 'imei', 'TEXT');
								addColumnIfMissing('sale_items', 'product_model', 'TEXT');
								addColumnIfMissing('khata_ledger', 'payment_method', 'TEXT');

								// Create indexes
								db.run(`CREATE INDEX IF NOT EXISTS idx_sales_customer_id ON sales(customer_id)`);
								db.run(`CREATE INDEX IF NOT EXISTS idx_customers_balance ON customers(balance)`);
								db.run(`CREATE INDEX IF NOT EXISTS idx_khata_customer ON khata_ledger(customer_id)`);
								db.run(`CREATE INDEX IF NOT EXISTS idx_barcodes_barcode ON barcodes(barcode)`);
								
								// Signal database is ready
								if (typeof dbReadyResolve === 'function') {
									dbReadyResolve();
								}
							}
						});
					});
				});
			});
		});
	});
}

// Migrate existing category values to new set: Android, iOS, Accessories
function migrateLegacyCategories(done) {
	db.serialize(() => {
		// Accessory -> Accessories
		db.run(`UPDATE products SET category = 'Accessories' WHERE LOWER(category) IN ('accessory')`);
		// Smartphone Apple -> iOS
		db.run(`UPDATE products SET category = 'iOS' WHERE LOWER(category) = 'smartphone' AND LOWER(brand) = 'apple'`);
		// Smartphone non-Apple -> Android
		db.run(`UPDATE products SET category = 'Android' WHERE LOWER(category) = 'smartphone' AND LOWER(brand) <> 'apple'`);
		if (typeof done === 'function') done();
	});
}

// IPC handlers
ipcMain.handle('get-products', () => {
	return new Promise((resolve, reject) => {
		if (!db || isDbClosed) {
			reject(new Error('Database not available'));
			return;
		}
		
        db.all(`
            SELECT p.*, GROUP_CONCAT(b.barcode || ' (' || b.barcode_type || ')') as barcodes
            FROM products p 
            LEFT JOIN barcodes b ON p.id = b.product_id 
            GROUP BY p.id 
            ORDER BY p.name
        `, (err, rows) => {
			if (err) reject(err);
            else {
                // Enrich with imeis and barcodes arrays for fuzzy search
                const ids = (rows||[]).map(r=>r.id);
                if (!ids.length) return resolve(rows||[]);
                const placeholders = ids.map(()=>'?').join(',');
                db.all(`SELECT product_id, barcode FROM barcodes WHERE product_id IN (${placeholders})`, ids, (e1, bs) => {
                    const pidToBarcodes = {};
                    (bs||[]).forEach(b=>{ (pidToBarcodes[b.product_id] = pidToBarcodes[b.product_id]||[]).push({ barcode: b.barcode }); });
                    db.all(`SELECT product_id, imei FROM imei_numbers WHERE product_id IN (${placeholders})`, ids, (e2, is) => {
                        const pidToImeis = {};
                        (is||[]).forEach(i=>{ (pidToImeis[i.product_id] = pidToImeis[i.product_id]||[]).push({ imei: i.imei }); });
                        resolve((rows||[]).map(r=>({ ...r, barcodes: pidToBarcodes[r.id]||[], imeis: pidToImeis[r.id]||[] })));
                    });
                });
            }
		});
	});
});

ipcMain.handle('add-product', (event, product) => {
	return new Promise((resolve, reject) => {
		if (!db || isDbClosed) {
			reject(new Error('Database not available'));
			return;
		}
		
		db.serialize(() => {
			db.run("BEGIN TRANSACTION");
			
			// Insert product
			const stmt = db.prepare(`INSERT INTO products 
				(name, brand, model, category, purchase_price, selling_price, stock_quantity, description, warranty) 
				VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`);
			
			stmt.run([
				product.name, product.brand, product.model, product.category,
				product.purchase_price, product.selling_price, product.stock_quantity, 
				product.description, product.warranty || null
			], function(err) {
				if (err) {
					db.run("ROLLBACK");
					reject(err);
					return;
				}
				
				const productId = this.lastID;
				
				// Insert barcodes if provided
				if (product.barcodes && product.barcodes.length > 0) {
                        const barcodeStmt = db.prepare(`INSERT OR IGNORE INTO barcodes (product_id, barcode, barcode_type) VALUES (?, ?, ?)`);
					
					let completed = 0;
					const totalBarcodes = product.barcodes.length;
					
					product.barcodes.forEach(barcodeData => {
						barcodeStmt.run([productId, barcodeData.barcode, barcodeData.type || 'UPC'], (err) => {
							if (err) {
								db.run("ROLLBACK");
								reject(err);
								return;
							}
							
							completed++;
							if (completed === totalBarcodes) {
								barcodeStmt.finalize();
								db.run("COMMIT");
								resolve({ id: productId, ...product });
							}
						});
					});
				} else {
					db.run("COMMIT");
					resolve({ id: productId, ...product });
				}
			});
			
			stmt.finalize();
		});
	});
});

ipcMain.handle('update-product', (event, product) => {
	return new Promise((resolve, reject) => {
		if (!db || isDbClosed) {
			reject(new Error('Database not available'));
			return;
		}
		
		db.serialize(() => {
			db.run("BEGIN TRANSACTION");
			
			// Update product
			const stmt = db.prepare(`UPDATE products SET 
				name = ?, brand = ?, model = ?, category = ?, 
				purchase_price = ?, selling_price = ?, stock_quantity = ?, description = ?, warranty = ?
				WHERE id = ?`);
			
			stmt.run([
				product.name, product.brand, product.model, product.category,
				product.purchase_price, product.selling_price, product.stock_quantity, 
				product.description, product.warranty || null, product.id
			], function(err) {
				if (err) {
					db.run("ROLLBACK");
					reject(err);
					return;
				}
				
				// Delete existing barcodes for this product
				db.run("DELETE FROM barcodes WHERE product_id = ?", [product.id], (err) => {
					if (err) {
						db.run("ROLLBACK");
						reject(err);
						return;
					}
					
					// Insert new barcodes if provided
					if (product.barcodes && product.barcodes.length > 0) {
                        const barcodeStmt = db.prepare(`INSERT OR IGNORE INTO barcodes (product_id, barcode, barcode_type) VALUES (?, ?, ?)`);
						
						let completed = 0;
						const totalBarcodes = product.barcodes.length;
						
						product.barcodes.forEach(barcodeData => {
							barcodeStmt.run([product.id, barcodeData.barcode, barcodeData.type || 'UPC'], (err) => {
								if (err) {
									db.run("ROLLBACK");
									reject(err);
									return;
								}
								
								completed++;
								if (completed === totalBarcodes) {
									barcodeStmt.finalize();
									db.run("COMMIT");
									resolve(product);
								}
							});
						});
					} else {
						db.run("COMMIT");
						resolve(product);
					}
				});
			});
			
			stmt.finalize();
		});
	});
});

ipcMain.handle('delete-product', (event, productId) => {
	return new Promise((resolve, reject) => {
		if (!db || isDbClosed) {
			reject(new Error('Database not available'));
			return;
		}
		
		// Prevent deletion if product is referenced by sales history
		db.get('SELECT COUNT(*) AS count FROM sale_items WHERE product_id = ?', [productId], (err, row) => {
			if (err) return reject(err);
			if ((row && row.count) > 0) {
				return reject(new Error('Cannot delete product because it is referenced in past sales.'));
			}
			// Safe to delete: wrap in transaction and remove dependents explicitly
			db.serialize(() => {
				db.run('BEGIN TRANSACTION');
				// Remove related barcodes/imeis explicitly (in case cascade isn't set in an old DB)
				db.run('DELETE FROM barcodes WHERE product_id = ?', [productId], (err1) => {
					if (err1) { db.run('ROLLBACK'); return reject(err1); }
					db.run('DELETE FROM imei_numbers WHERE product_id = ?', [productId], (err2) => {
						if (err2) { db.run('ROLLBACK'); return reject(err2); }
						db.run('DELETE FROM products WHERE id = ?', [productId], function(err3) {
							if (err3) { db.run('ROLLBACK'); return reject(err3); }
							db.run('COMMIT', (err4) => {
								if (err4) return reject(err4);
								resolve({ deleted: this && this.changes > 0 });
							});
						});
					});
				});
			});
		});
	});
});

ipcMain.handle('get-product-with-barcodes', (event, productId) => {
	return new Promise((resolve, reject) => {
		if (!db || isDbClosed) {
			reject(new Error('Database not available'));
			return;
		}
		
		db.get("SELECT * FROM products WHERE id = ?", [productId], (err, product) => {
			if (err) {
				reject(err);
				return;
			}
			
			if (!product) {
				resolve(null);
				return;
			}
			
			// Get barcodes for this product
			db.all("SELECT * FROM barcodes WHERE product_id = ?", [productId], (err, barcodes) => {
				if (err) {
					reject(err);
					return;
				}
				
				product.barcodes = barcodes;
				resolve(product);
			});
		});
	});
});

ipcMain.handle('find-product-by-barcode', (event, barcode) => {
	return new Promise((resolve, reject) => {
		if (!db || isDbClosed) {
			reject(new Error('Database not available'));
			return;
		}
		
		db.get(`
			SELECT p.*, b.barcode, b.barcode_type 
			FROM products p 
			INNER JOIN barcodes b ON p.id = b.product_id 
			WHERE b.barcode = ?
		`, [barcode], (err, row) => {
			if (err) reject(err);
			else resolve(row);
		});
	});
});

ipcMain.handle('create-sale', (event, saleData) => {
	return new Promise((resolve, reject) => {
		if (!db || isDbClosed) {
			reject(new Error('Database not available'));
			return;
		}
		
		db.serialize(() => {
			db.run("BEGIN TRANSACTION");
			
			// Generate invoice number
			const invoiceNumber = `INV-${Date.now()}`;
			
			// Insert sale
			const saleStmt = db.prepare(`INSERT INTO sales 
				(customer_name, customer_phone, customer_cnic, total_amount, payment_method, invoice_number, customer_id, is_khata) 
				VALUES (?, ?, ?, ?, ?, ?, ?, ?)`);
			
			saleStmt.run([
				saleData.customer_name || 'Walk-in Customer',
				saleData.customer_phone || '',
				saleData.customer_cnic || '',
				saleData.total_amount,
				saleData.payment_method,
				invoiceNumber,
				saleData.customer_id || null,
				(String(saleData.payment_method || '').toLowerCase() === 'khata') ? 1 : 0
			], function(err) {
				if (err) {
					db.run("ROLLBACK");
					reject(err);
					return;
				}
				
				const saleId = this.lastID;
				
				// Insert sale items and update stock
				const itemStmt = db.prepare(`INSERT INTO sale_items 
					(sale_id, product_id, product_name, product_model, quantity, unit_price, total_price, imei) 
					VALUES (?, ?, ?, ?, ?, ?, ?, ?)`);
				
				const updateStockStmt = db.prepare(`UPDATE products SET stock_quantity = stock_quantity - ? WHERE id = ?`);
				
				let completed = 0;
				const totalItems = saleData.items.length;
				
				saleData.items.forEach(item => {
					itemStmt.run([
						saleId, item.product_id, item.product_name, (item.product_model || null),
						item.quantity, item.unit_price, item.total_price, (item.imei || null)
					], (err) => {
						if (err) {
							db.run("ROLLBACK");
							reject(err);
							return;
						}
						
						updateStockStmt.run([item.quantity, item.product_id], (err) => {
							if (err) {
								db.run("ROLLBACK");
								reject(err);
								return;
							}
							
							completed++;
							if (completed === totalItems) {
								// Finalize prepared statements only after all runs completed
								try { itemStmt.finalize(); } catch (e) { }
								try { updateStockStmt.finalize(); } catch (e) { }
								const isKhata = String(saleData.payment_method || '').toLowerCase() === 'khata';
								if (isKhata && saleData.customer_id) {
									// Update customer balance and add ledger entry
									db.run(`UPDATE customers SET balance = balance + ? WHERE id = ?`, [saleData.total_amount, saleData.customer_id], (errB) => {
										if (errB) { db.run("ROLLBACK"); reject(errB); return; }
										db.run(`INSERT INTO khata_ledger (customer_id, sale_id, type, amount, note) VALUES (?, ?, 'sale', ?, ?)`, [saleData.customer_id, saleId, saleData.total_amount, saleData.note || null], (errL) => {
											if (errL) { db.run("ROLLBACK"); reject(errL); return; }
											db.run("COMMIT");
											resolve({ sale_id: saleId, invoice_number: invoiceNumber, ...saleData });
										});
									});
								} else {
									db.run("COMMIT");
									resolve({ sale_id: saleId, invoice_number: invoiceNumber, ...saleData });
								}
							}
						});
					});
				});
				saleStmt.finalize();
			});
		});
	});
});

ipcMain.handle('get-daily-sales', (event, date) => {
	return new Promise((resolve, reject) => {
		if (!db || isDbClosed) {
			reject(new Error('Database not available'));
			return;
		}
		
		const query = `
			SELECT 
				s.*,
				GROUP_CONCAT(si.product_name || ' (x' || si.quantity || ')') as items
			FROM sales s
			LEFT JOIN sale_items si ON s.id = si.sale_id
			WHERE DATE(s.sale_date) = DATE(?)
			GROUP BY s.id
			ORDER BY s.sale_date DESC
		`;
		
		db.all(query, [date], (err, rows) => {
			if (err) reject(err);
			else resolve(rows);
		});
	});
});

// SALES: Get monthly sales summary (similar to daily but for a month)
ipcMain.handle('get-monthly-sales', (event, yearMonth) => {
    // yearMonth expected format: YYYY-MM
    return new Promise((resolve, reject) => {
        if (!db || isDbClosed) {
            reject(new Error('Database not available'));
            return;
        }
        const start = `${yearMonth}-01`;
        const query = `
            SELECT 
                s.id, s.invoice_number, s.customer_name, s.customer_cnic, s.payment_method, s.total_amount, s.sale_date,
                GROUP_CONCAT(si.product_name || ' (x' || si.quantity || ')' || COALESCE(' IMEI:'||si.imei,'')) as items
            FROM sales s
            LEFT JOIN sale_items si ON s.id = si.sale_id
            WHERE strftime('%Y-%m', s.sale_date) = strftime('%Y-%m', ?)
            GROUP BY s.id
            ORDER BY s.sale_date DESC
        `;
        db.all(query, [start], (err, rows) => {
            if (err) reject(err);
            else resolve(rows || []);
        });
    });
});

ipcMain.handle('get-sales-summary', (event, date) => {
	return new Promise((resolve, reject) => {
		if (!db || isDbClosed) {
			reject(new Error('Database not available'));
			return;
		}
		
		const query = `
			SELECT 
				COUNT(*) as total_sales,
				SUM(total_amount) as total_revenue,
				AVG(total_amount) as average_sale
			FROM sales
			WHERE DATE(sale_date) = DATE(?)
		`;
		
		db.all(query, [date], (err, rows) => {
			if (err) reject(err);
			else resolve(rows[0] || { total_sales: 0, total_revenue: 0, average_sale: 0 });
		});
	});
});

// KHATA: Add a new customer
ipcMain.handle('add-customer', (event, customer) => {
	return new Promise((resolve, reject) => {
		if (!db || isDbClosed) { reject(new Error('Database not available')); return; }
		const stmt = db.prepare(`INSERT INTO customers (name, phone, cnic, address) VALUES (?, ?, ?, ?)`);
		stmt.run([customer.name, customer.phone || null, customer.cnic || null, customer.address || null], function(err) {
			if (err) return reject(err);
			resolve({ id: this.lastID, ...customer, balance: 0 });
		});
		stmt.finalize();
	});
});

// KHATA: Get all customers with balances
ipcMain.handle('get-customers', () => {
	return new Promise((resolve, reject) => {
		if (!db || isDbClosed) { reject(new Error('Database not available')); return; }
		db.all(`SELECT * FROM customers ORDER BY name`, (err, rows) => {
			if (err) reject(err); else resolve(rows || []);
		});
	});
});

// KHATA: Get ledger for a customer
ipcMain.handle('get-customer-ledger', (event, customerId) => {
	return new Promise((resolve, reject) => {
		if (!db || isDbClosed) { reject(new Error('Database not available')); return; }
		const query = `
			SELECT l.*, s.invoice_number
			FROM khata_ledger l
			LEFT JOIN sales s ON l.sale_id = s.id
			WHERE l.customer_id = ?
			ORDER BY l.created_at DESC
		`;
		db.all(query, [customerId], (err, rows) => {
			if (err) reject(err); else resolve(rows || []);
		});
	});
});

// SALES: Get single sale with items by id (for khata invoice linking)
ipcMain.handle('get-sale-by-id', (event, saleId) => {
	return new Promise((resolve, reject) => {
		if (!db || isDbClosed) { reject(new Error('Database not available')); return; }
		const saleQuery = `SELECT * FROM sales WHERE id = ?`;
		const itemsQuery = `SELECT * FROM sale_items WHERE sale_id = ?`;
		db.get(saleQuery, [saleId], (err, sale) => {
			if (err) return reject(err);
			if (!sale) return resolve(null);
			db.all(itemsQuery, [saleId], (errI, items) => {
				if (errI) return reject(errI);
				resolve({ ...sale, items: items || [] });
			});
		});
	});
});

// KHATA: Record a payment against customer
ipcMain.handle('add-khata-payment', (event, payload) => {
	const { customer_id, amount, note, payment_method } = payload || {};
	return new Promise((resolve, reject) => {
		if (!db || isDbClosed) { reject(new Error('Database not available')); return; }
		db.serialize(() => {
			db.run('BEGIN TRANSACTION');
			db.run(
				`INSERT INTO khata_ledger (customer_id, type, amount, note, payment_method) VALUES (?, 'payment', ?, ?, ?)`,
				[customer_id, amount, note || null, payment_method || null],
				function(errL) {
					if (errL) { db.run('ROLLBACK'); reject(errL); return; }
					const ledgerId = this.lastID;
					db.run(`UPDATE customers SET balance = balance - ? WHERE id = ?`, [amount, customer_id], (errU) => {
						if (errU) { db.run('ROLLBACK'); reject(errU); return; }
						db.run('COMMIT', (errCmt) => {
							if (errCmt) { reject(errCmt); return; }
							db.get(`SELECT * FROM customers WHERE id = ?`, [customer_id], (errC, customer) => {
								if (errC) { reject(errC); return; }
								db.get(`SELECT * FROM khata_ledger WHERE id = ?`, [ledgerId], (errE, entry) => {
									if (errE) { reject(errE); return; }
									resolve({ customer, payment: entry });
								});
							});
						});
					});
				}
			);
		});
	});
});

// KHATA: Get payment receipt data by ledger entry id
ipcMain.handle('get-khata-payment-receipt', (event, entryId) => {
    return new Promise((resolve, reject) => {
        if (!db || isDbClosed) { reject(new Error('Database not available')); return; }
        db.get(`SELECT * FROM khata_ledger WHERE id = ? AND type = 'payment'`, [entryId], (errE, entry) => {
            if (errE) return reject(errE);
            if (!entry) return resolve(null);
            db.get(`SELECT * FROM customers WHERE id = ?`, [entry.customer_id], (errC, customer) => {
                if (errC) return reject(errC);
                resolve({ customer, payment: entry });
            });
        });
    });
});

// KHATA: Get customer by ID
ipcMain.handle('get-customer-by-id', (event, customerId) => {
	return new Promise((resolve, reject) => {
		if (!db || isDbClosed) { reject(new Error('Database not available')); return; }
		db.get(`SELECT * FROM customers WHERE id = ?`, [customerId], (err, row) => {
			if (err) reject(err); else resolve(row);
		});
	});
});

// KHATA: Update customer details
ipcMain.handle('update-customer', (event, payload) => {
	const { id, customer } = payload || {};
	return new Promise((resolve, reject) => {
		if (!db || isDbClosed) { reject(new Error('Database not available')); return; }
		const query = `UPDATE customers SET name = ?, phone = ?, cnic = ?, address = ?, balance = ? WHERE id = ?`;
		db.run(query, [customer.name, customer.phone || null, customer.cnic || null, customer.address || null, customer.balance || 0, id], function(err) {
			if (err) reject(err);
			else resolve({ id, ...customer });
		});
	});
});

// KHATA: Delete customer (if zero balance; nullify sales references, cascade removes ledger)
ipcMain.handle('delete-customer', (event, customerId) => {
	return new Promise((resolve, reject) => {
		if (!db || isDbClosed) { reject(new Error('Database not available')); return; }
		db.serialize(() => {
			db.get('SELECT id, balance FROM customers WHERE id = ?', [customerId], (err, customer) => {
				if (err) return reject(err);
				if (!customer) return reject(new Error('Customer not found'));
				if (Math.abs(customer.balance || 0) > 0) {
					return reject(new Error('Cannot delete customer with non-zero balance'));
				}
				db.run('BEGIN TRANSACTION');
				db.run('UPDATE sales SET customer_id = NULL WHERE customer_id = ?', [customerId], (err1) => {
					if (err1) { db.run('ROLLBACK'); return reject(err1); }
					db.run('DELETE FROM customers WHERE id = ?', [customerId], (err2) => {
						if (err2) { db.run('ROLLBACK'); return reject(err2); }
						db.run('COMMIT', (err3) => {
							if (err3) return reject(err3);
							resolve({ id: customerId, deleted: true });
						});
					});
				});
			});
		});
	});
});

// KHATA: Update ledger entry
ipcMain.handle('update-ledger-entry', (event, payload) => {
	const { id, updates } = payload || {};
	return new Promise((resolve, reject) => {
		if (!db || isDbClosed) { reject(new Error('Database not available')); return; }
		const query = `UPDATE khata_ledger SET amount = ?, note = ? WHERE id = ?`;
		db.run(query, [updates.amount, updates.note || null, id], function(err) {
			if (err) reject(err);
			else resolve({ id, ...updates });
		});
	});
});

// KHATA: Delete ledger entry
ipcMain.handle('delete-ledger-entry', (event, entryId) => {
	return new Promise((resolve, reject) => {
		if (!db || isDbClosed) { reject(new Error('Database not available')); return; }
		db.serialize(() => {
			// Get the entry details first
			db.get('SELECT * FROM khata_ledger WHERE id = ?', [entryId], (err, entry) => {
				if (err) return reject(err);
				if (!entry) return reject(new Error('Ledger entry not found'));
				
				// Delete the ledger entry
				db.run('DELETE FROM khata_ledger WHERE id = ?', [entryId], function (err2) {
					if (err2) return reject(err2);
					
					// If it was a payment, add the amount back to customer balance
					if (entry.type === 'payment') {
						const balanceQuery = `UPDATE customers SET balance = balance + ? WHERE id = ?`;
						db.run(balanceQuery, [entry.amount, entry.customer_id], function (err3) {
							if (err3) return reject(err3);
							resolve({ id: entryId, deleted: true, entry });
						});
					} else {
						resolve({ id: entryId, deleted: true, entry });
					}
				});
			});
		});
	});
});

// KHATA: Get customer balance
ipcMain.handle('get-customer-balance', (event, customerId) => {
	return new Promise((resolve, reject) => {
		if (!db || isDbClosed) { reject(new Error('Database not available')); return; }
		db.get('SELECT balance FROM customers WHERE id = ?', [customerId], (err, row) => {
			if (err) reject(err);
			else resolve(row ? row.balance : 0);
		});
	});
});

// Add IPC to purge demo products (safe to call; no-op if none)
ipcMain.handle('purge-demo-products', () => {
	return new Promise((resolve, reject) => {
		if (!db || isDbClosed) { reject(new Error('Database not available')); return; }
		db.serialize(() => {
			db.run('BEGIN TRANSACTION');
			// Known demo product names we may have used earlier
			const demoNames = [
				'iPhone 14 Pro','iPhone 13','Samsung Galaxy S23','OnePlus 11','Xiaomi 13 Pro',
				'Oppo Find X5','Vivo V27','Realme GT 3','iPhone Case','Wireless Charger','Screen Protector','Power Bank'
			];
			const placeholders = demoNames.map(() => '?').join(',');
			// Delete barcodes for those products first (via product join)
			db.run(
				`DELETE FROM barcodes WHERE product_id IN (SELECT id FROM products WHERE name IN (${placeholders}))`,
				demoNames,
				(err) => {
					if (err) { db.run('ROLLBACK'); reject(err); return; }
					// Attempt to delete products (skip ones referenced by sale_items due to FK)
					db.run(
						`DELETE FROM products WHERE name IN (${placeholders}) AND id NOT IN (SELECT DISTINCT product_id FROM sale_items WHERE product_id IS NOT NULL)`,
						demoNames,
						(err2) => {
							if (err2) { db.run('ROLLBACK'); reject(err2); return; }
							db.run('COMMIT');
							resolve({ success: true });
						}
					);
				}
			);
		});
	});
});

// Barcode scanner IPC handlers
ipcMain.handle('set-scan-mode', (event, mode) => {
	setScanMode(mode);
	return { success: true, mode: mode };
});

ipcMain.handle('clear-scan-mode', () => {
	setScanMode(null);
	return { success: true };
});

app.whenReady().then(() => {
	console.log('App is ready');
	createWindow();
	
	// Initialize database after window is created
	setTimeout(() => {
		initializeDatabase();
	}, 100);
	
	app.on('activate', function () {
		if (BrowserWindow.getAllWindows().length === 0) createWindow();
	});
});

app.on('window-all-closed', function () {
	console.log('All windows closed');
	if (process.platform !== 'darwin') {
		// Don't close database here - let it stay open
		app.quit();
	}
});

app.on('before-quit', () => {
	safeCloseDatabase();
});

// Handle uncaught exceptions
process.on('uncaughtException', (error) => {
	console.log('Uncaught Exception:', error.message);
	// Don't crash the app, just log the error
});

process.on('unhandledRejection', (reason, promise) => {
	console.log('Unhandled Rejection at:', promise, 'reason:', reason);
	// Don't crash the app, just log the error
});
