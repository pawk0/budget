/**
 * Products Module
 * Handles products and product categories management
 */

import api from '../api/index.js';
import * as dom from '../utils/dom.js';

/**
 * Initialize products module
 * @param {Object} app - Main application object
 */
export function init(app) {
    setupEventListeners(app);
}

/**
 * Setup products event listeners
 * @param {Object} app - Main application object
 */
function setupEventListeners(app) {
    // Add product button
    const addProductBtn = dom.getById('add-product-btn');
    if (addProductBtn) {
        dom.on(addProductBtn, 'click', () => {
            showProductModal(app);
        });
    }
    
    // Add category button
    const addCategoryBtn = dom.getById('add-category-btn');
    if (addCategoryBtn) {
        dom.on(addCategoryBtn, 'click', () => {
            showCategoryModal(app);
        });
    }
    
    // Category filter
    const categoryFilter = dom.getById('category-filter');
    if (categoryFilter) {
        dom.on(categoryFilter, 'change', () => {
            filterProducts(app);
        });
    }
    
    // Product search
    const productSearch = dom.getById('product-search');
    if (productSearch) {
        dom.on(productSearch, 'input', () => {
            filterProducts(app);
        });
    }
    
    // Product form
    const productForm = dom.getById('product-form');
    if (productForm) {
        dom.on(productForm, 'submit', (e) => {
            e.preventDefault();
            saveProduct(app);
        });
    }
    
    // Category form
    const categoryForm = dom.getById('category-form');
    if (categoryForm) {
        dom.on(categoryForm, 'submit', (e) => {
            e.preventDefault();
            saveCategory(app);
        });
    }
    
    // Close modal buttons
    dom.getAll('.close-modal, .cancel-modal').forEach(btn => {
        dom.on(btn, 'click', () => {
            closeAllModals();
        });
    });
    
    // Confirm delete button
    const confirmDeleteBtn = dom.getById('confirm-delete-btn');
    if (confirmDeleteBtn) {
        dom.on(confirmDeleteBtn, 'click', () => {
            confirmDelete(app);
        });
    }
}

/**
 * Load products data
 * @param {Object} app - Main application object
 */
export async function loadData(app) {
    console.log('Loading products page data');
    
    // Show loading indicators
    const productsList = dom.get('.products-list');
    const categoriesList = dom.get('.categories-list');
    
    if (productsList) {
        productsList.innerHTML = '<div class="loading-indicator">Loading products...</div>';
    }
    
    if (categoriesList) {
        categoriesList.innerHTML = '<div class="loading-indicator">Loading categories...</div>';
    }
    
    try {
        // Fetch product categories
        const categories = await api.getProductCategories();
        app.data.productCategories = categories;
        
        // Populate category filter and product form category select
        populateCategorySelects(app);
        
        // Render categories
        renderCategories(app);
        
        // Fetch products
        const products = await api.getProducts();
        app.data.products = products;
        
        // Render products
        renderProducts(app);
    } catch (error) {
        console.error('Error loading products data:', error);
        
        if (productsList) {
            productsList.innerHTML = `<div class="error-message">Error loading products: ${error.message}</div>`;
        }
        
        if (categoriesList) {
            categoriesList.innerHTML = `<div class="error-message">Error loading categories: ${error.message}</div>`;
        }
    }
}

/**
 * Populate category selects
 * @param {Object} app - Main application object
 */
function populateCategorySelects(app) {
    // Populate category filter
    const categoryFilter = dom.getById('category-filter');
    if (categoryFilter) {
        // Keep the "All Categories" option
        categoryFilter.innerHTML = '<option value="all">All Categories</option>';
        
        // Add categories
        app.data.productCategories.forEach(category => {
            const option = document.createElement('option');
            option.value = category.id;
            option.textContent = category.name;
            categoryFilter.appendChild(option);
        });
    }
    
    // Populate product form category select
    const productCategory = dom.getById('product-category');
    if (productCategory) {
        productCategory.innerHTML = '';
        
        // Add categories
        app.data.productCategories.forEach(category => {
            const option = document.createElement('option');
            option.value = category.id;
            option.textContent = category.name;
            productCategory.appendChild(option);
        });
        
        // Add empty option if no categories
        if (app.data.productCategories.length === 0) {
            const option = document.createElement('option');
            option.value = '';
            option.textContent = 'No categories available';
            productCategory.appendChild(option);
        }
    }
}

/**
 * Render categories
 * @param {Object} app - Main application object
 */
