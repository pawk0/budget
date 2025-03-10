/**
 * Finances API Service
 * Handles currencies and accounts operations
 */

import BaseApiService from './base.js';

class FinancesApiService extends BaseApiService {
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
                console.log(`API endpoint: ${this.baseUrl}/currencies/`);
            }
            
            const response = await fetch(`${this.baseUrl}/currencies/`, {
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
}

export default FinancesApiService; 