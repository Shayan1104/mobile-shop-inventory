// Plain JS module for global barcode scanning + cart integration in the Renderer process
// Uses window.electronAPI (IPC) for product lookup; optional window.db if present.

(function () {
  const MIN_BARCODE_LENGTH = 6;
  const SCAN_INTERVAL_MS = 35;
  const CLEAR_AFTER_MS = 300;

  let buffer = '';
  let lastKeyTs = 0;
  let clearTimer = null;

  function isPOSActive() {
    const el = document.getElementById('pos');
    return el && el.classList.contains('active');
  }

  function resetBuffer() {
    buffer = '';
    lastKeyTs = 0;
    if (clearTimer) { clearTimeout(clearTimer); clearTimer = null; }
  }

  function scheduleClear() {
    if (clearTimer) clearTimeout(clearTimer);
    clearTimer = setTimeout(resetBuffer, CLEAR_AFTER_MS);
  }

  async function awaitIPC() {
    return new Promise((resolve) => {
      const tick = () => {
        if (window.electronAPI && typeof window.electronAPI.invoke === 'function') return resolve();
        setTimeout(tick, 50);
      };
      tick();
    });
  }

  async function lookupProductByBarcode(barcode) {
    // Prefer IPC
    await awaitIPC();
    try {
      return await window.electronAPI.invoke('find-product-by-barcode', barcode);
    } catch (_) {
      // Optional fallback to database.js if available
      if (window.db && typeof window.db.getProductByBarcode === 'function') {
        return window.db.getProductByBarcode(barcode);
      }
      console.warn('No IPC available; falling back failed. Returning null.');
      return null;
    }
  }

  function showNotFound(barcode) {
    const existing = document.getElementById('productNotFoundModal');
    if (existing) {
      const el = document.getElementById('scannedBarcode');
      if (el) el.textContent = barcode;
      existing.classList.add('active');
    } else {
      alert(`Product not found for barcode: ${barcode}`);
    }
  }

  function addToRendererCart(product, quantity = 1, imei = null) {
    const current = Array.isArray(window.cartItems) ? window.cartItems.slice() : [];
    const idx = current.findIndex(i => i.product_id === product.id && (i.imei || null) === (imei || null));
    if (idx >= 0) {
      current[idx].quantity += quantity;
      current[idx].total_price = current[idx].quantity * current[idx].unit_price;
    } else {
      current.push({
        product_id: product.id,
        product_name: product.name,
        unit_price: product.selling_price,
        quantity: quantity,
        total_price: product.selling_price * quantity,
        imei: imei || null,
        product_model: product.model || null,
        max_quantity: product.stock_quantity || 9999
      });
    }
    if (typeof window.setCartItemsFromBarcode === 'function') {
      window.setCartItemsFromBarcode(current);
    } else {
      // Fallback: assign and try to update
      window.cartItems = current;
      if (typeof window.updateCartDisplay === 'function') window.updateCartDisplay();
    }
    if (typeof window.showMessage === 'function') window.showMessage(`${product.name} added to cart`, 'success');
  }

  function openImeiPrompt(product) {
    const imei = prompt('Enter IMEI (optional):');
    addToRendererCart(product, 1, imei && imei.trim() ? imei.trim() : null);
  }

  async function handleScannedBarcode(barcode) {
    const code = String(barcode || '').trim();
    if (!code) return;
    try {
      const product = await lookupProductByBarcode(code);
      if (!product) { showNotFound(code); return; }
      const isPhone = product.category && product.category !== 'Accessories';
      if (isPhone) {
        openImeiPrompt(product);
      } else {
        addToRendererCart(product, 1, null);
      }
    } catch (err) {
      console.error('Error handling scanned barcode:', err);
    }
  }

  function keydownListener(e) {
    // Ignore when typing in inputs, textareas, selects, or contenteditable elements
    const typingTarget = e.target && (e.target.closest('input, textarea, select,[contenteditable="true"]'));
    if (typingTarget) return;
    if (!isPOSActive()) return;
    if (e.ctrlKey || e.altKey || e.metaKey) return;
    const now = Date.now();
    const dt = now - (lastKeyTs || now);
    lastKeyTs = now;
    if (e.key === 'Enter') {
      if (buffer.length >= MIN_BARCODE_LENGTH) {
        const scanned = buffer;
        resetBuffer();
        handleScannedBarcode(scanned);
        e.preventDefault();
      } else {
        resetBuffer();
      }
      return;
    }
    if (dt <= SCAN_INTERVAL_MS && e.key.length === 1 && /[A-Za-z0-9\-_.]/.test(e.key)) {
      buffer += e.key;
      scheduleClear();
    } else {
      resetBuffer();
    }
  }

  function startBarcodeListener() {
    window.addEventListener('keydown', keydownListener, true);
  }
  function stopBarcodeListener() {
    window.removeEventListener('keydown', keydownListener, true);
    resetBuffer();
  }

  window.BarcodeHandler = { startBarcodeListener, stopBarcodeListener, handleScannedBarcode };
})();

/*
  Barcode Handler Module (Renderer Process)

  Features:
  - Global keyboard listener for USB HID barcode scanners (digits + Enter)
  - Debounced buffer to avoid partial triggers
  - Product lookup via window.db.getProductByBarcode (fallback to electron IPC)
  - IMEI prompt modal for phones with available unsold IMEIs
  - In-memory cart management with UI callback and CustomEvent dispatch

  Public API (attached to window.BarcodeHandler):
  - startBarcodeListener()
  - stopBarcodeListener()
  - handleScannedBarcode(barcode)
  - addToCart(product, quantity = 1, imei = null)
  - getCart()
  - clearCart()
  - setCartUpdateCallback(fn)
*/

// Removed duplicate module


