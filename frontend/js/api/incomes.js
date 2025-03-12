/**
 * Incomes API Service
 * Handles income and income categories operations
 */

import BaseApiService from './base.js';

class IncomesApiService extends BaseApiService {

    /**
     * Get a specific income category
     * @param {number} incomeCategoryId - Income Category ID
     * @returns {Promise} - Promise with income category data
     */
    async getIncomeCategory(incomeCategoryId) {
        try {
            if (this.debug) {
                console.log(`Fetching income category ${incomeCategoryId}`);
                console.log(`API endpoint: ${this.baseUrl}/income-categories/${incomeCategoryId}`);
            }

            const response = await fetch(`${this.baseUrl}/income-categories/${incomeCategoryId}`, {
                method: 'GET',
                headers: this.getHeaders()
            });

            return this.handleResponse(response);
        } catch (error) {
            console.error(`Error fetching income category ${incomeCategoryId}:`, error);
            throw error;
        }
    }

    /**
     * Get all income categories
     * @returns {Promise} - Promise with income categories data
     */
    async getIncomeCategories() {
        try {
            if (this.debug) {
                console.log('Fetching income categories');
                console.log(`API endpoint: ${this.baseUrl}/income-categories`);
            }

            const response = await fetch(`${this.baseUrl}/income-categories`, {
                method: 'GET',
                headers: this.getHeaders()
            });

            return this.handleResponse(response);
        } catch (error) {
            console.error('Error fetching income categories:', error);
            throw error;
        }
    }

    /**
     * Create a new income category
     * @param {Object} categoryData - Category data
     * @returns {Promise} - Promise with created category data
     */
    async createIncomeCategory(categoryData) {
        try {
            if (this.debug) {
                console.log('Creating income category:', categoryData);
                console.log(`API endpoint: ${this.baseUrl}/income-categories`);
            }

            const response = await fetch(`${this.baseUrl}/income-categories`, {
                method: 'POST',
                headers: this.getHeaders(),
                body: JSON.stringify(categoryData)
            });

            return this.handleResponse(response);
        } catch (error) {
            console.error('Error creating income category:', error);
            throw error;
        }
    }

    /**
     * Update an income category
     * @param {number} categoryId - Category ID
     * @param {Object} categoryData - Category data to update
     * @returns {Promise} - Promise with updated category data
     */
    async updateIncomeCategory(categoryId, categoryData) {
        try {
            if (this.debug) {
                console.log(`Updating income category ${categoryId}:`, categoryData);
                console.log(`API endpoint: ${this.baseUrl}/income-categories/${categoryId}`);
            }

            const response = await fetch(`${this.baseUrl}/income-categories/${categoryId}`, {
                method: 'PATCH',
                headers: this.getHeaders(),
                body: JSON.stringify(categoryData)
            });

            return this.handleResponse(response);
        } catch (error) {
            console.error(`Error updating income category ${categoryId}:`, error);
            throw error;
        }
    }

    /**
     * Delete an income category
     * @param {number} categoryId - Category ID
     * @returns {Promise} - Promise with delete response
     */
    async deleteIncomeCategory(categoryId) {
        try {
            if (this.debug) {
                console.log(`Deleting income category ${categoryId}`);
                console.log(`API endpoint: ${this.baseUrl}/income-categories/${categoryId}`);
            }

            const response = await fetch(`${this.baseUrl}/income-categories/${categoryId}`, {
                method: 'DELETE',
                headers: this.getHeaders()
            });

            return this.handleResponse(response);
        } catch (error) {
            console.error(`Error deleting income category ${categoryId}:`, error);
            throw error;
        }
    }


    /**
     * Get all incomes
     * @returns {Promise} - Promise with incomes data
     */
    async getIncomes() {
        try {
            if (this.debug) {
                console.log('Fetching incomes');
                console.log(`API endpoint: ${this.baseUrl}/incomes`);
            }

            const response = await fetch(`${this.baseUrl}/incomes`, {
                method: 'GET',
                headers: this.getHeaders()
            });

            return this.handleResponse(response);
        } catch (error) {
            console.error('Error fetching incomes:', error);
            throw error;
        }
    }

    /**
     * Get a specific income
     * @param {number} incomeId - income ID
     * @returns {Promise} - Promise with income data
     */
    async getIncome(incomeId) {
        try {
            if (this.debug) {
                console.log(`Fetching income ${incomeId}`);
                console.log(`API endpoint: ${this.baseUrl}/incomes/${incomeId}`);
            }

            const response = await fetch(`${this.baseUrl}/incomes/${incomeId}`, {
                method: 'GET',
                headers: this.getHeaders()
            });

            return this.handleResponse(response);
        } catch (error) {
            console.error(`Error fetching income ${incomeId}:`, error);
            throw error;
        }
    }

    /**
     * Create a new income
     * @param {Object} incomeData - income data
     * @returns {Promise} - Promise with created income data
     */
    async createIncome(incomeData) {
        try {
            if (this.debug) {
                console.log('Creating income:', incomeData);
                console.log(`API endpoint: ${this.baseUrl}/incomes`);
            }

            const response = await fetch(`${this.baseUrl}/incomes`, {
                method: 'POST',
                headers: this.getHeaders(),
                body: JSON.stringify(incomeData)
            });

            return this.handleResponse(response);
        } catch (error) {
            console.error('Error creating income:', error);
            throw error;
        }
    }

    /**
     * Update an income
     * @param {number} incomeId - income ID
     * @param {Object} incomeData - income data to update
     * @returns {Promise} - Promise with updated income data
     */
    async updateIncome(incomeId, incomeData) {
        try {
            if (this.debug) {
                console.log(`Updating income ${incomeId}:`, incomeData);
                console.log(`API endpoint: ${this.baseUrl}/incomes/${incomeId}`);
            }

            const response = await fetch(`${this.baseUrl}/incomes/${incomeId}`, {
                method: 'PATCH',
                headers: this.getHeaders(),
                body: JSON.stringify(incomeData)
            });

            return this.handleResponse(response);
        } catch (error) {
            console.error(`Error updating income ${incomeId}:`, error);
            throw error;
        }
    }

    /**
     * Delete an income
     * @param {number} incomeId - income ID
     * @returns {Promise} - Promise with delete response
     */
    async deleteIncome(incomeId) {
        try {
            if (this.debug) {
                console.log(`Deleting income ${incomeId}`);
                console.log(`API endpoint: ${this.baseUrl}/incomes/${incomeId}`);
            }

            const response = await fetch(`${this.baseUrl}/incomes/${incomeId}`, {
                method: 'DELETE',
                headers: this.getHeaders()
            });

            return this.handleResponse(response);
        } catch (error) {
            console.error(`Error deleting income ${incomeId}:`, error);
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
}

export default IncomesApiService;