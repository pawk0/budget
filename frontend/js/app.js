/**
 * Main Application JavaScript
 * Handles UI interactions, navigation, and form submissions
 */

document.addEventListener('DOMContentLoaded', () => {
    // Initialize the application
    App.init();
});

const App = {
    // Current active page
    currentPage: 'home',
    
    // Initialize the application
    init() {
        console.log('Initializing Budget App...');
        
        // Check if we need to update the API base URL
        this.checkApiBaseUrl();
        
        this.setupEventListeners();
        this.checkAuthentication();
        this.handleInitialNavigation();
        
        console.log('App initialization complete');
    },
    
    // Check and potentially update the API base URL
    checkApiBaseUrl() {
        // You can modify this to automatically detect the backend URL
        // or set it based on the environment
        
        // Example: If running locally, use localhost with the correct port
        if (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1') {
            // Uncomment and modify the line below to match your backend URL if needed
            // api.baseUrl = 'http://localhost:8000/api';
            console.log('Running in local environment, API base URL:', api.baseUrl);
        }
    },
    
    // Setup event listeners
    setupEventListeners() {
        console.log('Setting up event listeners');
        
        // Navigation links
        document.querySelectorAll('a[data-page]').forEach(link => {
            link.addEventListener('click', (e) => {
                e.preventDefault();
                const page = e.target.getAttribute('data-page');
                console.log(`Navigation: Clicked on ${page} link`);
                this.navigateTo(page);
            });
        });
        
        // Logout button
        const logoutBtn = document.getElementById('logout-btn');
        if (logoutBtn) {
            logoutBtn.addEventListener('click', (e) => {
                e.preventDefault();
                console.log('User clicked logout button');
                this.logout();
            });
        }
        
        // Login form
        const loginForm = document.getElementById('login-form');
        if (loginForm) {
            loginForm.addEventListener('submit', (e) => {
                e.preventDefault();
                console.log('Login form submitted');
                this.handleLogin();
            });
        }
        
        // Register form
        const registerForm = document.getElementById('register-form');
        if (registerForm) {
            registerForm.addEventListener('submit', (e) => {
                e.preventDefault();
                console.log('Register form submitted');
                this.handleRegister();
            });
        }
    },
    
    // Check if user is authenticated
    checkAuthentication() {
        const isAuthenticated = api.isAuthenticated();
        console.log('Authentication check:', isAuthenticated ? 'User is authenticated' : 'User is not authenticated');
        
        this.updateAuthUI(isAuthenticated);
        
        if (isAuthenticated) {
            // Fetch user data if authenticated
            this.fetchUserData();
        }
    },
    
    // Update UI based on authentication status
    updateAuthUI(isAuthenticated) {
        console.log('Updating UI for authentication status:', isAuthenticated);
        
        const authRequired = document.querySelectorAll('.auth-required');
        const authNotRequired = document.querySelectorAll('.auth-not-required');
        
        if (isAuthenticated) {
            authRequired.forEach(el => el.classList.remove('hidden'));
            authNotRequired.forEach(el => el.classList.add('hidden'));
        } else {
            authRequired.forEach(el => el.classList.add('hidden'));
            authNotRequired.forEach(el => el.classList.remove('hidden'));
        }
    },
    
    // Fetch user data
    async fetchUserData() {
        console.log('Fetching user data...');
        
        try {
            const userData = await api.getCurrentUser();
            console.log('User data received:', userData);
            // You can store user data or update UI here
        } catch (error) {
            console.error('Error fetching user data:', error);
            // Handle error (e.g., token expired)
            this.logout();
        }
    },
    
    // Handle initial navigation (e.g., from URL hash)
    handleInitialNavigation() {
        // Check if there's a hash in the URL
        const hash = window.location.hash.substring(1);
        if (hash) {
            console.log(`Initial navigation to: ${hash}`);
            this.navigateTo(hash);
        }
        
        // Set up hash change listener
        window.addEventListener('hashchange', () => {
            const newHash = window.location.hash.substring(1);
            if (newHash) {
                console.log(`Hash changed to: ${newHash}`);
                this.navigateTo(newHash);
            }
        });
    },
    
    // Navigate to a page
    navigateTo(page) {
        console.log(`Navigating to page: ${page}`);
        
        // Update URL hash
        window.location.hash = page;
        
        // Hide all pages
        document.querySelectorAll('.page').forEach(p => {
            p.classList.remove('active');
        });
        
        // Show the selected page
        const pageElement = document.getElementById(`${page}-page`);
        if (pageElement) {
            pageElement.classList.add('active');
            this.currentPage = page;
            
            // Update active navigation link
            document.querySelectorAll('a[data-page]').forEach(link => {
                if (link.getAttribute('data-page') === page) {
                    link.classList.add('active');
                } else {
                    link.classList.remove('active');
                }
            });
        } else {
            console.warn(`Page not found: ${page}`);
        }
    },
    
    // Handle login form submission
    async handleLogin() {
        const username = document.getElementById('login-username').value;
        const password = document.getElementById('login-password').value;
        const errorElement = document.getElementById('login-error');
        
        console.log(`Login attempt for user: ${username}`);
        
        // Clear previous error
        errorElement.textContent = '';
        errorElement.classList.add('hidden');
        
        try {
            // Attempt to login
            console.log('Sending login request to API...');
            await api.login(username, password);
            
            console.log('Login successful');
            
            // Update UI for authenticated user
            this.updateAuthUI(true);
            
            // Fetch user data
            await this.fetchUserData();
            
            // Navigate to home page
            this.navigateTo('home');
        } catch (error) {
            console.error('Login failed:', error);
            
            // Display error message
            errorElement.textContent = error.message || 'Invalid username or password';
            errorElement.classList.remove('hidden');
        }
    },
    
    // Handle register form submission
    async handleRegister() {
        const login = document.getElementById('register-username').value;
        const password = document.getElementById('register-password').value;
        const confirmPassword = document.getElementById('register-confirm-password').value;
        const errorElement = document.getElementById('register-error');
        
        console.log(`Registration attempt for user: ${login}`);
        
        // Clear previous error
        errorElement.textContent = '';
        errorElement.classList.add('hidden');
        
        // Validate passwords match
        if (password !== confirmPassword) {
            console.warn('Registration failed: Passwords do not match');
            errorElement.textContent = 'Passwords do not match';
            errorElement.classList.remove('hidden');
            return;
        }
        
        try {
            // Attempt to register
            console.log('Sending registration request to API...');
            await api.register({ login, password });
            
            console.log('Registration successful');
            
            // Show success message
            alert('Registration successful! Please login.');
            
            // Navigate to login page
            this.navigateTo('login');
        } catch (error) {
            console.error('Registration failed:', error);
            
            // Display error message
            errorElement.textContent = error.message || 'Registration failed';
            errorElement.classList.remove('hidden');
        }
    },
    
    // Handle logout
    logout() {
        console.log('Logging out user');
        
        // Clear token
        api.clearToken();
        
        // Update UI for non-authenticated user
        this.updateAuthUI(false);
        
        // Navigate to home page
        this.navigateTo('home');
        
        console.log('Logout complete');
    }
}; 