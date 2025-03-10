/**
 * Main Application
 * Entry point for the Budget App
 */

import api from './api/index.js';
import * as dom from './utils/dom.js';
import * as authModule from './modules/auth.js';
import * as productsModule from './modules/products.js';
import * as currenciesModule from './modules/currencies.js';

// Main application object
const App = {
    // Current active page
    currentPage: 'home',
    
    // Data storage
    data: {
        user: null,
        products: [],
        productCategories: [],
        currencies: [],
        currentProduct: null,
        currentCategory: null,
        currentCurrency: null,
        deleteTarget: null,
        deleteType: null
    },
    
    // Initialize the application
    init() {
        console.log('Initializing Budget App...');
        
        // Check if we need to update the API base URL
        this.checkApiBaseUrl();
        
        // Initialize modules
        this.initModules();
        
        // Setup navigation
        this.setupNavigation();
        
        // Handle initial navigation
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
            console.log('Running in local environment, API base URL:', api.auth.baseUrl);
        }
    },
    
    // Initialize modules
    initModules() {
        // Initialize authentication module
        authModule.init(this);
        
        // Initialize products module
        productsModule.init(this);
        
        // Initialize currencies module
        currenciesModule.init(this);
    },
    
    // Setup navigation
    setupNavigation() {
        // Navigation links
        dom.getAll('a[data-page]').forEach(link => {
            dom.on(link, 'click', (e) => {
                e.preventDefault();
                const page = e.target.getAttribute('data-page');
                console.log(`Navigation: Clicked on ${page} link`);
                this.navigateTo(page);
            });
        });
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
        dom.getAll('.page').forEach(p => {
            p.classList.remove('active');
        });
        
        // Show the selected page
        const pageElement = dom.getById(`${page}-page`);
        if (pageElement) {
            pageElement.classList.add('active');
            this.currentPage = page;
            
            // Update active navigation link
            dom.getAll('a[data-page]').forEach(link => {
                if (link.getAttribute('data-page') === page) {
                    link.classList.add('active');
                } else {
                    link.classList.remove('active');
                }
            });
            
            // Load page-specific data
            this.loadPageData(page);
        } else {
            console.warn(`Page not found: ${page}`);
        }
    },
    
    // Load page-specific data
    loadPageData(page) {
        switch (page) {
            case 'products':
                productsModule.loadData(this);
                break;
            case 'currencies':
                currenciesModule.loadData(this);
                break;
            // Add other pages as needed
        }
    }
};

// Initialize the application when the DOM is loaded
document.addEventListener('DOMContentLoaded', () => {
    App.init();
}); 