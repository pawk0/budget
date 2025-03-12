/**
 * Main API Service
 * Combines all specialized API services
 */

import AuthApiService from './auth.js';
import ProductsApiService from './products.js';
import ShopsApiService from './shops.js';
import FinancesApiService from './finances.js';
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
        this.finances = new FinancesApiService();
        this.currencies = new CurrenciesApiService();
        this.transfers = new TransfersApiService();

        // Ensure all services use the same token
        this.products.token = sharedToken;
        this.shops.token = sharedToken;
        this.finances.token = sharedToken;
        this.currencies.token = sharedToken;
        this.transfers.token = sharedToken;

        // Override setToken to update token across all services
        const originalSetToken = this.auth.setToken.bind(this.auth);
        this.auth.setToken = (token) => {
            originalSetToken(token);
            this.products.token = token;
            this.shops.token = token;
            this.finances.token = token;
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
            this.finances.token = null;
            this.currencies.token = null;
            this.transfers.token = null;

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
        this.getShops = this.shops.getShops.bind(this.products);
        this.getShop = this.shops.getShop.bind(this.products);
        this.createShop = this.shops.createShop.bind(this.products);
        this.updateShop = this.shops.updateShop.bind(this.products);
        this.deleteShop = this.shops.deleteShop.bind(this.products);

        // For backward compatibility, expose methods from finances service directly
        this.getCurrencies = this.currencies.getCurrencies.bind(this.finances);
        this.getCurrency = this.currencies.getCurrency.bind(this.finances);
        this.createCurrency = this.currencies.createCurrency.bind(this.finances);
        this.updateCurrency = this.currencies.updateCurrency.bind(this.finances);
        this.deleteCurrency = this.currencies.deleteCurrency.bind(this.finances);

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