// IPC communication is now handled through window.electronAPI (preload script)



// Global variables

let currentProducts = [];

let cartItems = [];

let currentEditingProduct = null;

let usbBarcodeScannerActive = false;

// Expose current cart to window so barcodeHandler can read it before setter is called
try { window.cartItems = cartItems; } catch (_) {}


function boot() {
    try {
    initializeApp();

    setupEventListeners();

    setupUSBHIDBarcodeScanner();

        awaitIPC()
            .then(() => Promise.all([loadDashboardData(), loadProducts(), loadPOSProducts(), loadSalesHistory()]))
            .catch(() => setTimeout(() => { loadDashboardData(); loadProducts(); loadPOSProducts(); loadSalesHistory(); }, 300));
        if (window.BarcodeHandler && typeof window.BarcodeHandler.startBarcodeListener === 'function') {
            window.BarcodeHandler.startBarcodeListener();
        }
    } catch (e) {
        console.error('Boot error:', e);
    }
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
} else {
    // DOM already loaded; run immediately
    boot();
}

// Safe access to IPC exposed API
function getIPC() {
    return typeof window !== 'undefined' && window.electronAPI ? window.electronAPI : null;
}

// Wait until IPC is available
function awaitIPC() {
    return new Promise((resolve) => {
        const tick = () => {
            const ipc = getIPC();
            if (ipc) return resolve(ipc);
            setTimeout(tick, 100);
        };
        tick();
    });
}


// Initialize the application

function initializeApp() {

    showPage('dashboard');

    updateCartDisplay();

    
    
    // Set today's date for sales history

    const today = new Date().toISOString().split('T')[0];

    document.getElementById('salesDate').value = today;

}



// Setup event listeners

function setupEventListeners() {

    // Navigation

    document.querySelectorAll('.nav-link').forEach(link => {

        link.addEventListener('click', function(e) {

            e.preventDefault();

            const page = this.dataset.page;

            showPage(page);

            
            
            // Update active navigation

            document.querySelectorAll('.nav-link').forEach(l => l.classList.remove('active'));

            this.classList.add('active');

        });

    });



    // Product form

    document.getElementById('productForm').addEventListener('submit', handleProductSubmit);

    
    
    // Profit calculation

    document.getElementById('purchasePrice').addEventListener('input', calculateProfit);

    document.getElementById('sellingPrice').addEventListener('input', calculateProfit);

    
    
    // Search and filters

    document.getElementById('productSearch').addEventListener('input', filterProducts);

    document.getElementById('categoryFilter').addEventListener('change', filterProducts);

    const soldSearch = document.getElementById('soldProductSearch');
    const soldCat = document.getElementById('soldCategoryFilter');
    if (soldSearch) soldSearch.addEventListener('input', filterSoldProducts);
    if (soldCat) soldCat.addEventListener('change', filterSoldProducts);

    document.getElementById('posSearch').addEventListener('input', filterPOSProducts);

    
    
    // Sales date change

    document.getElementById('salesDate').addEventListener('change', function() {

        loadSalesHistory(this.value);

    });


    // Payment method change for Khata controls
    const paymentMethodEl = document.getElementById('paymentMethod');
    if (paymentMethodEl) {
        paymentMethodEl.addEventListener('change', onPaymentMethodChange);
    }


    // Cart events

    document.addEventListener('click', function(e) {

        if (e.target.classList.contains('quantity-btn')) {

            const productId = parseInt(e.target.dataset.productId);

            const action = e.target.dataset.action;

            updateCartItemQuantity(productId, action);

        }

        
        
        if (e.target.classList.contains('remove-item')) {

            const productId = parseInt(e.target.dataset.productId);

            removeFromCart(productId);

        }

    });

}



// Show specific page

function showPage(pageName) {

    // Hide all pages

    document.querySelectorAll('.page').forEach(page => {

        page.classList.remove('active');

    });

    
    
    // Show selected page

    document.getElementById(pageName).classList.add('active');

    
    
    // Clear scan mode when changing pages

    if (window.electronAPI) {

        window.electronAPI.invoke('clear-scan-mode');

    }

    currentScanMode = null;

    
    
    // Reset scanner status for all pages

    updateUSBScannerStatus('ready', 'pos');

    updateUSBScannerStatus('ready', 'product');

    
    
    // Load page-specific data

    switch(pageName) {

        case 'dashboard':

            loadDashboardData();

            break;

        case 'products':

            loadProducts();

            break;

        case 'sold-products':

            loadProducts();

            break;

        case 'pos':

            loadPOSProducts();

            // Do NOT auto-enable scan mode to avoid key capture conflicts

            updateUSBScannerStatus('ready', 'pos');

            break;

        case 'sales':

            loadSalesHistory();

            break;

        case 'khata':
            loadCustomers();
            break;
    }

}



// Load dashboard data

async function loadDashboardData() {

    try {

        const ipc = await awaitIPC();
        const today = new Date().toISOString().split('T')[0];

        const [products, salesSummary, recentSales] = await Promise.all([

            ipc.invoke('get-products'),
            ipc.invoke('get-sales-summary', today),
            ipc.invoke('get-daily-sales', today)
        ]);

        
        
        // Update stats

        document.getElementById('todaySales').textContent = `Rs. ${formatCurrency(salesSummary.total_revenue || 0)}`;

        document.getElementById('todayOrders').textContent = salesSummary.total_sales || 0;

        document.getElementById('totalProducts').textContent = products.length;

        
        
        // Calculate low stock items

        const lowStockCount = products.filter(p => {
            const q = p.stock_quantity || 0;
            return q > 0 && q <= 5;
        }).length;

        document.getElementById('lowStock').textContent = lowStockCount;

        
        
        // Display recent sales

        displayRecentSales(recentSales.slice(0, 5));
        
        

    } catch (error) {

        console.error('Error loading dashboard data:', error);

        showMessage('Error loading dashboard data', 'error');

    }

}



// Display recent sales

function displayRecentSales(sales) {

    const container = document.getElementById('recentSalesList');

    
    
    if (sales.length === 0) {

        container.innerHTML = '<p class="text-center">No sales today</p>';

        return;

    }

    
    
    container.innerHTML = sales.map(sale => `

        <div class="sale-item" style="background: white; padding: 15px; margin-bottom: 10px; border-radius: 8px; box-shadow: 0 2px 5px rgba(0,0,0,0.1);">

            <div style="display: flex; justify-content: space-between; align-items: center;">

                <div>

                    <strong>${sale.invoice_number}</strong>

                    <p style="color: #7f8c8d; margin: 5px 0;">${sale.customer_name || 'Walk-in Customer'}</p>

                    <p style="font-size: 0.9rem; color: #95a5a6;">${sale.items || 'Multiple items'}</p>

                </div>

                <div style="text-align: right;">

                    <div style="color: #27ae60; font-weight: 700; font-size: 1.1rem;">Rs. ${formatCurrency(sale.total_amount)}</div>

                    <div style="color: #7f8c8d; font-size: 0.85rem;">${new Date(sale.sale_date).toLocaleTimeString()}</div>

                </div>

            </div>

        </div>

    `).join('');

}



// Load products

async function loadProducts() {

    try {

        const ipc = await awaitIPC();
        currentProducts = await ipc.invoke('get-products');
        try { window.currentProducts = currentProducts; } catch (_) {}
        const inStock = currentProducts.filter(p => (p.stock_quantity || 0) > 0);
        const soldOut = currentProducts.filter(p => (p.stock_quantity || 0) === 0);
        displayProducts(inStock, 'productsTableBody');
        displayProducts(soldOut, 'soldProductsTableBody');

    } catch (error) {

        console.error('Error loading products:', error);

        showMessage('Error loading products', 'error');

    }

}



// Display products in table

function displayProducts(products, tableBodyId = 'productsTableBody') {
	const tbody = document.getElementById(tableBodyId);
	if (!tbody) return;
	if (!Array.isArray(products) || products.length === 0) {
		const emptyMsg = tableBodyId === 'soldProductsTableBody'
			? 'No sold-out products'
			: 'No products in inventory';
		tbody.innerHTML = `<tr><td colspan="10" class="text-center">${emptyMsg}</td></tr>`;
		return;
	}
	
	tbody.innerHTML = products.map(product => {
		const profit = (product.selling_price || 0) - (product.purchase_price || 0);
		const stockStatus = getStockStatus(product.stock_quantity || 0);
		return `
			<tr data-product-id="${product.id}">
				<td>
					<div><strong>${product.name}</strong></div>
					<div style="color: #7f8c8d; font-size: 0.9rem;">${product.model}</div>
				</td>
				<td>${product.brand}</td>
				<td><span class="badge">${product.category}</span></td>
				<td class="currency">Rs. ${formatCurrency(product.purchase_price)}</td>
				<td class="currency">Rs. ${formatCurrency(product.selling_price)}</td>
				<td class="${stockStatus.class}">${product.stock_quantity} ${stockStatus.text}</td>
				<td class="${profit >= 0 ? 'currency' : 'text-danger'}">Rs. ${formatCurrency(profit)}</td>
				<td>
					<div style="font-size: 0.8rem; color: #666;">
						${product.warranty || 'No warranty'}
					</div>
				</td>
				<td>
					<div style="font-family: monospace; font-size: 0.8rem; color: #666;">
						${(Array.isArray(product.barcodes) ? product.barcodes.map(b => (b && b.barcode) ? b.barcode : (typeof b === 'string' ? b : '')).filter(Boolean).join(', ') : (product.barcodes || 'No barcodes'))}
					</div>
				</td>
				<td>
					<button class="btn btn-sm btn-secondary" onclick="editProduct(${product.id})" style="margin-right: 5px; padding: 5px 10px;">✏️ Edit</button>
					<button class="btn btn-sm btn-danger" onclick="deleteProduct(${product.id})" style="padding: 5px 10px;">🗑️ Delete</button>
				</td>
			</tr>
		`;
	}).join('');
}

// Remove bulk UI helpers if present
window.toggleAllProducts = undefined;
window.toggleProductSelection = undefined;
window.updateBulkActions = undefined;
window.bulkUpdateProducts = undefined;
window.bulkPriceUpdate = undefined;
window.bulkStockUpdate = undefined;
window.exportSelectedProducts = undefined;

// A default Reports view renderer (used by Back to Reports)
function renderDefaultReports() {
	const c = document.querySelector('.reports-grid');
	if (!c) return;
	c.innerHTML = `
		<div class="report-card">
			<h3>💰 Daily Sales Report</h3>
			<p>View detailed daily sales performance</p>
			<button class="btn btn-primary" onclick="generateDetailedReport()">Generate Report</button>
		</div>
		<div class="report-card">
			<h3>📊 Product Performance</h3>
			<p>Top selling products and categories</p>
			<button class="btn btn-primary" onclick="generateDetailedReport()">View Analysis</button>
		</div>
		<div class="report-card">
			<h3>📈 Monthly Revenue</h3>
			<p>Monthly revenue trends and growth</p>
			<button class="btn btn-primary" onclick="generateInventoryReport()">View Chart</button>
		</div>
		<div class="report-card">
			<h3>⚠️ Inventory Alerts</h3>
			<p>Low stock and reorder notifications</p>
			<button class="btn btn-primary" onclick="generateInventoryReport()">Check Inventory</button>
		</div>
	`;
}

// Fix Back to Reports handler used in detailed report
window.showReportsHome = function() { renderDefaultReports(); };



// Get stock status

function getStockStatus(quantity) {

    if (quantity === 0) {

        return { class: 'out-of-stock', text: '(Out of Stock)' };

    } else if (quantity <= 5) {

        return { class: 'low-stock', text: '(Low Stock)' };

    } else {

        return { class: 'in-stock', text: '' };

    }

}



// Filter products

function filterProducts() {

    const searchTerm = document.getElementById('productSearch').value.toLowerCase();

    const categoryFilter = document.getElementById('categoryFilter').value;

    
    
    const filteredProducts = currentProducts.filter(product => {
        if ((product.stock_quantity || 0) <= 0) return false;
        const parts = [];
        if (product.name) parts.push(product.name);
        if (product.brand) parts.push(product.brand);
        if (product.model) parts.push(product.model);
        if (product.category) parts.push(product.category);
        if (product.description) parts.push(product.description);
        if (Array.isArray(product.barcodes)) product.barcodes.forEach(b => { if (b && b.barcode) parts.push(b.barcode); });
        if (Array.isArray(product.imeis)) product.imeis.forEach(i => { if (i && i.imei) parts.push(i.imei); });
        const hay = parts.join(' ').toLowerCase();

        const matchesSearch = hay.includes(searchTerm);
        const matchesCategory = !categoryFilter || product.category === categoryFilter;
        return matchesSearch && matchesCategory;
    });

    
    
    displayProducts(filteredProducts, 'productsTableBody');

}

function filterSoldProducts() {

    const soldSearch = document.getElementById('soldProductSearch');
    const soldCat = document.getElementById('soldCategoryFilter');
    if (!soldSearch || !soldCat) return;

    const searchTerm = soldSearch.value.toLowerCase();
    const categoryFilter = soldCat.value;

    const filteredProducts = currentProducts.filter(product => {
        if ((product.stock_quantity || 0) !== 0) return false;
        const parts = [];
        if (product.name) parts.push(product.name);
        if (product.brand) parts.push(product.brand);
        if (product.model) parts.push(product.model);
        if (product.category) parts.push(product.category);
        if (product.description) parts.push(product.description);
        if (Array.isArray(product.barcodes)) product.barcodes.forEach(b => { if (b && b.barcode) parts.push(b.barcode); });
        if (Array.isArray(product.imeis)) product.imeis.forEach(i => { if (i && i.imei) parts.push(i.imei); });
        const hay = parts.join(' ').toLowerCase();

        const matchesSearch = hay.includes(searchTerm);
        const matchesCategory = !categoryFilter || product.category === categoryFilter;
        return matchesSearch && matchesCategory;
    });

    displayProducts(filteredProducts, 'soldProductsTableBody');

}



