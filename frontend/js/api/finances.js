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