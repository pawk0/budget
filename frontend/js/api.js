/**
 * API Service for Budget App
 * Handles all API requests to the backend
 */

class ApiService {
    constructor() {
        // Get base URL from configuration
        this.baseUrl = window.AppConfig ? window.AppConfig.api.baseUrl : '/api';
        this.debug = window.AppConfig ? window.AppConfig.api.debug : true;
        this.tokenKey = window.AppConfig ? window.AppConfig.auth.tokenKey : 'token';
        
        // Log the API configuration
        if (this.debug) {
            console.log('API Service initialized with base URL:', this.baseUrl);
        }
        
        // Get token from localStorage
        this.token = localStorage.getItem(this.tokenKey) || null;
    }

    /**
     * Set the authentication token
     * @param {string} token - JWT token
     */
    setToken(token) {
        this.token = token;
        localStorage.setItem(this.tokenKey, token);
        
        if (this.debug) {
            console.log('Token set and stored in localStorage');
        }
    }

    /**
     * Clear the authentication token
     */
    clearToken() {
        this.token = null;
        localStorage.removeItem(this.tokenKey);
        
        if (this.debug) {
            console.log('Token cleared from localStorage');
        }
    }

    /**
     * Check if user is authenticated
     * @returns {boolean} - True if authenticated
     */
    isAuthenticated() {
        return !!this.token;
    }

    /**
     * Get headers for API requests
     * @param {boolean} includeContentType - Whether to include Content-Type header
     * @returns {Object} - Headers object
     */
    getHeaders(includeContentType = true) {
        const headers = {};
        
        if (includeContentType) {
            headers['Content-Type'] = 'application/json';
        }
        
        if (this.token) {
            headers['Authorization'] = `Bearer ${this.token}`;
        }
        
        if (this.debug) {
            console.log('Request headers:', headers);
        }
        
        return headers;
    }

    /**
     * Handle API response
     * @param {Response} response - Fetch API response
     * @returns {Promise} - Promise with response data
     */
    async handleResponse(response) {
        if (this.debug) {
            console.log('Response status:', response.status);
        }
        
        const data = await response.json();
        
        if (this.debug) {
            console.log('Response data:', data);
        }
        
        if (!response.ok) {
            // Handle 401 Unauthorized - clear token and redirect to login
            if (response.status === 401) {
                console.error('Unauthorized request (401). Clearing token.');
                this.clearToken();
                
                if (window.AppConfig && window.AppConfig.auth.redirectOnExpire) {
                    window.location.hash = '#login';
                }
            }
            
            // Throw error with response data
            const errorMessage = data.detail || 'An error occurred';
            throw new Error(errorMessage);
        }
        
        return data;
    }

    /**
     * Login user
     * @param {string} username - Username
     * @param {string} password - Password
     * @returns {Promise} - Promise with login response
     */
    async login(username, password) {
        try {
            if (this.debug) {
                console.log(`Attempting login for user: ${username}`);
                console.log(`API endpoint: ${this.baseUrl}/token`);
            }
            
            const formData = new URLSearchParams();
            formData.append('username', username);
            formData.append('password', password);
            
            const response = await fetch(`${this.baseUrl}/token`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/x-www-form-urlencoded'
                },
                body: formData
            });
            
            if (this.debug) {
                console.log('Login response status:', response.status);
            }
            
            const data = await this.handleResponse(response);
            
            if (this.debug) {
                console.log('Login successful, token received');
            }
            
