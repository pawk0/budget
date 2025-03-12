/**
 * Shops API Service
 * Handles shops operations
 */

import BaseApiService from './base.js';

class ShopsApiService extends BaseApiService {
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

export default ShopsApiService;