function renderCategories(app) {
    const categoriesList = dom.get('.categories-list');
    
    if (!categoriesList) return;
    
    // Clear categories list
    dom.empty(categoriesList);
    
    // Check if there are categories
    if (app.data.productCategories.length === 0) {
        categoriesList.innerHTML = '<div class="empty-state">No categories found. Add your first category to get started.</div>';
        return;
    }
    
    // Render each category
    app.data.productCategories.forEach(category => {
        const categoryCard = createCategoryCard(app, category);
        categoriesList.appendChild(categoryCard);
    });
}

/**
 * Create category card
 * @param {Object} app - Main application object
 * @param {Object} category - Category data
 * @returns {HTMLElement} - Category card element
 */
function createCategoryCard(app, category) {
    // Create card element
    const card = dom.create('div', {
        className: 'category-card',
        dataset: { id: category.id }
    });
    
    // Create card content
    card.innerHTML = `
        <div class="category-header">
            <h4 class="category-title">${category.name}</h4>
            <div class="category-actions">
                <button class="action-btn edit" title="Edit Category">✏️</button>
                <button class="action-btn delete" title="Delete Category">🗑️</button>
            </div>
        </div>
        ${category.note ? `<div class="category-note">${category.note}</div>` : ''}
    `;
    
    // Add event listeners
    const editBtn = dom.get('.edit', card);
    const deleteBtn = dom.get('.delete', card);
    
    dom.on(editBtn, 'click', () => {
        editCategory(app, category.id);
    });
    
    dom.on(deleteBtn, 'click', () => {
        deleteCategory(app, category.id);
    });
    
    return card;
}

/**
 * Render products
 * @param {Object} app - Main application object
 */
function renderProducts(app) {
    const productsList = dom.get('.products-list');
    const emptyState = dom.getById('products-empty');
    
    if (!productsList) return;
    
    // Clear products list
    dom.empty(productsList);
    
    // Check if there are products
    if (app.data.products.length === 0) {
        dom.empty(productsList);
        dom.show(emptyState);
        return;
    }
    
    // Hide empty state
    dom.hide(emptyState);
    
    // Render each product
    app.data.products.forEach(product => {
        const productCard = createProductCard(app, product);
        productsList.appendChild(productCard);
    });
}

/**
 * Create product card
 * @param {Object} app - Main application object
 * @param {Object} product - Product data
 * @returns {HTMLElement} - Product card element
 */
function createProductCard(app, product) {
    // Create card element
    const card = dom.create('div', {
        className: 'product-card',
        dataset: { id: product.id }
    });
    
    // Find category name
    const category = app.data.productCategories.find(c => c.id === product.product_category_id);
    const categoryName = category ? category.name : 'Unknown Category';
    
    // Create card content
    card.innerHTML = `
        <div class="product-header">
            <h4 class="product-title">${product.name}</h4>
            <div class="product-actions">
                <button class="action-btn edit" title="Edit Product">✏️</button>
                <button class="action-btn delete" title="Delete Product">🗑️</button>
            </div>
        </div>
        <div class="product-details">
            <div class="product-detail">
                <span class="detail-label">Category:</span>
                <span class="detail-value">${categoryName}</span>
            </div>
            <div class="product-detail">
                <span class="detail-label">Package:</span>
                <span class="detail-value">${product.package_size} ${product.unit}</span>
            </div>
            ${product.barcode ? `
            <div class="product-detail">
                <span class="detail-label">Barcode:</span>
                <span class="detail-value">${product.barcode}</span>
            </div>
            ` : ''}
        </div>
        ${product.note ? `<div class="product-note">${product.note}</div>` : ''}
    `;
    
    // Add event listeners
    const editBtn = dom.get('.edit', card);
    const deleteBtn = dom.get('.delete', card);
    
    dom.on(editBtn, 'click', () => {
        editProduct(app, product.id);
    });
    
    dom.on(deleteBtn, 'click', () => {
        deleteProduct(app, product.id);
    });
    
    return card;
}

/**
 * Filter products
 * @param {Object} app - Main application object
 */