            this.setToken(data.access_token);
            return data;
        } catch (error) {
            console.error('Login error:', error);
            throw error;
        }
    }

    /**
     * Register new user
     * @param {Object} userData - User data
     * @returns {Promise} - Promise with register response
     */
    async register(userData) {
        try {
            if (this.debug) {
                console.log('Registering new user:', userData.login);
                console.log(`API endpoint: ${this.baseUrl}/users/`);
            }
            
            const response = await fetch(`${this.baseUrl}/users/`, {
                method: 'POST',
                headers: this.getHeaders(),
                body: JSON.stringify(userData)
            });
            
            if (this.debug) {
                console.log('Register response status:', response.status);
            }
            
            return this.handleResponse(response);
        } catch (error) {
            console.error('Registration error:', error);
            throw error;
        }
    }

    /**
     * Get current user information
     * @returns {Promise} - Promise with user data
     */
    async getCurrentUser() {
        try {
            if (this.debug) {
                console.log('Fetching current user data');
                console.log(`API endpoint: ${this.baseUrl}/users/me`);
            }
            
            const response = await fetch(`${this.baseUrl}/users/me`, {
                method: 'GET',
                headers: this.getHeaders()
            });
            
            if (this.debug) {
                console.log('Get user response status:', response.status);
            }
            
            return this.handleResponse(response);
        } catch (error) {
            console.error('Error fetching user data:', error);
            throw error;
        }
    }

    /**
     * Update current user
     * @param {Object} userData - User data to update
     * @returns {Promise} - Promise with updated user data
     */
    async updateCurrentUser(userData) {
        try {
            if (this.debug) {
                console.log('Updating current user data');
                console.log(`API endpoint: ${this.baseUrl}/users/me`);
            }
            
            const response = await fetch(`${this.baseUrl}/users/me`, {
                method: 'PATCH',
                headers: this.getHeaders(),
                body: JSON.stringify(userData)
            });
            
            return this.handleResponse(response);
        } catch (error) {
            console.error('Error updating user data:', error);
            throw error;
        }
    }

    /**
     * Get all currencies
     * @returns {Promise} - Promise with currencies data
     */
    async getCurrencies() {
        try {
            if (this.debug) {
                console.log('Fetching currencies');
                console.log(`API endpoint: ${this.baseUrl}/currencies/`);
            }
            
            const response = await fetch(`${this.baseUrl}/currencies/`, {
                method: 'GET',
                headers: this.getHeaders()
            });
            
            return this.handleResponse(response);
        } catch (error) {
            console.error('Error fetching currencies:', error);
            throw error;
        }
    }

    /**
     * Get all account groups
     * @returns {Promise} - Promise with account groups data
     */
    async getAccountGroups() {
        try {
            if (this.debug) {
                console.log('Fetching account groups');
                console.log(`API endpoint: ${this.baseUrl}/account-groups/`);
            }
            
            const response = await fetch(`${this.baseUrl}/account-groups/`, {
                method: 'GET',
                headers: this.getHeaders()
            });
            
            return this.handleResponse(response);
        } catch (error) {
            console.error('Error fetching account groups:', error);
            throw error;
        }
    }

    /**
     * Get all bank accounts
     * @returns {Promise} - Promise with bank accounts data
     */
    async getBankAccounts() {
        try {
            if (this.debug) {
                console.log('Fetching bank accounts');
                console.log(`API endpoint: ${this.baseUrl}/bank-accounts/`);
            }
            
            const response = await fetch(`${this.baseUrl}/bank-accounts/`, {
                method: 'GET',
                headers: this.getHeaders()
            });
            
            return this.handleResponse(response);
        } catch (error) {
            console.error('Error fetching bank accounts:', error);
            throw error;
        }
    }

    /**
     * Get all product categories
     * @returns {Promise} - Promise with product categories data
     */
    async getProductCategories() {
        try {
            if (this.debug) {
                console.log('Fetching product categories');
                console.log(`API endpoint: ${this.baseUrl}/product-categories/`);
            }
            
            const response = await fetch(`${this.baseUrl}/product-categories/`, {
                method: 'GET',
                headers: this.getHeaders()
            });
            
            return this.handleResponse(response);
        } catch (error) {
            console.error('Error fetching product categories:', error);
            throw error;
        }
    }

    /**
     * Create a new product category
     * @param {Object} categoryData - Category data
     * @returns {Promise} - Promise with created category data
     */
    async createProductCategory(categoryData) {
        try {
            if (this.debug) {
                console.log('Creating product category:', categoryData);
                console.log(`API endpoint: ${this.baseUrl}/product-categories/`);
            }
            
            const response = await fetch(`${this.baseUrl}/product-categories/`, {
                method: 'POST',
                headers: this.getHeaders(),
                body: JSON.stringify(categoryData)
            });
            
            return this.handleResponse(response);
        } catch (error) {
            console.error('Error creating product category:', error);
            throw error;
        }
    }

    /**
     * Update a product category
     * @param {number} categoryId - Category ID
     * @param {Object} categoryData - Category data to update
     * @returns {Promise} - Promise with updated category data
     */
    async updateProductCategory(categoryId, categoryData) {
        try {
            if (this.debug) {
                console.log(`Updating product category ${categoryId}:`, categoryData);
                console.log(`API endpoint: ${this.baseUrl}/product-categories/${categoryId}`);
            }
            
            const response = await fetch(`${this.baseUrl}/product-categories/${categoryId}`, {
                method: 'PATCH',
                headers: this.getHeaders(),
                body: JSON.stringify(categoryData)
            });
            
            return this.handleResponse(response);
        } catch (error) {
            console.error(`Error updating product category ${categoryId}:`, error);
            throw error;
        }
    }

    /**
     * Delete a product category
     * @param {number} categoryId - Category ID
     * @returns {Promise} - Promise with delete response
     */
    async deleteProductCategory(categoryId) {
        try {
            if (this.debug) {
                console.log(`Deleting product category ${categoryId}`);
                console.log(`API endpoint: ${this.baseUrl}/product-categories/${categoryId}`);
            }
            
            const response = await fetch(`${this.baseUrl}/product-categories/${categoryId}`, {
                method: 'DELETE',
                headers: this.getHeaders()
            });
            
            // For successful DELETE (204 No Content), there's no JSON to parse
            if (response.status === 204) {
                if (this.debug) {
                    console.log(`Product category ${categoryId} deleted successfully`);
                }
                return { success: true };
            }
            
            return this.handleResponse(response);
        } catch (error) {
            console.error(`Error deleting product category ${categoryId}:`, error);
            throw error;
        }
    }

    /**
     * Get all products
     * @returns {Promise} - Promise with products data
     */
    async getProducts() {
        try {
            if (this.debug) {
                console.log('Fetching products');
                console.log(`API endpoint: ${this.baseUrl}/products/`);
            }
            
            const response = await fetch(`${this.baseUrl}/products/`, {
                method: 'GET',
                headers: this.getHeaders()
            });
            
            return this.handleResponse(response);
        } catch (error) {
            console.error('Error fetching products:', error);
            throw error;
        }
    }

    /**
     * Get a specific product
     * @param {number} productId - Product ID
     * @returns {Promise} - Promise with product data
     */
    async getProduct(productId) {
        try {
            if (this.debug) {
                console.log(`Fetching product ${productId}`);
                console.log(`API endpoint: ${this.baseUrl}/products/${productId}`);
            }
            
            const response = await fetch(`${this.baseUrl}/products/${productId}`, {
                method: 'GET',
                headers: this.getHeaders()
            });
            
            return this.handleResponse(response);
        } catch (error) {
            console.error(`Error fetching product ${productId}:`, error);
            throw error;
        }
    }

    /**
     * Create a new product
     * @param {Object} productData - Product data
     * @returns {Promise} - Promise with created product data
     */
    async createProduct(productData) {
        try {
            if (this.debug) {
                console.log('Creating product:', productData);
                console.log(`API endpoint: ${this.baseUrl}/products/`);
            }
            
            const response = await fetch(`${this.baseUrl}/products/`, {
                method: 'POST',
                headers: this.getHeaders(),
                body: JSON.stringify(productData)
            });
            
            return this.handleResponse(response);
        } catch (error) {
            console.error('Error creating product:', error);
            throw error;
        }
    }

    /**
     * Update a product
     * @param {number} productId - Product ID
     * @param {Object} productData - Product data to update
     * @returns {Promise} - Promise with updated product data
     */
    async updateProduct(productId, productData) {
        try {
            if (this.debug) {
                console.log(`Updating product ${productId}:`, productData);
                console.log(`API endpoint: ${this.baseUrl}/products/${productId}`);
            }
            
            const response = await fetch(`${this.baseUrl}/products/${productId}`, {
                method: 'PATCH',
                headers: this.getHeaders(),
                body: JSON.stringify(productData)
            });
            
            return this.handleResponse(response);
        } catch (error) {
            console.error(`Error updating product ${productId}:`, error);
            throw error;
        }
    }

    /**
     * Delete a product
     * @param {number} productId - Product ID
     * @returns {Promise} - Promise with delete response
     */
    async deleteProduct(productId) {
        try {
            if (this.debug) {
                console.log(`Deleting product ${productId}`);
                console.log(`API endpoint: ${this.baseUrl}/products/${productId}`);
            }
            
            const response = await fetch(`${this.baseUrl}/products/${productId}`, {
                method: 'DELETE',
                headers: this.getHeaders()
            });
            
            // For successful DELETE (204 No Content), there's no JSON to parse
            if (response.status === 204) {
                if (this.debug) {
                    console.log(`Product ${productId} deleted successfully`);
                }
                return { success: true };
            }
            
            return this.handleResponse(response);
        } catch (error) {
            console.error(`Error deleting product ${productId}:`, error);
            throw error;
        }
    }
}

// Create and export API service instance
const api = new ApiService(); 