// Show add product form

function showAddProductForm() {

    currentEditingProduct = null;

    document.getElementById('modalTitle').textContent = 'Add New Product';

    document.getElementById('productForm').reset();

    document.getElementById('productId').value = '';

    document.getElementById('profitDisplay').textContent = 'Rs. 0';

    document.getElementById('productModal').classList.add('active');

}



// Edit product

async function editProduct(productId) {

    try {

        const ipc = getIPC();
        if (!ipc) { setTimeout(() => editProduct(productId), 150); return; }
        const product = await ipc.invoke('get-product-with-barcodes', productId);
        if (!product) return;

        
        
        currentEditingProduct = product;

        document.getElementById('modalTitle').textContent = 'Edit Product';

        
        
        // Fill form with product data

        document.getElementById('productId').value = product.id;

        document.getElementById('productName').value = product.name;

        document.getElementById('productBrand').value = product.brand;

        document.getElementById('productModel').value = product.model;

        document.getElementById('productCategory').value = product.category;

        document.getElementById('purchasePrice').value = product.purchase_price;

        document.getElementById('sellingPrice').value = product.selling_price;

        document.getElementById('stockQuantity').value = product.stock_quantity;

        document.getElementById('productDescription').value = product.description || '';

        document.getElementById('productWarranty').value = product.warranty || '';

        
        
        // Clear existing barcode fields and populate with product barcodes

        clearBarcodeFields();

        if (product.barcodes && product.barcodes.length > 0) {

            product.barcodes.forEach((barcodeData, index) => {

                if (index === 0) {

                    // First barcode goes in the existing field

                    const firstEntry = document.querySelector('.barcode-entry');

                    firstEntry.querySelector('.barcode-input').value = barcodeData.barcode;

                    firstEntry.querySelector('.barcode-type-select').value = barcodeData.barcode_type;

                    firstEntry.querySelector('.btn-danger').style.display = 'inline-block';

                } else {

                    // Add additional barcode fields

                    addBarcodeField(barcodeData.barcode, barcodeData.barcode_type);

                }

            });

        }

        
        
        calculateProfit();

        document.getElementById('productModal').classList.add('active');
        
        

    } catch (error) {

        console.error('Error loading product for editing:', error);

        showMessage('Error loading product for editing', 'error');

    }

}



// Delete product

async function deleteProduct(productId) {

    const product = currentProducts.find(p => p.id === productId);

    if (!product) return;

    
    
    if (confirm(`Are you sure you want to delete "${product.name}"?`)) {

        try {

            const ipc = getIPC();
            if (!ipc) { showMessage('IPC not ready. Please try again.', 'error'); return; }
            await ipc.invoke('delete-product', productId);
            showMessage('Product deleted successfully', 'success');

            loadProducts();

        } catch (error) {

            console.error('Error deleting product:', error);

            showMessage('Error deleting product', 'error');

        }

    }

}



// Handle product form submission

async function handleProductSubmit(e) {

    e.preventDefault();

    
    
    // Collect barcodes from the dynamic barcode fields

    const barcodes = [];

    const barcodeEntries = document.querySelectorAll('.barcode-entry');

    barcodeEntries.forEach(entry => {

        const barcodeInput = entry.querySelector('.barcode-input');

        const typeSelect = entry.querySelector('.barcode-type-select');

        const barcode = barcodeInput.value.trim();

        
        
        if (barcode) {

            barcodes.push({

                barcode: barcode,

                type: typeSelect.value

            });

        }

    });

    // De-duplicate barcodes by code
    const seen = new Set();
    const uniqueBarcodes = [];
    for (const b of barcodes) {
        const code = b.barcode;
        if (!seen.has(code)) {
            seen.add(code);
            uniqueBarcodes.push(b);
        }
    }
    
    
    const productData = {

        name: document.getElementById('productName').value.trim(),

        brand: document.getElementById('productBrand').value,

        model: document.getElementById('productModel').value.trim(),

        category: document.getElementById('productCategory').value,

        purchase_price: parseFloat(document.getElementById('purchasePrice').value),

        selling_price: parseFloat(document.getElementById('sellingPrice').value),

        stock_quantity: parseInt(document.getElementById('stockQuantity').value),

        description: document.getElementById('productDescription').value.trim(),

        warranty: document.getElementById('productWarranty').value.trim() || null,

        barcodes: uniqueBarcodes
    };

    
    
    // Validation

    if (!productData.name || !productData.brand || !productData.model) {

        showMessage('Please fill in all required fields', 'error');

        return;

    }

    
    
    if (productData.selling_price < productData.purchase_price) {

        if (!confirm('Selling price is lower than purchase price. This will result in a loss. Continue?')) {

            return;

        }

    }

    

    try {

        const ipc = await awaitIPC();
        // Preflight duplicate barcode check
        if (uniqueBarcodes.length > 0) {
            const checks = await Promise.all(uniqueBarcodes.map(b => ipc.invoke('find-product-by-barcode', b.barcode)));
            const conflicts = checks
                .map((p, idx) => ({ exists: !!p, code: uniqueBarcodes[idx].barcode, name: p ? p.name : null }))
                .filter(x => x.exists);
            if (conflicts.length > 0) {
                const list = conflicts.map(c => `${c.code}${c.name ? ` (${c.name})` : ''}`).join(', ');
                showMessage(`Duplicate barcode(s): ${list}`, 'error');
                return;
            }
        }
        const productId = document.getElementById('productId').value;

        
        
        if (productId) {

            // Update existing product

            productData.id = parseInt(productId);

            await ipc.invoke('update-product', productData);
            showMessage('Product updated successfully', 'success');

        } else {

            // Add new product

            const result = await ipc.invoke('add-product', productData);
            console.log('Add product result:', result);
            showMessage('Product added successfully', 'success');

        }

        
        
        closeProductModal();

        loadProducts();
        
        

    } catch (error) {

        console.error('Error saving product:', error);

        showMessage(`Error saving product: ${error && error.message ? error.message : 'Unknown error'}`, 'error');
    }
}
// Support inline onclick on the Save button in index.html
function saveProduct() {
    const form = document.getElementById('productForm');
    if (!form) return;
    if (typeof form.requestSubmit === 'function') {
        form.requestSubmit();
    } else {
        form.submit();
    }
}
window.saveProduct = saveProduct;
window.loadProducts = loadProducts;
window.awaitIPC = awaitIPC;


// Calculate and display profit

function calculateProfit() {

    const purchasePrice = parseFloat(document.getElementById('purchasePrice').value) || 0;

    const sellingPrice = parseFloat(document.getElementById('sellingPrice').value) || 0;

    const profit = sellingPrice - purchasePrice;

    
    
    const profitDisplay = document.getElementById('profitDisplay');

    profitDisplay.textContent = `Rs. ${formatCurrency(profit)}`;

    profitDisplay.style.color = profit >= 0 ? '#27ae60' : '#e74c3c';

}



// Close product modal

function closeProductModal() {

    document.getElementById('productModal').classList.remove('active');

    currentEditingProduct = null;

    clearBarcodeFields();

}



// Add new barcode field

function addBarcodeField(barcode = '', type = 'UPC') {

    const container = document.getElementById('barcodesContainer');

    const newEntry = document.createElement('div');

    newEntry.className = 'barcode-entry';

    newEntry.innerHTML = `

        <input type="text" class="barcode-input input-field" placeholder="Scan or enter barcode" value="${barcode}">

        <select class="barcode-type-select">

            <option value="UPC" ${type === 'UPC' ? 'selected' : ''}>UPC</option>

            <option value="EAN" ${type === 'EAN' ? 'selected' : ''}>EAN</option>

            <option value="IMEI" ${type === 'IMEI' ? 'selected' : ''}>IMEI</option>

            <option value="Serial" ${type === 'Serial' ? 'selected' : ''}>Serial</option>

            <option value="Other" ${type === 'Other' ? 'selected' : ''}>Other</option>

        </select>

        <button type="button" class="btn btn-secondary btn-sm" onclick="scanBarcode(this)">

            📷 Scan

        </button>

        <button type="button" class="btn btn-danger btn-sm" onclick="removeBarcode(this)">

            ❌

        </button>

    `;

    container.appendChild(newEntry);

}



// Remove barcode field

function removeBarcode(button) {

    const entry = button.closest('.barcode-entry');

    if (document.querySelectorAll('.barcode-entry').length > 1) {

        entry.remove();

    }

}



// Clear all barcode fields and reset to default

function clearBarcodeFields() {

    const container = document.getElementById('barcodesContainer');

    container.innerHTML = `

        <div class="barcode-entry">

            <input type="text" class="barcode-input input-field" placeholder="Scan or enter barcode">

            <select class="barcode-type-select">

                <option value="UPC">UPC</option>

                <option value="EAN">EAN</option>

                <option value="IMEI">IMEI</option>

                <option value="Serial">Serial</option>

                <option value="Other">Other</option>

            </select>

            <button type="button" class="btn btn-secondary btn-sm" onclick="scanBarcode(this)">

                📷 Scan

            </button>

            <button type="button" class="btn btn-danger btn-sm" onclick="removeBarcode(this)" style="display: none;">

                ❌

            </button>

        </div>

    `;

}



// Scan barcode for a specific field

function scanBarcode(button) {

    const entry = button.closest('.barcode-entry');

    const barcodeInput = entry.querySelector('.barcode-input');

    
    
    // Set scan mode to product and focus on this input

    currentScanMode = 'product';

    currentBarcodeTarget = barcodeInput;

    
    
    const modalTitle = document.getElementById('scannerModalTitle');

    const modeText = document.getElementById('scannerModeText');

    modalTitle.textContent = 'Barcode Scanner - Add Product';

    modeText.textContent = 'Scan barcode to add to product information';

    
    
    const modal = document.getElementById('barcodeScannerModal');

    modal.classList.add('active');

    setTimeout(() => { initializeBarcodeScanner(); }, 100);

}



// Load products for POS

async function loadPOSProducts() {

    try {

        const ipc = await awaitIPC();
        const products = await ipc.invoke('get-products');
        displayPOSProducts(products.filter(p => p.stock_quantity > 0));

    } catch (error) {

        console.error('Error loading POS products:', error);

        showMessage('Error loading products', 'error');

    }

}



// Display products for POS

