/**
 * Currencies API Service
 * Handles currencies operations
 */

import BaseApiService from './base.js';

class CurrenciesApiService extends BaseApiService {
    /**
     * Get all currencies
     * @returns {Promise} - Promise with currencies data
     */
    async getCurrencies() {
        try {
            if (this.debug) {
                console.log('Fetching currencies');
                console.log(`API endpoint: ${this.baseUrl}/currencies`);
            }

            const response = await fetch(`${this.baseUrl}/currencies`, {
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
     * Get a specific currency
     * @param {number} currencyId - Currency ID
     * @returns {Promise} - Promise with currency data
     */
    async getCurrency(currencyId) {
        try {
            if (this.debug) {
                console.log(`Fetching currency ${currencyId}`);
                console.log(`API endpoint: ${this.baseUrl}/currencies/${currencyId}`);
            }

            const response = await fetch(`${this.baseUrl}/currencies/${currencyId}`, {
                method: 'GET',
                headers: this.getHeaders()
            });

            return this.handleResponse(response);
        } catch (error) {
            console.error(`Error fetching currency ${currencyId}:`, error);
            throw error;
        }
    }

    /**
     * Create a new currency
     * @param {Object} currencyData - Currency data
     * @returns {Promise} - Promise with created currency data
     */
    async createCurrency(currencyData) {
        try {
            if (this.debug) {
                console.log('Creating currency:', currencyData);
                console.log(`API endpoint: ${this.baseUrl}/currencies`);
            }

            const response = await fetch(`${this.baseUrl}/currencies`, {
                method: 'POST',
                headers: this.getHeaders(),
                body: JSON.stringify(currencyData)
            });

            return this.handleResponse(response);
        } catch (error) {
            console.error('Error creating currency:', error);
            throw error;
        }
    }

    /**
     * Update a currency
     * @param {number} currencyId - Currency ID
     * @param {Object} currencyData - Currency data to update
     * @returns {Promise} - Promise with updated currency data
     */
    async updateCurrency(currencyId, currencyData) {
        try {
            if (this.debug) {
                console.log(`Updating currency ${currencyId}:`, currencyData);
                console.log(`API endpoint: ${this.baseUrl}/currencies/${currencyId}`);
            }

            const response = await fetch(`${this.baseUrl}/currencies/${currencyId}`, {
                method: 'PATCH',
                headers: this.getHeaders(),
                body: JSON.stringify(currencyData)
            });

            return this.handleResponse(response);
        } catch (error) {
            console.error(`Error updating currency ${currencyId}:`, error);
            throw error;
        }
    }

    /**
     * Delete a currency
     * @param {number} currencyId - Currency ID
     * @returns {Promise} - Promise with delete response
     */
    async deleteCurrency(currencyId) {
        try {
            if (this.debug) {
                console.log(`Deleting currency ${currencyId}`);
                console.log(`API endpoint: ${this.baseUrl}/currencies/${currencyId}`);
            }

            const response = await fetch(`${this.baseUrl}/currencies/${currencyId}`, {
                method: 'DELETE',
                headers: this.getHeaders()
            });

            return this.handleResponse(response);
        } catch (error) {
            console.error(`Error deleting currency ${currencyId}:`, error);
            throw error;
        }
    }
}

export default CurrenciesApiService; 