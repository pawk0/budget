/**
 * API Service for Budget App
 * Handles all API requests to the backend
 */

class ApiService {
    constructor() {
        // Get base URL from configuration
        this.baseUrl = window.AppConfig ? window.AppConfig.api.baseUrl : '/api';
        this.debug = window.AppConfig ? window.AppConfig.api.debug : true;
        this.tokenKey = window.AppConfig ? window.AppConfig.auth.tokenKey : 'token';
        
        // Log the API configuration
        if (this.debug) {
            console.log('API Service initialized with base URL:', this.baseUrl);
        }
        
        // Get token from localStorage
        this.token = localStorage.getItem(this.tokenKey) || null;
    }

    /**
     * Set the authentication token
     * @param {string} token - JWT token
     */
    setToken(token) {
        this.token = token;
        localStorage.setItem(this.tokenKey, token);
        
        if (this.debug) {
            console.log('Token set and stored in localStorage');
        }
    }

    /**
     * Clear the authentication token
     */
    clearToken() {
        this.token = null;
        localStorage.removeItem(this.tokenKey);
        
        if (this.debug) {
            console.log('Token cleared from localStorage');
        }
    }

    /**
     * Check if user is authenticated
     * @returns {boolean} - True if authenticated
     */
    isAuthenticated() {
        return !!this.token;
    }

    /**
     * Get headers for API requests
     * @param {boolean} includeContentType - Whether to include Content-Type header
     * @returns {Object} - Headers object
     */
    getHeaders(includeContentType = true) {
        const headers = {};
        
        if (includeContentType) {
            headers['Content-Type'] = 'application/json';
        }
        
        if (this.token) {
            headers['Authorization'] = `Bearer ${this.token}`;
        }
        
        if (this.debug) {
            console.log('Request headers:', headers);
        }
        
        return headers;
    }

    /**
     * Handle API response
     * @param {Response} response - Fetch API response
     * @returns {Promise} - Promise with response data
     */
    async handleResponse(response) {
        if (this.debug) {
            console.log('Response status:', response.status);
        }
        
        const data = await response.json();
        
        if (this.debug) {
            console.log('Response data:', data);
        }
        
        if (!response.ok) {
            // Handle 401 Unauthorized - clear token and redirect to login
            if (response.status === 401) {
                console.error('Unauthorized request (401). Clearing token.');
                this.clearToken();
                
                if (window.AppConfig && window.AppConfig.auth.redirectOnExpire) {
                    window.location.hash = '#login';
                }
            }
            
            // Throw error with response data
            const errorMessage = data.detail || 'An error occurred';
            throw new Error(errorMessage);
        }
        
        return data;
    }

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
                console.log('Login successful, token received');
            }
            
            this.setToken(data.access_token);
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

// Create and export API service instance
const api = new ApiService(); 