function displayPOSProducts(products) {

    const grid = document.getElementById('posProductGrid');

    
    
    if (products.length === 0) {

        grid.innerHTML = '<p class="text-center">No products available for sale</p>';

        return;

    }

    
    
    grid.innerHTML = products.map(product => `

        <div class="pos-product-card" onclick="addToCart(${product.id})">

            <h4>${product.name}</h4>

            <div class="brand">${product.brand}</div>

            ${product.model ? `<div class=\"model\">Model: ${product.model}</div>` : ''}

            ${product.description ? `<div class=\"desc\">${product.description}</div>` : ''}

            <div class="price">Rs. ${formatCurrency(product.selling_price)}</div>

            <div class="stock">Stock: ${product.stock_quantity}</div>

        </div>

    `).join('');

}



// Filter POS products

function filterPOSProducts() {

    const searchTerm = document.getElementById('posSearch').value.toLowerCase();

    
    
    loadProducts().then(() => {

        const filteredProducts = currentProducts.filter(product => {
            if (product.stock_quantity <= 0) return false;
            const parts = [];
            if (product.name) parts.push(product.name);
            if (product.brand) parts.push(product.brand);
            if (product.model) parts.push(product.model);
            if (product.category) parts.push(product.category);
            if (product.description) parts.push(product.description);
            if (Array.isArray(product.barcodes)) product.barcodes.forEach(b=>{ if (b && b.barcode) parts.push(b.barcode); });
            if (Array.isArray(product.imeis)) product.imeis.forEach(i=>{ if (i && i.imei) parts.push(i.imei); });
            const hay = parts.join(' ').toLowerCase();
            return hay.includes(searchTerm);
        });

        displayPOSProducts(filteredProducts);

    });

}



// Add product to cart

function addToCart(productId) {

    const product = currentProducts.find(p => p.id === productId);

    if (!product || product.stock_quantity === 0) {

        showMessage('Product not available', 'error');

        return;

    }

    // Check if it's a mobile phone (Android or iOS)
    const isMobilePhone = product.category === 'Android' || product.category === 'iOS';
    
    if (isMobilePhone) {
        // For mobile phones, show IMEI input modal
        openImeiInputModal(productId, product.name);
        return;
    }

    
    
    const existingItem = cartItems.find(item => item.product_id === productId);

    
    
    if (existingItem) {

        if (existingItem.quantity < product.stock_quantity) {

            existingItem.quantity += 1;

            existingItem.total_price = existingItem.quantity * existingItem.unit_price;

        } else {

            showMessage('Cannot add more items than available in stock', 'warning');

            return;

        }

    } else {

        cartItems.push({

            product_id: productId,

            product_name: product.name,

            unit_price: product.selling_price,

            quantity: 1,

            total_price: product.selling_price,

            max_quantity: product.stock_quantity

        });

    }

    
    
    updateCartDisplay();

    showMessage(`${product.name} added to cart`, 'success');

}

// Add product to cart with IMEI
function addToCartWithImei(productId, imei) {
    const product = currentProducts.find(p => p.id === productId);
    
    if (!product || product.stock_quantity === 0) {
        showMessage('Product not available', 'error');
        return;
    }

    // Check for existing item with same product and IMEI
    const existingItem = cartItems.find(item => 
        item.product_id === productId && 
        (item.imei || null) === (imei || null)
    );

    if (existingItem) {
        if (existingItem.quantity < product.stock_quantity) {
            existingItem.quantity += 1;
            existingItem.total_price = existingItem.quantity * existingItem.unit_price;
        } else {
            showMessage('Cannot add more items than available in stock', 'warning');
            return;
        }
    } else {
        cartItems.push({
            product_id: productId,
            product_name: product.name,
            product_model: product.model,
            product_description: product.description || null,
            unit_price: product.selling_price,
            quantity: 1,
            total_price: product.selling_price,
            max_quantity: product.stock_quantity,
            imei: imei || null
        });
    }

    updateCartDisplay();
    showMessage(`${product.name} added to cart${imei ? ` (IMEI: ${imei})` : ''}`, 'success');
}

// Update cart item quantity

function updateCartItemQuantity(productId, action) {

    const item = cartItems.find(item => item.product_id === productId);

    if (!item) return;

    
    
    if (action === 'increase' && item.quantity < item.max_quantity) {

        item.quantity += 1;

    } else if (action === 'decrease' && item.quantity > 1) {

        item.quantity -= 1;

    }

    
    
    item.total_price = item.quantity * item.unit_price;

    updateCartDisplay();

}



// Remove item from cart

function removeFromCart(productId) {

    cartItems = cartItems.filter(item => item.product_id !== productId);

    updateCartDisplay();

}



// Update cart display

function updateCartDisplay() {

    const cartContainer = document.getElementById('cartItems');

    const subtotalElement = document.getElementById('cartSubtotal');

    const totalElement = document.getElementById('cartTotal');

    const checkoutBtn = document.getElementById('checkoutBtn');

    
    
    if (cartItems.length === 0) {

        cartContainer.innerHTML = '<p class="text-center">Cart is empty</p>';

        subtotalElement.textContent = 'Rs. 0';

        totalElement.textContent = 'Rs. 0';

        checkoutBtn.disabled = true;

        return;

    }

    
    
    // Display cart items

    cartContainer.innerHTML = cartItems.map(item => `

        <div class="cart-item">

            <div class="cart-item-info">

                <h5>${item.product_name}</h5>

                <div class="item-price">Rs. ${formatCurrency(item.unit_price)} each</div>

                ${item.product_model ? `<div class="item-model">Model: ${item.product_model}</div>` : ''}

                ${item.product_description ? `<div class="item-desc">${item.product_description}</div>` : ''}

                ${item.imei ? `<div class="item-imei">IMEI: ${item.imei}</div>` : ''}

            </div>

            <div class="cart-item-controls">

                <button class="quantity-btn" data-product-id="${item.product_id}" data-action="decrease">-</button>

                <span class="quantity">${item.quantity}</span>

                <button class="quantity-btn" data-product-id="${item.product_id}" data-action="increase">+</button>

                <button class="remove-item" data-product-id="${item.product_id}">Remove</button>

            </div>

        </div>

    `).join('');

    
    
    // Calculate totals

    const subtotal = cartItems.reduce((sum, item) => sum + item.total_price, 0);
    const discountInput = document.getElementById('cartDiscountInput');
    const discount = discountInput ? Math.max(0, parseFloat(discountInput.value || '0')) : 0;
    const netTotal = Math.max(0, subtotal - discount);

    subtotalElement.textContent = `Rs. ${formatCurrency(subtotal)}`;

    totalElement.textContent = `Rs. ${formatCurrency(netTotal)}`;

    
    
    checkoutBtn.disabled = false;

}

function applyCartDiscount() {
    if (typeof updateCartDisplay === 'function') updateCartDisplay();
}



// Clear cart

function clearCart() {

    if (cartItems.length === 0) return;

    
    
    if (confirm('Are you sure you want to clear the cart?')) {

        cartItems = [];

        updateCartDisplay();

        
        
        // Clear customer form fields

        document.getElementById('customerName').value = '';

        document.getElementById('customerPhone').value = '';

        document.getElementById('customerCNIC').value = '';

        document.getElementById('paymentMethod').value = 'Cash';

        
        
        showMessage('Cart cleared', 'success');

    }

}



// Process sale

async function processSale() {

    if (cartItems.length === 0) {

        showMessage('Cart is empty', 'error');

        return;

    }

    
    
    const customerName = document.getElementById('customerName').value.trim();

    const customerPhone = document.getElementById('customerPhone').value.trim();

    const customerCNIC = document.getElementById('customerCNIC').value.trim();

    const paymentMethod = document.getElementById('paymentMethod').value;

    let customerId = null;
    const isKhata = String(paymentMethod).toLowerCase() === 'khata';
    if (isKhata) {
        const sel = document.getElementById('khataCustomerSelect');
        customerId = sel && sel.value ? parseInt(sel.value) : null;
        if (!customerId) {
            showMessage('Please select a Khata customer', 'error');
            return;
        }
    }
    
    
    const saleData = {

        customer_name: customerName || 'Walk-in Customer',

        customer_phone: customerPhone,

        customer_cnic: customerCNIC,

        payment_method: paymentMethod,

        customer_id: customerId,
        total_amount: (function(){
            const subtotal = cartItems.reduce((sum, item) => sum + item.total_price, 0);
            const dEl = document.getElementById('cartDiscountInput');
            const discount = dEl ? Math.max(0, parseFloat(dEl.value || '0')) : 0;
            return Math.max(0, subtotal - discount);
        })(),

        items: cartItems

    };

    
    
    try {

        const ipc = await awaitIPC();
        const result = await ipc.invoke('create-sale', saleData);
        
        
        // Generate and show invoice

        generateInvoice(result);

        
        
        // Clear cart and form

        cartItems = [];

        updateCartDisplay();

        document.getElementById('customerName').value = '';

        document.getElementById('customerPhone').value = '';

        document.getElementById('customerCNIC').value = '';

        document.getElementById('paymentMethod').value = 'Cash';

        hideKhataControls();
        
        
        showMessage('Sale completed successfully!', 'success');

        
        
        // Reload products to update stock (inventory + sold-out lists)

        loadProducts();
        loadPOSProducts();
        
        

    } catch (error) {

        console.error('Error processing sale:', error);

        showMessage('Error processing sale', 'error');

    }

}



// Generate invoice

function generateInvoice(saleData) {

    const invoiceContent = document.getElementById('invoiceContent');

    const currentDate = new Date();

    
    // Compact thermal invoice content (58/80mm friendly)
    const lines = saleData.items.map(item => {
        const model = item.product_model ? `\nModel: ${item.product_model}` : '';
        const imei = item.imei ? `\nIMEI: ${item.imei}` : '';
        return `
            <tr>
                <td>
                    <div><strong>${item.product_name}</strong></div>
                    ${model ? `<div>${model}</div>` : ''}
                    ${imei ? `<div>${imei}</div>` : ''}
                </td>
                <td style="text-align:center;">${item.quantity}</td>
                <td style="text-align:right;">${formatCurrency(item.unit_price)}</td>
                <td style="text-align:right;">${formatCurrency(item.total_price)}</td>
            </tr>
        `;
    }).join('');
    
    
    invoiceContent.innerHTML = `

        <div style="font-family: monospace; font-size: 12px; width: 260px; margin: 0 auto;">
            <div style="text-align:center; border-bottom: 1px dashed #999; padding-bottom: 6px; margin-bottom: 6px;">
                <div style="font-weight:700;">Abdul Jabbar Mobiles</div>
                <div>Kot jamel</div>
                <div>Contact: 03498884220</div>
                <div>Contact: 03474415098</div>
        </div>
        
        

            <div style="margin-bottom:6px;">
                <div><strong>Invoice:</strong> ${saleData.invoice_number}</div>
                <div><strong>Date:</strong> ${currentDate.toLocaleDateString()} ${currentDate.toLocaleTimeString()}</div>
                <div><strong>Customer:</strong> ${saleData.customer_name}</div>
                ${saleData.customer_cnic ? `<div><strong>CNIC:</strong> ${saleData.customer_cnic}</div>` : ''}
                ${saleData.payment_method ? `<div><strong>Payment:</strong> ${saleData.payment_method}</div>` : ''}
        </div>
        
        

            <table style="width:100%; border-collapse: collapse;">
                <thead>

                    <tr>

                        <th style="text-align:left;">Item</th>
                        <th style="text-align:center;">Qty</th>
                        <th style="text-align:right;">Price</th>
                        <th style="text-align:right;">Total</th>
                    </tr>

                </thead>

                <tbody>

                    ${lines}
                </tbody>

            </table>


            <div style="border-top: 1px dashed #999; margin-top:6px; padding-top:6px;">
                <div style="display:flex; justify-content:space-between;">
                    <span><strong>Total</strong></span>
                    <span><strong>Rs. ${formatCurrency(saleData.total_amount)}</strong></span>
                </div>
                ${(() => {
                    const dEl = document.getElementById('cartDiscountInput');
                    const discount = dEl ? Math.max(0, parseFloat(dEl.value || '0')) : 0;
                    if (discount > 0) {
                        return `<div style=\"display:flex; justify-content:space-between;\"><span>Discount</span><span>Rs. ${formatCurrency(discount)}</span></div>`;
                    }
                    return '';
                })()}
            </div>
        
        

            <div style="text-align:center; margin-top:8px;">
                <div>Thank you for your business!</div>
                <div style="color:#777;">Made in Pakistan 🇵🇰</div>
                <div style="color:#777;">Developed by S.Tech</div>
            </div>
        </div>
        
    `;

    
    
    document.getElementById('invoiceModal').classList.add('active');

}

// Open a sale invoice from Khata ledger by sale_id
async function openKhataSaleInvoice(saleId) {
    try {
        const ipc = await awaitIPC();
        const sale = await ipc.invoke('get-sale-by-id', saleId);
        if (!sale) { showMessage('Sale not found', 'error'); return; }
        // Normalize fields expected by generateInvoice
        const saleData = {
            invoice_number: sale.invoice_number,
            customer_name: sale.customer_name || 'Khata Customer',
            customer_cnic: sale.customer_cnic || '',
            total_amount: sale.total_amount,
            items: sale.items || []
        };
        generateInvoice(saleData);
        openInvoiceModal();
    } catch (e) {
        console.error('Failed to open khata sale invoice', e);
        showMessage('Failed to open khata sale invoice', 'error');
    }
}

// Print a payment receipt from khata ledger
async function printKhataPaymentReceipt(entryId) {
    try {
        const ipc = await awaitIPC();
        const data = await ipc.invoke('get-khata-payment-receipt', entryId);
        if (!data || !data.customer || !data.payment) { showMessage('Payment not found', 'error'); return; }
        const { customer, payment } = data;
        const receipt = {
            invoice_number: `KPAY-${payment.id}`,
            customer_name: customer.name || 'Customer',
            customer_cnic: customer.cnic || '',
            payment_method: payment.payment_method || 'Cash',
            total_amount: payment.amount,
            items: [ { product_name: 'Khata Payment', product_model: null, quantity: 1, unit_price: payment.amount, total_price: payment.amount } ]
        };
        generateInvoice(receipt);
        // Append remaining balance info
        const info = document.createElement('div');
        info.style.marginTop = '6px';
        info.style.textAlign = 'right';
        info.innerHTML = `<div><strong>Remaining Balance:</strong> Rs. ${formatCurrency(customer.balance)}</div>`;
        const container = document.querySelector('#invoiceContent > div');
        if (container) container.appendChild(info);
        openInvoiceModal();
    } catch (e) {
        console.error('Failed to print payment receipt', e);
        showMessage('Failed to print payment receipt', 'error');
    }
}



// Print invoice

function printInvoice() {

    window.print();

}



// Close invoice modal

function closeInvoiceModal() {

    document.getElementById('invoiceModal').classList.remove('active');

}



// Load sales history

async function loadSalesHistory(date) {

    const selectedDate = date || document.getElementById('salesDate').value;

    
    
    try {

        const ipc = await awaitIPC();
        const [sales, summary] = await Promise.all([

            ipc.invoke('get-daily-sales', selectedDate),
            ipc.invoke('get-sales-summary', selectedDate)
        ]);

        
        
        displaySalesSummary(summary);

        displaySalesHistory(sales);
        
        

    } catch (error) {

        console.error('Error loading sales history:', error);

        showMessage('Error loading sales history', 'error');

    }

}

// Load monthly sales history
async function loadMonthlySalesHistory() {
    const monthEl = document.getElementById('salesMonth');
    const ym = monthEl && monthEl.value ? monthEl.value : new Date().toISOString().slice(0,7);
    try {
        const ipc = await awaitIPC();
        const sales = await ipc.invoke('get-monthly-sales', ym);
        // Reuse the same table renderer
        displaySalesHistory(sales);
        // Basic summary
        const total = (sales||[]).reduce((s, r) => s + (r.total_amount||0), 0);
        displaySalesSummary({ total_sales: (sales||[]).length, total_revenue: total, average_sale: (sales&&sales.length)?(total/sales.length):0 });
    } catch (e) {
        console.error('Error loading monthly sales', e);
        showMessage('Error loading monthly sales', 'error');
    }
}



// Display sales summary

function displaySalesSummary(summary) {

    const container = document.getElementById('salesSummary');

    
    
    container.innerHTML = `

        <div class="summary-card">

            <h4>Total Sales</h4>

            <div class="summary-value">${summary.total_sales || 0}</div>

        </div>

        <div class="summary-card">

            <h4>Total Revenue</h4>

            <div class="summary-value">Rs. ${formatCurrency(summary.total_revenue || 0)}</div>

        </div>

        <div class="summary-card">

            <h4>Average Sale</h4>

            <div class="summary-value">Rs. ${formatCurrency(summary.average_sale || 0)}</div>

        </div>

    `;

}



// Display sales history

function displaySalesHistory(sales) {

    const tbody = document.getElementById('salesTableBody');

    
    
    if (sales.length === 0) {

        tbody.innerHTML = '<tr><td colspan="7" class="text-center">No sales found for this date</td></tr>';

        return;

    }

    
    
    tbody.innerHTML = sales.map(sale => `

        <tr>

            <td><strong>${sale.invoice_number}</strong></td>

            <td>${new Date(sale.sale_date).toLocaleTimeString()}</td>

            <td>

                <div>${sale.customer_name}</div>

                ${sale.customer_phone ? `<small style="color: #7f8c8d;">Phone: ${sale.customer_phone}</small>` : ''}

                ${sale.customer_cnic ? `<small style="color: #7f8c8d;">CNIC: ${sale.customer_cnic}</small>` : ''}

            </td>

            <td style="max-width: 200px;">

                <small>${(sale.items||'').toString()}</small>

            </td>

            <td><span class="badge">${sale.payment_method}</span></td>

            <td class="currency"><strong>Rs. ${formatCurrency(sale.total_amount)}</strong></td>

            <td>

                <button class="btn btn-sm btn-secondary" onclick="viewSaleDetails(${sale.id})" style="padding: 5px 10px;">View</button>

            </td>

        </tr>

    `).join('');

}



// View sale details (placeholder)

function viewSaleDetails(saleId) {
    // Avoid unhandled promise rejection bubbling; run and catch inside
    (async () => {
        try {
            const ipc = await awaitIPC();
            const sale = await ipc.invoke('get-sale-by-id', saleId);
            if (!sale) { showMessage('Sale not found', 'error'); return; }
            // Render invoice for this sale and open modal
            const data = {
                invoice_number: sale.invoice_number,
                customer_name: sale.customer_name || 'Walk-in Customer',
                customer_cnic: sale.customer_cnic || '',
                payment_method: sale.payment_method || '',
                total_amount: sale.total_amount,
                items: (sale.items || []).map(i => ({
                    product_name: i.product_name || i.name,
                    product_model: i.product_model || i.model || null,
                    quantity: i.quantity,
                    unit_price: i.unit_price,
                    total_price: i.total_price,
                    imei: i.imei || null
                }))
            };
            generateInvoice(data);
            openInvoiceModal();
        } catch (e) {
            // Log quietly to console, but do not show error toast if invoice rendered
            try { console.debug('Sale details error (non-blocking):', e && e.message ? e.message : e); } catch(_) {}
        }
    })();

}


// =====================
// KHATA (Customer Credit)
// =====================

let khataCustomers = [];
let selectedCustomerId = null;

async function loadCustomers() {
    try {
        const ipc = getIPC();
        if (!ipc) { setTimeout(loadCustomers, 150); return; }
        khataCustomers = await ipc.invoke('get-customers');
        renderCustomersTable(khataCustomers);
        // Also populate POS selector if payment method is Khata
        populateKhataCustomerSelect(khataCustomers);
        // Show statistics automatically
        showKhataStatistics();
    } catch (e) {
        console.error('Failed to load customers', e);
    }
}

function filterCustomers() {
    const searchTerm = document.getElementById('customerSearch').value.toLowerCase();
    const filteredCustomers = khataCustomers.filter(customer => 
        customer.name.toLowerCase().includes(searchTerm) ||
        (customer.phone && customer.phone.toLowerCase().includes(searchTerm)) ||
        (customer.address && customer.address.toLowerCase().includes(searchTerm))
    );
    renderCustomersTable(filteredCustomers);
}

function clearCustomerSearch() {
    document.getElementById('customerSearch').value = '';
    renderCustomersTable(khataCustomers);
}

function exportKhataData() {
    if (!khataCustomers || khataCustomers.length === 0) {
        showMessage('No customer data to export', 'error');
        return;
    }
    
    // Create CSV content
    const headers = ['Name', 'Phone', 'Address', 'Balance', 'Last Updated'];
    const csvContent = [
        headers.join(','),
        ...khataCustomers.map(customer => [
            `"${customer.name || ''}"`,
            `"${customer.phone || ''}"`,
            `"${customer.address || ''}"`,
            customer.balance || 0,
            customer.updated_at ? new Date(customer.updated_at).toLocaleDateString() : ''
        ].join(','))
    ].join('\n');
    
    // Create and download file
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    const url = URL.createObjectURL(blob);
    link.setAttribute('href', url);
    link.setAttribute('download', `khata_customers_${new Date().toISOString().split('T')[0]}.csv`);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    
    showMessage('Khata data exported successfully', 'success');
}

function showKhataStatistics() {
    if (!khataCustomers || khataCustomers.length === 0) {
        showMessage('No customer data available', 'error');
        return;
    }
    
    const totalCustomers = khataCustomers.length;
    const totalBalance = khataCustomers.reduce((sum, c) => sum + (c.balance || 0), 0);
    const customersWithBalance = khataCustomers.filter(c => (c.balance || 0) > 0).length;
    const averageBalance = totalBalance / totalCustomers;
    
    const stats = `
        <div class="stats-container">
            <h3>Khata Statistics</h3>
            <div class="stats-grid">
                <div class="stat-item">
                    <div class="stat-value">${totalCustomers}</div>
                    <div class="stat-label">Total Customers</div>
                </div>
                <div class="stat-item">
                    <div class="stat-value">Rs. ${formatCurrency(totalBalance)}</div>
                    <div class="stat-label">Total Outstanding</div>
                </div>
                <div class="stat-item">
                    <div class="stat-value">${customersWithBalance}</div>
                    <div class="stat-label">With Balance</div>
                </div>
                <div class="stat-item">
                    <div class="stat-value">Rs. ${formatCurrency(averageBalance)}</div>
                    <div class="stat-label">Average Balance</div>
                </div>
            </div>
        </div>
    `;
    
    // Show in a modal or replace content
    const statsContainer = document.getElementById('khataStats');
    if (statsContainer) {
        statsContainer.innerHTML = stats;
    } else {
        // Create temporary display
        showMessage(`Total Customers: ${totalCustomers} | Total Outstanding: Rs. ${formatCurrency(totalBalance)} | With Balance: ${customersWithBalance}`, 'info');
    }
}

function bulkUpdateCustomerBalances() {
    openGenericInputModal(
        'Bulk Update Customer Balances',
        'Choose action:',
        '1, 2, or 3',
        '1. Deduct amount from all customers with balance\n2. Set all balances to zero\n3. Adjust all balances by percentage',
        '',
        function(action) {
            if (!action) return;
            
            switch(action) {
                case '1':
                    bulkDeductAmount();
                    break;
                case '2':
                    bulkSetZeroBalance();
                    break;
                case '3':
                    bulkPercentageAdjustment();
                    break;
                default:
                    showMessage('Invalid action selected', 'error');
            }
        }
    );
}

function bulkDeductAmount() {
    const customersWithBalance = khataCustomers.filter(c => (c.balance || 0) > 0);
    if (customersWithBalance.length === 0) {
        showMessage('No customers with outstanding balance', 'info');
        return;
    }
    
    openGenericInputModal(
        'Bulk Deduct Amount',
        'Enter amount to deduct:',
        'Enter amount to deduct from all customers with balance',
        'Enter a positive number',
        '',
        function(inputValue) {
            const updateAmount = parseFloat(inputValue);
            if (isNaN(updateAmount) || updateAmount <= 0) {
                showMessage('Please enter a valid positive amount', 'error');
                return;
            }
            
            if (!confirm(`This will deduct Rs. ${formatCurrency(updateAmount)} from ${customersWithBalance.length} customers. Continue?`)) {
                return;
            }
            
            bulkUpdateBalances(customersWithBalance, 'deduct', updateAmount);
        }
    );
}

function bulkSetZeroBalance() {
    const customersWithBalance = khataCustomers.filter(c => (c.balance || 0) > 0);
    if (customersWithBalance.length === 0) {
        showMessage('No customers with outstanding balance', 'info');
        return;
    }
    
    if (!confirm(`This will set balance to zero for ${customersWithBalance.length} customers. Continue?`)) {
        return;
    }
    
    bulkUpdateBalances(customersWithBalance, 'set', 0);
}

function bulkPercentageAdjustment() {
    openGenericInputModal(
        'Bulk Percentage Adjustment',
        'Enter percentage adjustment:',
        'e.g., 10 for 10% increase, -10 for 10% decrease',
        'Enter a number (positive for increase, negative for decrease)',
        '',
        function(inputValue) {
            const percentage = parseFloat(inputValue);
            if (isNaN(percentage)) {
                showMessage('Please enter a valid percentage', 'error');
                return;
            }
            
            if (!confirm(`This will adjust all customer balances by ${percentage}%. Continue?`)) {
                return;
            }
            
            bulkUpdateBalances(khataCustomers, 'percentage', percentage);
        }
    );
}

async function bulkUpdateBalances(customers, operation, value) {
    try {
        const ipc = await awaitIPC();
        if (!ipc) return;
        
        let updatedCount = 0;
        
        for (const customer of customers) {
            let newBalance = customer.balance || 0;
            
            switch(operation) {
                case 'deduct':
                    newBalance = Math.max(0, newBalance - value);
                    break;
                case 'set':
                    newBalance = value;
                    break;
                case 'percentage':
                    newBalance = newBalance * (1 + value / 100);
                    break;
            }
            
            // Update customer balance
            await ipc.invoke('update-customer', {
                id: parseInt(customer.id),
                customer: { 
                    name: customer.name, 
                    phone: customer.phone, 
                    address: customer.address, 
                    balance: newBalance 
                }
            });
            
            updatedCount++;
        }
        
        showMessage(`${updatedCount} customer balances updated successfully`, 'success');
        
        // Refresh customer data
        await loadCustomers();
        
        // Clear selected customer if it was updated
        if (selectedCustomerId) {
            selectedCustomerId = null;
            document.getElementById('ledgerTitle').textContent = 'Ledger';
            document.getElementById('ledgerList').innerHTML = '<p style="text-align:center; color:#666;">Select a customer to view ledger</p>';
            const ledgerActions = document.querySelector('.ledger-actions');
            if (ledgerActions) {
                ledgerActions.style.display = 'none';
            }
        }
        
    } catch (error) {
        console.error('Error in bulk update:', error);
        showMessage('Error updating customer balances: ' + error.message, 'error');
    }
}

function importKhataData() {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.csv,.txt';
    input.onchange = function(e) {
        const file = e.target.files[0];
        if (file) {
            const reader = new FileReader();
            reader.onload = function(e) {
                try {
                    const csvData = e.target.result;
                    const lines = csvData.split('\n');
                    const headers = lines[0].split(',');
                    
                    // Basic CSV parsing (can be enhanced)
                    showMessage(`CSV file loaded with ${lines.length - 1} rows. Import functionality requires backend implementation.`, 'info');
                } catch (error) {
                    showMessage('Error reading CSV file: ' + error.message, 'error');
                }
            };
            reader.readAsText(file);
        }
    };
    input.click();
}

function updateCustomerBalance(customerId, customerName) {
    openUpdateBalanceModal(customerId);
}

async function updateCustomerBalanceInDatabase(customerId, newBalance) {
    try {
        const ipc = await awaitIPC();
        if (!ipc) return;
        
        // Get current customer data
        const customer = khataCustomers.find(c => c.id === customerId);
        if (!customer) {
            showMessage('Customer not found', 'error');
            return;
        }
        
        // Update customer with new balance
        await ipc.invoke('update-customer', {
            id: parseInt(customerId),
            customer: { 
                name: customer.name, 
                phone: customer.phone, 
                address: customer.address, 
                balance: newBalance 
            }
        });
        
        showMessage('Customer balance updated successfully', 'success');
        
        // Refresh customer data
        await loadCustomers();
        
        // If this customer's ledger is currently viewed, refresh it
        if (selectedCustomerId === customerId) {
            await viewCustomerLedger(customerId, customer.name);
        }
        
    } catch (error) {
        console.error('Error updating customer balance:', error);
        showMessage('Error updating customer balance: ' + error.message, 'error');
    }
}

function quickAdjustBalance(customerId, customerName, currentBalance) {
    openGenericInputModal(
        `Adjust Balance - ${customerName}`,
        'Enter balance adjustment:',
        'e.g., +100 or -50',
        `Current: Rs. ${formatCurrency(currentBalance)}\nUse + for credit, - for debit\nExample: +100 or -50`,
        '0',
        function(adjustment) {
            if (!adjustment || adjustment.trim() === '') return;
            
            const adjustmentValue = parseFloat(adjustment);
            if (isNaN(adjustmentValue)) {
                showMessage('Please enter a valid number', 'error');
                return;
            }
            
            const newBalance = currentBalance + adjustmentValue;
            
            if (newBalance < 0) {
                if (!confirm(`This will result in a negative balance (Rs. ${formatCurrency(newBalance)}). Continue?`)) {
                    return;
                }
            }
            
            if (confirm(`Adjust ${customerName}'s balance from Rs. ${formatCurrency(currentBalance)} to Rs. ${formatCurrency(newBalance)}?\n\nAdjustment: ${adjustmentValue > 0 ? '+' : ''}${adjustmentValue}`)) {
                updateCustomerBalanceInDatabase(customerId, newBalance);
            }
        }
    );
}

