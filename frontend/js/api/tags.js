/**
 * Tags API Service
 * Handles Tags operations
 */

import BaseApiService from './base.js';

// TODO: routes have been updated on the backend
class TagsApiService extends BaseApiService {
    /**
     * Get all Tags
     * @returns {Promise<Array>} - List of tags
     */
    async getTags() {
        console.log('Fetching tags');
        console.log('API endpoint:', `${this.baseUrl}/tags`);

        try {
            const response = await fetch(`${this.baseUrl}/tags`, {
                method: 'GET',
                headers: this.getHeaders()
            });

            return this.handleResponse(response);
        } catch (error) {
            console.error('Error fetching tags:', error);
            throw error;
        }
    }

    /**
     * Get tag by ID
     * @param {number} tagId - Tag ID
     * @returns {Promise<Object>} - Tag data
     */
    async getTag(tagId) {
        console.log(`Fetching tag with ID: ${tagId}`);
        console.log('API endpoint:', `${this.baseUrl}/tags/${tagId}`);

        try {
            const response = await fetch(`${this.baseUrl}/tags/${tagId}`, {
                method: 'GET',
                headers: this.getHeaders()
            });

            return this.handleResponse(response);
        } catch (error) {
            console.error(`Error fetching tag with ID ${tagId}:`, error);
            throw error;
        }
    }

    /**
     * Create a new tag
     * @param {Object} tagData - Tag data
     * @returns {Promise<Object>} - Created tag
     */
    async createTag(tagData) {
        console.log('Creating tag:', tagData);
        console.log('API endpoint:', `${this.baseUrl}/tags`);

        try {
            const response = await fetch(`${this.baseUrl}/tags`, {
                method: 'POST',
                headers: this.getHeaders(),
                body: JSON.stringify(tagData)
            });

            return this.handleResponse(response);
        } catch (error) {
            console.error('Error creating tag:', error);
            throw error;
        }
    }

    /**
     * Update a tag
     * @param {number} tagId - tag ID
     * @param {Object} tagData - Updated tag data
     * @returns {Promise<Object>} - Updated tag
     */
    async updateTag(tagId, tagData) {
        console.log(`Updating tag with ID: ${tagId}`, tagData);
        console.log('API endpoint:', `${this.baseUrl}/tags/${tagId}`);

        try {
            const response = await fetch(`${this.baseUrl}/tags/${tagId}`, {
                method: 'PATCH',
                headers: this.getHeaders(),
                body: JSON.stringify(tagData)
            });

            return this.handleResponse(response);
        } catch (error) {
            console.error(`Error updating tag with ID ${tagId}:`, error);
            throw error;
        }
    }

    /**
     * Delete a tag
     * @param {number} tagId - tag ID
     * @returns {Promise<void>}
     */
    async deleteTag(tagId) {
        console.log(`Deleting tag with ID: ${tagId}`);
        console.log('API endpoint:', `${this.baseUrl}/tags/${tagId}`);

        try {
            const response = await fetch(`${this.baseUrl}/tags/${tagId}`, {
                method: 'DELETE',
                headers: this.getHeaders()
            });

            return this.handleResponse(response);
        } catch (error) {
            console.error(`Error deleting tag with ID ${tagId}:`, error);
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


    /**
     * Get tags for an income
     * @param {number} incomeId - income ID
     * @returns {Promise<Array>} - List of tags
     */
    async getIncomeTags(incomeId) {
        console.log(`Fetching tags for income with ID: ${incomeId}`);
        console.log('API endpoint:', `${this.baseUrl}/tags/income/${incomeId}`);

        try {
            const response = await fetch(`${this.baseUrl}/tags/income/${incomeId}`, {
                method: 'GET',
                headers: this.getHeaders()
            });

            return this.handleResponse(response);
        } catch (error) {
            console.error(`Error fetching tags for income with ID ${incomeId}:`, error);
            throw error;
        }
    }

    /**
     * Add a tag to an income
     * @param {number} incomeId - income ID
     * @param {number} tagId - Tag ID
     * @returns {Promise<Object>} - Added tag
     */
    async addIncomeTag(incomeId, tagId) {
        console.log(`Adding tag ${tagId} to income ${incomeId}`);
        console.log('API endpoint:', `${this.baseUrl}/tags/income`);

        try {
            const response = await fetch(`${this.baseUrl}/tags/income`, {
                method: 'POST',
                headers: this.getHeaders(),
                body: JSON.stringify({
                    income_id: incomeId,
                    tag_id: tagId
                })
            });

            return this.handleResponse(response);
        } catch (error) {
            console.error(`Error adding tag ${tagId} to income ${incomeId}:`, error);
            throw error;
        }
    }

    /**
     * Remove a tag from an income
     * @param {number} incomeId - income ID
     * @param {number} tagId - Tag ID
     * @returns {Promise<void>}
     */
    async removeIncomeTag(incomeId, tagId) {
        console.log(`Removing tag ${tagId} from income ${incomeId}`);
        console.log('API endpoint:', `${this.baseUrl}/tags/income/${incomeId}/${tagId}`);

        try {
            const response = await fetch(`${this.baseUrl}/tags/income/${incomeId}/${tagId}`, {
                method: 'DELETE',
                headers: this.getHeaders()
            });

            return this.handleResponse(response);
        } catch (error) {
            console.error(`Error removing tag ${tagId} from income ${incomeId}:`, error);
            throw error;
        }
    }

    /**
     * Get tags for an expense
     * @param {number} expenseId - expense ID
     * @returns {Promise<Array>} - List of tags
     */
    async getExpenseTags(expenseId) {
        console.log(`Fetching tags for expense with ID: ${expenseId}`);
        console.log('API endpoint:', `${this.baseUrl}/tags/expense/${expenseId}`);

        try {
            const response = await fetch(`${this.baseUrl}/tags/expense/${expenseId}`, {
                method: 'GET',
                headers: this.getHeaders()
            });

            return this.handleResponse(response);
        } catch (error) {
            console.error(`Error fetching tags for expense with ID ${expenseId}:`, error);
            throw error;
        }
    }

    /**
     * Add a tag to an expense
     * @param {number} expenseId - expense ID
     * @param {number} tagId - Tag ID
     * @returns {Promise<Object>} - Added tag
     */
    async addExpenseTag(expenseId, tagId) {
        console.log(`Adding tag ${tagId} to expense ${expenseId}`);
        console.log('API endpoint:', `${this.baseUrl}/tags/expense`);

        try {
            const response = await fetch(`${this.baseUrl}/tags/expense`, {
                method: 'POST',
                headers: this.getHeaders(),
                body: JSON.stringify({
                    expense_id: expenseId,
                    tag_id: tagId
                })
            });

            return this.handleResponse(response);
        } catch (error) {
            console.error(`Error adding tag ${tagId} to expense ${expenseId}:`, error);
            throw error;
        }
    }

    /**
     * Remove a tag from an expense
     * @param {number} expenseId - expense ID
     * @param {number} tagId - Tag ID
     * @returns {Promise<void>}
     */
    async removeExpenseTag(expenseId, tagId) {
        console.log(`Removing tag ${tagId} from expense ${expenseId}`);
        console.log('API endpoint:', `${this.baseUrl}/tags/expense/${expenseId}/${tagId}`);

        try {
            const response = await fetch(`${this.baseUrl}/tags/expense/${expenseId}/${tagId}`, {
                method: 'DELETE',
                headers: this.getHeaders()
            });

            return this.handleResponse(response);
        } catch (error) {
            console.error(`Error removing tag ${tagId} from expense ${expenseId}:`, error);
            throw error;
        }
    }
}

export default TagsApiService;