/**
 * Base API Service
 * Provides core functionality for API requests
 */

class BaseApiService {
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
        
        if (this.debug) {
            console.log('Token retrieved from localStorage:', this.token ? 'Token exists' : 'No token found');
        }
    }

    /**
     * Set the authentication token
     * @param {string} token - JWT token
     */
    setToken(token) {
        this.token = token;
        localStorage.setItem(this.tokenKey, token);
        
        if (this.debug) {
            console.log('Token set and stored in localStorage:', token ? token.substring(0, 10) + '...' : 'null');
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
        const hasToken = !!this.token;
        if (this.debug) {
            console.log('Authentication check:', hasToken ? 'Authenticated' : 'Not authenticated');
            if (hasToken) {
                console.log('Current token:', this.token.substring(0, 10) + '...');
            }
        }
        return hasToken;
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
            if (this.token) {
                console.log('Using token for request:', this.token.substring(0, 10) + '...');
            } else {
                console.log('No token available for request');
            }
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
        
        // For successful DELETE (204 No Content), there's no JSON to parse
        if (response.status === 204) {
            if (this.debug) {
                console.log('No content response (204)');
            }
            return { success: true };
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
}

export default BaseApiService; 