function renderCustomersTable(customers) {
    const tbody = document.getElementById('customersTable');
    if (!tbody) return;
    if (!customers || customers.length === 0) {
        tbody.innerHTML = '<tr><td colspan="5" class="text-center">No customers yet</td></tr>';
        return;
    }
    tbody.innerHTML = customers.map(c => `
        <tr>
            <td>${c.name}</td>
            <td>${c.phone || ''}</td>
            <td>${c.address || ''}</td>
            <td class="currency">Rs. ${formatCurrency(c.balance || 0)}</td>
            <td>
                <button class="btn btn-sm btn-secondary" onclick="viewCustomerLedger(${c.id}, '${(c.name || '').replace(/'/g, "\\'")}')">View Ledger</button>
                <button class="btn btn-sm btn-primary" onclick="openAddCustomerModal(${c.id})">✏️ Edit</button>
                <button class="btn btn-sm btn-warning" onclick="updateCustomerBalance(${c.id}, '${(c.name || '').replace(/'/g, "\\'")}')">💰 Balance</button>
                <button class="btn btn-sm btn-info" onclick="quickAdjustBalance(${c.id}, '${(c.name || '').replace(/'/g, "\\'")}', ${c.balance || 0})">⚡ Quick</button>
                <button class="btn btn-sm btn-danger" onclick="deleteCustomer(${c.id}, '${(c.name || '').replace(/'/g, "\\'")}')">🗑️ Delete</button>
            </td>
        </tr>
    `).join('');
}

