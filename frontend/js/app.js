/**
 * Main Application JavaScript
 * Handles UI interactions, navigation, and form submissions
 */

document.addEventListener('DOMContentLoaded', () => {
    // Initialize the application
    App.init();
});

const App = {
    // Current active page
    currentPage: 'home',
    
    // Data storage
    data: {
        products: [],
        productCategories: [],
        currentProduct: null,
        currentCategory: null,
        deleteTarget: null,
        deleteType: null
    },
    
    // Initialize the application
    init() {
        console.log('Initializing Budget App...');
        
        // Check if we need to update the API base URL
        this.checkApiBaseUrl();
        
        this.setupEventListeners();
        this.checkAuthentication();
        this.handleInitialNavigation();
        
        console.log('App initialization complete');
    },
    
    // Check and potentially update the API base URL
    checkApiBaseUrl() {
        // You can modify this to automatically detect the backend URL
        // or set it based on the environment
        
        // Example: If running locally, use localhost with the correct port
        if (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1') {
            // Uncomment and modify the line below to match your backend URL if needed
            // api.baseUrl = 'http://localhost:8000/api';
            console.log('Running in local environment, API base URL:', api.baseUrl);
        }
    },
    
    // Setup event listeners
    setupEventListeners() {
        console.log('Setting up event listeners');
        
        // Navigation links
        document.querySelectorAll('a[data-page]').forEach(link => {
            link.addEventListener('click', (e) => {
                e.preventDefault();
                const page = e.target.getAttribute('data-page');
                console.log(`Navigation: Clicked on ${page} link`);
                this.navigateTo(page);
            });
        });
        
        // Logout button
        const logoutBtn = document.getElementById('logout-btn');
        if (logoutBtn) {
            logoutBtn.addEventListener('click', (e) => {
                e.preventDefault();
                console.log('User clicked logout button');
                this.logout();
            });
        }
        
        // Login form
        const loginForm = document.getElementById('login-form');
        if (loginForm) {
            loginForm.addEventListener('submit', (e) => {
                e.preventDefault();
                console.log('Login form submitted');
                this.handleLogin();
            });
        }
        
        // Register form
        const registerForm = document.getElementById('register-form');
        if (registerForm) {
            registerForm.addEventListener('submit', (e) => {
                e.preventDefault();
                console.log('Register form submitted');
                this.handleRegister();
            });
        }
        
        // Products page event listeners
        this.setupProductsEventListeners();
    },
    
    // Setup event listeners for the products page
    setupProductsEventListeners() {
        // Add product button
        const addProductBtn = document.getElementById('add-product-btn');
        if (addProductBtn) {
            addProductBtn.addEventListener('click', () => {
                this.showProductModal();
            });
        }
        
        // Add category button
        const addCategoryBtn = document.getElementById('add-category-btn');
        if (addCategoryBtn) {
            addCategoryBtn.addEventListener('click', () => {
                this.showCategoryModal();
            });
        }
        
        // Category filter
        const categoryFilter = document.getElementById('category-filter');
        if (categoryFilter) {
            categoryFilter.addEventListener('change', () => {
                this.filterProducts();
            });
        }
        
        // Product search
        const productSearch = document.getElementById('product-search');
        if (productSearch) {
            productSearch.addEventListener('input', () => {
                this.filterProducts();
            });
        }
        
        // Product form
        const productForm = document.getElementById('product-form');
        if (productForm) {
            productForm.addEventListener('submit', (e) => {
                e.preventDefault();
                this.saveProduct();
            });
        }
        
        // Category form
        const categoryForm = document.getElementById('category-form');
        if (categoryForm) {
            categoryForm.addEventListener('submit', (e) => {
                e.preventDefault();
                this.saveCategory();
            });
        }
        
        // Close modal buttons
        document.querySelectorAll('.close-modal, .cancel-modal').forEach(btn => {
            btn.addEventListener('click', () => {
                this.closeAllModals();
            });
        });
        
        // Confirm delete button
        const confirmDeleteBtn = document.getElementById('confirm-delete-btn');
        if (confirmDeleteBtn) {
            confirmDeleteBtn.addEventListener('click', () => {
                this.confirmDelete();
            });
        }
    },
    
    // Check if user is authenticated
    checkAuthentication() {
        const isAuthenticated = api.isAuthenticated();
        console.log('Authentication check:', isAuthenticated ? 'User is authenticated' : 'User is not authenticated');
        
        this.updateAuthUI(isAuthenticated);
        
        if (isAuthenticated) {
            // Fetch user data if authenticated
            this.fetchUserData();
        }
    },
    
    // Update UI based on authentication status
    updateAuthUI(isAuthenticated) {
        console.log('Updating UI for authentication status:', isAuthenticated);
        
        const authRequired = document.querySelectorAll('.auth-required');
        const authNotRequired = document.querySelectorAll('.auth-not-required');
        
        if (isAuthenticated) {
            authRequired.forEach(el => el.classList.remove('hidden'));
            authNotRequired.forEach(el => el.classList.add('hidden'));
        } else {
            authRequired.forEach(el => el.classList.add('hidden'));
            authNotRequired.forEach(el => el.classList.remove('hidden'));
        }
    },
    
    // Fetch user data
    async fetchUserData() {
        console.log('Fetching user data...');
        
        try {
            const userData = await api.getCurrentUser();
            console.log('User data received:', userData);
            // You can store user data or update UI here
        } catch (error) {
            console.error('Error fetching user data:', error);
            // Handle error (e.g., token expired)
            this.logout();
        }
    },
    
    // Handle initial navigation (e.g., from URL hash)
    handleInitialNavigation() {
        // Check if there's a hash in the URL
        const hash = window.location.hash.substring(1);
        if (hash) {
            console.log(`Initial navigation to: ${hash}`);
            this.navigateTo(hash);
        }
        
        // Set up hash change listener
        window.addEventListener('hashchange', () => {
            const newHash = window.location.hash.substring(1);
            if (newHash) {
                console.log(`Hash changed to: ${newHash}`);
                this.navigateTo(newHash);
            }
        });
    },
    
    // Navigate to a page
    navigateTo(page) {
        console.log(`Navigating to page: ${page}`);
        
        // Update URL hash
        window.location.hash = page;
        
        // Hide all pages
        document.querySelectorAll('.page').forEach(p => {
            p.classList.remove('active');
        });
        
        // Show the selected page
        const pageElement = document.getElementById(`${page}-page`);
        if (pageElement) {
            pageElement.classList.add('active');
            this.currentPage = page;
            
            // Update active navigation link
            document.querySelectorAll('a[data-page]').forEach(link => {
                if (link.getAttribute('data-page') === page) {
                    link.classList.add('active');
                } else {
                    link.classList.remove('active');
                }
            });
            
            // Load page-specific data
            this.loadPageData(page);
        } else {
            console.warn(`Page not found: ${page}`);
        }
    },
    
    // Load page-specific data
    loadPageData(page) {
        switch (page) {
            case 'products':
                this.loadProductsData();
                break;
            // Add other pages as needed
        }
    },
    
    // Handle login form submission
    async handleLogin() {
        const username = document.getElementById('login-username').value;
        const password = document.getElementById('login-password').value;
        const errorElement = document.getElementById('login-error');
        
        console.log(`Login attempt for user: ${username}`);
        
        // Clear previous error
        errorElement.textContent = '';
        errorElement.classList.add('hidden');
        
        try {
            // Attempt to login
            console.log('Sending login request to API...');
            await api.login(username, password);
            
            console.log('Login successful');
            
            // Update UI for authenticated user
            this.updateAuthUI(true);
            
            // Fetch user data
            await this.fetchUserData();
            
            // Navigate to home page
            this.navigateTo('home');
        } catch (error) {
            console.error('Login failed:', error);
            
            // Display error message
            errorElement.textContent = error.message || 'Invalid username or password';
            errorElement.classList.remove('hidden');
        }
    },
    
    // Handle register form submission
    async handleRegister() {
        const login = document.getElementById('register-username').value;
        const password = document.getElementById('register-password').value;
        const confirmPassword = document.getElementById('register-confirm-password').value;
        const errorElement = document.getElementById('register-error');
        
        console.log(`Registration attempt for user: ${login}`);
        
        // Clear previous error
        errorElement.textContent = '';
        errorElement.classList.add('hidden');
        
        // Validate passwords match
        if (password !== confirmPassword) {
            console.warn('Registration failed: Passwords do not match');
            errorElement.textContent = 'Passwords do not match';
            errorElement.classList.remove('hidden');
            return;
        }
        
        try {
            // Attempt to register
            console.log('Sending registration request to API...');
            await api.register({ login, password });
            
            console.log('Registration successful');
            
            // Show success message
            alert('Registration successful! Please login.');
            
            // Navigate to login page
            this.navigateTo('login');
        } catch (error) {
            console.error('Registration failed:', error);
            
            // Display error message
            errorElement.textContent = error.message || 'Registration failed';
            errorElement.classList.remove('hidden');
        }
    },
    
    // Handle logout
    logout() {
        console.log('Logging out user');
        
        // Clear token
        api.clearToken();
        
        // Update UI for non-authenticated user
        this.updateAuthUI(false);
        
        // Navigate to home page
        this.navigateTo('home');
        
        console.log('Logout complete');
    },
    
    // Load products page data
    async loadProductsData() {
        console.log('Loading products page data');
        
        // Show loading indicators
        const productsList = document.querySelector('.products-list');
        const categoriesList = document.querySelector('.categories-list');
        
        if (productsList) {
            productsList.innerHTML = '<div class="loading-indicator">Loading products...</div>';
        }
        
        if (categoriesList) {
            categoriesList.innerHTML = '<div class="loading-indicator">Loading categories...</div>';
        }
        
        try {
            // Fetch product categories
            const categories = await api.getProductCategories();
            this.data.productCategories = categories;
            
            // Populate category filter and product form category select
            this.populateCategorySelects();
            
            // Render categories
            this.renderCategories();
            
            // Fetch products
            const products = await api.getProducts();
            this.data.products = products;
            
            // Render products
            this.renderProducts();
        } catch (error) {
            console.error('Error loading products data:', error);
            
            if (productsList) {
                productsList.innerHTML = `<div class="error-message">Error loading products: ${error.message}</div>`;
            }
            
            if (categoriesList) {
                categoriesList.innerHTML = `<div class="error-message">Error loading categories: ${error.message}</div>`;
            }
        }
    },
    
    // Populate category selects
    populateCategorySelects() {
        // Populate category filter
        const categoryFilter = document.getElementById('category-filter');
        if (categoryFilter) {
            // Keep the "All Categories" option
            categoryFilter.innerHTML = '<option value="all">All Categories</option>';
            
            // Add categories
            this.data.productCategories.forEach(category => {
                const option = document.createElement('option');
                option.value = category.id;
                option.textContent = category.name;
                categoryFilter.appendChild(option);
            });
        }
        
        // Populate product form category select
        const productCategory = document.getElementById('product-category');
        if (productCategory) {
            productCategory.innerHTML = '';
            
            // Add categories
            this.data.productCategories.forEach(category => {
                const option = document.createElement('option');
                option.value = category.id;
                option.textContent = category.name;
                productCategory.appendChild(option);
            });
            
            // Add empty option if no categories
            if (this.data.productCategories.length === 0) {
                const option = document.createElement('option');
                option.value = '';
                option.textContent = 'No categories available';
                productCategory.appendChild(option);
            }
        }
    },
    
    // Render categories
    renderCategories() {
        const categoriesList = document.querySelector('.categories-list');
        
        if (!categoriesList) return;
        
        // Clear categories list
        categoriesList.innerHTML = '';
        
        // Check if there are categories
        if (this.data.productCategories.length === 0) {
            categoriesList.innerHTML = '<div class="empty-state">No categories found. Add your first category to get started.</div>';
            return;
        }
        
        // Render each category
        this.data.productCategories.forEach(category => {
            const categoryCard = this.createCategoryCard(category);
            categoriesList.appendChild(categoryCard);
        });
    },
    
    // Create category card
    createCategoryCard(category) {
        // Create card element
        const card = document.createElement('div');
        card.className = 'category-card';
        card.dataset.id = category.id;
        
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
        const editBtn = card.querySelector('.edit');
        const deleteBtn = card.querySelector('.delete');
        
        editBtn.addEventListener('click', () => {
            this.editCategory(category.id);
        });
        
        deleteBtn.addEventListener('click', () => {
            this.deleteCategory(category.id);
        });
        
        return card;
    },
    
    // Render products
    renderProducts() {
        const productsList = document.querySelector('.products-list');
        const emptyState = document.getElementById('products-empty');
        
        if (!productsList) return;
        
        // Clear products list
        productsList.innerHTML = '';
        
        // Check if there are products
        if (this.data.products.length === 0) {
            productsList.innerHTML = '';
            emptyState.classList.remove('hidden');
            return;
        }
        
        // Hide empty state
        emptyState.classList.add('hidden');
        
        // Render each product
        this.data.products.forEach(product => {
            const productCard = this.createProductCard(product);
            productsList.appendChild(productCard);
        });
    },
    
    // Create product card
    createProductCard(product) {
        // Create card element
        const card = document.createElement('div');
        card.className = 'product-card';
        card.dataset.id = product.id;
        
        // Find category name
        const category = this.data.productCategories.find(c => c.id === product.product_category_id);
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
        const editBtn = card.querySelector('.edit');
        const deleteBtn = card.querySelector('.delete');
        
        editBtn.addEventListener('click', () => {
            this.editProduct(product.id);
        });
        
        deleteBtn.addEventListener('click', () => {
            this.deleteProduct(product.id);
        });
        
        return card;
    },
    
    // Filter products
    filterProducts() {
        const categoryFilter = document.getElementById('category-filter');
        const searchInput = document.getElementById('product-search');
        
        if (!categoryFilter || !searchInput) return;
        
        const categoryId = categoryFilter.value;
        const searchTerm = searchInput.value.toLowerCase();
        
        // Get all product cards
        const productCards = document.querySelectorAll('.product-card');
        
        // Filter products
        productCards.forEach(card => {
            const productId = parseInt(card.dataset.id);
            const product = this.data.products.find(p => p.id === productId);
            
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
    },
    
    // Show product modal for adding a new product
    showProductModal(productId = null) {
        // Get modal elements
        const modal = document.getElementById('product-modal');
        const modalTitle = document.getElementById('product-modal-title');
        const form = document.getElementById('product-form');
        const idInput = document.getElementById('product-id');
        
        // Clear form
        form.reset();
        
        // Set modal title and product ID
        if (productId) {
            modalTitle.textContent = 'Edit Product';
            idInput.value = productId;
            
            // Find product
            const product = this.data.products.find(p => p.id === productId);
            if (product) {
                // Populate form
                document.getElementById('product-name').value = product.name;
                document.getElementById('product-category').value = product.product_category_id;
                document.getElementById('product-barcode').value = product.barcode || '';
                document.getElementById('product-package-size').value = product.package_size;
                document.getElementById('product-unit').value = product.unit;
                document.getElementById('product-note').value = product.note || '';
                
                // Store current product
                this.data.currentProduct = product;
            }
        } else {
            modalTitle.textContent = 'Add Product';
            idInput.value = '';
            this.data.currentProduct = null;
        }
        
        // Show modal
        modal.classList.remove('hidden');
    },
    
    // Show category modal for adding a new category
    showCategoryModal(categoryId = null) {
        // Get modal elements
        const modal = document.getElementById('category-modal');
        const modalTitle = document.getElementById('category-modal-title');
        const form = document.getElementById('category-form');
        const idInput = document.getElementById('category-id');
        
        // Clear form
        form.reset();
        
        // Set modal title and category ID
        if (categoryId) {
            modalTitle.textContent = 'Edit Category';
            idInput.value = categoryId;
            
            // Find category
            const category = this.data.productCategories.find(c => c.id === categoryId);
            if (category) {
                // Populate form
                document.getElementById('category-name').value = category.name;
                document.getElementById('category-note').value = category.note || '';
                
                // Store current category
                this.data.currentCategory = category;
            }
        } else {
            modalTitle.textContent = 'Add Category';
            idInput.value = '';
            this.data.currentCategory = null;
        }
        
        // Show modal
        modal.classList.remove('hidden');
    },
    
    // Close all modals
    closeAllModals() {
        document.querySelectorAll('.modal').forEach(modal => {
            modal.classList.add('hidden');
        });
    },
    
    // Save product
    async saveProduct() {
        // Get form data
        const form = document.getElementById('product-form');
        const productId = document.getElementById('product-id').value;
        
        // Create product data object
        const productData = {
            name: document.getElementById('product-name').value,
            product_category_id: parseInt(document.getElementById('product-category').value),
            barcode: document.getElementById('product-barcode').value || null,
            package_size: document.getElementById('product-package-size').value,
            unit: document.getElementById('product-unit').value,
            note: document.getElementById('product-note').value || ''
        };
        
        try {
            let savedProduct;
            
            if (productId) {
                // Update existing product
                savedProduct = await api.updateProduct(parseInt(productId), productData);
                console.log('Product updated:', savedProduct);
                
                // Update product in data
                const index = this.data.products.findIndex(p => p.id === parseInt(productId));
                if (index !== -1) {
                    this.data.products[index] = savedProduct;
                }
            } else {
                // Create new product
                savedProduct = await api.createProduct(productData);
                console.log('Product created:', savedProduct);
                
                // Add product to data
                this.data.products.push(savedProduct);
            }
            
            // Close modal
            this.closeAllModals();
            
            // Render products
            this.renderProducts();
        } catch (error) {
            console.error('Error saving product:', error);
            alert(`Error saving product: ${error.message}`);
        }
    },
    
    // Save category
    async saveCategory() {
        // Get form data
        const form = document.getElementById('category-form');
        const categoryId = document.getElementById('category-id').value;
        
        // Create category data object
        const categoryData = {
            name: document.getElementById('category-name').value,
            note: document.getElementById('category-note').value || ''
        };
        
        try {
            let savedCategory;
            
            if (categoryId) {
                // Update existing category
                savedCategory = await api.updateProductCategory(parseInt(categoryId), categoryData);
                console.log('Category updated:', savedCategory);
                
                // Update category in data
                const index = this.data.productCategories.findIndex(c => c.id === parseInt(categoryId));
                if (index !== -1) {
                    this.data.productCategories[index] = savedCategory;
                }
            } else {
                // Create new category
                savedCategory = await api.createProductCategory(categoryData);
                console.log('Category created:', savedCategory);
                
                // Add category to data
                this.data.productCategories.push(savedCategory);
            }
            
            // Close modal
            this.closeAllModals();
            
            // Update category selects
            this.populateCategorySelects();
            
            // Render categories
            this.renderCategories();
            
            // Render products (to update category names)
            this.renderProducts();
        } catch (error) {
            console.error('Error saving category:', error);
            alert(`Error saving category: ${error.message}`);
        }
    },
    
    // Edit product
    editProduct(productId) {
        console.log(`Editing product ${productId}`);
        this.showProductModal(productId);
    },
    
    // Delete product
    deleteProduct(productId) {
        console.log(`Deleting product ${productId}`);
        
        // Find product
        const product = this.data.products.find(p => p.id === productId);
        if (!product) return;
        
        // Set delete target
        this.data.deleteTarget = productId;
        this.data.deleteType = 'product';
        
        // Show confirmation modal
        const confirmModal = document.getElementById('confirm-modal');
        const confirmMessage = document.getElementById('confirm-message');
        
        confirmMessage.textContent = `Are you sure you want to delete the product "${product.name}"?`;
        confirmModal.classList.remove('hidden');
    },
    
    // Edit category
    editCategory(categoryId) {
        console.log(`Editing category ${categoryId}`);
        this.showCategoryModal(categoryId);
    },
    
    // Delete category
    deleteCategory(categoryId) {
        console.log(`Deleting category ${categoryId}`);
        
        // Find category
        const category = this.data.productCategories.find(c => c.id === categoryId);
        if (!category) return;
        
        // Check if category is used by any products
        const productsUsingCategory = this.data.products.filter(p => p.product_category_id === categoryId);
        if (productsUsingCategory.length > 0) {
            alert(`Cannot delete category "${category.name}" because it is used by ${productsUsingCategory.length} product(s).`);
            return;
        }
        
        // Set delete target
        this.data.deleteTarget = categoryId;
        this.data.deleteType = 'category';
        
        // Show confirmation modal
        const confirmModal = document.getElementById('confirm-modal');
        const confirmMessage = document.getElementById('confirm-message');
        
        confirmMessage.textContent = `Are you sure you want to delete the category "${category.name}"?`;
        confirmModal.classList.remove('hidden');
    },
    
    // Confirm delete
    async confirmDelete() {
        const { deleteTarget, deleteType } = this.data;
        
        if (!deleteTarget || !deleteType) {
            this.closeAllModals();
            return;
        }
        
        try {
            if (deleteType === 'product') {
                // Delete product
                await api.deleteProduct(deleteTarget);
                console.log(`Product ${deleteTarget} deleted`);
                
                // Remove product from data
                this.data.products = this.data.products.filter(p => p.id !== deleteTarget);
                
                // Render products
                this.renderProducts();
            } else if (deleteType === 'category') {
                // Delete category
                await api.deleteProductCategory(deleteTarget);
                console.log(`Category ${deleteTarget} deleted`);
                
                // Remove category from data
                this.data.productCategories = this.data.productCategories.filter(c => c.id !== deleteTarget);
                
                // Update category selects
                this.populateCategorySelects();
                
                // Render categories
                this.renderCategories();
            }
            
            // Close modal
            this.closeAllModals();
        } catch (error) {
            console.error(`Error deleting ${deleteType}:`, error);
            alert(`Error deleting ${deleteType}: ${error.message}`);
        }
    }
}; 