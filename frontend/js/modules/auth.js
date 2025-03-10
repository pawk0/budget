/**
 * Authentication Module
 * Handles user authentication and profile management
 */

import api from '../api/index.js';
import * as dom from '../utils/dom.js';

/**
 * Initialize authentication module
 * @param {Object} app - Main application object
 */
export function init(app) {
    setupEventListeners(app);
    checkAuthentication(app);
}

/**
 * Setup authentication event listeners
 * @param {Object} app - Main application object
 */
function setupEventListeners(app) {
    // Login form
    const loginForm = dom.getById('login-form');
    if (loginForm) {
        dom.on(loginForm, 'submit', (e) => {
            e.preventDefault();
            handleLogin(app);
        });
    }
    
    // Register form
    const registerForm = dom.getById('register-form');
    if (registerForm) {
        dom.on(registerForm, 'submit', (e) => {
            e.preventDefault();
            handleRegister(app);
        });
    }
    
    // Logout button
    const logoutBtn = dom.getById('logout-btn');
    if (logoutBtn) {
        dom.on(logoutBtn, 'click', (e) => {
            e.preventDefault();
            logout(app);
        });
    }
}

/**
 * Check if user is authenticated
 * @param {Object} app - Main application object
 */
export function checkAuthentication(app) {
    const isAuthenticated = api.isAuthenticated();
    console.log('Authentication check:', isAuthenticated ? 'User is authenticated' : 'User is not authenticated');
    
    updateAuthUI(isAuthenticated);
    
    if (isAuthenticated) {
        // Fetch user data if authenticated
        fetchUserData(app);
    }
}

/**
 * Update UI based on authentication status
 * @param {boolean} isAuthenticated - Whether user is authenticated
 */
export function updateAuthUI(isAuthenticated) {
    console.log('Updating UI for authentication status:', isAuthenticated);
    
    const authRequired = dom.getAll('.auth-required');
    const authNotRequired = dom.getAll('.auth-not-required');
    
    if (isAuthenticated) {
        authRequired.forEach(el => dom.show(el));
        authNotRequired.forEach(el => dom.hide(el));
    } else {
        authRequired.forEach(el => dom.hide(el));
        authNotRequired.forEach(el => dom.show(el));
    }
}

/**
 * Fetch user data
 * @param {Object} app - Main application object
 */
export async function fetchUserData(app) {
    console.log('Fetching user data...');
    
    try {
        const userData = await api.getCurrentUser();
        console.log('User data received:', userData);
        
        // Store user data in app state
        app.data.user = userData;
        
        // You can update UI with user data here
    } catch (error) {
        console.error('Error fetching user data:', error);
        // Handle error (e.g., token expired)
        logout(app);
    }
}

/**
 * Handle login form submission
 * @param {Object} app - Main application object
 */
export async function handleLogin(app) {
    const username = dom.getById('login-username').value;
    const password = dom.getById('login-password').value;
    const errorElement = dom.getById('login-error');
    
    console.log(`Login attempt for user: ${username}`);
    
    // Clear previous error
    if (errorElement) {
        errorElement.textContent = '';
        dom.hide(errorElement);
    }
    
    try {
        // Attempt to login
        console.log('Sending login request to API...');
        const loginResponse = await api.login(username, password);
        
        console.log('Login successful, response:', loginResponse);
        
        // Verify authentication state
        const isAuthenticated = api.isAuthenticated();
        console.log('Authentication state after login:', isAuthenticated ? 'Authenticated' : 'Not authenticated');
        
        // Update UI for authenticated user
        updateAuthUI(isAuthenticated);
        
        // Fetch user data
        await fetchUserData(app);
        
        // Navigate to home page
        app.navigateTo('home');
    } catch (error) {
        console.error('Login failed:', error);
        
        // Display error message
        if (errorElement) {
            errorElement.textContent = error.message || 'Invalid username or password';
            dom.show(errorElement);
        }
    }
}

/**
 * Handle register form submission
 * @param {Object} app - Main application object
 */
export async function handleRegister(app) {
    const login = dom.getById('register-username').value;
    const password = dom.getById('register-password').value;
    const confirmPassword = dom.getById('register-confirm-password').value;
    const errorElement = dom.getById('register-error');
    
    console.log(`Registration attempt for user: ${login}`);
    
    // Clear previous error
    if (errorElement) {
        errorElement.textContent = '';
        dom.hide(errorElement);
    }
    
    // Validate passwords match
    if (password !== confirmPassword) {
        console.warn('Registration failed: Passwords do not match');
        if (errorElement) {
            errorElement.textContent = 'Passwords do not match';
            dom.show(errorElement);
        }
        return;
    }
    
    try {
        // Attempt to register
        console.log('Sending registration request to API...');
        await api.register({ login, password });
        
        console.log('Registration successful');
        
        // Show success message
        dom.showNotification(`Registration successful, ${login}! Please login.`, 'success');

        // Navigate to login page
        app.navigateTo('login');
    } catch (error) {
        console.error('Registration failed:', error);
        
        // Display error message
        if (errorElement) {
            errorElement.textContent = error.message || 'Registration failed';
            dom.show(errorElement);
        }
    }
}

/**
 * Handle logout
 * @param {Object} app - Main application object
 */
export function logout(app) {
    console.log('Logging out user');
    
    // Clear token
    api.clearToken();
    
    // Clear user data
    app.data.user = null;
    
    // Update UI for non-authenticated user
    updateAuthUI(false);
    
    // Navigate to home page
    app.navigateTo('home');
    
    console.log('Logout complete');
} 