async function viewCustomerLedger(customerId, name) {
    selectedCustomerId = customerId;
    document.getElementById('ledgerTitle').textContent = `Ledger - ${name}`;
    
    // Show ledger actions
    const ledgerActions = document.querySelector('.ledger-actions');
    if (ledgerActions) {
        ledgerActions.style.display = 'flex';
    }
    
    try {
        const ipc = getIPC();
        if (!ipc) { setTimeout(() => viewCustomerLedger(customerId, name), 150); return; }
        const ledger = await ipc.invoke('get-customer-ledger', customerId);
        const list = document.getElementById('ledgerList');
        if (!ledger || ledger.length === 0) {
            list.innerHTML = '<p class="text-center">No ledger entries</p>';
            return;
        }
        list.innerHTML = ledger.map(row => `
            <div class="ledger-row">
                <div class="ledger-info">
                    <div class="ledger-main">
                        <strong>${row.type === 'sale' ? 'Sale' : 'Payment'}</strong>
                        ${row.invoice_number ? ` - Invoice ${row.invoice_number}` : ''}
                    </div>
                    <div class="ledger-date">${new Date(row.created_at).toLocaleString()}</div>
                    <div class="ledger-amount ${row.type === 'sale' ? 'text-danger' : 'text-success'}">
                        ${row.type === 'sale' ? '+' : '-'} Rs. ${formatCurrency(row.amount)}
                    </div>
                    <div class="ledger-note">${row.note || ''}</div>
                    ${row.type === 'sale' && row.sale_id ? `<div class="ledger-link"><button class="btn btn-sm btn-primary" onclick="openKhataSaleInvoice(${row.sale_id})">🧾 View Sale Invoice</button></div>` : ''}
                    ${row.type === 'payment' ? `<div class="ledger-link"><button class="btn btn-sm btn-secondary" onclick="printKhataPaymentReceipt(${row.id})">🖨️ Print Payment Receipt</button></div>` : ''}
                </div>
                <div class="ledger-actions-buttons">
                    <button class="btn btn-sm btn-primary" onclick="editLedgerEntry(${row.id}, ${row.amount}, '${(row.note || '').replace(/'/g, "\'")}', '${row.type}')">
                        ✏️ Edit
                    </button>
                    <button class="btn btn-sm btn-danger" onclick="deleteLedgerEntry(${row.id})">
                        🗑️ Delete
                    </button>
                </div>
            </div>
        `).join('');
    } catch (e) {
        console.error('Failed to load ledger', e);
    }
}

async function addKhataPayment() {
    const amountEl = document.getElementById('paymentAmount');
    const methodEl = document.getElementById('paymentMethodKhata');
    const noteEl = document.getElementById('paymentNote');
    const amount = parseFloat(amountEl.value || '0');
    if (!selectedCustomerId) { showMessage('Select a customer first', 'error'); return; }
    if (!(amount > 0)) { showMessage('Enter a valid payment amount', 'error'); return; }
    try {
        const ipc = getIPC();
        if (!ipc) { showMessage('IPC not ready. Please try again.', 'error'); return; }
        const result = await ipc.invoke('add-khata-payment', { customer_id: selectedCustomerId, amount, note: noteEl.value || null, payment_method: (methodEl && methodEl.value) || 'Cash' });
        // Refresh both customer list (for balances) and ledger
        await loadCustomers();
        await viewCustomerLedger(selectedCustomerId, (khataCustomers.find(c => c.id === selectedCustomerId) || {}).name || 'Customer');
        amountEl.value = '';
        if (methodEl) methodEl.value = 'Cash';
        noteEl.value = '';
        // Generate a simple payment receipt with remaining balance
        if (result && result.customer && result.payment) {
            const receipt = {
                invoice_number: `KPAY-${result.payment.id}`,
                customer_name: (khataCustomers.find(c => c.id === selectedCustomerId) || {}).name || 'Customer',
                customer_cnic: (khataCustomers.find(c => c.id === selectedCustomerId) || {}).cnic || '',
                payment_method: result.payment.payment_method || 'Cash',
                total_amount: result.payment.amount, // show paid amount as total for receipt line
                items: [
                    { product_name: 'Khata Payment', product_model: null, quantity: 1, unit_price: result.payment.amount, total_price: result.payment.amount }
                ]
            };
            generateInvoice(receipt);
            // Append remaining balance info under totals
            const info = document.createElement('div');
            info.style.marginTop = '6px';
            info.style.textAlign = 'right';
            info.innerHTML = `<div><strong>Remaining Balance:</strong> Rs. ${formatCurrency(result.customer.balance)}</div>`;
            const container = document.querySelector('#invoiceContent > div');
            if (container) container.appendChild(info);
            openInvoiceModal();
        }
        showMessage('Payment recorded and receipt generated', 'success');
    } catch (e) {
        console.error('Failed to record payment', e);
        showMessage('Failed to record payment', 'error');
    }
}

function openAddCustomerModal() {
    document.getElementById('addCustomerModal').classList.add('active');
}
function closeAddCustomerModal() {
    document.getElementById('addCustomerModal').classList.remove('active');
}
async function saveNewCustomer() {
    const name = document.getElementById('customerNameInput').value.trim();
    const phone = document.getElementById('customerPhoneInput').value.trim();
    const address = document.getElementById('customerAddressInput').value.trim();
    if (!name) { showMessage('Name is required', 'error'); return; }
    try {
        const ipc = getIPC();
        if (!ipc) { showMessage('IPC not ready. Please try again.', 'error'); return; }
        await ipc.invoke('add-customer', { name, phone, address });
        closeAddCustomerModal();
        await loadCustomers();
        showMessage('Customer added', 'success');
    } catch (e) {
        console.error('Failed to add customer', e);
        showMessage('Failed to add customer', 'error');
    }
}

function onPaymentMethodChange() {
    const method = document.getElementById('paymentMethod').value;
    if (String(method).toLowerCase() === 'khata') {
        showKhataControls();
        loadCustomers();
    } else {
        hideKhataControls();
    }
}

function showKhataControls() {
    const sel = document.getElementById('khataCustomerSelect');
    const btn = document.getElementById('addKhataCustomerBtn');
    if (sel) sel.style.display = '';
    if (btn) btn.style.display = '';
}
function hideKhataControls() {
    const sel = document.getElementById('khataCustomerSelect');
    const btn = document.getElementById('addKhataCustomerBtn');
    if (sel) sel.style.display = 'none';
    if (btn) btn.style.display = 'none';
}
function populateKhataCustomerSelect(customers) {
    const sel = document.getElementById('khataCustomerSelect');
    if (!sel) return;
    sel.innerHTML = `<option value="">Select Customer</option>` +
        (customers || []).map(c => `<option value="${c.id}">${c.name} (Rs. ${formatCurrency(c.balance || 0)})</option>`).join('');
}

// Enhanced Khata functions
async function editCustomer(customerId) {
    openAddCustomerModal(customerId);
}

async function deleteCustomer(customerId, customerName) {
    if (!confirm(`Are you sure you want to delete customer "${customerName}"? This action cannot be undone.`)) {
        return;
    }
    
    const ipc = await awaitIPC();
    if (!ipc) return;
    
    try {
        await ipc.invoke('delete-customer', customerId);
        showMessage('Customer deleted successfully', 'success');
        await loadCustomers();
        
        // If this was the selected customer, clear the ledger view
        if (selectedCustomerId === customerId) {
            selectedCustomerId = null;
            document.getElementById('ledgerTitle').textContent = 'Ledger';
            document.getElementById('ledgerList').innerHTML = '<p style="text-align:center; color:#666;">Select a customer to view ledger</p>';
            document.querySelector('.ledger-actions').style.display = 'none';
        }
    } catch (error) {
        console.error('Error deleting customer:', error);
        showMessage('Error deleting customer: ' + error.message, 'error');
    }
}

function editLedgerEntry(entryId, amount, note, type) {
    const modal = document.getElementById('editLedgerModal');
    const editId = document.getElementById('editLedgerId');
    const amountInput = document.getElementById('editLedgerAmount');
    const noteInput = document.getElementById('editLedgerNote');
    const typeInput = document.getElementById('editLedgerType');
    
    editId.value = entryId;
    amountInput.value = amount;
    noteInput.value = note;
    typeInput.value = type;
    
    modal.classList.add('active');
}

function closeEditLedgerModal() {
    document.getElementById('editLedgerModal').classList.remove('active');
}

async function saveLedgerEntry() {
    const entryId = document.getElementById('editLedgerId').value;
    const amount = parseFloat(document.getElementById('editLedgerAmount').value);
    const note = document.getElementById('editLedgerNote').value.trim();
    
    if (!amount || amount <= 0) {
        showMessage('Please enter a valid amount', 'error');
        return;
    }
    
    const ipc = await awaitIPC();
    if (!ipc) return;
    
    try {
        await ipc.invoke('update-ledger-entry', {
            id: parseInt(entryId),
            updates: { amount, note }
        });
        
        closeEditLedgerModal();
        
        // Refresh ledger view
        if (selectedCustomerId) {
            await viewCustomerLedger(selectedCustomerId, (khataCustomers.find(c => c.id === selectedCustomerId) || {}).name || 'Customer');
        }
        
        showMessage('Ledger entry updated successfully', 'success');
    } catch (error) {
        console.error('Error updating ledger entry:', error);
        showMessage('Error updating ledger entry: ' + error.message, 'error');
    }
}

async function deleteLedgerEntry(entryId) {
    if (!confirm('Are you sure you want to delete this ledger entry? This action cannot be undone.')) {
        return;
    }
    
    const ipc = await awaitIPC();
    if (!ipc) return;
    
    try {
        await ipc.invoke('delete-ledger-entry', entryId);
        
        // Refresh ledger view
        if (selectedCustomerId) {
            await viewCustomerLedger(selectedCustomerId, (khataCustomers.find(c => c.id === selectedCustomerId) || {}).name || 'Customer');
        }
        
        showMessage('Ledger entry deleted successfully', 'success');
    } catch (error) {
        console.error('Error deleting ledger entry:', error);
        showMessage('Error deleting ledger entry: ' + error.message, 'error');
    }
}

async function refreshKhataData() {
    await loadCustomers();
    if (selectedCustomerId) {
        const customer = khataCustomers.find(c => c.id === selectedCustomerId);
        if (customer) {
            await viewCustomerLedger(selectedCustomerId, customer.name);
        }
    }
    showMessage('Khata data refreshed', 'success');
}

// Enhanced customer modal functions
function openUpdateBalanceModal(customerId) {
    const customer = khataCustomers.find(c => c.id === customerId);
    if (!customer) return;
    
    const modal = document.getElementById('updateBalanceModal');
    const customerNameSpan = document.getElementById('updateBalanceCustomerName');
    const currentBalanceSpan = document.getElementById('currentBalance');
    const newBalanceInput = document.getElementById('newBalanceInput');
    const editId = document.getElementById('updateBalanceCustomerId');
    
    customerNameSpan.textContent = customer.name;
    currentBalanceSpan.textContent = `Rs. ${formatCurrency(customer.balance || 0)}`;
    newBalanceInput.value = customer.balance || 0;
    editId.value = customerId;
    
    modal.classList.add('active');
}

function closeUpdateBalanceModal() {
    document.getElementById('updateBalanceModal').classList.remove('active');
}

