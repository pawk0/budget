/**
 * Products API Service
 * Handles products and product categories operations
 */

import BaseApiService from './base.js';

class ProductsApiService extends BaseApiService {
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
            
            return this.handleResponse(response);
        } catch (error) {
            console.error(`Error deleting product ${productId}:`, error);
            throw error;
        }
    }

    /**
     * Get all shops
     * @returns {Promise<Array>} - List of shops
     */
    async getShops() {
        console.log('Fetching shops');
        console.log('API endpoint:', `${this.baseUrl}/shops`);
        
        try {
            const response = await fetch(`${this.baseUrl}/shops`, {
                method: 'GET',
                headers: this.getHeaders()
            });
            
            return this.handleResponse(response);
        } catch (error) {
            console.error('Error fetching shops:', error);
            throw error;
        }
    }

    /**
     * Get shop by ID
     * @param {number} shopId - Shop ID
     * @returns {Promise<Object>} - Shop data
     */
    async getShop(shopId) {
        console.log(`Fetching shop with ID: ${shopId}`);
        console.log('API endpoint:', `${this.baseUrl}/shops/${shopId}`);
        
        try {
            const response = await fetch(`${this.baseUrl}/shops/${shopId}`, {
                method: 'GET',
                headers: this.getHeaders()
            });
            
            return this.handleResponse(response);
        } catch (error) {
            console.error(`Error fetching shop with ID ${shopId}:`, error);
            throw error;
        }
    }

    /**
     * Create a new shop
     * @param {Object} shopData - Shop data
     * @returns {Promise<Object>} - Created shop
     */
    async createShop(shopData) {
        console.log('Creating shop:', shopData);
        console.log('API endpoint:', `${this.baseUrl}/shops`);
        
        try {
            const response = await fetch(`${this.baseUrl}/shops`, {
                method: 'POST',
                headers: this.getHeaders(),
                body: JSON.stringify(shopData)
            });
            
            return this.handleResponse(response);
        } catch (error) {
            console.error('Error creating shop:', error);
            throw error;
        }
    }

    /**
     * Update a shop
     * @param {number} shopId - Shop ID
     * @param {Object} shopData - Updated shop data
     * @returns {Promise<Object>} - Updated shop
     */
    async updateShop(shopId, shopData) {
        console.log(`Updating shop with ID: ${shopId}`, shopData);
        console.log('API endpoint:', `${this.baseUrl}/shops/${shopId}`);
        
        try {
            const response = await fetch(`${this.baseUrl}/shops/${shopId}`, {
                method: 'PATCH',
                headers: this.getHeaders(),
                body: JSON.stringify(shopData)
            });
            
            return this.handleResponse(response);
        } catch (error) {
            console.error(`Error updating shop with ID ${shopId}:`, error);
            throw error;
        }
    }

    /**
     * Delete a shop
     * @param {number} shopId - Shop ID
     * @returns {Promise<void>}
     */
    async deleteShop(shopId) {
        console.log(`Deleting shop with ID: ${shopId}`);
        console.log('API endpoint:', `${this.baseUrl}/shops/${shopId}`);
        
        try {
            const response = await fetch(`${this.baseUrl}/shops/${shopId}`, {
                method: 'DELETE',
                headers: this.getHeaders()
            });
            
            return this.handleResponse(response);
        } catch (error) {
            console.error(`Error deleting shop with ID ${shopId}:`, error);
            throw error;
        }
    }
}

export default ProductsApiService; 