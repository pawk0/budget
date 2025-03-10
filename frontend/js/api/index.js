/**
 * Main API Service
 * Combines all specialized API services
 */

import AuthApiService from './auth.js';
import ProductsApiService from './products.js';
import FinancesApiService from './finances.js';

class ApiService {
    constructor() {
        this.auth = new AuthApiService();
        this.products = new ProductsApiService();
        this.finances = new FinancesApiService();
        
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
        
        // For backward compatibility, expose methods from finances service directly
        this.getCurrencies = this.finances.getCurrencies.bind(this.finances);
        this.getCurrency = this.finances.getCurrency.bind(this.finances);
        this.createCurrency = this.finances.createCurrency.bind(this.finances);
        this.updateCurrency = this.finances.updateCurrency.bind(this.finances);
        this.deleteCurrency = this.finances.deleteCurrency.bind(this.finances);
        this.getAccountGroups = this.finances.getAccountGroups.bind(this.finances);
        this.getBankAccounts = this.finances.getBankAccounts.bind(this.finances);
    }
}

// Create and export API service instance
const api = new ApiService();
export default api; 