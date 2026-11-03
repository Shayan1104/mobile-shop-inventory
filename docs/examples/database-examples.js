const db = require('../../database');

// Example usage of the new database functionality
async function demonstrateDatabaseFeatures() {
    try {
        console.log('🚀 Demonstrating Mobile Shop Inventory Database Features\n');

        // =======================
        // 1. ADDING PRODUCTS WITH BARCODES AND IMEIS
        // =======================
        console.log('1️ Adding Products with Barcodes and IMEIs');
        console.log('==========================================');

        // Add a mobile phone with multiple barcodes and IMEIs
        const phoneProduct = {
            name: 'iPhone 15 Pro',
            brand: 'Apple',
            model: 'A3102',
            category: 'Mobile Phones',
            cost_price: 899.99,
            selling_price: 1099.99,
            stock: 5
        };

        const phoneBarcodes = [
            { code: '1234567890123', type: 'EAN' },
            { code: '1234567890124', type: 'UPC' }
        ];

        const phoneImeis = [
            '123456789012345',
            '123456789012346',
            '123456789012347',
            '123456789012348',
            '123456789012349'
        ];

        const phoneResult = await db.addProduct(phoneProduct, phoneBarcodes, phoneImeis);
        console.log('✅ Phone added:', phoneResult);

        // Add accessories with just barcodes
        const accessoryProduct = {
            name: 'Lightning Cable',
            brand: 'Apple',
            model: 'A2565',
            category: 'Accessories',
            cost_price: 19.99,
            selling_price: 29.99,
            stock: 50
        };

        const accessoryBarcodes = [
            { code: '9876543210987', type: 'EAN' }
        ];

        const accessoryResult = await db.addProduct(accessoryProduct, accessoryBarcodes);
        console.log('✅ Accessory added:', accessoryResult);

        // =======================
        // 2. BARCODE LOOKUP FUNCTIONALITY
        // =======================
        console.log('\n2️⃣ Barcode Lookup Functionality');
        console.log('================================');

        // Look up product by barcode
        const foundProduct = await db.getProductByBarcode('1234567890123');
        console.log('🔍 Product found by barcode:', foundProduct);

        // Get all barcodes for a product
        const productBarcodes = await db.getBarcodesByProduct(phoneResult.product_id);
        console.log('📱 Product barcodes:', productBarcodes);

        // =======================
        // 3. IMEI MANAGEMENT
        // =======================
        console.log('\n3️⃣ IMEI Management');
        console.log('==================');

        // Get available IMEIs for a product
        const availableImeis = await db.getAvailableImeis(phoneResult.product_id);
        console.log('📱 Available IMEIs:', availableImeis);

        // Get all IMEIs for a product
        const allImeis = await db.getImeisByProduct(phoneResult.product_id);
        console.log('📱 All IMEIs:', allImeis);

        // =======================
        // 4. RECORDING SALES
        // =======================
        console.log('\n4️⃣ Recording Sales');
        console.log('==================');

        // Record a sale with multiple items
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
                product_id: phoneResult.product_id,
                quantity: 1,
                unit_price: 1099.99,
                total_price: 1099.99,
                imei: '123456789012345' // Mark this IMEI as sold
            },
            {
                product_id: accessoryResult.product_id,
                quantity: 1,
                unit_price: 29.99,
                total_price: 29.99
            }
        ];

        const saleResult = await db.recordSale(saleData, saleItems);
        console.log('💰 Sale recorded:', saleResult);

        // =======================
        // 5. VERIFYING IMEI STATUS
        // =======================
        console.log('\n5️⃣ Verifying IMEI Status After Sale');
        console.log('=====================================');

        // Check available IMEIs again
        const remainingImeis = await db.getAvailableImeis(phoneResult.product_id);
        console.log('📱 Remaining available IMEIs:', remainingImeis);

        // =======================
        // 6. SALES RETRIEVAL
        // =======================
        console.log('\n6️⃣ Sales Retrieval');
        console.log('==================');

        // Get specific sale details
        const saleDetails = await db.getSaleById(saleResult.sale_id);
        console.log('📋 Sale details:', saleDetails);

        // Get all sales
        const allSales = await db.getAllSales();
        console.log('📊 All sales:', allSales);

        // =======================
        // 7. INVENTORY AND SEARCH
        // =======================
        console.log('\n7️⃣ Inventory and Search');
        console.log('========================');

        // Search products
        const searchResults = await db.searchProducts('iPhone');
        console.log('🔍 Search results for "iPhone":', searchResults);

        // Get inventory summary
        const inventorySummary = await db.getInventorySummary();
        console.log('📦 Inventory summary:', inventorySummary);

        // Get sales statistics
        const salesStats = await db.getSalesStats();
        console.log('📈 Sales statistics:', salesStats);

        // =======================
        // 8. ADDITIONAL OPERATIONS
        // =======================
        console.log('\n8️⃣ Additional Operations');
        console.log('========================');

        // Add more barcodes to existing product
        const newBarcode = await db.addBarcode(phoneResult.product_id, '5556667778889', 'OTHER');
        console.log('🏷️ New barcode added:', newBarcode);

        // Add more IMEIs to existing product
        const newImei = await db.addImei(phoneResult.product_id, '987654321098765');
        console.log('📱 New IMEI added:', newImei);

        // Get all products
        const allProducts = await db.getAllProducts();
        console.log('📋 All products:', allProducts);

        console.log('\n✅ Database demonstration completed successfully!');

    } catch (error) {
        console.error('❌ Error during demonstration:', error);
    }
}

// Run the demonstration
if (require.main === module) {
    demonstrateDatabaseFeatures()
        .then(() => {
            console.log('\n🎉 All examples completed!');
            process.exit(0);
        })
        .catch((error) => {
            console.error('💥 Fatal error:', error);
            process.exit(1);
        });
}

module.exports = { demonstrateDatabaseFeatures };