async function saveUpdatedBalance() {
    const customerId = document.getElementById('updateBalanceCustomerId').value;
    const newBalance = parseFloat(document.getElementById('newBalanceInput').value) || 0;
    
    if (newBalance < 0) {
        showMessage('Balance cannot be negative', 'error');
        return;
    }
    
    const ipc = await awaitIPC();
    if (!ipc) return;
    
    try {
        await ipc.invoke('update-customer', {
            id: parseInt(customerId),
            customer: { 
                name: khataCustomers.find(c => c.id === parseInt(customerId))?.name || '',
                phone: khataCustomers.find(c => c.id === parseInt(customerId))?.phone || '',
                address: khataCustomers.find(c => c.id === parseInt(customerId))?.address || '',
                balance: newBalance
            }
        });
        
        showMessage('Customer balance updated successfully', 'success');
        closeUpdateBalanceModal();
        await loadCustomers();
    } catch (error) {
        console.error('Error updating customer balance:', error);
        showMessage('Error updating customer balance: ' + error.message, 'error');
    }
}

function openAddCustomerModal(customerId = null) {
    const modal = document.getElementById('addCustomerModal');
    const title = document.getElementById('customerModalTitle');
    const editId = document.getElementById('editCustomerId');
    const nameInput = document.getElementById('customerNameInput');
    const phoneInput = document.getElementById('customerPhoneInput');
    const addressInput = document.getElementById('customerAddressInput');
    const cnicInput = document.getElementById('customerCnicInput');
    const balanceRow = document.getElementById('balanceRow');
    const balanceInput = document.getElementById('customerBalanceInput');
    
    if (customerId) {
        // Edit mode
        title.textContent = 'Edit Customer';
        editId.value = customerId;
        const customer = khataCustomers.find(c => c.id === customerId);
        if (customer) {
            nameInput.value = customer.name || '';
            phoneInput.value = customer.phone || '';
            cnicInput.value = customer.cnic || '';
            addressInput.value = customer.address || '';
            balanceInput.value = customer.balance || 0;
            balanceRow.style.display = 'flex';
        }
    } else {
        // Add mode
        title.textContent = 'Add Customer';
        editId.value = '';
        nameInput.value = '';
        phoneInput.value = '';
        cnicInput.value = '';
        addressInput.value = '';
        balanceInput.value = '0'; // Set default balance to 0
        balanceRow.style.display = 'flex'; // Always show balance field
    }
    
    modal.classList.add('active');
}

function closeAddCustomerModal() {
    document.getElementById('addCustomerModal').classList.remove('active');
}

async function saveCustomer() {
    const editId = document.getElementById('editCustomerId').value;
    const name = document.getElementById('customerNameInput').value.trim();
    const phone = document.getElementById('customerPhoneInput').value.trim();
    const cnic = document.getElementById('customerCnicInput').value.trim();
    const address = document.getElementById('customerAddressInput').value.trim();
    const balance = parseFloat(document.getElementById('customerBalanceInput').value) || 0;
    
    // Enhanced validation
    if (!name) {
        showMessage('Customer name is required', 'error');
        return;
    }
    
    if (name.length < 2) {
        showMessage('Customer name must be at least 2 characters long', 'error');
        return;
    }
    
    if (phone && phone.length < 10) {
        showMessage('Phone number must be at least 10 digits', 'error');
        return;
    }
    
    if (balance < 0) {
        showMessage('Balance cannot be negative', 'error');
        return;
    }
    
    const ipc = await awaitIPC();
    if (!ipc) return;
    
    try {
        if (editId) {
            // Update existing customer
            await ipc.invoke('update-customer', {
                id: parseInt(editId),
                customer: { name, phone, cnic, address, balance }
            });
            showMessage('Customer updated successfully', 'success');
        } else {
            // Add new customer
            await ipc.invoke('add-customer', { name, phone, cnic, address, balance });
            showMessage('Customer added successfully', 'success');
        }
        
        closeAddCustomerModal();
        await loadCustomers();
    } catch (error) {
        console.error('Error saving customer:', error);
        showMessage('Error saving customer: ' + error.message, 'error');
    }
}



// Utility functions

function formatCurrency(amount) {

    return new Intl.NumberFormat('en-PK', {

        minimumFractionDigits: 0,

        maximumFractionDigits: 2

    }).format(amount || 0);

}



// Show message

function showMessage(message, type = 'info') {

    // Create message element

    const messageEl = document.createElement('div');

    messageEl.className = `message message-${type}`;

    messageEl.textContent = message;

    
    
    // Add to top of main content

    const mainContent = document.querySelector('.main-content');

    mainContent.insertBefore(messageEl, mainContent.firstChild);

    
    
    // Remove after 5 seconds

    setTimeout(() => {

        messageEl.remove();

    }, 5000);

    
    
    // Also log to console

    console.log(`${type.toUpperCase()}: ${message}`);

}



// Modal click outside to close

document.addEventListener('click', function(e) {

    if (e.target.classList.contains('modal')) {

        if (e.target.id === 'productModal') {

            closeProductModal();

        } else if (e.target.id === 'invoiceModal') {

            closeInvoiceModal();

        } else if (e.target.id === 'productNotFoundModal') {

            closeProductNotFoundModal();

        } else if (e.target.id === 'imeiInputModal') {

            closeImeiInputModal();

        } else if (e.target.id === 'genericInputModal') {

            closeGenericInputModal();

        }

    }

});



// Keyboard shortcuts

document.addEventListener('keydown', function(e) {

    // ESC to close modals

    const typingTarget = e.target && (e.target.closest('input, textarea, select,[contenteditable="true"]'));
    if (typingTarget) return;

    if (e.key === 'Escape') {

        if (document.getElementById('productModal').classList.contains('active')) {

            closeProductModal();

        } else if (document.getElementById('invoiceModal').classList.contains('active')) {

            closeInvoiceModal();

        } else if (document.getElementById('productNotFoundModal').classList.contains('active')) {

            closeProductNotFoundModal();

        } else if (document.getElementById('imeiInputModal').classList.contains('active')) {

            closeImeiInputModal();

        } else if (document.getElementById('genericInputModal').classList.contains('active')) {

            closeGenericInputModal();

        }

    }

    
    
    // Ctrl+N for new sale

    if (e.ctrlKey && e.key === 'n') {

        e.preventDefault();

        showPage('pos');

    }

    
    
    // Ctrl+P for new product

    if (e.ctrlKey && e.key === 'p') {

        e.preventDefault();

        showPage('products');

        showAddProductForm();

    }

});



// Auto-refresh dashboard data every 30 seconds

setInterval(() => {

    if (document.getElementById('dashboard').classList.contains('active')) {

        loadDashboardData();

    }

}, 30000);



// Barcode Scanning Functionality

let scanner = null;

let isScanning = false;

let currentScanMode = null; // 'product' or 'pos'



// Initialize barcode scanner

function initializeBarcodeScanner() {

    // Check if Quagga is available

    if (typeof Quagga !== 'undefined') {

        Quagga.init({

            inputStream: {

                name: "Live",

                type: "LiveStream",

                target: "#barcodeScanner",

                constraints: {

                    width: 640,

                    height: 480,

                    facingMode: "environment"

                },

            },

            decoder: {

                readers: [

                    "code_128_reader",

                    "ean_reader",

                    "ean_8_reader",

                    "code_39_reader",

                    "code_39_vin_reader",

                    "codabar_reader",

                    "upc_reader",

                    "upc_e_reader",

                    "i2of5_reader"

                ]

            },

            locate: true

        }, function(err) {

            if (err) {

                console.error('Scanner initialization failed:', err);

                updateScannerStatus('Scanner initialization failed. Please check camera permissions.');

                return;

            }

            console.log('Scanner initialized successfully');

            updateScannerStatus('Scanner ready. Click "Start Scanner" to begin.');

        });



        Quagga.onDetected(onBarcodeDetected);

        Quagga.onProcessed(onProcessed);

    } else {

        console.error('Quagga library not loaded');

        updateScannerStatus('Barcode scanner library not available.');

    }

}



// Handle processed frames

function onProcessed(result) {

    if (result) {

        const drawingCanvas = Quagga.canvas.ctx.overlay;

        const drawingCtx = Quagga.canvas.ctx.overlay.getContext('2d');

        
        
        if (result.codeResult && result.codeResult.code) {

            drawingCtx.clearRect(0, 0, drawingCanvas.width, drawingCanvas.height);

            Quagga.ImageDebug.drawPath(result.line, { x: 'x', y: 'y' }, drawingCtx, { color: 'green', lineWidth: 5 });

        }

    }

}



// Handle barcode detection

function onBarcodeDetected(result) {

    const barcode = result.codeResult.code;

    console.log('Barcode detected:', barcode);

    
    
    // Stop scanning after successful detection

    stopScanner();

    
    
    if (currentScanMode === 'product') {

        // Update the barcode input field in product form

        const barcodeInput = document.getElementById('productBarcode');

        if (barcodeInput) {

            barcodeInput.value = barcode;

        }

        
        
        // Close scanner modal

        closeBarcodeScanner();

        
        
        // Show success message

        showMessage(`Barcode scanned: ${barcode}`, 'success');

    } else if (currentScanMode === 'pos') {

        // Handle POS barcode scanning

        handlePOSBarcodeSearch(barcode);

        
        
        // Close scanner modal

        closeBarcodeScanner();

        
        
        // Show success message

        showMessage(`Product found: ${barcode}`, 'success');

    }

}



// Start barcode scanner

function startScanner() {

    if (!scanner && typeof Quagga !== 'undefined') {

        initializeBarcodeScanner();

    }

    
    
    if (typeof Quagga !== 'undefined') {

        try {

            Quagga.start();

            isScanning = true;

            updateScannerStatus('Scanning... Point camera at barcode.');

        } catch (error) {

            console.error('Error starting scanner:', error);

            updateScannerStatus('Error starting scanner. Please try again.');

        }

    }

}



// Stop barcode scanner

function stopScanner() {

    if (typeof Quagga !== 'undefined' && isScanning) {

        try {

            Quagga.stop();

            isScanning = false;

            updateScannerStatus('Scanner stopped.');

        } catch (error) {

            console.log('Scanner already stopped or not initialized');

            isScanning = false;

        }

    }

}



// Update scanner status

function updateScannerStatus(message) {

    const statusElement = document.getElementById('scannerStatus');

    if (statusElement) {

        statusElement.textContent = message;

    }

}



// Update USB scanner status indicators

function updateUSBScannerStatus(status, page = 'pos') {

    const statusDot = document.getElementById(`${page}ScannerStatus`);

    const statusText = document.getElementById(`${page}ScannerStatusText`);

    
    
    if (statusDot && statusText) {

        statusDot.className = 'status-dot';

        
        
        switch (status) {

            case 'ready':

                statusDot.classList.add('ready');

                statusText.textContent = 'USB Scanner: Ready';

                break;

            case 'scanning':

                statusDot.classList.add('scanning');

                statusText.textContent = 'USB Scanner: Scanning...';

                break;

            case 'error':

                statusDot.classList.add('error');

                statusText.textContent = 'USB Scanner: Error';

                break;

            case 'connected':

                statusDot.classList.add('ready');

                statusText.textContent = 'USB Scanner: Connected';

                break;

            case 'disconnected':

                statusDot.classList.add('error');

                statusText.textContent = 'USB Scanner: Disconnected';

                break;

        }

    }

}



// Open barcode scanner modal for product form

function startBarcodeScanner() {

    currentScanMode = 'product';

    
    
    // Set USB HID scan mode

    if (window.electronAPI) {

        window.electronAPI.invoke('set-scan-mode', 'product');

    }

    
    
    // Update scanner status

    updateUSBScannerStatus('scanning', 'product');

    
    
    const modal = document.getElementById('barcodeScannerModal');

    const modalTitle = document.getElementById('scannerModalTitle');

    const modeText = document.getElementById('scannerModeText');

    
    
    modalTitle.textContent = 'Barcode Scanner - Add Product';

    modeText.textContent = 'Scan barcode to add to product information (USB HID scanner active)';

    modal.classList.add('active');

    
    
    // Initialize scanner when modal opens

    setTimeout(() => {

        initializeBarcodeScanner();

    }, 100);

}



// Open barcode scanner modal for POS

function startPOSBarcodeScanner() {

    currentScanMode = 'pos';

    
    
    // Set USB HID scan mode

    if (window.electronAPI) {

        window.electronAPI.invoke('set-scan-mode', 'pos');

    }

    
    
    // Update scanner status

    updateUSBScannerStatus('scanning', 'pos');

    
    
    const modal = document.getElementById('barcodeScannerModal');

    const modalTitle = document.getElementById('scannerModalTitle');

    const modeText = document.getElementById('scannerModeText');

    
    
    modalTitle.textContent = 'Barcode Scanner - POS';

    modeText.textContent = 'Scan barcode to add product to cart (USB HID scanner active)';

    modal.classList.add('active');

    
    
    // Initialize scanner when modal opens

    setTimeout(() => {

        initializeBarcodeScanner();

    }, 100);

}



// Close barcode scanner modal

function closeBarcodeScanner() {

    const modal = document.getElementById('barcodeScannerModal');

    modal.classList.remove('active');

    stopScanner();

    currentScanMode = null;

    
    
    // Clear USB HID scan mode

    if (window.electronAPI) {

        window.electronAPI.invoke('clear-scan-mode');

    }

    
    
    // Update scanner status

    updateUSBScannerStatus('ready', 'pos');

    updateUSBScannerStatus('ready', 'product');

}



