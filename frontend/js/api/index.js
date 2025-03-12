/**
 * Main API Service
 * Combines all specialized API services
 */

import AuthApiService from './auth.js';
import ProductsApiService from './products.js';
import ShopsApiService from './shops.js';
import AccountsApiService from './accounts.js';
import CurrenciesApiService from './currencies.js';
import TransfersApiService from './transfers.js';

class ApiService {
    constructor() {
        // Create auth service first
        this.auth = new AuthApiService();

        // Share the token with other services
        const sharedToken = this.auth.token;

        // Create other services with the same token
        this.products = new ProductsApiService();
        this.shops = new ShopsApiService();
        this.accounts = new AccountsApiService();
        this.currencies = new CurrenciesApiService();
        this.transfers = new TransfersApiService();

        // Ensure all services use the same token
        this.products.token = sharedToken;
        this.shops.token = sharedToken;
        this.accounts.token = sharedToken;
        this.currencies.token = sharedToken;
        this.transfers.token = sharedToken;

        // Override setToken to update token across all services
        const originalSetToken = this.auth.setToken.bind(this.auth);
        this.auth.setToken = (token) => {
            originalSetToken(token);
            this.products.token = token;
            this.shops.token = token;
            this.accounts.token = token;
            this.currencies.token = token;
            this.transfers.token = token;

            if (this.auth.debug) {
                console.log('Token updated across all API services');
            }
        };

        // Override clearToken to clear token across all services
        const originalClearToken = this.auth.clearToken.bind(this.auth);
        this.auth.clearToken = () => {
            originalClearToken();
            this.products.token = null;
            this.shops.token = null;
            this.accounts.token = null;
            this.currencies.token = null;
            this.transfers.token = null;

            if (this.auth.debug) {
                console.log('Token cleared across all API services');
            }
        };

        // Auth and user methods
        this.setToken = this.auth.setToken.bind(this.auth);
        this.clearToken = this.auth.clearToken.bind(this.auth);
        this.isAuthenticated = this.auth.isAuthenticated.bind(this.auth);
        this.login = this.auth.login.bind(this.auth);
        this.register = this.auth.register.bind(this.auth);
        this.getCurrentUser = this.auth.getCurrentUser.bind(this.auth);
        this.updateCurrentUser = this.auth.updateCurrentUser.bind(this.auth);
        this.setBaseCurrency = this.auth.setBaseCurrency.bind(this.auth);

        // Products methods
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
        this.getShops = this.shops.getShops.bind(this.shops);
        this.getShop = this.shops.getShop.bind(this.shops);
        this.createShop = this.shops.createShop.bind(this.shops);
        this.updateShop = this.shops.updateShop.bind(this.shops);
        this.deleteShop = this.shops.deleteShop.bind(this.shops);

        // Currencies methods
        this.getCurrencies = this.currencies.getCurrencies.bind(this.currencies);
        this.getCurrency = this.currencies.getCurrency.bind(this.currencies);
        this.createCurrency = this.currencies.createCurrency.bind(this.currencies);
        this.updateCurrency = this.currencies.updateCurrency.bind(this.currencies);
        this.deleteCurrency = this.currencies.deleteCurrency.bind(this.currencies);

        // Account groups methods
        this.getAccountGroups = this.accounts.getAccountGroups.bind(this.accounts);
        this.getAccountGroup = this.accounts.getAccountGroup.bind(this.accounts);
        this.createAccountGroup = this.accounts.createAccountGroup.bind(this.accounts);
        this.updateAccountGroup = this.accounts.updateAccountGroup.bind(this.accounts);
        this.deleteAccountGroup = this.accounts.deleteAccountGroup.bind(this.accounts);

        // Bank accounts methods
        this.getBankAccounts = this.accounts.getBankAccounts.bind(this.accounts);
        this.getBankAccount = this.accounts.getBankAccount.bind(this.accounts);
        this.createBankAccount = this.accounts.createBankAccount.bind(this.accounts);
        this.updateBankAccount = this.accounts.updateBankAccount.bind(this.accounts);
        this.deleteBankAccount = this.accounts.deleteBankAccount.bind(this.accounts);

        // Transfer methods
        this.getTransfers = this.transfers.getTransfers.bind(this.transfers);
        this.getTransfer = this.transfers.getTransfer.bind(this.transfers);
        this.createTransfer = this.transfers.createTransfer.bind(this.transfers);
        this.updateTransfer = this.transfers.updateTransfer.bind(this.transfers);
        this.deleteTransfer = this.transfers.deleteTransfer.bind(this.transfers);
        this.getTransferTags = this.transfers.getTransferTags.bind(this.transfers);
        this.addTransferTag = this.transfers.addTransferTag.bind(this.transfers);
        this.removeTransferTag = this.transfers.removeTransferTag.bind(this.transfers);
    }
}

// Create and export API service instance
const api = new ApiService();
export default api; 