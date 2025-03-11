/**
 * Transactions API Service
 * Handles all transaction-related API calls (transfers, incomes, expenses)
 */

import BaseApiService from './base.js';

class TransactionsApiService extends BaseApiService {
    constructor() {
        super();
        this.debug = true;
    }

    /**
     * Get all transfers
     * @returns {Promise<Array>} - List of transfers
     */
    async getTransfers() {
        console.log('Fetching transfers');
        console.log('API endpoint:', `${this.baseUrl}/transfers`);
        
        try {
            const response = await fetch(`${this.baseUrl}/transfers`, {
                method: 'GET',
                headers: this.getHeaders()
            });
            
            return this.handleResponse(response);
        } catch (error) {
            console.error('Error fetching transfers:', error);
            throw error;
        }
    }

    /**
     * Get transfer by ID
     * @param {number} transferId - Transfer ID
     * @returns {Promise<Object>} - Transfer data
     */
    async getTransfer(transferId) {
        console.log(`Fetching transfer with ID: ${transferId}`);
        console.log('API endpoint:', `${this.baseUrl}/transfers/${transferId}`);
        
        try {
            const response = await fetch(`${this.baseUrl}/transfers/${transferId}`, {
                method: 'GET',
                headers: this.getHeaders()
            });
            
            return this.handleResponse(response);
        } catch (error) {
            console.error(`Error fetching transfer with ID ${transferId}:`, error);
            throw error;
        }
    }

    /**
     * Create a new transfer
     * @param {Object} transferData - Transfer data
     * @returns {Promise<Object>} - Created transfer
     */
    async createTransfer(transferData) {
        console.log('Creating transfer:', transferData);
        console.log('API endpoint:', `${this.baseUrl}/transfers`);
        
        try {
            const response = await fetch(`${this.baseUrl}/transfers`, {
                method: 'POST',
                headers: this.getHeaders(),
                body: JSON.stringify(transferData)
            });
            
            return this.handleResponse(response);
        } catch (error) {
            console.error('Error creating transfer:', error);
            throw error;
        }
    }

    /**
     * Update a transfer
     * @param {number} transferId - Transfer ID
     * @param {Object} transferData - Updated transfer data
     * @returns {Promise<Object>} - Updated transfer
     */
    async updateTransfer(transferId, transferData) {
        console.log(`Updating transfer with ID: ${transferId}`, transferData);
        console.log('API endpoint:', `${this.baseUrl}/transfers/${transferId}`);
        
        try {
            const response = await fetch(`${this.baseUrl}/transfers/${transferId}`, {
                method: 'PATCH',
                headers: this.getHeaders(),
                body: JSON.stringify(transferData)
            });
            
            return this.handleResponse(response);
        } catch (error) {
            console.error(`Error updating transfer with ID ${transferId}:`, error);
            throw error;
        }
    }

    /**
     * Delete a transfer
     * @param {number} transferId - Transfer ID
     * @returns {Promise<void>}
     */
    async deleteTransfer(transferId) {
        console.log(`Deleting transfer with ID: ${transferId}`);
        console.log('API endpoint:', `${this.baseUrl}/transfers/${transferId}`);
        
        try {
            const response = await fetch(`${this.baseUrl}/transfers/${transferId}`, {
                method: 'DELETE',
                headers: this.getHeaders()
            });
            
            return this.handleResponse(response);
        } catch (error) {
            console.error(`Error deleting transfer with ID ${transferId}:`, error);
            throw error;
        }
    }

    /**
     * Get tags for a transfer
     * @param {number} transferId - Transfer ID
     * @returns {Promise<Array>} - List of tags
     */
    async getTransferTags(transferId) {
        console.log(`Fetching tags for transfer with ID: ${transferId}`);
        console.log('API endpoint:', `${this.baseUrl}/tags/transfer/${transferId}`);
        
        try {
            const response = await fetch(`${this.baseUrl}/tags/transfer/${transferId}`, {
                method: 'GET',
                headers: this.getHeaders()
            });
            
            return this.handleResponse(response);
        } catch (error) {
            console.error(`Error fetching tags for transfer with ID ${transferId}:`, error);
            throw error;
        }
    }

    /**
     * Add a tag to a transfer
     * @param {number} transferId - Transfer ID
     * @param {number} tagId - Tag ID
     * @returns {Promise<Object>} - Added tag
     */
    async addTransferTag(transferId, tagId) {
        console.log(`Adding tag ${tagId} to transfer ${transferId}`);
        console.log('API endpoint:', `${this.baseUrl}/tags/transfer`);
        
        try {
            const response = await fetch(`${this.baseUrl}/tags/transfer`, {
                method: 'POST',
                headers: this.getHeaders(),
                body: JSON.stringify({
                    transfer_id: transferId,
                    tag_id: tagId
                })
            });
            
            return this.handleResponse(response);
        } catch (error) {
            console.error(`Error adding tag ${tagId} to transfer ${transferId}:`, error);
            throw error;
        }
    }

    /**
     * Remove a tag from a transfer
     * @param {number} transferId - Transfer ID
     * @param {number} tagId - Tag ID
     * @returns {Promise<void>}
     */
    async removeTransferTag(transferId, tagId) {
        console.log(`Removing tag ${tagId} from transfer ${transferId}`);
        console.log('API endpoint:', `${this.baseUrl}/tags/transfer/${transferId}/${tagId}`);
        
        try {
            const response = await fetch(`${this.baseUrl}/tags/transfer/${transferId}/${tagId}`, {
                method: 'DELETE',
                headers: this.getHeaders()
            });
            
            return this.handleResponse(response);
        } catch (error) {
            console.error(`Error removing tag ${tagId} from transfer ${transferId}:`, error);
            throw error;
        }
    }
}

export default TransactionsApiService; 