// Handle POS barcode search (manual entry or scanned)

function handlePOSBarcodeSearch(barcode) {

    if (!barcode || barcode.trim() === '') return;

    
    
    // Search for product by barcode

    window.electronAPI.invoke('find-product-by-barcode', barcode.trim())

        .then(product => {

            if (product) {

                // Add product to cart

                addToCart(product.id);

                showMessage(`Product found: ${product.name}`, 'success');

                
                
                // Clear barcode input

                const barcodeInput = document.getElementById('posBarcodeSearch');

                if (barcodeInput) {

                    barcodeInput.value = '';

                }

            } else {

                // Product not found - show modal with option to add

                showProductNotFoundModal(barcode.trim());

            }

        })

        .catch(err => {

            console.error('Error searching product by barcode:', err);

            showMessage('Error searching product', 'error');

        });

}



// Show product not found modal

function showProductNotFoundModal(barcode) {

    document.getElementById('scannedBarcode').textContent = barcode;

    document.getElementById('productNotFoundModal').classList.add('active');

}



// Close product not found modal

function closeProductNotFoundModal() {

    document.getElementById('productNotFoundModal').classList.remove('active');

}

// Open IMEI input modal
function openImeiInputModal(productId, productName) {
    const modal = document.getElementById('imeiInputModal');
    const title = document.getElementById('imeiModalTitle');
    const productIdInput = document.getElementById('imeiProductId');
    const imeiInput = document.getElementById('imeiInput');
    
    title.textContent = `Enter IMEI for ${productName}`;
    productIdInput.value = productId;
    imeiInput.value = '';
    
    modal.classList.add('active');
    imeiInput.focus();
}

// Close IMEI input modal
function closeImeiInputModal() {
    document.getElementById('imeiInputModal').classList.remove('active');
}

// Confirm IMEI input and add to cart
function confirmImeiInput() {
    const productId = parseInt(document.getElementById('imeiProductId').value);
    const imei = document.getElementById('imeiInput').value.trim();
    
    closeImeiInputModal();
    addToCartWithImei(productId, imei || null);
}

// Generic input modal functions
let genericInputCallback = null;

function openGenericInputModal(title, label, placeholder, help, defaultValue, callback) {
    const modal = document.getElementById('genericInputModal');
    const titleEl = document.getElementById('genericInputTitle');
    const labelEl = document.getElementById('genericInputLabelText');
    const inputEl = document.getElementById('genericInput');
    const helpEl = document.getElementById('genericInputHelp');
    
    titleEl.textContent = title;
    labelEl.textContent = label;
    inputEl.placeholder = placeholder;
    inputEl.value = defaultValue || '';
    helpEl.textContent = help || '';
    
    genericInputCallback = callback;
    
    modal.classList.add('active');
    inputEl.focus();
}

function closeGenericInputModal() {
    document.getElementById('genericInputModal').classList.remove('active');
    genericInputCallback = null;
}

function confirmGenericInput() {
    const value = document.getElementById('genericInput').value.trim();
    closeGenericInputModal();
    
    if (genericInputCallback) {
        genericInputCallback(value);
    }
}

// Add new product from scanned barcode

function addNewProductFromBarcode() {

    const barcode = document.getElementById('scannedBarcode').textContent;

    
    
    // Close the modal first

    closeProductNotFoundModal();

    
    
    // Show add product form

    showAddProductForm();

    
    
    // Pre-fill the first barcode field

    setTimeout(() => {

        const firstBarcodeInput = document.querySelector('.barcode-entry .barcode-input');

        if (firstBarcodeInput) {

            firstBarcodeInput.value = barcode;

            firstBarcodeInput.focus();

        }

    }, 100);

}



// Add event listener for POS barcode search

document.addEventListener('DOMContentLoaded', function() {

    const posBarcodeInput = document.getElementById('posBarcodeSearch');

    if (posBarcodeInput) {

        posBarcodeInput.addEventListener('keypress', function(e) {

            if (e.key === 'Enter') {

                handlePOSBarcodeSearch(this.value);

            }

        });

    }

    
    
    // Add keyboard shortcuts

    document.addEventListener('keydown', function(e) {
        // Ignore shortcuts while typing in inputs/contenteditable
        const typingTarget = e.target && (e.target.closest('input, textarea, select,[contenteditable="true"]'));
        if (typingTarget) return;

        // Ctrl+B for barcode scanning in POS

        if (e.ctrlKey && e.key === 'b' && document.getElementById('pos').classList.contains('active')) {

            e.preventDefault();

            startPOSBarcodeScanner();

        }

        
        
        // Ctrl+P for barcode scanning in products

        if (e.ctrlKey && e.key === 'p' && document.getElementById('products').classList.contains('active')) {

            e.preventDefault();

            if (document.getElementById('productModal').classList.contains('active')) {

                startBarcodeScanner();

            }

        }

    });

});



// Setup USB HID barcode scanner

function setupUSBHIDBarcodeScanner() {

    // Listen for barcode events from main process (USB HID scanner)

    if (window.electronAPI) {

        window.electronAPI.on('barcode-scanned', (data) => {

            if (window.BarcodeHandler && typeof window.BarcodeHandler.handleScannedBarcode === 'function') {
                window.BarcodeHandler.handleScannedBarcode(data.barcode);
            } else {
                handleUSBHIDBarcode(data.barcode, data.mode);
            }
        });

    }

    
    
    // Also listen for keyboard events that might be from USB HID scanner

    document.addEventListener('keydown', function(e) {
        // If the user is typing in any input/textarea/select/contenteditable, do not treat as barcode
        const isTypingTarget = e.target && e.target.closest('input, textarea, select,[contenteditable="true"]');
        if (isTypingTarget) return;

        const typingTarget = e.target && (e.target.closest('input, textarea, select,[contenteditable="true"]'));

        if (typingTarget) return;

        handlePotentialBarcodeInput(e);

    });

}



// Handle USB HID barcode scanner input (fallback)

function handleUSBHIDBarcode(barcode, mode) {

    console.log('USB HID Barcode scanned:', barcode, 'Mode:', mode);
    
    

    if (window.BarcodeHandler && typeof window.BarcodeHandler.handleScannedBarcode === 'function') {
        window.BarcodeHandler.handleScannedBarcode(barcode);
        return;
    }
    // Legacy fallback path
        handlePOSBarcodeSearch(barcode);

}



// Handle potential barcode scanner input (fallback method)

function handlePotentialBarcodeInput(event) {

    // Barcode scanners typically send characters very quickly

    // We can detect this by timing between keypresses

    const now = Date.now();

    if (!window.lastKeyTime) {

        window.lastKeyTime = now;

        window.barcodeBuffer = '';

    }

    
    
    const timeDiff = now - window.lastKeyTime;

    window.lastKeyTime = now;

    
    
    // If keys are coming in very quickly (less than 50ms apart), it's likely a barcode scanner

    if (timeDiff < 50) {

        window.barcodeBuffer += event.key;

        
        
        // Clear buffer after a delay

        clearTimeout(window.barcodeTimeout);

        window.barcodeTimeout = setTimeout(() => {

            if (window.barcodeBuffer.length > 5) { // Minimum barcode length

                const barcode = window.barcodeBuffer;

                window.barcodeBuffer = '';

                
                
                // Determine current mode and handle barcode

                if (window.BarcodeHandler && typeof window.BarcodeHandler.handleScannedBarcode === 'function') {
                    window.BarcodeHandler.handleScannedBarcode(barcode);
                } else if (document.getElementById('pos').classList.contains('active')) {
                    handlePOSBarcodeSearch(barcode);

                } else if (document.getElementById('productModal').classList.contains('active')) {

                    const barcodeInput = document.querySelector('.barcode-input:focus');

                    if (barcodeInput) {

                        barcodeInput.value = barcode;

                        showMessage(`Barcode scanned: ${barcode}`, 'success');

                    }

                }

            }

        }, 100);

    }

}


// Allow external modules (barcodeHandler) to set cart content
function setCartItemsFromBarcode(newItems) {
    cartItems = Array.isArray(newItems) ? newItems : [];
    try { window.cartItems = cartItems; } catch (_) {}
    updateCartDisplay();
}
window.setCartItemsFromBarcode = setCartItemsFromBarcode;


// Add event listener for POS barcode search

document.addEventListener('DOMContentLoaded', function() {

    const posBarcodeInput = document.getElementById('posBarcodeSearch');

    if (posBarcodeInput) {

        posBarcodeInput.addEventListener('keypress', function(e) {

            if (e.key === 'Enter') {

                handlePOSBarcodeSearch(this.value);

            }

        });

    }

    
    
    // Add keyboard shortcuts

    document.addEventListener('keydown', function(e) {

        // Ctrl+B for barcode scanning in POS

        if (e.ctrlKey && e.key === 'b' && document.getElementById('pos').classList.contains('active')) {

            e.preventDefault();

            startPOSBarcodeScanner();

        }

        
        
        // Ctrl+P for barcode scanning in products

        if (e.ctrlKey && e.key === 'p' && document.getElementById('products').classList.contains('active')) {

            e.preventDefault();

            if (document.getElementById('productModal').classList.contains('active')) {

                startBarcodeScanner();

            }

        }

    });

});



// Add cleanup on page unload

window.addEventListener('beforeunload', cleanupScanner);



// Global error handling

window.addEventListener('error', function(event) {

    console.error('Global error:', event.error);
    // Allow default behavior so errors are visible in DevTools
});



window.addEventListener('unhandledrejection', function(event) {

    console.error('Unhandled promise rejection:', event.reason);
    // Allow default behavior so errors are visible in DevTools
});



// Cleanup scanner on app close

function cleanupScanner() {

    if (typeof Quagga !== 'undefined') {

        try {

            if (isScanning) {

                Quagga.stop();

                isScanning = false;

            }

        } catch (error) {

            console.log('Scanner cleanup completed');

        }

    }

    
    
    // Clear USB HID scan mode

    if (window.electronAPI) {

        window.electronAPI.invoke('clear-scan-mode');

    }

}