function filterProducts(app) {
    const categoryFilter = dom.getById('category-filter');
    const searchInput = dom.getById('product-search');
    
    if (!categoryFilter || !searchInput) return;
    
    const categoryId = categoryFilter.value;
    const searchTerm = searchInput.value.toLowerCase();
    
    // Get all product cards
    const productCards = dom.getAll('.product-card');
    
    // Filter products
    productCards.forEach(card => {
        const productId = parseInt(card.dataset.id);
        const product = app.data.products.find(p => p.id === productId);
        
        if (!product) return;
        
        // Check if product matches category filter
        const categoryMatch = categoryId === 'all' || product.product_category_id === parseInt(categoryId);
        
        // Check if product matches search term
        const searchMatch = product.name.toLowerCase().includes(searchTerm) || 
                           (product.barcode && product.barcode.toLowerCase().includes(searchTerm)) ||
                           (product.note && product.note.toLowerCase().includes(searchTerm));
        
        // Show or hide product card
        if (categoryMatch && searchMatch) {
            card.style.display = 'block';
        } else {
            card.style.display = 'none';
        }
    });
}

/**
 * Show product modal for adding or editing a product
 * @param {Object} app - Main application object
 * @param {number} [productId=null] - Product ID for editing, null for adding
 */
function showProductModal(app, productId = null) {
    // Get modal elements
    const modal = dom.getById('product-modal');
    const modalTitle = dom.getById('product-modal-title');
    const form = dom.getById('product-form');
    const idInput = dom.getById('product-id');
    
    // Clear form
    form.reset();
    
    // Set modal title and product ID
    if (productId) {
        modalTitle.textContent = 'Edit Product';
        idInput.value = productId;
        
        // Find product
        const product = app.data.products.find(p => p.id === productId);
        if (product) {
            // Populate form
            dom.getById('product-name').value = product.name;
            dom.getById('product-category').value = product.product_category_id;
            dom.getById('product-barcode').value = product.barcode || '';
            dom.getById('product-package-size').value = product.package_size;
            dom.getById('product-unit').value = product.unit;
            dom.getById('product-note').value = product.note || '';
            
            // Store current product
            app.data.currentProduct = product;
        }
    } else {
        modalTitle.textContent = 'Add Product';
        idInput.value = '';
        app.data.currentProduct = null;
    }
    
    // Show modal
    dom.show(modal);
}

/**
 * Show category modal for adding or editing a category
 * @param {Object} app - Main application object
 * @param {number} [categoryId=null] - Category ID for editing, null for adding
 */
function showCategoryModal(app, categoryId = null) {
    // Get modal elements
    const modal = dom.getById('category-modal');
    const modalTitle = dom.getById('category-modal-title');
    const form = dom.getById('category-form');
    const idInput = dom.getById('category-id');
    
    // Clear form
    form.reset();
    
    // Set modal title and category ID
    if (categoryId) {
        modalTitle.textContent = 'Edit Category';
        idInput.value = categoryId;
        
        // Find category
        const category = app.data.productCategories.find(c => c.id === categoryId);
        if (category) {
            // Populate form
            dom.getById('category-name').value = category.name;
            dom.getById('category-note').value = category.note || '';
            
            // Store current category
            app.data.currentCategory = category;
        }
    } else {
        modalTitle.textContent = 'Add Category';
        idInput.value = '';
        app.data.currentCategory = null;
    }
    
    // Show modal
    dom.show(modal);
}

/**
 * Close all modals
 */
function closeAllModals() {
    dom.getAll('.modal').forEach(modal => {
        dom.hide(modal);
    });
}

/**
 * Save product
 * @param {Object} app - Main application object
 */
async function saveProduct(app) {
    // Get form data
    const productId = dom.getById('product-id').value;
    
    // Create product data object
    const productData = {
        name: dom.getById('product-name').value,
        product_category_id: parseInt(dom.getById('product-category').value),
        barcode: dom.getById('product-barcode').value || null,
        package_size: dom.getById('product-package-size').value,
        unit: dom.getById('product-unit').value,
        note: dom.getById('product-note').value || ''
    };
    
    try {
        let savedProduct;
        
        if (productId) {
            // Update existing product
            savedProduct = await api.updateProduct(parseInt(productId), productData);
            console.log('Product updated:', savedProduct);
            
            // Update product in data
            const index = app.data.products.findIndex(p => p.id === parseInt(productId));
            if (index !== -1) {
                app.data.products[index] = savedProduct;
            }
        } else {
            // Create new product
            savedProduct = await api.createProduct(productData);
            console.log('Product created:', savedProduct);
            
            // Add product to data
            app.data.products.push(savedProduct);
        }
        
        // Close modal
        closeAllModals();
        
        // Render products
        renderProducts(app);
    } catch (error) {
        console.error('Error saving product:', error);
        alert(`Error saving product: ${error.message}`);
    }
}

/**
 * Save category
 * @param {Object} app - Main application object
 */
