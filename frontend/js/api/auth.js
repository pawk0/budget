/**
 * Authentication API Service
 * Handles user authentication and user profile operations
 */

import BaseApiService from './base.js';

class AuthApiService extends BaseApiService {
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
                console.log('Login successful, token received:', data);
                console.log('Token value:', data.access_token);
            }
            
            // Store the token
            this.setToken(data.access_token);
            
            // Verify token was stored
            if (this.debug) {
                const storedToken = localStorage.getItem(this.tokenKey);
                console.log('Verified token in localStorage:', storedToken ? 'Token exists' : 'No token found');
                console.log('Current instance token:', this.token ? 'Token exists' : 'No token found');
            }
            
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
                console.log('Using token:', this.token ? 'Token exists' : 'No token found');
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
     * Set base currency for current user
     * @param {number} currencyId - Currency ID to set as base
     * @returns {Promise} - Promise with updated user data
     */
    async setBaseCurrency(currencyId) {
        try {
            if (this.debug) {
                console.log(`Setting base currency to ${currencyId}`);
                console.log(`API endpoint: ${this.baseUrl}/users/me`);
            }
            
            const userData = {
                base_currency_id: currencyId
            };
            
            const response = await fetch(`${this.baseUrl}/users/me`, {
                method: 'PATCH',
                headers: this.getHeaders(),
                body: JSON.stringify(userData)
            });
            
            return this.handleResponse(response);
        } catch (error) {
            console.error(`Error setting base currency to ${currencyId}:`, error);
            throw error;
        }
    }
}

export default AuthApiService; 