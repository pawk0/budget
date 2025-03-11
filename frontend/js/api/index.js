/**
 * Main API Service
 * Combines all specialized API services
 */

import AuthApiService from './auth.js';
import ProductsApiService from './products.js';
import FinancesApiService from './finances.js';
import TransactionsApiService from './transactions.js';

class ApiService {
    constructor() {
        // Create auth service first
        this.auth = new AuthApiService();
        
        // Share the token with other services
        const sharedToken = this.auth.token;
        
        // Create other services with the same token
        this.products = new ProductsApiService();
        this.finances = new FinancesApiService();
        this.transactions = new TransactionsApiService();
        
        // Ensure all services use the same token
        this.products.token = sharedToken;
        this.finances.token = sharedToken;
        this.transactions.token = sharedToken;
        
        // Override setToken to update token across all services
        const originalSetToken = this.auth.setToken.bind(this.auth);
        this.auth.setToken = (token) => {
            originalSetToken(token);
            this.products.token = token;
            this.finances.token = token;
            this.transactions.token = token;
            
            if (this.auth.debug) {
                console.log('Token updated across all API services');
            }
        };
        
        // Override clearToken to clear token across all services
        const originalClearToken = this.auth.clearToken.bind(this.auth);
        this.auth.clearToken = () => {
            originalClearToken();
            this.products.token = null;
            this.finances.token = null;
            this.transactions.token = null;
            
            if (this.auth.debug) {
                console.log('Token cleared across all API services');
            }
        };
        
        // For backward compatibility, expose methods from auth service directly
        this.setToken = this.auth.setToken.bind(this.auth);
        this.clearToken = this.auth.clearToken.bind(this.auth);
        this.isAuthenticated = this.auth.isAuthenticated.bind(this.auth);
        this.login = this.auth.login.bind(this.auth);
        this.register = this.auth.register.bind(this.auth);
        this.getCurrentUser = this.auth.getCurrentUser.bind(this.auth);
        this.updateCurrentUser = this.auth.updateCurrentUser.bind(this.auth);
        this.setBaseCurrency = this.auth.setBaseCurrency.bind(this.auth);
        
        // For backward compatibility, expose methods from products service directly
        this.getProductCategories = this.products.getProductCategories.bind(this.products);
        this.createProductCategory = this.products.createProductCategory.bind(this.products);
        this.updateProductCategory = this.products.updateProductCategory.bind(this.products);
        this.deleteProductCategory = this.products.deleteProductCategory.bind(this.products);
        this.getProducts = this.products.getProducts.bind(this.products);
        this.getProduct = this.products.getProduct.bind(this.products);
        this.createProduct = this.products.createProduct.bind(this.products);
        this.updateProduct = this.products.updateProduct.bind(this.products);
        this.deleteProduct = this.products.deleteProduct.bind(this.products);
        
        // Shop methods
        this.getShops = this.products.getShops.bind(this.products);
        this.getShop = this.products.getShop.bind(this.products);
        this.createShop = this.products.createShop.bind(this.products);
        this.updateShop = this.products.updateShop.bind(this.products);
        this.deleteShop = this.products.deleteShop.bind(this.products);
        
        // For backward compatibility, expose methods from finances service directly
        this.getCurrencies = this.finances.getCurrencies.bind(this.finances);
        this.getCurrency = this.finances.getCurrency.bind(this.finances);
        this.createCurrency = this.finances.createCurrency.bind(this.finances);
        this.updateCurrency = this.finances.updateCurrency.bind(this.finances);
        this.deleteCurrency = this.finances.deleteCurrency.bind(this.finances);
        
        // Account groups methods
        this.getAccountGroups = this.finances.getAccountGroups.bind(this.finances);
        this.getAccountGroup = this.finances.getAccountGroup.bind(this.finances);
        this.createAccountGroup = this.finances.createAccountGroup.bind(this.finances);
        this.updateAccountGroup = this.finances.updateAccountGroup.bind(this.finances);
        this.deleteAccountGroup = this.finances.deleteAccountGroup.bind(this.finances);
        
        // Bank accounts methods
        this.getBankAccounts = this.finances.getBankAccounts.bind(this.finances);
        this.getBankAccount = this.finances.getBankAccount.bind(this.finances);
        this.createBankAccount = this.finances.createBankAccount.bind(this.finances);
        this.updateBankAccount = this.finances.updateBankAccount.bind(this.finances);
        this.deleteBankAccount = this.finances.deleteBankAccount.bind(this.finances);
        
        // Transfer methods
        this.getTransfers = this.transactions.getTransfers.bind(this.transactions);
        this.getTransfer = this.transactions.getTransfer.bind(this.transactions);
        this.createTransfer = this.transactions.createTransfer.bind(this.transactions);
        this.updateTransfer = this.transactions.updateTransfer.bind(this.transactions);
        this.deleteTransfer = this.transactions.deleteTransfer.bind(this.transactions);
        this.getTransferTags = this.transactions.getTransferTags.bind(this.transactions);
        this.addTransferTag = this.transactions.addTransferTag.bind(this.transactions);
        this.removeTransferTag = this.transactions.removeTransferTag.bind(this.transactions);
    }
}

// Create and export API service instance
const api = new ApiService();
export default api; 