async function saveCategory(app) {
    // Get form data
    const categoryId = dom.getById('category-id').value;
    
    // Create category data object
    const categoryData = {
        name: dom.getById('category-name').value,
        note: dom.getById('category-note').value || ''
    };
    
    try {
        let savedCategory;
        
        if (categoryId) {
            // Update existing category
            savedCategory = await api.updateProductCategory(parseInt(categoryId), categoryData);
            console.log('Category updated:', savedCategory);
            
            // Update category in data
            const index = app.data.productCategories.findIndex(c => c.id === parseInt(categoryId));
            if (index !== -1) {
                app.data.productCategories[index] = savedCategory;
            }
        } else {
            // Create new category
            savedCategory = await api.createProductCategory(categoryData);
            console.log('Category created:', savedCategory);
            
            // Add category to data
            app.data.productCategories.push(savedCategory);
        }
        
        // Close modal
        closeAllModals();
        
        // Update category selects
        populateCategorySelects(app);
        
        // Render categories
        renderCategories(app);
        
        // Render products (to update category names)
        renderProducts(app);
    } catch (error) {
        console.error('Error saving category:', error);
        alert(`Error saving category: ${error.message}`);
    }
}

/**
 * Edit product
 * @param {Object} app - Main application object
 * @param {number} productId - Product ID
 */
function editProduct(app, productId) {
    console.log(`Editing product ${productId}`);
    showProductModal(app, productId);
}

/**
 * Delete product
 * @param {Object} app - Main application object
 * @param {number} productId - Product ID
 */
function deleteProduct(app, productId) {
    console.log(`Deleting product ${productId}`);
    
    // Find product
    const product = app.data.products.find(p => p.id === productId);
    if (!product) return;
    
    // Set delete target
    app.data.deleteTarget = productId;
    app.data.deleteType = 'product';
    
    // Show confirmation modal
    const confirmModal = dom.getById('confirm-modal');
    const confirmMessage = dom.getById('confirm-message');
    
    confirmMessage.textContent = `Are you sure you want to delete the product "${product.name}"?`;
    dom.show(confirmModal);
}

/**
 * Edit category
 * @param {Object} app - Main application object
 * @param {number} categoryId - Category ID
 */
function editCategory(app, categoryId) {
    console.log(`Editing category ${categoryId}`);
    showCategoryModal(app, categoryId);
}

/**
 * Delete category
 * @param {Object} app - Main application object
 * @param {number} categoryId - Category ID
 */
function deleteCategory(app, categoryId) {
    console.log(`Deleting category ${categoryId}`);
    
    // Find category
    const category = app.data.productCategories.find(c => c.id === categoryId);
    if (!category) return;
    
    // Check if category is used by any products
    const productsUsingCategory = app.data.products.filter(p => p.product_category_id === categoryId);
    if (productsUsingCategory.length > 0) {
        alert(`Cannot delete category "${category.name}" because it is used by ${productsUsingCategory.length} product(s).`);
        return;
    }
    
    // Set delete target
    app.data.deleteTarget = categoryId;
    app.data.deleteType = 'category';
    
    // Show confirmation modal
    const confirmModal = dom.getById('confirm-modal');
    const confirmMessage = dom.getById('confirm-message');
    
    confirmMessage.textContent = `Are you sure you want to delete the category "${category.name}"?`;
    dom.show(confirmModal);
}

/**
 * Confirm delete
 * @param {Object} app - Main application object
 */
async function confirmDelete(app) {
    const { deleteTarget, deleteType } = app.data;
    
    if (!deleteTarget || !deleteType) {
        closeAllModals();
        return;
    }
    
    try {
        if (deleteType === 'product') {
            // Delete product
            await api.deleteProduct(deleteTarget);
            console.log(`Product ${deleteTarget} deleted`);
            
            // Remove product from data
            app.data.products = app.data.products.filter(p => p.id !== deleteTarget);
            
            // Render products
            renderProducts(app);
        } else if (deleteType === 'category') {
            // Delete category
            await api.deleteProductCategory(deleteTarget);
            console.log(`Category ${deleteTarget} deleted`);
            
            // Remove category from data
            app.data.productCategories = app.data.productCategories.filter(c => c.id !== deleteTarget);
            
            // Update category selects
            populateCategorySelects(app);
            
            // Render categories
            renderCategories(app);
        }
        
        // Close modal
        closeAllModals();
    } catch (error) {
        console.error(`Error deleting ${deleteType}:`, error);
        alert(`Error deleting ${deleteType}: ${error.message}`);
    }
} 