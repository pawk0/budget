/**
 * Configuration file for Budget App
 * Contains settings that can be adjusted based on the environment
 */

const AppConfig = {
    // API Configuration
    api: {
        // Base URL for API requests
        // Change this to match your backend server URL
        // Examples:
        // - Local development: 'http://localhost:8000/api'
        // - Production: '/api' (relative to the domain)
        baseUrl: 'http://localhost:8000/api',
        
        // Timeout for API requests in milliseconds
        timeout: 10000,
        
        // Whether to include detailed logs for API requests
        debug: true
    },
    
    // Authentication Configuration
    auth: {
        // Name of the localStorage key for storing the JWT token
        tokenKey: 'budget_app_token',
        
        // Token expiration handling
        // Set to true to automatically redirect to login when token expires
        redirectOnExpire: true
    }
};

// Export the configuration
window.AppConfig = AppConfig; 