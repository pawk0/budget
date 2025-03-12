/**
 * Finances API Service
 * Handles currencies, accounts and account groups operations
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

    /**
     * Get all account groups
     * @returns {Promise} - Promise with account groups data
     */
    async getAccountGroups() {
        try {
            if (this.debug) {
                console.log('Fetching account groups');
                console.log(`API endpoint: ${this.baseUrl}/account-groups`);
            }
            
            const response = await fetch(`${this.baseUrl}/account-groups`, {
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
     * Get a specific account group
     * @param {number} groupId - Account group ID
     * @returns {Promise} - Promise with account group data
     */
    async getAccountGroup(groupId) {
        try {
            if (this.debug) {
                console.log(`Fetching account group ${groupId}`);
                console.log(`API endpoint: ${this.baseUrl}/account-groups/${groupId}`);
            }
            
            const response = await fetch(`${this.baseUrl}/account-groups/${groupId}`, {
                method: 'GET',
                headers: this.getHeaders()
            });
            
            return this.handleResponse(response);
        } catch (error) {
            console.error(`Error fetching account group ${groupId}:`, error);
            throw error;
        }
    }

    /**
     * Create a new account group
     * @param {Object} groupData - Account group data
     * @returns {Promise} - Promise with created account group data
     */
    async createAccountGroup(groupData) {
        try {
            if (this.debug) {
                console.log('Creating account group');
                console.log(`API endpoint: ${this.baseUrl}/account-groups`);
                console.log('Data:', groupData);
            }
            
            const response = await fetch(`${this.baseUrl}/account-groups`, {
                method: 'POST',
                headers: this.getHeaders(),
                body: JSON.stringify(groupData)
            });
            
            return this.handleResponse(response);
        } catch (error) {
            console.error('Error creating account group:', error);
            throw error;
        }
    }

    /**
     * Update an account group
     * @param {number} groupId - Account group ID
     * @param {Object} groupData - Account group data
     * @returns {Promise} - Promise with updated account group data
     */
    async updateAccountGroup(groupId, groupData) {
        try {
            if (this.debug) {
                console.log(`Updating account group ${groupId}`);
                console.log(`API endpoint: ${this.baseUrl}/account-groups/${groupId}`);
                console.log('Data:', groupData);
            }
            
            const response = await fetch(`${this.baseUrl}/account-groups/${groupId}`, {
                method: 'PATCH',
                headers: this.getHeaders(),
                body: JSON.stringify(groupData)
            });
            
            return this.handleResponse(response);
        } catch (error) {
            console.error(`Error updating account group ${groupId}:`, error);
            throw error;
        }
    }

    /**
     * Delete an account group
     * @param {number} groupId - Account group ID
     * @returns {Promise} - Promise with deletion status
     */
    async deleteAccountGroup(groupId) {
        try {
            if (this.debug) {
                console.log(`Deleting account group ${groupId}`);
                console.log(`API endpoint: ${this.baseUrl}/account-groups/${groupId}`);
            }
            
            const response = await fetch(`${this.baseUrl}/account-groups/${groupId}`, {
                method: 'DELETE',
                headers: this.getHeaders()
            });
            
            return this.handleResponse(response);
        } catch (error) {
            console.error(`Error deleting account group ${groupId}:`, error);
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
                console.log(`API endpoint: ${this.baseUrl}/bank-accounts`);
            }
            
            const response = await fetch(`${this.baseUrl}/bank-accounts`, {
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
     * Get a specific bank account
     * @param {number} accountId - Bank account ID
     * @returns {Promise} - Promise with bank account data
     */
    async getBankAccount(accountId) {
        try {
            if (this.debug) {
                console.log(`Fetching bank account ${accountId}`);
                console.log(`API endpoint: ${this.baseUrl}/bank-accounts/${accountId}`);
            }
            
            const response = await fetch(`${this.baseUrl}/bank-accounts/${accountId}`, {
                method: 'GET',
                headers: this.getHeaders()
            });
            
            return this.handleResponse(response);
        } catch (error) {
            console.error(`Error fetching bank account ${accountId}:`, error);
            throw error;
        }
    }

    /**
     * Create a new bank account
     * @param {Object} accountData - Bank account data
     * @returns {Promise} - Promise with created bank account data
     */
    async createBankAccount(accountData) {
        try {
            if (this.debug) {
                console.log('Creating bank account');
                console.log(`API endpoint: ${this.baseUrl}/bank-accounts`);
                console.log('Data:', accountData);
            }
            
            const response = await fetch(`${this.baseUrl}/bank-accounts`, {
                method: 'POST',
                headers: this.getHeaders(),
                body: JSON.stringify(accountData)
            });
            
            return this.handleResponse(response);
        } catch (error) {
            console.error('Error creating bank account:', error);
            throw error;
        }
    }

    /**
     * Update a bank account
     * @param {number} accountId - Bank account ID
     * @param {Object} accountData - Bank account data
     * @returns {Promise} - Promise with updated bank account data
     */
    async updateBankAccount(accountId, accountData) {
        try {
            if (this.debug) {
                console.log(`Updating bank account ${accountId}`);
                console.log(`API endpoint: ${this.baseUrl}/bank-accounts/${accountId}`);
                console.log('Data:', accountData);
            }
            
            const response = await fetch(`${this.baseUrl}/bank-accounts/${accountId}`, {
                method: 'PATCH',
                headers: this.getHeaders(),
                body: JSON.stringify(accountData)
            });
            
            return this.handleResponse(response);
        } catch (error) {
            console.error(`Error updating bank account ${accountId}:`, error);
            throw error;
        }
    }

    /**
     * Delete a bank account
     * @param {number} accountId - Bank account ID
     * @returns {Promise} - Promise with deletion status
     */
    async deleteBankAccount(accountId) {
        try {
            if (this.debug) {
                console.log(`Deleting bank account ${accountId}`);
                console.log(`API endpoint: ${this.baseUrl}/bank-accounts/${accountId}`);
            }
            
            const response = await fetch(`${this.baseUrl}/bank-accounts/${accountId}`, {
                method: 'DELETE',
                headers: this.getHeaders()
            });
            
            return this.handleResponse(response);
        } catch (error) {
            console.error(`Error deleting bank account ${accountId}:`, error);
            throw error;
        }
    }
}

export default FinancesApiService; 