// ==== Enhancements: USB scanner status override, inline edit, bulk actions, reports ====
(function(){
	// Override USB scanner status mapping to match index.html IDs
	function _updateUSBScannerStatus(status, page){
		let statusDot, statusText;
		if (page === 'product') {
			statusDot = document.getElementById('productScannerStatus');
			statusText = document.getElementById('productScannerStatusText');
		} else {
			statusDot = document.getElementById('usbScannerStatus');
			statusText = document.getElementById('usbScannerStatusText');
		}
		if (!statusDot || !statusText) return;
		statusDot.className = 'status-dot';
		switch (status) {
			case 'ready': statusDot.classList.add('ready'); statusText.textContent = 'USB Scanner: Ready'; break;
			case 'scanning': statusDot.classList.add('scanning'); statusText.textContent = 'USB Scanner: Scanning...'; break;
			case 'error': statusDot.classList.add('error'); statusText.textContent = 'USB Scanner: Error'; break;
			case 'connected': statusDot.classList.add('ready'); statusText.textContent = 'USB Scanner: Connected'; break;
			case 'disconnected': statusDot.classList.add('error'); statusText.textContent = 'USB Scanner: Disconnected'; break;
		}
	}
	window.updateUSBScannerStatus = _updateUSBScannerStatus;

	// Inline quick edit helper
	window.quickEditProduct = function(productId, field, value){
		const product = (window.currentProducts||[]).find(p=>p.id===productId);
		if(!product) return;
		const updateData = { ...product };
		updateData[field] = value;
		if (field === 'selling_price' && updateData.selling_price < updateData.purchase_price) {
			if(!confirm('Selling price is lower than purchase price. Continue?')) return;
		}
		if (field === 'stock_quantity' && updateData.stock_quantity < 0) { window.showMessage('Stock quantity cannot be negative', 'error'); return; }
		window.updateProduct(updateData);
	};

	// Update product via IPC
	window.updateProduct = async function(productData){
		try { const ipc = await window.awaitIPC(); await ipc.invoke('update-product', productData); window.showMessage('Product updated successfully','success'); await window.loadProducts(); }
		catch(e){ console.error(e); window.showMessage('Error updating product','error'); }
	};

	// Bulk helpers
	window.toggleAllProducts = function(checked){
		(window.currentProducts||[]).forEach(p=>p.selected=!!checked);
		document.querySelectorAll('.product-select').forEach(cb=>cb.checked=checked);
		window.updateBulkActions();
	};
	window.toggleProductSelection = function(productId){
		const p = (window.currentProducts||[]).find(x=>x.id===productId); if(!p) return; p.selected=!p.selected; window.updateBulkActions();
	};
	window.updateBulkActions = function(){
		const selectedCount = (window.currentProducts||[]).filter(p=>p.selected).length;
		const el = document.getElementById('selected-count'); const b1 = document.getElementById('bulk-update-btn'); const b2 = document.getElementById('export-btn');
		if (el) el.textContent = `${selectedCount} products selected`;
		if (b1) b1.disabled = selectedCount===0;
		if (b2) b2.disabled = selectedCount===0;
	};
	window.bulkUpdateProducts = function(){
		const selected = (window.currentProducts||[]).filter(p=>p.selected);
		if (selected.length===0) { window.showMessage('Please select products to update','warning'); return; }
		
		openGenericInputModal(
			'Bulk Update Products',
			'Choose action:',
			'1, 2, 3, or 4',
			'1. Increase price by %\n2. Decrease price by %\n3. Set fixed price\n4. Set stock quantity',
			'',
			function(action) {
				if(!action) return; 
				const n = parseInt(action,10); 
				
				switch(n){
					case 1: 
						openGenericInputModal(
							'Increase Price by Percentage',
							'Enter percentage increase:',
							'e.g., 10 for 10%',
							'Enter a positive number',
							'',
							function(value) {
								const val = parseFloat(value);
								if(!(val>=0)) return window.showMessage('Invalid percentage','error'); 
								window.bulkPriceUpdate(selected,'increase',val);
							}
						);
						break;
					case 2: 
						openGenericInputModal(
							'Decrease Price by Percentage',
							'Enter percentage decrease:',
							'e.g., 10 for 10%',
							'Enter a positive number',
							'',
							function(value) {
								const val = parseFloat(value);
								if(!(val>=0)) return window.showMessage('Invalid percentage','error'); 
								window.bulkPriceUpdate(selected,'decrease',val);
							}
						);
						break;
					case 3: 
						openGenericInputModal(
							'Set Fixed Price',
							'Enter new fixed price:',
							'Enter price amount',
							'Enter a positive number',
							'',
							function(value) {
								const val = parseFloat(value);
								if(!(val>=0)) return window.showMessage('Invalid price','error'); 
								window.bulkPriceUpdate(selected,'fixed',val);
							}
						);
						break;
					case 4: 
						openGenericInputModal(
							'Set Stock Quantity',
							'Enter new stock quantity:',
							'Enter quantity number',
							'Enter a positive number',
							'',
							function(value) {
								const val = parseInt(value,10);
								if(!(val>=0)) return window.showMessage('Invalid quantity','error'); 
								window.bulkStockUpdate(selected,val);
							}
						);
						break;
					default: window.showMessage('Invalid action','error');
				}
			}
		);
	};
	window.bulkPriceUpdate = async function(products, action, value){
		try { const ipc = await window.awaitIPC(); for(const p of products){ const d={...p}; if(action==='increase') d.selling_price=p.selling_price*(1+value/100); if(action==='decrease') d.selling_price=p.selling_price*(1-value/100); if(action==='fixed') d.selling_price=value; await ipc.invoke('update-product', d);} window.showMessage(`${products.length} products updated`,'success'); await window.loadProducts(); }
		catch(e){ console.error(e); window.showMessage('Error updating products','error'); }
	};
	window.bulkStockUpdate = async function(products, qty){
		try { const ipc = await window.awaitIPC(); for(const p of products){ const d={...p, stock_quantity: qty}; await ipc.invoke('update-product', d);} window.showMessage(`${products.length} products updated`,'success'); await window.loadProducts(); }
		catch(e){ console.error(e); window.showMessage('Error updating products','error'); }
	};
	window.exportSelectedProducts = function(){
		const selected = (window.currentProducts||[]).filter(p=>p.selected);
		if(selected.length===0){ window.showMessage('No products selected','warning'); return; }
		const headers=['Name','Brand','Model','Category','Purchase Price','Selling Price','Stock','Profit','Warranty','Barcodes'];
		const rows = selected.map(p=>[p.name,p.brand,p.model,p.category,p.purchase_price,p.selling_price,p.stock_quantity,(p.selling_price-p.purchase_price),p.warranty||'',p.barcodes||'']);
		const csv=[headers,...rows].map(r=>r.map(c=>`"${c}"`).join(',')).join('\n');
		const blob=new Blob([csv],{type:'text/csv'}); const url=URL.createObjectURL(blob); const a=document.createElement('a'); a.href=url; a.download='selected_products.csv'; a.click(); URL.revokeObjectURL(url);
		window.showMessage(`${selected.length} products exported`,'success');
	};

	// Reports
	window.generateInventoryReport = async function(){
		try{ const ipc=await window.awaitIPC(); const [products,salesSummary]=await Promise.all([ipc.invoke('get-products'), ipc.invoke('get-sales-summary', new Date().toISOString().split('T')[0])]); const data=_genInvData(products,salesSummary); _displayInvReport(data);}catch(e){console.error(e); window.showMessage('Error generating report','error');}
	};
	function _genInvData(products,salesSummary){ const categories={}; let totalInventoryValue=0,totalProfit=0; const lowStockItems=[]; (products||[]).forEach(p=>{const cat=p.category||'Uncategorized'; if(!categories[cat]) categories[cat]={count:0,totalStock:0,totalValue:0,totalProfit:0}; categories[cat].count++; categories[cat].totalStock+=(p.stock_quantity||0); categories[cat].totalValue+=(p.stock_quantity||0)*(p.purchase_price||0); categories[cat].totalProfit+=(p.stock_quantity||0)*((p.selling_price||0)-(p.purchase_price||0)); totalInventoryValue+=(p.stock_quantity||0)*(p.purchase_price||0); totalProfit+=(p.stock_quantity||0)*((p.selling_price||0)-(p.purchase_price||0)); if((p.stock_quantity||0)<=5) lowStockItems.push(p); }); return { categories,totalInventoryValue,totalProfit,lowStockItems,totalProducts:(products||[]).length,salesSummary } }
	function _displayInvReport(reportData){ const c=document.querySelector('.reports-grid'); if(!c) return; c.innerHTML = `<div class="report-section"><h3>📊 Inventory Overview</h3><div class="report-stats"><div class="stat-item"><span class="stat-label">Total Products:</span><span class="stat-value">${reportData.totalProducts}</span></div><div class="stat-item"><span class="stat-label">Inventory Value:</span><span class="stat-value">Rs. ${window.formatCurrency(reportData.totalInventoryValue)}</span></div><div class="stat-item"><span class="stat-label">Potential Profit:</span><span class="stat-value">Rs. ${window.formatCurrency(reportData.totalProfit)}</span></div><div class="stat-item"><span class="stat-label">Low Stock Items:</span><span class="stat-value">${reportData.lowStockItems.length}</span></div></div></div><div class="report-section"><h3>📈 Category Breakdown</h3><div class="category-breakdown">${Object.entries(reportData.categories).map(([cat,d])=>`<div class="category-item"><div class="category-header"><span class="category-name">${cat}</span><span class="category-count">${d.count} items</span></div><div class="category-details"><span>Stock: ${d.totalStock}</span><span>Value: Rs. ${window.formatCurrency(d.totalValue)}</span><span>Profit: Rs. ${window.formatCurrency(d.totalProfit)}</span></div></div>`).join('')}</div></div><div class="report-section"><h3>⚠️ Low Stock Alerts</h3><div class="low-stock-list">${reportData.lowStockItems.length?reportData.lowStockItems.map(i=>`<div class="low-stock-item"><span class="item-name">${i.name}</span><span class="item-stock">Stock: ${i.stock_quantity}</span><span class="item-category">${i.category}</span></div>`).join(''):'<p>No low stock items</p>'}</div></div><div class="report-section"><h3>💰 Today\'s Sales</h3><div class="sales-summary"><div class="stat-item"><span class="stat-label">Total Sales:</span><span class="stat-value">${reportData.salesSummary?.total_sales||0}</span></div><div class="stat-item"><span class="stat-label">Revenue:</span><span class="stat-value">Rs. ${window.formatCurrency(reportData.salesSummary?.total_revenue||0)}</span></div><div class="stat-item"><span class="stat-label">Average Sale:</span><span class="stat-value">Rs. ${window.formatCurrency(reportData.salesSummary?.average_sale||0)}</span></div></div></div><div class="report-actions"><button class="btn btn-primary" onclick="exportInventoryReport()">📥 Export Report</button><button class="btn btn-secondary" onclick="printInventoryReport()">🖨️ Print Report</button><button class="btn btn-info" onclick="generateDetailedReport()">📋 Detailed Report</button></div>` }
	window.generateInventoryReportData = _genInvData; window.displayInventoryReport = _displayInvReport;
	window.exportInventoryReport = function(){ const d=_genInvData(window.currentProducts||[],null); const headers=['Category','Product Count','Total Stock','Inventory Value','Potential Profit']; const rows=Object.entries(d.categories).map(([cat,x])=>[cat,x.count,x.totalStock,x.totalValue,x.totalProfit]); rows.push(['TOTAL',d.totalProducts,'',d.totalInventoryValue,d.totalProfit]); const csv=[headers,...rows].map(r=>r.map(c=>`"${c}"`).join(',')).join('\n'); const blob=new Blob([csv],{type:'text/csv'}); const url=URL.createObjectURL(blob); const a=document.createElement('a'); a.href=url; a.download=`inventory_report_${new Date().toISOString().split('T')[0]}.csv`; a.click(); URL.revokeObjectURL(url); window.showMessage('Inventory report exported','success'); };
	window.printInventoryReport = function(){ window.print(); };
	window.generateDetailedReport = async function(){ try{ const ipc=await window.awaitIPC(); const [products,sales,customers]=await Promise.all([ipc.invoke('get-products'), ipc.invoke('get-daily-sales', new Date().toISOString().split('T')[0]), ipc.invoke('get-customers')]); const data={ products:(products||[]).map(p=>({...p, profit:(p.selling_price-p.purchase_price), profitMargin:p.selling_price?(((p.selling_price-p.purchase_price)/p.selling_price)*100).toFixed(2):'0.00'})), sales:sales||[], customers:customers||[], summary:{ totalProducts:(products||[]).length, totalSales:(sales||[]).length, totalCustomers:(customers||[]).length, lowStockCount:(products||[]).filter(p=>(p.stock_quantity||0)<=5).length, outOfStockCount:(products||[]).filter(p=>(p.stock_quantity||0)===0).length } }; _displayDetailedReport(data);}catch(e){ console.error(e); window.showMessage('Error generating detailed report','error'); }};
	function _displayDetailedReport(r){ const c=document.querySelector('.reports-grid'); if(!c) return; c.innerHTML = `<div class="detailed-report"><h2>📋 Detailed Business Report</h2><div class="report-summary"><div class="summary-grid"><div class="summary-item"><h4>Products</h4><p>Total: ${r.summary.totalProducts}</p><p>Low Stock: ${r.summary.lowStockCount}</p><p>Out of Stock: ${r.summary.outOfStockCount}</p></div><div class="summary-item"><h4>Sales</h4><p>Today: ${r.summary.totalSales}</p><p>Revenue: Rs. ${window.formatCurrency((r.sales||[]).reduce((s,x)=>s+(x.total_amount||0),0))}</p></div><div class="summary-item"><h4>Customers</h4><p>Total: ${r.summary.totalCustomers}</p><p>Active: ${(r.customers||[]).filter(c=>(c.balance||0)>0).length}</p></div></div></div><div class="report-details"><h3>Top Products by Profit Margin</h3><div class="top-products">${(r.products||[]).sort((a,b)=>parseFloat(b.profitMargin)-parseFloat(a.profitMargin)).slice(0,10).map(p=>`<div class="product-item"><span>${p.name}</span><span>${p.category}</span><span>Rs. ${window.formatCurrency(p.profit)}</span><span>${p.profitMargin}%</span></div>`).join('')}</div></div><div class="report-actions"><button class="btn btn-primary" onclick="exportDetailedReport()">📥 Export Detailed Report</button><button class="btn btn-secondary" onclick="showReportsHome()">← Back to Reports</button></div></div>` }
	window.displayDetailedReport = _displayDetailedReport;
	window.exportDetailedReport = function(){ const headers=['Name','Brand','Model','Category','Purchase Price','Selling Price','Stock','Profit','Profit Margin %','Warranty']; const rows=(window.currentProducts||[]).map(p=>[p.name,p.brand,p.model,p.category,p.purchase_price,p.selling_price,p.stock_quantity,(p.selling_price-p.purchase_price),((p.selling_price?((p.selling_price-p.purchase_price)/p.selling_price*100):0).toFixed(2)),p.warranty||'']); const csv=[headers,...rows].map(r=>r.map(c=>`"${c}"`).join(',')).join('\n'); const blob=new Blob([csv],{type:'text/csv'}); const url=URL.createObjectURL(blob); const a=document.createElement('a'); a.href=url; a.download=`detailed_report_${new Date().toISOString().split('T')[0]}.csv`; a.click(); URL.revokeObjectURL(url); window.showMessage('Detailed report exported','success'); };

	// Reports navigation
	window.showReportsHome = function() {
		renderDefaultReports();
	};

	window.renderDefaultReports = function() {
		const reportsGrid = document.querySelector('.reports-grid');
		if (!reportsGrid) return;
		
		reportsGrid.innerHTML = `
			<div class="report-card">
				<h3>💰 Daily Sales Report</h3>
				<p>View detailed daily sales performance</p>
				<button class="btn btn-primary" onclick="generateDetailedReport()">Generate Report</button>
			</div>
			
			<div class="report-card">
				<h3>📊 Product Performance</h3>
				<p>Top selling products and categories</p>
				<button class="btn btn-primary" onclick="generateDetailedReport()">View Analysis</button>
			</div>
			
			<div class="report-card">
				<h3>📈 Monthly Revenue</h3>
				<p>Monthly revenue trends and growth</p>
				<button class="btn btn-primary" onclick="generateInventoryReport()">View Chart</button>
			</div>
			
			<div class="report-card">
				<h3>⚠️ Inventory Alerts</h3>
				<p>Low stock and reorder notifications</p>
				<button class="btn btn-primary" onclick="generateInventoryReport()">Check Inventory</button>
			</div>
		`;
	};
})();
